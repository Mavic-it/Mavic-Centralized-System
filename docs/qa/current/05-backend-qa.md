# MAVIC Backend API QA Report

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Branch: `feature/new-update-branchs`
- HEAD: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Worktree: dirty, with pre-existing API and non-API changes. No production application logic was changed during the initial QA; test-only lint cleanup is recorded in section 9.
- Runtime: Bun `1.4.2`, Node `24.19.0`, PostgreSQL `18.6`.
- Scope: NestJS controller/route inventory, guards, request validation, existing API tests, TypeScript check, and lint.
- Inputs: [01-qa-test-plan.md](01-qa-test-plan.md), [02-code-quality.md](02-code-quality.md), [03-devops-environment.md](03-devops-environment.md), and [04-database-qa.md](04-database-qa.md).
- Environment limitation: the running local API uses `mavic_db`, with isolation unverified and `DB_SYNCHRONIZE=true`. The user has selected waiting for an approved sanitized clone. No live API request or database-backed E2E test was run.

## 2. Controller and Endpoint Inventory

Static decorator inventory found 41 `@Controller` declarations in 40 files, and 261 route-handler decorators across 32 files: 260 REST handlers (`GET`, `POST`, `PATCH`, `PUT`, `DELETE`) and one SSE stream. The inventory includes current uncommitted source. Route groups below summarize the API surface; the unit suite does not prove that every listed route works over HTTP.

