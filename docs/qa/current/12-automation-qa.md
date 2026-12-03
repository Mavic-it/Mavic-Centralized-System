# Automation QA

**Date:** 2026-12-03  
**Revision:** `35dc35b` on `feature/new-update-branchs`  
**Environment:** Windows; Bun 1.4.2; Node.js 24.19.0  
**Worktree:** Already contained 36 modified/untracked entries before this audit. After approval, this task added one test file; all pre-existing changes were preserved. Results apply to the existing worktree, not a clean checkout.

## Summary

The correctly scoped API unit, web, and client-booking suites all passed. Following approval, a focused client-booking regression test was added for the phone validation accessibility relationship. API coverage was generated: **49.09% lines, 47.59% statements, 49.43% functions, and 42.23% branches**. These figures describe files included by the API Vitest coverage configuration; they are not whole-repository coverage.

Database-backed API tests and E2E were not run because an isolated test database was not verified. No browser E2E configuration was found. Consequently, company/branch isolation and full booking workflows remain unverified, and these results alone are not a release-readiness sign-off.

No product-test failure occurred in the correctly scoped runs. Two exploratory commands run from the repository root instead of their app directories failed due to test discovery/module-resolution differences; they are recorded below as command-scope errors, not product defects.

## Scope and evidence

Reviewed package scripts and test configuration, the CI workflow, existing test inventory, and available QA reports: [01 test plan](./01-qa-test-plan.md), [02 code quality](./02-code-quality.md), [03 DevOps/environment](./03-devops-environment.md), [04 database QA](./04-database-qa.md), [05 backend QA](./05-backend-qa.md), [06 security QA](./06-security-qa.md), [07 access control QA](./07-access-control-qa.md), [08 functional QA](./08-functional-qa.md), and [11 frontend QA](./11-frontend-qa.md). Reports 09 and 10 were not present in the reviewed directory.

Historical counts in those reports are not current-run results. For example, earlier reports record API and web suite counts, 110 selected access-control tests, and 300 selected functional tests. Those selected suites do not replace isolated database-backed tenancy tests or end-to-end workflows.

## Executed suites

| Area | Command and working directory | Result |
|---|---|---|
| API unit/mocked tests | From repository root: `bun run --filter api test`. DB-test flags were set to `false`: `ADMIN_BRANCH_DB_TEST`, `ANALYTICS_DB_TEST`, `RESERVATION_DB_TEST`, `WORK_DB_TEST`, `PUBLIC_BOOKING_DB_TEST`, `MANUAL_PAYMENT_DB_TEST`, `DTR_SCHEDULE_DB_TEST`, `DTR_DB_TEST`, `DTR_COMMIT_DB_TEST`, `COMPANY_DB_TEST`, and `INQUIRY_DB_TEST`. | **PASS** — 105 files passed, 16 skipped; 698 tests passed, 123 skipped; exit code 0. |
| Web unit/component tests | From `application/web`: `bunx vitest run --maxWorkers=2` | **PASS** — 94 files and 373 tests passed; exit code 0. |
| Client-booking tests | From `application/client-booking`: `node --test` | **PASS** — 12 tests passed, including the new phone-accessibility regression; exit code 0. |
| API coverage | From repository root: `bun run --filter api test:cov -- --maxWorkers=2`; the same 11 DB-test flags listed above plus `RUN_DATABASE_MIGRATION_TESTS` were set to `false`. | **PASS** — 105 files passed, 16 skipped; 698 tests passed, 123 skipped. Coverage results below. |
| API database integration/E2E | Not run. | **BLOCKED** — no isolated PostgreSQL target was verified. The API E2E app bootstrap may use the configured database, so running it against this environment would not be safe. |
| Browser E2E | No Playwright/Cypress configuration or checked-in browser E2E suite was found. | **NOT AVAILABLE** in the current test setup. |

The API coverage run took 162.85 seconds. It emitted test-log warnings/errors from exercised failure paths; the suite still exited successfully.

### Post-approval validation

- Added `application/client-booking/src/components/booking/form-accessibility.test.mjs`. Its TypeScript AST assertion verifies the telephone input conditionally sets `aria-invalid` and `aria-describedby`, that the referenced ID matches the rendered phone error element, and that both are controlled by the phone validation state.
- Focused test: `node --test src/components/booking/form-accessibility.test.mjs` from `application/client-booking` — **PASS**, 1 test.
- Full client-booking suite: `node --test` from `application/client-booking` — **PASS**, 12 tests.
- Lint: `bun run lint -- src/components/booking/form-accessibility.test.mjs` from `application/client-booking` — **PASS**.
- Typecheck: `bun run typecheck` from `application/client-booking` — **PASS**.
- Full web suite: `bunx vitest run --maxWorkers=2` from `application/web` — **PASS**, 94 files and 373 tests.
- Browser smoke: refreshing the shared reservations calendar ended with its calendar region visible, no loading indicator, and no retry button. The browser tool did not expose the network request timings in this run, so this is not evidence of request-level concurrency.
- Public-booking browser check: the supplied local site initially reported no spaces, then showed “We couldn’t reach the booking service” during the attempted fixture-backed check. The form could not be reached, no reservation was submitted, and live form behavior remains unverified.

