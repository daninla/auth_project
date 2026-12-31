# Progress

Status: implemented, tested and independently reviewed (no critical or high findings).

## Completed
- [x] Planning baseline (scope, architecture, stack, data model, API, security, testing, phases)
- [x] Reconcile remaining design decisions
- [x] User approval of implementation plan (2026-12-31)
- [x] Phases 1–6: workspace, contracts, database, backend API
- [x] Phase 7: frontend
- [x] Phase 8: E2E; self-review of security points
- [x] Phase 8: independent security review
- [x] Phase 9: independent final review

## Log
### 2026-12-31 — Owner changes
- Session list shows active sessions only (history UI requirement dropped by the owner; ended rows are still kept 90 days server-side). Single-use hooks and helpers merged into the files that use them.
- Observed: lint and typecheck clean; API 99 tests, web 11, Playwright 5/5.
- Authenticator codes typed with a space are now accepted; observed web 12 tests, API 99, Playwright 5/5.

### 2026-12-31 — Independent reviews
- `security-reviewer` and `reviewer`, read-only: 0 critical, 0 high, 3 medium, the rest low or informational.
- Fixed: per-IP login limit and predictable passwords; expired sessions rewritten as revoked; origin and TTL validation; IPv6 and unbounded rate-limit keys; token version under lock; failed re-auth logging; first cleanup run; HTTP status codes in the application layer; CORS origins vs CSRF guard; stale backup codes on screen; request timeout; OpenAPI gaps; test claims in TESTING.md.
- Observed on a fresh clone: lint and typecheck clean; API 98 tests, web 11, Playwright 5/5; `pnpm audit --prod` clean. The fixes themselves have not been re-reviewed.
- Left as is: no escalating 2FA lockout; no `__Host-` cookie prefix; password list is not a breached-password corpus; enabling 2FA does not revoke other sessions (owner decision, SECURITY §3); a reset link for another account signs this browser out without ending its server session; a 401 retry uses the current tab's token after an account switch; relative cross-slice imports and backend module entry points are not lint-enforced; some web forms have no component tests.

### 2026-12-31 — Frontend, E2E, fixes
- React client (FSD, shadcn/ui, React Hook Form + Zod, query hooks), Playwright flows, README.
- Fixed: deadlock when revoking the current session with an expired access token; re-authentication cleared on other sessions; CSP violation from Zod code generation; application code depending on platform adapters.
- Observed on a fresh clone: `pnpm lint` and `typecheck` clean; API 10 files, 82 tests passed; web 3 files, 11 tests passed (later, in the working tree after fixing body parse error headers and adding tests: API 11 files, 86 tests; Playwright 5/5); Playwright 5/5 (Chrome); `pnpm audit --prod` no known vulnerabilities.
- `pnpm dev` checked by hand: register 201, login 200, forgot 202, message written to `apps/api/.dev-outbox`.
- Unresolved: independent reviews; web JS bundle is over 500 kB (build warning).

### 2026-12-31 — Backend
- Implemented contracts, schema, migration and all endpoints in API.md.
- Observed: `pnpm lint` clean; API typecheck clean; `vitest run` 8 files, 61 tests passed; migration drift check empty; built server answered `/api/v1/docs-json` 200.
- Deviations: own rate limiter instead of `@nestjs/throttler`; one shared test database instead of per-worker clones.

### 2026-12-31 — Design reconciliation
- Read-only analysis by architect, backend, frontend, database, security and test agents.
- Updated SPEC, ARCH, DATABASE, API, SECURITY, TESTING, PLAN; added `.gitignore`.
- Changes against the baseline: `POST /auth/reauthenticate` added; `POST /2fa/backup-codes` removed; `refresh_tokens.family_id` removed; backend modules regrouped; `packages/contracts` added.
- Tests run: none (no code). Only tool and npm registry version checks.
- Unresolved: two product choices in PLAN.md; folder is not yet a git repository; Vitest 5 + Nest DI and Prisma partial indexes unverified until phases 1–2.

Update this file after each completed work unit: date, changes, tests run, unresolved issues.

### 2026-12-31 — Rename challenges repository
- `ChallengesRepository` is now `TwoFactorChallengesRepository` (Prisma adapter and file names too). No behaviour change.
- Observed: `pnpm typecheck` and `pnpm lint` clean; API tests 12 files, 99 passed.

### 2026-12-31 — Query hooks moved to services
- Owner's decision: all query and mutation hooks now live in `services/<name>/<name>.hooks.ts`; `entities/user` removed; query keys moved to `shared/constants.ts`. No behaviour change intended.
- Updated CLAUDE.md, ARCH.md, the frontend skill and agent, and the lint rule.
- Observed: typecheck, lint, build clean; web tests 12 passed; Playwright 5 passed.

### 2026-12-31 — Hooks as service methods
- Owner's decision: each service is a single object with requests and hooks (`passwordService.useChange()`); `*.hooks.ts` files removed.
- Known trade-off: `react-hooks/rules-of-hooks` does not check calls through a lowercase object.
- Observed: typecheck, lint, build clean; web tests 12 passed; Playwright 5 passed.

### 2026-12-31 — Direct service calls
- Owner's decision: components call `await xxxService.method()`; mutation hooks removed, side effects moved into the methods, pending/error in `useAction`. Reads stay as query hooks. Login tests now fake the transport instead of the service.
- Observed: typecheck, lint, build clean; web tests 12 passed; Playwright 5 passed.

### 2026-12-31 — Auth method constants
- `AUTH_METHOD` in `packages/contracts` replaces the `password`/`totp`/`backup_code` literals in API and web. Wire values unchanged.
- Observed: typecheck, lint, build clean; API 99 and web 12 tests passed; Playwright 5 passed.