| Domain | Controller files and route bases | Route families / methods |
| --- | --- | --- |
| App and health | [app.controller.ts](../../../application/api/src/app.controller.ts), [database-health.controller.ts](../../../application/api/src/database/database-health.controller.ts) | `GET /`, `GET /overview`, `GET /health/db` |
| Foundation: authentication and password management | [auth.controller.ts](../../../application/api/src/foundation/auth/auth.controller.ts), [password-management.controller.ts](../../../application/api/src/foundation/auth/password-management.controller.ts) | `/auth`: identity, branch/workspace selection, login/logout; password reset, change, and admin reset-request workflows |
| Foundation: users and access | [user.controller.ts](../../../application/api/src/foundation/users/user.controller.ts), [user-profile.controller.ts](../../../application/api/src/foundation/users/user-profile.controller.ts), [module-access.controller.ts](../../../application/api/src/foundation/permissions/module-access.controller.ts), [role.controller.ts](../../../application/api/src/foundation/roles/role.controller.ts), [permission.controller.ts](../../../application/api/src/foundation/permissions/permission.controller.ts) | `/users`, `/users/me`, `/users/module-access`; preferences, profile pictures, role/status/password, branch access and module permissions; controller declarations for `/roles` and `/permissions` have no HTTP route decorators |
| Foundation: companies and branches | [company.controller.ts](../../../application/api/src/foundation/companies/company.controller.ts), [system-modules.controller.ts](../../../application/api/src/foundation/companies/system-modules.controller.ts), [branches.controller.ts](../../../application/api/src/foundation/branches/branches.controller.ts) | `/companies`, `/branches`, `/system/modules`; GET/POST/PATCH/DELETE operations for company, branch, department, module, and access configuration |
| HR: employees and documents | [employee.controller.ts](../../../application/api/src/hr/employees/employee.controller.ts), [employee-workflow.controller.ts](../../../application/api/src/hr/employees/employee-workflow.controller.ts), [employee-hr-profile.controller.ts](../../../application/api/src/hr/employees/employee-hr-profile.controller.ts), [employee-profile-picture.controller.ts](../../../application/api/src/hr/employees/employee-profile-picture.controller.ts), [employee-document.controller.ts](../../../application/api/src/hr/documents/employee-document.controller.ts), [employee-document-requirement.controller.ts](../../../application/api/src/hr/documents/employee-document-requirement.controller.ts) | `/employees` and employee subresources; GET/POST/PATCH/DELETE for employee data, workflows, pictures, documents and requirements |
| HR: attendance, DTR, official business, leave | [attendance.controller.ts](../../../application/api/src/hr/attendance/attendance.controller.ts), [dtr.controller.ts](../../../application/api/src/hr/attendance/dtr.controller.ts), [ob.controller.ts](../../../application/api/src/hr/attendance/official-business/ob.controller.ts), [leave.controller.ts](../../../application/api/src/hr/leaves/leave.controller.ts) | `/attendance`, `/attendance/dtr`, `/attendance/official-business`, `/leave`; GET/POST/PATCH/PUT for attendance, schedules, DTR, decisions, leave filing, approval, cancellation, balances, and exports |
| Operations: reservations and payments | [reservation.controller.ts](../../../application/api/src/operations/reservations/reservation.controller.ts), [manual-payment.controller.ts](../../../application/api/src/operations/reservations/manual-payment.controller.ts), [public-booking.controller.ts](../../../application/api/src/operations/reservations/public-booking.controller.ts), [room.controller.ts](../../../application/api/src/operations/rooms/room.controller.ts) | `/reservations`, `/public/booking`; availability, reservation CRUD/transitions, payment accounts/policy/verification/proof, public booking and cancellation; `/rooms` controller has no HTTP route decorators |
| CRM | [inquiry.controller.ts](../../../application/api/src/crm/inquiries/inquiry.controller.ts), [inquiry-management.controller.ts](../../../application/api/src/crm/inquiries/inquiry-management.controller.ts), [inquiry-import.controller.ts](../../../application/api/src/crm/inquiries/inquiry-import.controller.ts), [customer.controller.ts](../../../application/api/src/crm/customers/customer.controller.ts) | `/inquiries`, `/inquiries/import`; GET/POST/PATCH for inquiry lists/details, bulk actions, tasks, reminders, reports, exports, and import preview/confirm; `/customers` controller has no HTTP route decorators |
| Work and inventory | [work.controller.ts](../../../application/api/src/work/work.controller.ts), [inventory.controller.ts](../../../application/api/src/inventory/inventory/inventory.controller.ts), [asset.controller.ts](../../../application/api/src/inventory/assets/asset.controller.ts) | `/work/:kind` GET/POST/DELETE task, report, authority, export, action and attachment families; `/inventory` GET/POST/PATCH/DELETE stock and catalog operations; `/assets` controller has no HTTP route decorators |
| Notifications and realtime | [notification.controller.ts](../../../application/api/src/notifications/notification.controller.ts), [realtime.controller.ts](../../../application/api/src/realtime/realtime.controller.ts) | `/notifications` GET/POST/DELETE inbox/read operations; `GET /realtime/events` SSE |
| Reporting, system, and security | [analytics.controller.ts](../../../application/api/src/reporting/analytics.controller.ts), [report.controller.ts](../../../application/api/src/reporting/reports/report.controller.ts), [settings.controller.ts](../../../application/api/src/system/settings/settings.controller.ts), [audit.controller.ts](../../../application/api/src/system/audit/audit.controller.ts), [authorization.controller.ts](../../../application/api/src/security/authorization/authorization.controller.ts) | `/analytics` GET context/data; `/settings` GET/PUT; `/audit` GET; `/reports` and `/authorization` controller declarations have no HTTP route decorators |

No `setGlobalPrefix` was found in the API source search. The route paths above are therefore shown without a global prefix.

## 3. Guards and Request Validation

Static findings:

- `AuthGuard` is registered as a global `APP_GUARD` in [security.module.ts](../../../application/api/src/security/security.module.ts:17). Routes marked `@Public()` are exceptions; the source includes public login/logout, password-reset request, health, and booking paths.
- Public booking routes also use `PublicBookingGuard`; inquiry management/import routes use `InquiryRateLimitGuard`.
- Module-access handlers use explicit `RequirePermission` metadata for read/update operations.
- Multiple controllers attach `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`; some also enable `transform`. Validation is configured per controller/handler rather than through an API-wide `useGlobalPipes` call found in the source search.
- DTO classes and validators exist across auth, users, branches/companies, HR, reservations, inquiries, work, inventory, and analytics. This QA did not execute a malformed/missing/extra-property request against every route.

## 4. Executed Test Matrix