### API coverage

| Metric | Result |
|---|---:|
| Statements | 47.59% |
| Branches | 42.23% |
| Functions | 49.43% |
| Lines | 49.09% |

The API exposes a coverage script, but the reviewed CI workflow does not publish coverage or enforce a coverage threshold. Web and client-booking have no package-level coverage script in the reviewed manifests.

### Command-scope errors

The following exploratory invocations were run from the repository root rather than their app directories:

- Root `bunx vitest run --maxWorkers=2`: exit 1; 42 files failed, 161 passed, 16 skipped, and 4 tests failed.
- Root `node --test`: exit 1; 11 tests passed and 9 failed, reporting unresolved API `.js` imports.

These are not valid app-scoped suite results. The app-scoped commands above passed. The difference exposes a test-entrypoint discoverability issue: web and client-booking do not provide package-level `test` scripts, so invoking the runner at the root can discover unrelated tests.

## Test-pyramid assessment and gaps

| Layer | Current evidence | Gap / risk |
|---|---|---|
| Unit | API, web, and client-booking suites pass at their intended scope. API suite has 821 tests, with 123 skipped. | API coverage is under 50% for each reported metric. Counts alone do not demonstrate critical-path or authorization coverage. |
| Component | Web Vitest includes component-level tests; the full web suite passed. A source-AST regression now checks the phone error association. | The inventory does not provide a reliable component-vs-unit count. Reservation calendar concurrency and employee-directory retry still need focused regression assertions; live phone-form behavior remains unverified. |
| Integration | API contains database-gated suites. | 16 API test files were skipped because no isolated PostgreSQL database was verified. Tenant isolation, branch scope, persistence constraints, and migration behavior therefore lack current integration evidence. |
| End-to-end | Nine API E2E files exist. | They were not run due to database safety; no browser E2E suite/configuration was found for protected web pages or public booking. |
| CI | CI runs API unit tests/typecheck, web tests, client-booking tests, and build/typecheck steps. | CI does not run isolated DB-backed suites or browser E2E, and does not publish coverage. |

## Prioritized implementation plan

The initial audit made no test or dependency changes. After the user's approval, the phone-accessibility regression described above was added. No dependencies or test-runner configuration were changed. The remaining items below are proposals, not completed work.

1. **High — Establish safe tenant and migration integration coverage.**
   - Provide a disposable PostgreSQL database and synthetic, repeatable company/branch/user fixtures with explicit cleanup.
   - Run the existing DB-gated API tests and E2E only against that database; add CI setup/teardown and publish test results.
   - Add a focused migration test at `application/api/src/database/migrations/1796256000000-AccountCredentialQueue.spec.ts`. Assert migration effects and recovery behavior using the disposable database.
   - Cover positive and negative company/branch scope, role/module authorization, and cross-tenant access denial at API boundaries.

2. **High — Add browser coverage for the public booking workflow.**
   - Add `application/client-booking/e2e/booking-flow.spec.ts` for available-space search, validation, submission, and relevant failure/retry states.
   - Use synthetic records, stable accessible locators, and deterministic setup/teardown; do not rely on fixed sleeps.
   - Select and approve a browser runner/configuration before adding dependencies.

3. **Medium — Preserve regressions from the recent frontend findings.**
   - Add `application/web/app/reservations/workspace.test.tsx` for concurrent independent data loads, stale-request protection, error rendering, and retry recovery. Use deferred promises to test ordering, not timing sleeps.
   - Add a focused employee-directory workspace test adjacent to `application/web/app/components/people-workspace.tsx` for connection-error recovery and retry.
   - **Completed:** `application/client-booking/src/components/booking/form-accessibility.test.mjs` asserts the phone error association. This is a source-AST regression, not a live rendered-form test; the local site currently has no spaces available.

4. **Medium — Make test commands unambiguous.**
   - Add package-level `test` scripts for web and client-booking, then document or add a root workspace test entrypoint that invokes each package from its intended scope.
   - Keep CI commands aligned with those scripts so local and CI test discovery match.

5. **Follow-up — Improve coverage visibility.**
   - Publish API coverage from CI and set a reviewed, achievable threshold after establishing a baseline.
   - Evaluate coverage reporting for web and client-booking only after approving any required configuration or dependency changes.
   - Prioritize uncovered authorization, tenant/branch filtering, booking validation, and migration branches rather than pursuing a repository-wide percentage in isolation.

The missing separate header/title/body font preferences noted in the frontend review are a product-requirement question, not a test failure. Do not write tests for unapproved behavior; first define whether separate controls are required.

## Conclusion

**Scoped automated suites: PASS. API coverage: measured, below 50% across reported metrics. Database-backed integration/E2E: BLOCKED pending a verified isolated database. Browser E2E: absent.** One focused client-booking test was added after approval; no dependencies or runner configuration were changed.
