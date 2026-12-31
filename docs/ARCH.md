# Architecture — Secure Authentication System

Status: approved 2026-12-31 and implemented. Decision details: security in `SECURITY.md`, contracts in `API.md`, persistence in `DATABASE.md`.

## 1. Style
Modular Monolith with pragmatic Clean Architecture boundaries. One deployable NestJS backend. No microservices, queues or Redis.

## 2. Stack and versions
Checked against the npm registry on the planning date; exact versions are locked in Phase 1.

| Area | Choice |
|---|---|
| Runtime | Node 24 (`engines: >=24.15`, required by the Nest 12 CLI), pnpm 12 |
| Language | TypeScript ~6.0 (7.x is out, but typescript-eslint requires <6.1) |
| Backend | NestJS 12 (ESM), Zod 4 through pipes |
| Persistence | PostgreSQL 18 (Docker Compose), Prisma 7.10.1 for CLI, client and `adapter-pg` (npm `latest` of the CLI is 8.0.1 and does not match the client) |
| Frontend | React 19, Vite 8, React Router 8, Tailwind 4, shadcn/ui, TanStack Query 5, Axios, React Hook Form |
| Tests | Vitest 5, Supertest, React Testing Library, Playwright |

Vitest compiles the API with `unplugin-swc` for Nest decorator metadata. Partial indexes use the Prisma `partialIndexes` preview; CHECK constraints are raw SQL in the migration.

## 3. Repository layout
```
apps/api/            NestJS
apps/web/            React SPA
packages/contracts/  Zod request schemas, response types and error codes (ESM build)
docker-compose.yml   PostgreSQL
pnpm-workspace.yaml
```
`packages/contracts` is the single source of request/response shapes. It is imported by backend presentation and by frontend layers. Backend domain/application may import its types only (`import type`).

## 4. Backend modules
```
apps/api/src/
  platform/   config, database (Prisma, unit of work), crypto adapters, http (error filter, origin/CSRF guard, rate limit, decorators), logging
  common/     ports (clock, unit of work, hashing, cipher, access token, security log), errors, pure security helpers (tokens, TOTP, password policy)
  modules/
    users/       user record, password hash, credential version, second-factor failure budget
    sessions/    sessions, refresh tokens, revocation, access guard, session list endpoints
    two-factor/  TOTP setup/confirm/disable, factor verification, backup codes
    auth/        register, login, 2FA challenge, refresh, logout, logout-others, reauthenticate
    account/     GET /users/me, password change/forgot/reset, dev reset delivery
```
Allowed dependencies: `users` is the only leaf; `sessions → users` (for the user row lock); `two-factor → users, sessions`; `auth` and `account` may use all three. `auth` and `account` never import each other. Modules import each other only through `index.ts`.

This replaces the earlier seven-module sketch: BackupCodes is merged into `two-factor` (they share one lifecycle) and SecurityModule is dropped (rate limiting is platform code, re-auth state belongs to sessions), which removes dependency cycles.

## 5. Layer responsibilities
- Presentation: controllers, pipes, guards, HTTP mapping.
- Application: use cases, orchestration, transaction boundaries, ports. Plain classes wired with `useFactory`; abstract classes serve as injection tokens.
- Domain: invariants and types; no NestJS/Prisma/HTTP.
- Infrastructure: Prisma repositories, JWT/crypto adapters.

No empty folders for symmetry.

### Transactions
Application code uses a `UnitOfWork.run(fn)` port; the Prisma adapter carries the transaction in `AsyncLocalStorage`, nested calls join it, and no Prisma type reaches application code. A `Clock` port supplies time everywhere. Argon2 runs outside transactions. Outcomes that must persist (reuse revocation, failed-attempt counters) are returned as values and mapped to errors **after commit**.

## 6. Frontend FSD
No `widgets/`. Import direction, strictly downward:

`app → pages → features → entities → services → shared`

```
app/       providers, router, guards, auth bootstrap, styles
pages/     login, register, forgot-password, reset-password, security, sessions
features/  auth-login, auth-verify-2fa, auth-register, auth-logout, password-forgot,
           password-reset, password-change, 2fa-setup, 2fa-disable,
           backup-codes-regenerate, reauthenticate, session-revoke, sessions-revoke-others
entities/  session, backup-code
services/  auth, password, user, two-factor, session
shared/    api, ui, lib, constants.ts
```
- Each service is one object. Components change data with `await authService.login(data)`; the method owns the side effects (auth lock, token, broadcast, cache). Pending and error state come from `useAction` (`shared/lib`).
- Reads are query hooks on the same object (`userService.useMe`, `sessionService.useList`).
- Services import only `shared`, `contracts` and TanStack Query, no UI; the shared `queryClient` is in `shared/api`, query keys in `shared/constants.ts`.
- Features do not import each other; pages compose `reauthenticate` with sensitive actions.
- Segments that own constants have `constants.ts`; global ones live in `shared/constants.ts`.
- Boundaries are lint-enforced with `no-restricted-imports`; verified with a deliberately bad import.

### Routes
Guest: `/login` (includes the 2FA step), `/register`, `/forgot-password`. Public: `/reset-password`. Protected: `/settings/security`, `/settings/sessions`; `/` redirects to security.

## 7. Authentication state (frontend)
- `shared/api` owns the Axios instance, the in-memory access token, the auth status (`unknown|authenticated|anonymous|error`) and single-flight refresh under a cross-tab Web Lock. `app/` injects the refresh function (`configureAuth`), so `shared` never imports `services`.
- Only `401 UNAUTHENTICATED` triggers one refresh-and-retry; the refresh request itself is excluded.
- Login, 2FA verify, password change and logout run under the same lock. Web Locks are not reentrant: a `401 UNAUTHENTICATED` received while already holding the lock calls the inner non-locking refresh, then retries once (never the locking one, which would deadlock).
- On reload: one bootstrap refresh, then `GET /users/me`. Network/5xx errors show retry, not logout.
- Tabs broadcast login/logout events (never tokens); a changed user clears the Query cache.
- 2FA challenge token, TOTP secret and backup codes live only in component memory.

## 8. Key flows
- Login: verify password → lock user, recheck credential version → create session and tokens, or a login challenge.
- 2FA verify: challenge + factor consume + session creation in one transaction.
- Refresh: lock session → check state → consume token → create successor.
- Logout: revoke the session identified by the refresh cookie, clear cookie.
- Password reset: consume token → update hash → revoke all sessions.
- Password change: update hash → revoke other sessions → rotate current tokens.
- 2FA setup: password re-auth → pending secret → confirm TOTP → enable and issue backup codes.

Exact locking and ordering: `DATABASE.md` §4.
