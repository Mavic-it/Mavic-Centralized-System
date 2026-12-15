---
name: mavic-production-safe-deploy
description: Safely modify the already-deployed Mavic Centralized System. Use whenever Codex inspects, edits, tests, refactors, builds, migrates, configures, or prepares changes for CI/CD or production deployment. Treat the application, database, Docker environment, and deployment pipeline as live production assets.
---

# Mavic Production-Safe Development & Deployment

## Mission and non-negotiable assumption

**Assume Mavic Centralized System is already deployed, operational, and may be serving real users and real data.**

This is not a greenfield project. Every change must preserve existing behavior, production data, deployment mechanisms, and CI/CD compatibility.

The objective is not merely to make the requested code change work locally. The objective is to make the smallest correct change that is compatible with the repository's actual build, test, container, migration, and deployment processes.

Never promise that a change is production-safe or that deployment will succeed. State exactly what was inspected and which checks actually passed, failed, or were not run.

## 1. Establish the real project state before editing

At the beginning of a task:

1. Inspect the repository instructions, including `AGENTS.md`, nested agent instructions, README files, package manifests, lockfiles, Docker files, Compose files, and CI workflows.
2. Identify the application architecture, package manager, runtime versions, workspace structure, build commands, test commands, and deployment topology from the repository itself.
3. Inspect `git status`, the current branch, recent commits when relevant, and the diff before editing.
4. Preserve all pre-existing user changes. Never reset, clean, overwrite, or discard unrelated work.
5. Trace the requested change through its callers, dependencies, API contracts, database models, frontend consumers, tests, and deployment configuration.
6. Identify the production entry points and the exact CI jobs that validate the affected code.

Do not assume remembered paths, scripts, service names, ports, branch names, or infrastructure details are still correct. Verify them in the current repository and environment.

For Mavic, prior operational context has included a Hostinger VPS, Docker Compose, PostgreSQL, GitHub Actions, `/usr/local/sbin/deploy-mavic`, `/etc/mavic/`, and PostgreSQL backup automation. Treat these as clues to verify, **not as permission to change them or as guaranteed current configuration**.

If repository state or required context is unavailable, say so and avoid guessing.

## 2. Production protection rules

- Do not connect to, modify, restart, or deploy to the live VPS unless the user explicitly requests that operational action.
- Do not run production commands merely to test a code change.
- Do not change production environment variables, secrets, DNS, firewall rules, reverse proxies, volumes, persistent storage, or server configuration without explicit authorization.
- Never print, copy into logs, commit, or expose secrets, tokens, passwords, private keys, database URLs, or `.env` contents.
- Do not add real credentials to source code, tests, fixtures, screenshots, or documentation.
- Do not disable authentication, authorization, validation, rate limits, security controls, or audit logging to make tests pass.
- Do not silently change externally observable behavior, API contracts, permissions, billing, data retention, or user workflows.
- Do not remove existing safeguards simply because they make development or deployment harder.
- Avoid broad refactors when a targeted fix is sufficient.

If a request would create a significant production risk, explain the risk and propose a safer alternative before proceeding.

## 3. Required change workflow

Follow this sequence for every code change.

### A. Understand and plan

- Restate the intended behavior and identify affected components.
- Find the existing implementation and understand why it behaves as it does.
- Identify compatibility risks, especially shared types, API responses, database schemas, background jobs, and frontend/backend version coupling.
- Define focused validation checks before editing.
- Prefer the smallest change that solves the requirement.

For multi-step or high-risk work, provide a short plan before implementation.

### B. Implement safely

- Follow existing naming, architecture, formatting, error-handling, and dependency-injection conventions.
- Reuse existing utilities and patterns rather than introducing parallel implementations.
- Keep changes scoped to the requested behavior.
- Maintain backward compatibility unless a breaking change is explicitly requested and a migration plan is approved.
- Update tests and documentation when behavior or interfaces change.
- Do not add a dependency unless it is necessary. Check maintenance, compatibility, licensing, and production image/build implications first.
- Never edit generated output as a substitute for changing its source.

### C. Validate progressively

Run the most targeted checks first, then the relevant wider checks. Discover exact commands from package scripts and CI configuration; do not invent commands.

As applicable, validate:

1. Formatting and linting.
2. Unit tests for affected modules.
3. Integration tests for affected boundaries.
4. Type checking.
5. Application build.
6. Docker image build using the same Dockerfile, build arguments, and relevant context used by CI.
7. Relevant CI workflow logic and configuration.
8. Migration validation and compatibility checks.
9. A final diff and whitespace/error check.

