# MAVIC Code Quality Audit

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Worktree: `feature/new-update-branchs`
- Revision: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Scope: repository-wide static quality across `application/web`, `application/api`, and `application/client-booking`.
- Inputs:
  - Existing master plan: [01-qa-test-plan.md](01-qa-test-plan.md)
  - Repository architecture and coding rules under `.ai/rules/`
- Execution mode: static review and existing lint/type/build commands only.
- No application source code was modified during the initial audit; repair changes are recorded in section 9.
- Runtime: Bun `1.4.2`, Node `24.19.0`.

## Current Status After Repair Retest

The API strict TypeScript check, API build, and API unit suite passed in the repair retest in section 9. The web Vitest suite also passed on 2026-12-02 when run with two workers (91 files, 363 tests). The original 9 API lint warnings were resolved in the follow-up recorded in section 9. The API typecheck failure recorded in sections 2–8 is the initial pre-repair baseline, not the latest result. Use section 9 for current repair evidence.

## 2. Initial Static Check Results (Before Repair)

| Check | Result | Evidence |
| --- | --- | --- |
| `bun run lint` | PASS with API warnings | Web lint passed; API lint passed with 9 warnings; client booking lint passed |
| Web `bunx tsc --noEmit` | PASS | Exit 0 |
| Client booking `bun run typecheck` | PASS | Exit 0 |
| API `bunx tsc --noEmit -p tsconfig.json` | FAIL | 143 TypeScript diagnostics, concentrated in specs and integration tests |
| Web build | PASS | 58 routes generated; TypeScript and static generation passed |
| API build | PASS | `nest build` exit 0 |
| Client booking build | PASS | TypeScript and 10 routes generated |

The API build can pass while API spec `tsc --noEmit` fails because the strict check includes test and E2E source trees that are not necessarily part of the compiled production build.

## 3. Test Matrix

| ID | Area | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| CQ-01 | Web static analysis | Run package lint | No blocking lint errors | Exit 0 | PASS | `bun run lint` web phase |
| CQ-02 | Web typing | Run strict TypeScript check | No application spec/type errors | Exit 0 | PASS | `application/web` |
| CQ-03 | Web build | Run Next.js production build | Compile and generate routes | Passed | PASS | 58 routes |
| CQ-04 | API lint | Run Oxlint type-aware lint | No blocking lint errors | Exit 0 with 9 warnings | PASS WITH WARNINGS | API lint output |
| CQ-05 | API typing | Run API strict `tsc --noEmit` | Test and source trees type-check | 143 diagnostics | FAIL | Spec/e2e integration mismatches |
| CQ-06 | API build | Run Nest build | Production TypeScript build succeeds | Exit 0 | PASS | Nest build |
| CQ-07 | Booking static analysis | Run lint and typecheck | No blocking issues | Both passed | PASS | Booking package |
| CQ-08 | Booking build | Run Next production build | Compile and generate routes | Passed | PASS | 10 routes |
| CQ-09 | Architecture | Inspect module and boundary patterns | Small, separated, tenant-aware modules | Mixed; several concentrated services and duplicated proxies | STATIC FINDING | Repository inspection |
| CQ-10 | Duplicate/unused code | Inspect repeated implementations and exports | No unexplained duplicate or dead code | Duplication and oversized components remain | STATIC FINDING | Repository inspection |

## 4. Defects

### CQ-D-001 — API test and E2E suite does not pass strict TypeScript

