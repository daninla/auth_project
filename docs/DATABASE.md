# Database Design — PostgreSQL + Prisma

Status: approved 2026-12-31 and implemented. IDs are UUIDv7; timestamps are `timestamptz(3)`; table and column names are snake_case.

## 1. Tables

### users
| column | type / rule |
|---|---|
| id | uuid PK |
| email | varchar(254) UNIQUE, CHECK `email = lower(email)` |
| password_hash | text |
| credential_version | int, default 0; bumped on password change/reset |
| mfa_failed_count | int, default 0, CHECK >= 0 |
| mfa_window_started_at | null |
| created_at, updated_at | |

Email: the app trims and lowercases ASCII addresses (non-ASCII local/domain parts are rejected); no plus/dot folding, no CITEXT.

### sessions
| column | rule |
|---|---|
| id, user_id (FK cascade) | |
| device_name, browser | varchar(100), null |
| ip_address | inet, null |
| created_at, last_activity_at | activity is display only, written at most once per 60 s |
| idle_expires_at | moved by refresh and password change; CHECK `<= expires_at` |
| expires_at | absolute limit |
| revoked_at, revoke_reason | null together (CHECK); reasons `LOGOUT, USER_REVOKED, LOGOUT_OTHERS, PASSWORD_CHANGE, PASSWORD_RESET, REFRESH_REUSE` |
| token_version | int, default 0; matched against JWT `ver` |
| reauthenticated_at, reauth_method | null together (CHECK); method `PASSWORD, TOTP` |

Status is derived: `revoked` if revoked_at; else `expired` if either expiry passed; else `active`.

### refresh_tokens
id, session_id (FK cascade), token_hash bytea UNIQUE, expires_at, used_at, revoked_at, replaced_by_id (self FK, set null), created_at.
Partial unique index: one token with `used_at IS NULL AND revoked_at IS NULL` per session.
`family_id` from the earlier draft is removed: one session has exactly one token family.

### two_factor_auth
id, user_id UNIQUE (FK cascade), encrypted_secret, pending_secret_encrypted, pending_expires_at, pending_session_id (plain uuid, no FK; a stale value only fails confirm), last_used_time_step bigint null, enabled_at.
CHECK `(enabled_at IS NULL) = (encrypted_secret IS NULL)`; pending secret, expiry and session are null together. The encryption key id is inside the ciphertext envelope.

### backup_codes
id, user_id (FK cascade), code_hash bytea, used_at, created_at. UNIQUE `(user_id, code_hash)`.

### password_reset_tokens
id, user_id (FK cascade), token_hash bytea UNIQUE, expires_at, used_at, invalidated_at, created_at.
Partial unique index: one live (not used, not invalidated) token per user.

### login_challenges
id, user_id (FK cascade), token_hash bytea UNIQUE, credential_version, failed_attempts (CHECK 0..5), expires_at, used_at, created_at.

All hash columns: CHECK `octet_length = 32`.

## 2. Relationships
User 1:N sessions, backup codes, reset tokens, login challenges; User 1:0..1 two_factor_auth; Session 1:N refresh tokens. All cascade on user delete (account deletion itself is out of scope).

## 3. Indexes
- sessions: `(user_id, created_at DESC)`, partial `(user_id) WHERE revoked_at IS NULL`, `(revoked_at)`, `(idle_expires_at)`
- refresh_tokens: `(session_id)`
- backup_codes: `(user_id, used_at)`
- password_reset_tokens, login_challenges: `(user_id, created_at)`, `(expires_at)`

CHECK constraints are raw SQL in migrations. Partial indexes use Prisma's `partialIndexes` preview feature; gate: a second `migrate dev` on a clean database produces nothing (otherwise move them to raw SQL).

## 4. Atomic operations

### Rules
- READ COMMITTED with explicit row locks. Lock order: `users` → `two_factor_auth` → challenge/reset/backup rows → `sessions` → `refresh_tokens`.
- **L(user)** = `SELECT ... FROM users WHERE id = $1 FOR NO KEY UPDATE`; re-read other state afterwards. An FK insert alone does not block a password change.
- Every authenticated mutation re-checks its own session (not revoked, not expired) inside the transaction.
- One-time consumption = conditional update with affected count exactly 1.
- Revocation = update `sessions` first, then in a separate statement revoke their unused tokens (so a successor committed meanwhile is caught).

### Flows
| Flow | Steps in one transaction |
|---|---|
| Register | insert; unique violation → 409 |
| Login | (verify Argon2 first; dummy hash for unknown email) L → credential_version unchanged → insert challenge, or session + token. Rehash if needed: `UPDATE users SET password_hash = $new WHERE id = $u AND password_hash = $old` (no version bump) |
| Re-auth, password | verify Argon2 outside → L → credential_version unchanged → session live → store time and method |
| Re-auth, TOTP | L → session live → 2FA enabled → check failure budget → consume step → store time and method; wrong code commits the counter |
| 2FA verify | find challenge → L → lock challenge (unused, unexpired, version matches, attempts < 5) → check failure budget → consume factor → mark challenge used, reset budget, insert session + token. Wrong code: increment both counters and commit |
| Consume TOTP | `UPDATE two_factor_auth SET last_used_time_step = $s WHERE user_id = $u AND (last_used_time_step IS NULL OR last_used_time_step < $s)`; same rule for confirm, login, re-auth |
| Consume backup code | `UPDATE backup_codes SET used_at = $now WHERE user_id = $u AND code_hash = $h AND used_at IS NULL` |
| Refresh | find token → lock session → session revoked/expired: 401 → `used_at` set: revoke session (`REFRESH_REUSE`), commit, 401 → `revoked_at` or expired: 401 → mark used → insert successor → link → move idle_expires_at |
| Logout | token hash → L → revoke that session (works with used/expired token, idempotent) |
| Revoke one / others | L → check current session → ownership → revoke |
| Password change | L → version unchanged, session live → new hash, version+1 → invalidate reset tokens → revoke other sessions → clear re-auth and pending 2FA → `token_version+1`, mark current refresh token **revoked** (not used), insert new with expiry `least(now + 7 d, expires_at)` and set idle_expires_at to it |
| Forgot | L → invalidate live token → insert; deliver after commit |
| Reset | cheap token precheck, hash outside → L → consume token conditionally (unused, not invalidated, unexpired) → new hash, version+1 → revoke all sessions → clear pending 2FA. 2FA stays enabled |
| 2FA setup | L → PASSWORD re-auth fresh → not enabled → store pending, consume re-auth |
| 2FA confirm | L → lock 2FA row → same session as setup, unexpired → budget + TOTP → enable, clear pending, replace backup codes |
| 2FA disable / regenerate | L → lock 2FA row → enabled → fresh re-auth, consume it → delete secret+codes, or replace codes |

Challenges are invalidated by the credential_version check, so `account` never writes `auth` tables.

## 5. Retention and cleanup
In-process job, one minute after start and then daily; each module cleans its own rows (sessions in batches of 1000):
- sessions revoked or expired more than 90 days ago (tokens cascade). Used refresh tokens are kept as long as their session so reuse stays detectable.
- reset tokens and login challenges 7 days after expiry.

Cleanup is a callable `cleanup(now)` so tests can drive it.
