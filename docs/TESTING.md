# Testing Strategy

## 1. Levels
- Unit (Vitest): token, crypto and TOTP helpers (RFC 6238 vectors), configuration. Password policy and domain rules are covered through integration tests only.
- Integration (Vitest + Supertest, real PostgreSQL): every endpoint, ownership, expiry, rate limits.
- Frontend (Vitest + RTL): sign-in with 2FA, sessions page states, single-flight refresh and lock deadlocks. Register, password and 2FA management forms are covered by E2E or not at all (disable, regenerate).
- E2E (Playwright): critical flows, cross-tab refresh with two pages in one context.

## 2. Infrastructure
- Compose PostgreSQL with separate dev, test and e2e databases. Global setup recreates and migrates the test database; integration files run serially and use unique accounts; setup refuses a database whose name lacks `_test`.
- Fresh app per test file (resets the in-memory throttler).
- `Clock` port with `TestClock.advance()`; no global fake timers around the database. Rate limits use the same clock; most suites raise them with `RATE_LIMIT_MULTIPLIER`.
- TOTP codes come from an independent library; the helper never reuses a consumed step.
- Reset tokens are read from a per-run dev outbox; the TOTP secret is read from the setup screen. No test backdoors in production code.
- Nest decorator metadata under Vitest comes from `unplugin-swc`.

## 3. Concurrency
Requests are sent in parallel against a listening server. In `test/integration/races.test.ts` contention is forced by holding a row lock from a second connection until every request is waiting on it.

- Forced: password change vs refresh of the same session; one challenge, one backup code and one reset token submitted concurrently; two backup code regenerations; parallel wrong codes never exceed the challenge attempts or the per-user budget.
- Unforced (`Promise.all`): password reset vs sign-in and refresh, and the cases in the other integration suites.

## 4. Acceptance traceability (SPEC §6)
| # | Criterion | Level | Test |
|---|---|---|---|
| 1 | duplicate email | I | case/space variants → 409; parallel register → one row |
| 2 | invalid credentials | I | identical 401, no session, no cookie |
| 3 | 2FA gate | I,E | only a challenge; unusable as bearer; expired/reused/6th attempt fail |
| 4 | rotation and reuse | I | replay kills that session only |
| 5 | revoked session | I,E | `/users/me` and refresh → 401 |
| 6 | backup code once | I | sequential and parallel |
| 7 | TOTP replay | I | same step on another challenge/re-auth fails |
| 8 | reset expiry/one-time | I | boundary, reuse, parallel |
| 9 | reset revokes all | I,E | all sessions die, 2FA remains (challenge death is tested for password change) |
| 10 | change password | I,E | current required; others revoked; old access token dead |
| 11 | re-auth | I,E | missing, expired, wrong method, other session, second use |
| 12 | ownership | I | foreign session → 404, untouched |
| 13 | limits, generic recovery | I | 429 on the sensitive endpoints (not the per-session delete or default limit); identical forgot responses |
| 14 | session list | I,W,E | only active sessions listed; revoke one (revoke others is tested at API level) |

Also: CSRF (bad/missing Origin, missing header), cookie flags in production mode, no plaintext secrets in DB, tampered ciphertext or unknown key id fails, captured logs contain no secrets, production config rejects the dev outbox. Argon2 timing equalisation is a review item, not a test.

## 5. Quality gates
Root scripts: `pnpm lint`, `test` (all Vitest suites), `typecheck`, `build`, `test:unit`, `test:int`, `test:web`, `test:e2e`. Per-phase gates: `PLAN.md`. Report exact commands and observed results; mark not-run as not-run. Coverage is a signal, not proof.