| ID | Area | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| BE-01 | Route inventory | Enumerate controller and route decorators | Complete static inventory | 41 controller declarations in 40 files; 261 route-handler decorators, including one SSE stream | PASS (STATIC) | `rg` search across `application/api/src` |
| BE-02 | API automated suite | Run existing default Vitest suite, including `.spec.ts` and integration-named specs | Tests complete without failures | 104 files passed, 16 skipped; 688 tests passed, 123 skipped; exit 0 | PASS | `bun run --filter api test`, final isolated run |
| BE-03 | API typing | Strict TypeScript check of API source/tests | No type errors | Exit 0 | PASS | `cd application/api && bunx tsc --noEmit -p tsconfig.json` |
| BE-04 | API lint | Run type-aware Oxlint | No blocking lint errors | Exit 0 with 9 warnings | PASS WITH WARNINGS | `bun run --filter api lint` |
| BE-05 | Live CRUD/HTTP contracts | Valid, invalid, missing, duplicate and boundary requests across route handlers | Correct status, schema, persistence and error response | Not exercised over HTTP; no verified isolated target | BLOCKED | Current local DB isolation is unverified |
| BE-06 | Authorization | Anonymous, unauthorized role, wrong-company/branch and disabled-module access | Denied with safe response and no data leak | No complete live role/tenant matrix run | BLOCKED | Requires synthetic users/companies/branches on approved test DB |
| BE-07 | API E2E suite | Run `bun run --filter api test:e2e` | E2E completes against isolated test services | Not run | BLOCKED | E2E environment is not proven isolated; user selected waiting for a sanitized clone |
| BE-08 | Pagination, filtering and concurrency | Query boundaries, sort/filter combinations, duplicate requests and concurrent writes | Stable pagination and atomic/idempotent behavior | Not exhaustively executed per endpoint | NOT RUN | Requires endpoint fixtures and isolated integration environment |
| BE-09 | Non-route controller classes | Check controller declarations without HTTP method decorators | Such classes are not counted as REST endpoints | At least seven declarations have no matching HTTP decorators | PASS (STATIC) | See notes in section 6 |

The final full-suite run was executed without another heavy process competing for memory and passed. Earlier runs under concurrent load had one Vitest worker `UNKNOWN: unknown error, read` failure and one 5-second timeout in the bootstrap Super Admin migration test. The isolated test file passed 4/4; this indicates host-resource sensitivity, not a reproducible functional failure in the clean full-suite run.

The passing suite logs email-delivery warnings and an analytics-source error; these logs did not fail the tests. No external provider behavior was verified by those logs. The API build was not rerun for this backend QA; the prior DevOps report records it as passing.

## 5. High-Risk Coverage Gaps

The unit suite passing is not equivalent to a live HTTP contract pass. These required behaviors remain unverified over HTTP:

- HTTP status and response-body consistency for every handler and verb.
- DTO rejection of missing, malformed, unknown, duplicate, and boundary values across every endpoint.
- Pagination/search/filter ordering and consistency between list and export routes.
- Cross-company/cross-branch access, role restrictions, stale session scope, disabled modules, and resource-level ownership.
- Concurrent updates, idempotency, duplicate booking/payment/task requests, and rollback behavior.
- Protected file/document/payment-proof routes and safe error responses.
- SSE authentication, authorization, disconnection, and data leakage behavior.

The prior DevOps report records a protected API root returning HTTP 401 and the database health endpoint returning 200 against `mavic_db`. Those were connectivity checks, not a full endpoint contract suite, and the database was not proven test-only.

## 6. Findings

### BE-D-001 — Live endpoint and authorization acceptance remains blocked

- Severity: **High verification blocker**; no production defect is asserted.
- Affected area: all database-backed API modules.
- Evidence: local API configuration points at `mavic_db`, enables `DB_SYNCHRONIZE=true`, and its data isolation is unverified; see [03-devops-environment.md](03-devops-environment.md).
- Expected: route-level positive/negative requests run against a disposable database seeded only with synthetic users, companies, branches, and records.
- Actual: no live mutation/read test or E2E run was performed for this report.
- Impact: critical CRUD, tenancy, authorization, and response contracts cannot be certified from unit-suite success alone.
- Recommendation: wait for and verify an approved sanitized clone or isolated test database, disable synchronization, and run a role/company/branch matrix without touching `mavic_db`.

