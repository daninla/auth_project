# CLAUDE.md — Project-wide instructions

## Mission
Build the Secure Authentication System according to `docs/SPEC.md`. Documentation is the source of truth. If code, docs, and assumptions conflict, stop and report the conflict.

## Workflow
1. Inspect the repository and existing conventions before editing.
2. Read the relevant docs and skills before implementation.
3. Keep `docs/PROGRESS.md` current after each work unit.
4. Use small, reviewable changes and meaningful Conventional Commits.
5. Run relevant tests, type checks, lint, and builds; report actual outcomes only.
6. Update docs when API, schema, behavior, or architecture changes.
7. Do not start implementation until the planning approval gate in `prompts/START_PROMPT.md` is explicitly passed.

## Architecture
- Backend: NestJS modular monolith, pragmatic Clean Architecture.
- Keep business logic out of controllers.
- Domain/application layers must not depend on NestJS, Prisma, HTTP, or concrete infrastructure.
- Use ports/interfaces and infrastructure adapters where they add value; avoid needless abstraction.
- Frontend: FSD without `widgets/`, plus top-level `services/`.
- Frontend services use object APIs (`userService.create(...)`). Services own Axios requests and return typed data.
- Components change data by calling service methods directly (`await passwordService.change(data)`); the method owns the side effects (auth lock, token, cache). Reads use query hooks on the service object (`userService.useMe()`).
- React components call services or query hooks, never construct HTTP requests.
- Keep FSD import direction valid; use public APIs and avoid cross-layer cycles.
- Put segment-specific constants in `constants.ts`; shared global constants in `shared/constants.ts`.

## Security invariants
- Passwords: Argon2id hashes; never reversible encryption.
- Refresh tokens, reset tokens, login challenges, and backup codes: cryptographically random, high entropy, store only hashes.
- TOTP secrets: encrypted at rest with authenticated encryption; key comes from environment/secret manager, never DB.
- Never log passwords, tokens, TOTP secrets, backup codes, reset URLs, or raw Authorization/Cookie headers.
- Access token: short-lived JWT. Refresh token: opaque, rotated, bound to a session.
- Revoked sessions must be rejected by protected API requests as well as refresh.
- TOTP time-step consumption and backup-code consumption must be atomic.
- 2FA is not enabled until a valid setup TOTP is confirmed.
- 2FA login challenge is short-lived, one-time, and cannot access ordinary protected APIs.
- Re-authentication is required to disable 2FA or regenerate backup codes.
- Rate-limit sensitive endpoints and return generic responses where needed to prevent account enumeration.
- Use transactions/conditional updates for security-sensitive state transitions.

## Git and collaboration
- Use Conventional Commits with concise, meaningful messages.
- Never add `Co-authored-by` trailers or otherwise credit Claude/agents as co-authors.
- Do not push, create PRs, merge, deploy, or publish artifacts unless the user explicitly asks.
- Do not overwrite unrelated user changes. Inspect `git status` before work.
- Agents must not concurrently edit the same files. Orchestrator assigns disjoint ownership and integrates sequentially.

## Subagents
- Delegate bounded tasks to the agents in `.claude/agents/`.
- Parallelize only independent read-only research or isolated deliverables.
- Sequence shared-file edits and integration.
- The orchestrator owns task decomposition, contracts, integration, conflict resolution, and final review.
- Reviewer must inspect the actual diff and test evidence; it must not blindly trust implementer summaries.

## Quality
- Prefer clear, maintainable code over cleverness.
- No placeholder security implementations, fake tests, or silent TODOs for required features.
- No hard-coded secrets.
- Keep configuration validated at startup.
- Document assumptions and trade-offs.
