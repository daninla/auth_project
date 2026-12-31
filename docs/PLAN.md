# Implementation Plan

**Approval gate:** no application code until the user explicitly approves this plan. Base gate = `pnpm lint && pnpm typecheck && pnpm build`.

| Phase | Content | Owner(s) | Gate |
|---|---|---|---|
| 0 | Inspection, decisions, design package | orchestrator | user approval |
| 1 | `git init`, workspace, TS/lint/format, compose PostgreSQL, config validation, app skeletons, `packages/contracts` frozen from API.md, smoke tests (Nest DI in Vitest, ESM + Prisma) | orchestrator | base, `pnpm test` |
| 2 | Prisma schema, migrations, CHECKs/partial indexes, unit of work, crypto/token adapters, test DB harness | database, backend | base, `prisma validate`, clean migrate, no drift, `test:unit`, `test:int` |
| 3 | Register, login, access/refresh, sessions guard, rotation, reuse, logout | backend, test | base, unit + int incl. concurrency |
| 4 | Forgot/reset, change password, dev outbox | backend, test | same |
| 5 | 2FA setup/confirm/disable, re-auth, login challenge, backup codes | backend, test | same |
| 6 | Session history, revoke one/others, ownership, cleanup job | backend, test | same |
| 7 | FSD app, services, hooks, pages, forms | frontend, test | base, `test:web` |
| 8 | E2E, security review, OpenAPI check, `pnpm audit --prod`, fix critical/high | test, security-reviewer | all suites incl. `test:e2e` |
| 9 | Independent diff review, README with run instructions and limitations | reviewer, orchestrator | clean install + all gates |

## Parallelism and ownership
- Contracts (Phase 1) and schema (Phase 2) are frozen before feature work; changes go through the orchestrator.
- Phase 7 may run alongside phases 3–6 once contracts are frozen.
- `apps/api` backend agents, `apps/web` frontend agent; `packages/contracts`, root config and `docs/` orchestrator only. No two agents edit one file; integrate one at a time and run tests after each.

## Commit policy
Conventional Commits after each work unit. No `Co-authored-by`. No push, PR, merge or deploy without explicit permission.

## Open product choices (defaults apply if approved unchanged)
1. Refresh reuse is strict, with no grace window (a lost response forces re-login).
2. Enabling 2FA does not revoke other sessions.

## Known notes
- `CLAUDE.md` refers to `prompts/START_PROMPT.md`, which is not in the repository; the start prompt given in chat defines the gate.
- `.claude/` is gitignored at the user's request, so agents and skills are not shared through the repository.
