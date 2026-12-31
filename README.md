# Secure Authentication System

Registration, sign-in, rotating refresh tokens, TOTP two-factor authentication with backup codes,
password recovery and session management. NestJS + PostgreSQL (Prisma) API, React + Vite client.

Design documents: [`docs/`](docs/) (start with `ARCH.md`, `API.md`, `SECURITY.md`).

## Requirements
Node 24.15+, pnpm 12, Docker.

## Run locally
```bash
pnpm install
pnpm run setup                        # creates .env with random secrets
pnpm db:up                            # PostgreSQL on 127.0.0.1:5433
pnpm --filter @auth/api db:migrate
pnpm dev                              # web http://localhost:5173, API http://localhost:3100
```
- API documentation: http://localhost:3100/api/v1/docs (not served in production).
- Password reset messages are not emailed. In development each one is written to
  `apps/api/.dev-outbox/*.json`; open the `link` from the file.
- `pnpm dev` builds the API once; restart it after changing backend code.

## Checks
```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test        # unit, integration (needs the database) and frontend
pnpm test:e2e    # needs Google Chrome
```
Tests use their own databases (`auth_test`, `auth_e2e`) and never touch `auth_dev`.

## Layout
```
apps/api            NestJS modules: users, sessions, two-factor, auth, account
apps/web            React client (Feature-Sliced Design: app, pages, features, entities, services, shared)
packages/contracts  Zod request schemas and error codes shared by both
e2e                 Playwright flows
```

## Deployment notes
Deployment is not set up. To deploy:
- Serve the web build and `/api` from **one origin** behind a TLS reverse proxy.
- Set `NODE_ENV=production`, `TRUST_PROXY_HOPS`, real secrets and `PASSWORD_RESET_DELIVERY=none`.
- Send the same security headers for the web app as `apps/web/vite.config.ts` does, plus HSTS.

## Known limitations
- Rate limits are kept in memory: one API instance only, reset on restart.
- The common-password check is small and pattern-based, not a breached-password list.
- 2FA guessing is capped at a fixed 10 failures per 15 minutes, without escalating lockout or user notice.
- The refresh cookie has no `__Host-` prefix: do not host untrusted content on sibling subdomains.
- No email delivery, so password recovery does not work in production yet.
- Losing both the authenticator and all backup codes has no recovery path.
- No email verification; registration reveals whether an address is taken.
- Refresh reuse is strict: if a rotation response is lost, the user has to sign in again.
- Stored TOTP secrets are never re-encrypted: after changing `TOTP_ACTIVE_KEY_ID`, keep the old keys in
  `TOTP_ENCRYPTION_KEYS`.