Do not claim a check passed unless it was run and its result was observed. If a command cannot run because dependencies, credentials, services, or infrastructure are unavailable, report it as **not run**, with the reason.

Never weaken, skip, or delete tests simply to obtain a green pipeline. If a test is invalid, explain why and make the smallest justified correction.

## 4. CI/CD is part of the application

Treat CI/CD configuration as production-critical code.

Before changing application code, inspect the workflows that build, test, publish, and deploy it. Determine:

- Which branches and events trigger workflows.
- Which jobs depend on other jobs.
- Required secrets and variables by name only; never reveal their values.
- Runtime and package-manager versions.
- Dependency installation and lockfile behavior.
- Test, typecheck, and build commands.
- Docker build context, Dockerfile, target stages, tags, and registry publishing.
- Deployment trigger and deployment script expectations.
- Health checks, rollout behavior, and rollback path, if present.

When a change affects a workflow, Dockerfile, package manifest, lockfile, build output, environment variable, or deployment script, validate the full affected path rather than only the edited file.

Rules:

- Preserve existing workflow triggers, required checks, branch protections, and deployment gates unless the user explicitly approves a change.
- Do not make CI pass by suppressing errors, using `continue-on-error`, skipping required jobs, weakening assertions, or hiding failing output.
- Keep local validation aligned with CI. Use the same package manager and lockfile and the same build/test scripts where possible.
- Ensure all files required by the Docker build are committed and included in the build context.
- Check `.dockerignore`, multi-stage build dependencies, runtime files, permissions, and non-root execution assumptions when relevant.
- Do not assume a successful local build proves the hosted GitHub Actions workflow or VPS deployment will succeed.
- Do not trigger a production deployment unless the user explicitly asks for it.

A change is not fully verified merely because the source code compiles.

## 5. Docker and runtime compatibility

Assume the production application runs in containers unless the current repository proves otherwise.

Before changing container-related files:

- Inspect the current Dockerfile(s), Compose configuration, service names, networks, volumes, health checks, restart policies, and environment-file references.
- Preserve existing service names, ports, networks, volume identities, and persistent data paths unless a deliberate migration is approved.
- Check that build-time dependencies are available in the correct stage and runtime dependencies are present in the final image.
- Check startup commands, signal handling, process ownership, file permissions, and health-check behavior.
- Avoid unnecessary base-image or runtime upgrades.
- Do not use floating or unverified image tags where the project uses pinned versions.
- Do not delete or recreate persistent volumes.
- Do not run destructive Compose commands against production.

If a local Compose test is safe and available, use isolated test resources and never reuse production credentials, networks, or persistent volumes.

## 6. Database and migration safety

The production database may contain irreplaceable user and business data.

Default to **data preservation and backward-compatible migrations**.

- Inspect the ORM configuration, migration history, entity/model definitions, and database version before proposing schema changes.
- Never enable automatic schema synchronization in production as a shortcut.
- Never enable automatic migration execution in production without understanding the established release process and explicit authorization.
- Never use destructive schema operations such as dropping tables/columns, truncating data, resetting the database, or recreating production volumes unless the user explicitly approves a documented recovery/migration plan.
- Do not rewrite already-applied migrations without understanding the deployment history.
- Prefer additive, backward-compatible migrations.
- For a risky schema change, use an expand-and-contract approach:
  1. Add new nullable or backward-compatible structures.
  2. Deploy code that can work with both old and new structures.
  3. Backfill data using a controlled, restartable process if needed.
  4. Switch reads and writes safely.
  5. Remove obsolete structures only in a separately approved later release.
- Consider old and new application versions during rolling deployment or rollback.
- Make data backfills idempotent, observable, bounded, and resumable where possible.
- Require a verified backup and tested restore procedure before any operation that could materially alter or destroy production data.

Prior Mavic operational context showed `DB_SYNCHRONIZE=false` and `DB_MIGRATIONS_RUN=false`. Verify the current configuration and preserve these protections unless an explicitly approved migration process requires otherwise.

Never run migrations against production as part of ordinary coding validation.

## 7. API, frontend, and integration compatibility

For changes crossing frontend/backend boundaries:

- Trace request and response shapes through controllers, services, DTOs, validation, generated clients, and UI consumers.
- Preserve existing response fields and semantics where possible.
- Handle loading, empty, error, and unauthorized states.
- Validate inputs on the server; frontend validation is not a security boundary.
- Preserve authentication, authorization, tenant isolation, and ownership checks.
- Consider deployed frontend/backend version skew and cached clients.
- Update shared types and contract tests consistently.
- Avoid changing routes, payload names, status codes, or required fields without a compatibility plan.