- Severity: **High**
- Affected area: `application/api`
- Evidence:
  - 143 diagnostics from `bunx tsc --noEmit -p tsconfig.json`.
  - Mismatched mock/result types include:
    - [module-access.service.spec.ts](../../..//application/api/src/foundation/permissions/module-access.service.spec.ts:146)
    - [foundation.controllers.spec.ts](../../../application/api/src/foundation/foundation.controllers.spec.ts:39)
    - [employee-profile-picture.controller.spec.ts](../../../application/api/src/hr/employees/employee-profile-picture.controller.spec.ts:38)
    - [dtr.integration.spec.ts](../../../application/api/src/hr/attendance/dtr.integration.spec.ts:131)
    - [work.integration.spec.ts](../../../application/api/src/work/work.integration.spec.ts:674)
    - [notification-recipients.e2e-spec.ts](../../../application/api/test/notification-recipients.e2e-spec.ts:4)
  - Repeated failures indicate stale test contracts, mock typing, and missing exports rather than one isolated syntax issue.
- Impact: Static compilation is not a clean gate; tests can compile under Vitest while failing repository-wide type safety. API contract drift can remain undetected.
- Recommendation: Establish one shared test fixture/context type, update stale DTO/service contracts, export or restore missing modules, and add `tsc --noEmit` to the API CI gate.
- Reproduction: `cd application/api && bunx tsc --noEmit -p tsconfig.json`

### CQ-D-002 — Repeated Next.js API proxy implementations

- Severity: **Medium**
- Affected area: `application/web/app/api`
- Evidence:
  - Multiple catch-all routes independently construct `AUTH_API_URL` fallbacks and forward requests.
  - Examples:
    - [users proxy](../../../application/web/app/api/users/%5B...path%5D/route.ts:5)
    - [work proxy](../../../application/web/app/api/work/%5B...path%5D/route.ts:91)
    - [leave proxy](../../../application/web/app/api/leave/%5B...path%5D/route.ts:33)
    - [reservations proxy](../../../application/web/app/api/reservations/%5B...path%5D/route.ts:49)
    - [branches proxy](../../../application/web/app/api/branches/%5B...path%5D/route.ts:7)
- Impact: Origin policy, cookie forwarding, timeout, response masking, and error handling can drift across routes.
- Recommendation: Extract an internally approved proxy helper with one cookie/header policy, timeout, same-origin validation, and response contract.

### CQ-D-003 — Oversized mixed-responsibility frontend workspaces

- Severity: **Medium**
- Affected area: Web people, work, reservations, and inventory interfaces
- Evidence:
  - [people-workspace.tsx](../../../application/web/app/components/people-workspace.tsx) combines employee tabs, portal tabs, account actions, profile editing, documents, incidents, scheduling, and assignments.
  - [work/workspace.tsx](../../../application/web/app/work/workspace.tsx) combines task, incident, recurrence, template, export, and review behavior.
  - [reservations/workspace.tsx](../../../application/web/app/reservations/workspace.tsx) combines calendar, payment, spaces, settings, and management behavior.
  - [inventory/workspace.tsx](../../../application/web/app/(workspace)/inventory/workspace.tsx) combines catalog, branches, stock, movements, and dialogs.
- Impact: Difficult focused testing, high change risk, duplicated state/error patterns, and large code review/review-regression surface.
- Recommendation: Preserve behavior while incrementally extracting route-local controllers/hooks and dialog/data components. Prioritize highest-change areas first.

### CQ-D-004 — API lint warnings (resolved)

- Severity: **Low**
- Affected area: API unit specs
- Evidence:
  - unused `params` parameter in [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts:118)
  - class-instance spread misuse in [inquiry-management.integration.spec.ts](../../../application/api/src/crm/inquiries/inquiry-management.integration.spec.ts:141)
  - unbound-method references in [user.service.spec.ts](../../../application/api/src/foundation/users/user.service.spec.ts:419) and [leave-reset.spec.ts](../../../application/api/src/hr/leaves/leave-reset.spec.ts:44)
  - invalid template-expression types in [system.module.spec.ts](../../../application/api/src/system/system.module.spec.ts:33)
- Impact: The original warnings affected test-fixture clarity and type-aware lint cleanliness; no production behavior failure was demonstrated.
- Resolution: All nine warnings were removed in focused test-only changes. The follow-up `bun run --filter api lint` exits 0 with no warnings; see section 9.

### CQ-D-005 — Unsafe casts and test fixture weakening

- Severity: **Medium**
- Affected area: API tests and selected runtime normalization code
- Evidence:
  - Repository search found 339 occurrences of `as unknown as`, `as any`, `@ts-ignore`, or `@ts-expect-error`, heavily concentrated in API specs and mocks.
  - Representative controller mocks:
    - [work.controller.spec.ts](../../../application/api/src/work/work.controller.spec.ts:18)
    - [analytics.controller.spec.ts](../../../application/api/src/reporting/analytics.controller.spec.ts:18)
  - Runtime cast examples should be reviewed where external database/test values are normalized, for example [work.service.ts](../../../application/api/src/work/work.service.ts:546).
- Impact: Mock casts hide contract drift and reduce confidence in strict tests; runtime casts can conceal malformed external values.
- Recommendation: Replace broad casts with typed factories and fixtures. Add guards at database/external boundaries; do not weaken strictness globally.

### CQ-D-006 — Broad analytics error handling can reduce observability

- Severity: **Medium**
- Affected area: Analytics API
- Evidence:
  - [analytics.service.ts](../../../application/api/src/reporting/analytics.service.ts:49) catches company-choice lookup failures and only logs a warning.
  - [analytics.service.ts](../../../application/api/src/reporting/analytics.service.ts:109) converts source failures to generic `unavailable` panel responses.
- Impact: Source-specific database/runtime failures are masked for consumers and can complicate operational diagnosis.
- Recommendation: Preserve safe output but retain structured per-source error codes, correlation identifiers, metrics, and sanitized logs. Do not expose database or stack details.

### CQ-D-007 — Development fallbacks are repeated and defaulted in application code

- Severity: **Low**
- Affected area: Web/API/booking runtime configuration
- Evidence:
  - API defaults to `http://localhost:3000,http://localhost:3005` CORS in [main.ts](../../../application/api/src/main.ts:18).
  - Web proxies repeatedly default to `http://localhost:4000`.
  - Booking defaults API rewrites to `http://127.0.0.1:4000` in [next.config.ts](../../../application/client-booking/next.config.ts:16).
  - Database development defaults are in [database.module.ts](../../../application/api/src/database/database.module.ts:16).
- Impact: Misconfiguration can silently target local/development infrastructure and create environment-dependent behavior.
- Recommendation: Retain explicit development fallbacks, but require production configuration and fail startup or build for missing critical secrets/endpoints.

## 5. Duplicate Code and Maintainability Findings

- Definite duplicate pattern: Next.js catch-all proxy route setup is repeated across domains.
- Definite maintainability risk: several frontend workspace files combine many feature responsibilities; no source edit was made.
- No repository-wide dead-component proof was obtained. Static export/import analysis was not available; unused files should be confirmed by a dedicated dependency analyzer.
- The API has substantial `as unknown as` usage in test/mock code, increasing contract-drift risk.
- `console.warn` is limited to the leave scheduler/allocator and avoids broad logging, based on static search; no production `console.log` finding was found in the sampled source search.
- External URLs were inspected. Hardcoded production-looking policy URLs and third-party location services are legitimate configuration/content integrations, not confirmation of secrets or live configuration.

## 6. Error Handling and Architecture

- API build and web/booking builds demonstrate framework-level compilation consistency.
- Strict web and booking typing passed.
- API strict typing is not currently healthy for test/e2e source.
- Frontend route proxies share similar responsibilities but have no confirmed shared helper.
- The API uses NestJS modules and services consistently at the top level.
- Some domain services are large and combine query orchestration, authorization, data access, and formatting. The analytics service is the clearest example.
- Frontend catch blocks generally convert unknown errors to user-safe messages and loading/saving state cleanup is present in the reviewed areas.
- Missing evidence: runtime dead-code analysis, dependency-cycle analysis, bundle-size analysis, and coverage data.

## 7. Initial Summary (Before Repair)

Executed/static counts:

- Executed lint checks: 3 packages; web, API, and booking all exited 0.
- API lint warnings: 9.
- Executed type checks:
  - Web: PASS
  - Booking: PASS
  - API: FAIL, 143 diagnostics
- Executed builds:
  - Web: PASS
  - API: PASS
  - Booking: PASS
- Static defects: 7.
  - High: 1
  - Medium: 5
  - Low: 1

## 8. Initial Recommendations (Before Repair)

1. Fix API test/E2E typing before dependent runtime testing.
2. Add API `tsc --noEmit` and web Vitest to CI gates.
3. Consolidate Next.js API forwarding with a shared proxy helper.
4. Split the largest frontend workspaces into feature-focused components only after behavior is established.
5. Replace broad test casts with typed fixtures.
6. Reduce analytics/source-wide error masking with correlation and structured metrics.
7. Confirm production configuration at startup/build time.

No application behavior code was modified during the original review; test-only lint cleanup is recorded below.

## 9. Repair Retest — 2026-12-02

### Repaired findings

- CQ-D-001: API test/E2E strict typing gate is repaired. The migration, controller, DTO, mock, and fixture contracts were corrected or completed across the API test/E2E source.
- The API strict check now passes:
  - `cd application/api && bunx tsc --noEmit -p tsconfig.json`
- Added and corrected the missing leave-review notification module needed by the recipient E2E contract.
- Repaired migration interface signatures and stale test/mock tuple shapes.
- Repaired inventory, DTR, official business, reservation, employee, document, and analytics fixture typing.
- Targeted previously failing tests pass:
  - Inventory module: 7 tests passed in the prior focused rerun.
  - Bootstrap Super Admin migration: passed in focused rerun.
- API complete unit suite: **104 test files passed, 16 skipped; 688 tests passed, 123 skipped**.
- Initial repository lint: web, API, and client booking exited 0; the API's 9 warnings at that time were cleared in the follow-up below.
- API build: passed.

### Remaining residual findings

- The nine API lint warnings from the original retest were resolved in the follow-up below.
- Next.js API proxy duplication and oversized frontend workspaces remain maintainability findings, not blocking static or unit gates.
- Runtime dead-code and dependency-cycle analysis remain out of scope until dedicated tooling evidence is available.
- Broad test casts remain in some mocks; strict typing is now enabled, but a separate cleanup pass should replace remaining casts with typed fixtures.

### Follow-up — API lint warning cleanup

- Resolved CQ-D-004 through focused API test-fixture changes only; no business logic or database configuration was changed.
- `bun run --filter api lint`: passed, exit 0, no warnings.
- `bun run --filter api test src/foundation/permissions/module-access.service.spec.ts src/foundation/users/user.service.spec.ts src/hr/leaves/leave-reset.spec.ts src/system/system.module.spec.ts src/crm/inquiries/inquiry-management.integration.spec.ts`: 4 files passed, 1 skipped; 41 tests passed, 21 skipped. The inquiry integration file was skipped because `INQUIRY_DB_TEST` was not enabled, so no database was accessed.
- From `application/api`, `bunx tsc --noEmit -p tsconfig.json`: passed.
- Remaining CQ-D-005 broad test casts and other architectural observations are separate findings and were not changed.
