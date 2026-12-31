# Security Design

Status: approved 2026-12-31 and implemented.

## 1. Lifetimes
| Item | Value |
|---|---|
| Access JWT | 10 min |
| Refresh token / session idle | 7 days, never past the absolute limit |
| Session absolute | 30 days |
| 2FA login challenge | 5 min, max 5 wrong codes |
| Password reset token | 30 min; a new request invalidates the previous one |
| Pending 2FA setup | 10 min |
| Re-authentication | 5 min, single use |

Configurable; defaults above are validated at startup.

## 2. Credentials
- Passwords: Argon2id, m=19456 KiB, t=2, p=1 (OWASP minimum), tunable upwards only; rehash on login when parameters change.
- Policy: 12–128 characters, no composition rules, a short common-password blocklist plus rejection of predictable patterns (repeats, sequences, keyboard rows, common word with digits), not equal to the email. This is not a breached-password corpus; adding one is open work.
- Opaque tokens (refresh, reset, challenge): 32 random bytes, base64url; stored as SHA-256.
- Backup codes: 10 codes, 16 base32 characters (80 bits), stored as SHA-256.
- TOTP: SHA-1, 6 digits, 30 s, window ±1. Secret encrypted with AES-256-GCM, random 96-bit IV, AAD = `userId:totp-secret`, envelope `v1:keyId:iv:tag:ciphertext`. Keyring and active key id from the environment; rotation = add key, switch active, old keys stay readable.

## 3. Tokens and sessions
- JWT HS256 (≥256-bit secret), claims `sub, sid, ver, iat, exp, iss, aud`; algorithm pinned on verify.
- Every protected request loads the session: not revoked, not expired, `ver` equal. Revocation is therefore immediate.
- Password change keeps the current session, bumps `ver` (old access tokens die) and replaces its refresh token.
- **Refresh reuse:** any presentation of a consumed token revokes that session (not all sessions) and logs a security event. No grace window. Known cost: if a rotation response is lost (page closed mid-refresh), the user must log in again. Tabs are serialised with a Web Lock.
- Password reset revokes all sessions, invalidates challenges and reset tokens, leaves 2FA enabled, does not log in.
- Enabling 2FA does not revoke other sessions (open question, see PLAN).

## 4. Re-authentication
| Action | Accepted |
|---|---|
| Start 2FA setup | password |
| Disable 2FA, regenerate backup codes | password or TOTP |
| Change password | current password in the request |

Backup codes are never accepted for re-auth. The method is stored, so a TOTP re-auth cannot authorise setup.

## 5. Browser security
- Same origin: Vite proxies `/api` in development, a reverse proxy does in production. CORS is off unless an explicit allowlist is configured; never `*` with credentials.
- CSRF: SameSite=Strict, mandatory `Origin` check on unsafe methods, custom header on cookie endpoints (including login, against login CSRF).
- Access token only in memory; refresh token only in the HttpOnly cookie.
- Helmet, CSP without inline scripts, `Referrer-Policy: no-referrer`.

## 6. Abuse controls
- Small fixed-window limiter in platform code (driven by the `Clock` port, keys by IP, user, email), in memory: **single instance only**, counters reset on restart. Limits in `API.md`.
- Persistent per-user second-factor budget: 10 failures per 15 min across challenges, re-auth and confirm.
- `TRUST_PROXY_HOPS` integer; defaults to 0 in development/test and must be set explicitly in production (behind a proxy, 0 would put every user in one IP bucket); never "trust all".
- Unknown email at login verifies a dummy hash and returns the same response.

## 7. Development reset delivery
CLAUDE.md forbids logging reset URLs, so delivery writes one file per message to a gitignored `.dev-outbox/`. `PASSWORD_RESET_DELIVERY=file` is allowed only when `NODE_ENV` is explicitly `development` or `test`; otherwise startup fails. `NODE_ENV` is required. With `none` (the only production option) no message is sent: production email is out of scope.

## 8. Logging and errors
Security events (login success/failure, challenge failure, refresh reuse, revocation, password change/reset, 2FA changes) are logged with user/session ids, the request id and, for registration and sign-in events, the client IP. Request headers and bodies are never logged, so there is nothing to redact; a test checks that secrets do not reach the output. No stack traces in responses.

## 9. Accepted trade-offs
- Registration returns 409 for a taken email (enumeration), limited by rate; without email verification it cannot be hidden. Forgot-password timing is therefore not equalised.
- Per-email and per-user limits allow temporary targeted lockout.
- Losing both authenticator and backup codes has no recovery path.