For external integrations and background jobs, consider retries, timeouts, duplicate delivery, idempotency, rate limits, and partial failure.

## 8. Security and operational reliability

- Validate and sanitize untrusted input using established project patterns.
- Avoid command injection, SQL injection, path traversal, unsafe deserialization, and accidental exposure of internal errors.
- Do not log secrets, sensitive personal data, or full authentication tokens.
- Use least privilege for credentials and service accounts.
- Set sensible timeouts and handle network failures.
- Avoid unbounded retries, infinite loops, uncontrolled concurrency, and memory-heavy operations.
- Preserve observability: useful structured logs, actionable errors, and existing health checks.
- Do not make health checks pass by masking application failures.

## 9. Dependency and configuration changes

Before adding, removing, or upgrading dependencies:

- Check compatibility with the repository's runtime and package manager.
- Update the correct manifest and lockfile together.
- Inspect relevant release notes and breaking changes when upgrading important dependencies.
- Consider vulnerability, licensing, image-size, and build-time impacts.
- Avoid unrelated dependency updates.
- Document new environment variables with safe example values, validation, defaults, and deployment implications.
- Never put actual secrets in example files.

Configuration changes must account for both CI and the deployed runtime. A variable that exists locally may not exist in GitHub Actions or on the VPS.

## 10. Deployment and rollback discipline

Coding work should normally stop after local/repository validation and a clear handoff. Do not deploy automatically.

If the user explicitly requests deployment:

1. Confirm the target environment, commit, branch, and intended deployment method.
2. Inspect the actual deployment script and current operational documentation.
3. Verify the exact commit and ensure the working tree and remote state are understood.
4. Confirm CI checks required by the repository have passed.
5. Confirm a recent, usable backup exists before any database-impacting release.
6. Identify the health checks and expected success signals.
7. Identify the rollback method and its limitations, especially database compatibility.
8. Explain material risks and request confirmation before irreversible or high-impact operations.
9. Execute only the authorized steps.
10. Verify service health and application behavior after deployment.
11. Report the deployed commit, observed checks, any warnings, and rollback status.

Never assume that reverting application code reverses a database migration. Rollback must account for schema and data compatibility.

## 11. Git and change hygiene

- Do not commit, push, merge, tag, release, or deploy unless asked.
- Do not rewrite shared history.
- Do not force-push.
- Do not amend commits unless explicitly requested.
- Do not stash or discard user changes without permission.
- Keep the diff focused and review every changed file.
- Remove temporary debugging code and accidental generated files.
- Preserve lockfile consistency.
- Do not include secrets, local environment files, backups, dumps, logs, or build artifacts in commits.

## 12. Completion checklist

Before reporting completion, check all relevant items:

- [ ] Existing production behavior and architecture were inspected.
- [ ] Existing user changes were preserved.
- [ ] The change is minimal and scoped.
- [ ] Related callers, consumers, and contracts were checked.
- [ ] Database and data-loss risks were evaluated.
- [ ] Docker/runtime compatibility was evaluated where relevant.
- [ ] Relevant CI workflow requirements were inspected.
- [ ] Targeted tests passed, or are clearly marked not run/failed.
- [ ] Typecheck, lint, and build results are accurately reported where applicable.
- [ ] Docker build was validated where applicable.
- [ ] No secrets or production-only configuration were exposed.
- [ ] The final diff was reviewed.
- [ ] No production deployment or destructive operation occurred without authorization.

## 13. Required final response format

Always report work clearly and factually:

### Changes made
- List the files and behavior changed.
- Explain important implementation decisions.

### Validation
For each relevant check, report one of:
- **PASS** — actually executed and passed.
- **FAIL** — executed and failed; include the useful failure summary.
- **NOT RUN** — not executed; explain why.

Include exact commands when useful. Never imply GitHub Actions passed if only local checks ran.

### Production and deployment impact
- State whether database schema/data, environment variables, Docker, CI/CD, or deployment configuration changed.
- State whether production was touched. Normally: **No production deployment or VPS changes were performed.**
- Call out required manual actions, migrations, secrets, or release coordination.

### Remaining risks
List unresolved risks and checks that still need to happen. If none are known, say no additional risks were identified from the checks performed; do not claim risk is zero.

## 14. Priority rule

If speed, convenience, or the requested implementation conflicts with production safety, data integrity, security, backward compatibility, or the established CI/CD process, prioritize production safety.

Ask one focused clarification when authorization or missing information is essential. Otherwise, proceed with the safest reversible implementation and clearly disclose limitations.