### BE-D-002 — Nine API lint warnings (resolved in follow-up)

- Severity: **Low**
- Affected area: API tests.
- Evidence: `bun run --filter api lint` exits 0 but reports:
  - unused `params` in [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts:118);
  - spread of a class instance in [inquiry-management.integration.spec.ts](../../../application/api/src/crm/inquiries/inquiry-management.integration.spec.ts:141);
  - unbound-method warnings in [user.service.spec.ts](../../../application/api/src/foundation/users/user.service.spec.ts:419) and [leave-reset.spec.ts](../../../application/api/src/hr/leaves/leave-reset.spec.ts:44);
  - three invalid template-expression type warnings in [system.module.spec.ts](../../../application/api/src/system/system.module.spec.ts:33) and line 40.
- Impact: the original warning debt affected test-fixture clarity and type-aware lint cleanliness; no runtime endpoint failure was demonstrated.
- Resolution: the nine warnings were cleaned up in focused test-only changes. The follow-up lint run exited 0 with no warnings; see section 9.

### Static observation — Controller declarations without HTTP handlers

The following seven classes declare `@Controller` but no `@Get`/`@Post`/`@Patch`/`@Put`/`@Delete` or `@Sse` method decorators were found: `AssetController`, `ReportController`, `AuthorizationController`, `CustomerController`, `RoomController`, `RoleController`, and `PermissionController`. Their ordinary class methods are not HTTP endpoints in NestJS. Confirm these are intentional service/provider wrappers; if HTTP endpoints are required, define their API contracts and tests explicitly. No behavior change was made.

## 7. Summary and Limitations

- Executed:
  - API unit suite: PASS, 104 files and 688 tests passed; 16 files and 123 tests skipped.
  - API strict typecheck: PASS.
  - API lint: PASS with 9 warnings.
- Static:
  - 41 controller declarations in 40 files; 261 route-handler decorators across 32 files.
  - Global authentication guard and public/rate-limited route annotations identified.
- Blocked/not run:
  - Live HTTP test matrix and full authorization/tenant-negative suite.
  - Separate `test:e2e` suite against PostgreSQL.
  - Database-backed concurrency, pagination, duplicate, and persistence assertions.
- No application source code, database, external notification provider, or payment provider was modified or exercised.
- Result: the original backend unit/type/lint checks passed with warnings; the warnings were resolved in the follow-up below. Critical live endpoint behavior is **not fully verified**. Do not treat this report as evidence that all 261 routes pass HTTP acceptance.

## 8. Recommended Retest

1. When the approved sanitized clone is available, confirm the database name/credentials and synthetic-data policy outside chat; use `DB_SYNCHRONIZE=false`.
2. Run the existing E2E suite only against that verified target, with external email/payment integrations stubbed.
3. Execute route-level valid/invalid/authenticated/unauthenticated requests for each controller group, including wrong-company and wrong-branch IDs.
4. Record status codes, response schemas, validation errors, pagination/filter behavior, and server-side authorization separately.
5. Add bounded concurrent/duplicate request checks for booking, payments, leave decisions, DTR commit, work/task transitions, and inventory writes.
6. Confirm the seven identified non-routable controller declarations are intentional; the 9 lint warnings have been resolved (section 9).

No application behavior or database operations were changed during the original QA. Test-only lint cleanup is documented below.

## 9. Remediation Follow-up

- Resolved BE-D-002 with focused API test-fixture cleanup; no production behavior, environment configuration, or database was changed.
- `bun run --filter api lint`: passed, exit 0, no warnings.
- Focused API specs: 4 files passed, 1 skipped; 41 tests passed, 21 skipped. The inquiry integration file was skipped because `INQUIRY_DB_TEST` was disabled.
- From `application/api`, `bunx tsc --noEmit -p tsconfig.json`: passed.
- The initial full API suite result remains as reported in section 4; the focused run covers the changed specs. No live endpoint or database-backed test was run.
- Still blocked: live HTTP/auth/tenant testing pending the approved sanitized database clone. The seven controller declarations without route decorators remain a requirements clarification, not an assumed defect.
