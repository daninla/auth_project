# API Contract — REST `/api/v1`

Status: approved 2026-12-31 and implemented; change it together with the code. Zod schemas in `packages/contracts` implement it; OpenAPI must match.

## 1. Conventions
- JSON, strict objects (unknown keys rejected). Sensitive responses send `Cache-Control: no-store`.
- Auth: **–** none; **A** `Authorization: Bearer <access JWT>` plus DB session check; **C** refresh cookie.
- Every unsafe method (POST/DELETE) requires an allowlisted `Origin`; a missing one is rejected.
- **H**: endpoint sets, clears or reads the cookie and also requires header `X-CSRF-Protection: 1`.
- Cookie `refresh_token`: HttpOnly; SameSite=Strict; Secure unless `NODE_ENV` is development/test; `Path=/api/v1/auth`; no Domain; Max-Age = token expiry.

### Types
- `email`: ASCII, max 254, trimmed and lowercased.
- `newPassword`: 12–128 characters. `password`: 1–128.
- `totp`: 6 digits. `backupCode`: 16 base32 characters, case/hyphens/spaces ignored.
- `Tokens`: `{ accessToken, expiresIn: 600 }`
- `Session`: `{ id, current, deviceName, browser, ipAddress, createdAt, lastActivityAt, expiresAt }`

### Error envelope
`{ "error": { "code", "message", "details"?, "requestId" } }`

| Code | Status | Meaning |
|---|---|---|
| VALIDATION_ERROR | 400 | schema or password policy; unreadable JSON; 413 for a body over 16 kB |
| RESET_TOKEN_INVALID | 400 | unknown, used, expired or superseded |
| PASSWORD_UNCHANGED | 400 | new password equals current |
| UNAUTHENTICATED | 401 | access token or session invalid; the only code that triggers client refresh |
| INVALID_CREDENTIALS | 401 at login, 403 when authenticated | wrong email/password |
| INVALID_CODE | 401 at 2FA login, 403 when authenticated | wrong or replayed code |
| CHALLENGE_INVALID | 401 | challenge unknown, expired, used or exhausted |
| REFRESH_INVALID | 401 | any refresh failure, including reuse (not disclosed) |
| CSRF_REJECTED | 403 | Origin or header check |
| REAUTH_REQUIRED | 403 | no fresh re-auth of an accepted method |
| SESSION_NOT_FOUND | 404 | unknown or another user's session |
| NOT_FOUND | 404 | unknown route |
| EMAIL_TAKEN | 409 | |
| TWO_FACTOR_ALREADY_ENABLED / TWO_FACTOR_NOT_ENABLED / SETUP_NOT_PENDING | 409 | |
| RATE_LIMITED | 429 | with `Retry-After`; also returned when the second-factor budget is exhausted |
| INTERNAL_ERROR | 500 | no internals |

## 2. Endpoints

| Method and path | Auth | Request | Success | Errors | Limit |
|---|---|---|---|---|---|
| POST `/auth/register` | – | `{email, password: newPassword}` | 201 `{user:{id,email,createdAt}}` (no session) | EMAIL_TAKEN | 5/h per IP |
| POST `/auth/login` | – H | `{email, password}` | 200 `{status:"authenticated", ...Tokens}` + cookie, or `{status:"2fa_required", challengeToken, expiresIn:300}` | INVALID_CREDENTIALS | 30/min per IP, 5/min per IP+email, 30/h per email |
| POST `/auth/2fa/verify` | – H | `{challengeToken, method:"totp"\|"backup_code", code}` | 200 Tokens + cookie | CHALLENGE_INVALID, INVALID_CODE | 5 per challenge, 10/15 min per user, 30/min per IP |
| POST `/auth/refresh` | C H | empty | 200 Tokens + rotated cookie | REFRESH_INVALID | 30/min per IP |
| POST `/auth/logout` | C H | empty | 204, clears cookie, idempotent | – | 30/min per IP |
| POST `/auth/logout-others` | A | empty | 200 `{revokedCount}` | – | 10/min per user |
| POST `/auth/reauthenticate` | A | `{method:"password", password}` or `{method:"totp", code}` | 200 `{reauthenticatedUntil}` | INVALID_CREDENTIALS, INVALID_CODE, TWO_FACTOR_NOT_ENABLED | 5/15 min per user |
| POST `/password/forgot` | – | `{email}` | 202, identical for any email | – | 3/h per email, 10/h per IP |
| POST `/password/reset` | – H | `{token, newPassword}` | 204, clears cookie | RESET_TOKEN_INVALID | 10/h per IP |
| POST `/password/change` | A H | `{currentPassword, newPassword}` | 200 Tokens + new cookie | INVALID_CREDENTIALS, PASSWORD_UNCHANGED | 5/15 min per user |
| POST `/2fa/setup` | A + password re-auth | empty | 200 `{otpauthUri, secret, expiresAt}` | REAUTH_REQUIRED, TWO_FACTOR_ALREADY_ENABLED | 5/15 min per user |
| POST `/2fa/confirm` | A | `{code}` | 200 `{backupCodes: string[10]}` | INVALID_CODE, SETUP_NOT_PENDING, TWO_FACTOR_ALREADY_ENABLED | 5/15 min per user |
| POST `/2fa/disable` | A + re-auth | empty | 204 | REAUTH_REQUIRED, TWO_FACTOR_NOT_ENABLED | 5/15 min per user |
| POST `/2fa/backup-codes/regenerate` | A + re-auth | empty | 200 `{backupCodes}` | as disable | 5/h per user |
| GET `/sessions?cursor&limit` | A | limit 1–100, default 20 | 200 `{items: Session[], nextCursor}`, active sessions only, newest first | – | default |
| DELETE `/sessions/:sessionId` | A H | UUID | 204, idempotent; current session also clears cookie | SESSION_NOT_FOUND | 30/min per user |
| GET `/users/me` | A | – | 200 `{id, email, createdAt, twoFactorEnabled, backupCodesRemaining}` | – | default |

All endpoints may also return VALIDATION_ERROR, CSRF_REJECTED (unsafe methods), RATE_LIMITED, INTERNAL_ERROR. Default limit: 100/min per IP. Email-keyed limits apply to unknown emails identically. Per-IP limits count IPv6 clients by /64.

## 3. Behaviour notes
- The "10/15 min per user" limit on 2FA verify is the persistent second-factor budget (SECURITY §6), shared with TOTP re-auth and confirm. When exhausted all three return 429 RATE_LIMITED with `Retry-After`, without checking the code.
- Spaces in a TOTP code are ignored ("123 456" equals "123456").
- A TOTP code accepted once (confirm, login or re-auth) is rejected if submitted again; the UI says to wait for the next code.
- `/auth/refresh` clears the cookie when the session is revoked, expired or reused; it does **not** clear it for a token that was merely superseded by a password change.
- Re-auth lasts 5 minutes, is bound to the session, and is consumed by the action that uses it.
- Backup codes are returned only by `/2fa/confirm` and `/regenerate`. The earlier `POST /2fa/backup-codes` is removed (duplicate of regenerate).
- Reset link: `<WEB_ORIGIN>/reset-password#token=<token>`; the page removes the fragment on load.
