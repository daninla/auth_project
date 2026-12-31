# Product Specification — Secure Authentication System

## 1. Objective
Build a full-stack authentication and account-security application demonstrating secure credential handling, token lifecycle management, TOTP two-factor authentication, backup codes, password recovery, and session management.

## 2. In scope

### FR-01 Registration
- Register using email and password.
- Validate input and password policy.
- Normalize email consistently and enforce case-insensitive uniqueness.
- Hash passwords with Argon2id.
- Email verification is not implemented.

### FR-02 Login
- Authenticate using email and password.
- Return generic authentication errors that do not disclose whether an email exists.
- If 2FA is enabled, require a second step before creating a full authenticated session.
- Support multiple concurrent sessions on different devices.

### FR-03 Access and refresh tokens
- Short-lived JWT access tokens.
- Opaque refresh tokens stored as hashes.
- Refresh token rotation on every successful refresh.
- Detect reuse of a previously consumed refresh token and revoke the affected token family/session according to the security design.
- Logout revokes the current session and its refresh-token chain.

### FR-04 Password recovery
- Forgot-password request and reset-password flow.
- Generate high-entropy, one-time, expiring reset token; store only its hash.
- Use generic request responses to mitigate account enumeration.
- In development, token may be exposed through a clearly marked development-only mechanism; never expose it in production responses/logs.
- Successful reset changes the password and revokes all active sessions.

### FR-05 TOTP 2FA
- Start setup by generating a unique secret and provisioning URI/QR code.
- Keep setup pending until a valid TOTP is verified.
- Encrypt TOTP secret at rest.
- Require TOTP after password verification at login.
- Prevent TOTP replay within an accepted time step.
- Disable 2FA only after re-authentication with password or TOTP.
- Disabling 2FA invalidates/deletes associated backup codes and secret material.

### FR-06 Backup codes
- Generate 8–10 random one-time codes.
- Display plaintext codes only once at generation.
- Store only hashes.
- Consume each code once, atomically.
- Regeneration requires re-authentication and invalidates all prior codes.
- Backup codes are available as an alternative second factor when the authenticator is unavailable.

### FR-07 Session management
- Each device/browser login creates a separate session.
- Show active sessions with device/browser, IP, creation time and last activity. Revoked and expired sessions are not shown (changed 2026-12-31 at the owner's request).
- Revoke one selected session.
- Logout other devices while keeping the current session active.
- Revoked sessions must be rejected by protected API requests and refresh.
- Users may only inspect/revoke their own sessions.

### FR-08 Security dashboard
- Registration, login, 2FA challenge, forgot/reset password.
- Account security settings, change password, 2FA setup/disable, backup-code management.
- Session list, revoke-one, logout-other-devices.
- Loading, success, empty, and error states.

### FR-09 Change password
- Authenticated user can change password after verifying current password.
- New password is Argon2id-hashed.
- Revoke all other sessions; keep the current session active unless security analysis identifies a stronger required behavior. Ensure old credentials cannot refresh other sessions.

### FR-10 Re-authentication
- Require current password or valid TOTP as appropriate before disabling 2FA and regenerating backup codes.
- Re-authentication must be recent and bound to the authenticated user/session; do not trust a client-only flag.

## 3. Security requirements
- Argon2id password hashing with library-managed salt and sensible configurable parameters.
- High-entropy cryptographic random tokens.
- Hash opaque tokens before persistence.
- Authenticated encryption for TOTP secrets; encryption key is external to the DB.
- Refresh token rotation and reuse detection with concurrency protection.
- Atomic single-use operations for TOTP steps, backup codes, reset tokens, and login challenges.
- Rate limiting for login, password recovery, 2FA, and other sensitive actions.
- Authorization checks for ownership of sessions and security resources.
- Secure cookie settings for refresh token: HttpOnly, Secure in production, appropriate SameSite, narrow path where practical.
- CSRF protection strategy must be explicit because cookies authenticate refresh requests.
- CORS allowlist; security headers; input validation; safe error handling.
- No secrets or credentials in logs.
- Access-token validation must include session state/revocation check to satisfy immediate revocation requirement.

## 4. Non-functional requirements
- Maintainable modular structure and explicit boundaries.
- Reliable transactional state changes.
- Testable application/domain logic.
- Responsive and accessible frontend.
- Configuration validated at startup.
- Clear API documentation.
- Reproducible local development with pnpm and Docker Compose.

## 5. Out of scope
- Email verification.
- Social login.
- Full OAuth2/OIDC identity provider.
- RBAC or multi-tenant authorization system.
- Admin dashboard.
- Production email delivery infrastructure (development-only reset token delivery is acceptable).

## 6. Acceptance criteria
- Duplicate normalized email cannot register.
- Invalid credentials never create a session.
- 2FA-enabled account cannot obtain a full session without TOTP or a valid backup code.
- A refresh token can be rotated once; reuse is detected and handled.
- Revoked session cannot call protected APIs or refresh.
- Backup code succeeds once only, including under concurrent requests.
- TOTP accepted time step cannot be replayed.
- Reset token expires and is one-time.
- Password reset revokes all sessions.
- Change password requires current password and revokes other sessions.
- Disabling 2FA and regenerating backup codes require re-authentication.
- Users cannot access another user's session/security records.
- Rate limits and generic recovery responses are verified.
- UI lists active sessions only.

## 7. Design decisions (approved 2026-12-31)
| Topic | Decision | Detail |
|---|---|---|
| TTLs | access 10 min, refresh idle 7 d / absolute 30 d, challenge 5 min, reset 30 min | SECURITY §1 |
| Password, Argon2id | 12–128 chars; m=19456 KiB, t=2, p=1 | SECURITY §2 |
| TOTP encryption | AES-256-GCM, versioned keyring | SECURITY §2 |
| Refresh reuse | revoke the affected session only; strict, no grace window | SECURITY §3 |
| Password change / reset | change keeps the current session (tokens replaced); reset revokes all | SECURITY §3 |
| Re-authentication | 5 min, single use; setup: password; disable/regenerate: password or TOTP | SECURITY §4 |
| Cookie, CSRF, CORS | same origin, SameSite=Strict, Origin check + custom header, CORS off by default | SECURITY §5, API §1 |
| Email | ASCII, trimmed, lowercased, unique | DATABASE §1 |
| Session retention | revoked/expired kept 90 days server-side, not shown | DATABASE §5 |
| API contracts | full request/response/error tables | API |
| Frontend boundaries | app → pages → features → entities → services → shared | ARCH §6 |
