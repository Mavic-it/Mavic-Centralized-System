# MAVIC QA Master Test Plan

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Worktree: `feature/new-update-branchs`
- Revision tested/inspected: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Scope: repository structure, application modules, company/branch/module configuration, dependencies, test assets, CI, and current uncommitted changes.
- Applications:
  - `application/web`: Next.js 16/React 19 admin and employee portal on port 3000.
  - `application/client-booking`: Next.js 16/React 19 public reservation frontend on port 3005.
  - `application/api`: NestJS 12/Nest architecture, TypeORM, Vitest, PostgreSQL on port 4000.
- Runtime observations:
  - Bun `1.4.2`
  - Node `24.19.0`
- Environment status:
  - Static repository audit completed.
  - API unit suite executed locally.
  - Web unit suite executed locally.
  - No isolated test database or synthetic tenant/branch environment was verified.
  - No application services were started or business data was modified for this plan.
- Assumption: browser pages observed by the QA session are local/development surfaces, not verified staging or production systems.

## 2. Repository and Architecture

The repository is a Bun workspace with three applications and shared `packages/`. The API imports domain modules from a single `AppModule`; tenant, branch, role, module, and resource authorization must be enforced server-side.

Key dependencies and boundaries:

| Surface | Key dependencies | Responsibility |
| --- | --- | --- |
| Admin web | Next.js, React, TanStack Query, React Hook Form, Zod, Axios | Presentation, navigation, browser state, API consumption |
| Client booking | Next.js, React, Zod | Public reservations and booking drafts |
| API | NestJS, TypeORM, PostgreSQL, Passport/JWT, Argon2/bcrypt, ExcelJS, Nodemailer | Authentication, authorization, validation, business rules, persistence |
| Infrastructure | Docker/Compose, GitHub Actions, Redis/SMTP optionally | Build validation, external cache/mail integration |

The API root module includes Foundation, HR, Operations, CRM, Inventory, Notifications, Reporting, System, Realtime, Security, Work, and Database modules.

## 3. Module Inventory

| Module | API areas | Primary frontend areas | Risk level |
| --- | --- | --- | --- |
| Foundation/auth | Login, sessions, JWT refresh, password reset, temporary passwords, account security | `/login`, `/change-password`, account security | Critical |
| Foundation/users | Account provisioning, profiles, appearance, work branches | `/me`, `/admin`, user access | Critical |
| Foundation/companies | Company creation/configuration and foundation setup | Administration/companies | Critical |
| Foundation/branches | Branches, departments, branch managers, location and status | `/branches`, administration | Critical |
| Permissions/module access | Effective module access, module registry, module levels | Sidebar/routes/workspace authorization | Critical |
| HR/employees | Employee records, 201 documents, employment defaults, work branches | `/hr`, `/employees`, people workspace | Critical |
| HR/attendance | Schedules, roster, DTR, imports, reconciliation, official business | `/attendance`, DTR/work schedule | Critical |
| HR/leaves | Leave policy, filing, balances, approvals, cancellation, reports | `/leave`, `/my-leave` equivalents | Critical |
| Operations/reservations | Public booking, management, cancellation, spaces, payments, proof verification | `/reservations`, client booking | Critical |
| CRM/inquiries | Inquiry intake, access, export, management | `/inquiries` | High |
| Inventory | Branch inventory, isolation, records | `/inventory` | High |
| Work/tasks/incidents | Tasks, recurrence, assignees, exports, incidents, formal decisions | `/work`, tasks/incidents | Critical |
| Reporting/analytics | Dashboard KPIs, charts, branch/company filters, exports | `/analytics`, `/hr`, `/` overview | High |
| Notifications/realtime | Inbox, unread counts, read state, SSE/realtime events | Workspace notification UI | Medium |
| Email | SMTP configuration, credential email, reservation mail, notifications | Account/booking workflows | High |
| Security | Guards, rate limiting, persistent state, sensitive operations | Cross-application | Critical |
| System | System modules and access security | Administration/system access | Critical |

## 4. Company, Branch, Role, and Module Configuration

- The system is explicitly multi-company and multi-branch.
- Branch scope is a server-side authorization anchor. UI module visibility and route access are not authorization proof.
- Effective module access combines company/module configuration and branch/access state.
- Administrative sessions can resolve complete database-authorized branches; old session branch selections must not expand scope.
- Module-local branch filters must be enforced by the API before collection limits/export limits.
- Repository evidence indicates GBR has a specifically enabled attendance slice: migration `1796083201000-EnableGbrAttendanceModules` enables only `hr.employees` and `hr.attendance` for company code `GBR`.
- Roles requiring explicit coverage include Super Admin, HR Admin, Branch Manager, IT Admin, employee, and public/anonymous booking users.
- High-risk negative cases include cross-company branch access, cross-branch employee assignment, stale sessions, disabled modules, no selected branch, branch transfer, inactive assignee/employee, and reviewer separation/self-review.

Required test matrix dimensions:

| Dimension | Required coverage |
| --- | --- |
| Company | Multi-company, unassigned company, GBR-specific module configuration |
| Branch | Multiple branches, no branch, unauthorized branch, branch transfer |
| Role | Super Admin, HR Admin, Branch Manager, IT Admin, employee, anonymous |
| Module | Enabled, disabled, restricted, missing effective access |
| Resource | Owner, participant, reporter, reviewer, assignee, approver, unrelated user |

## 5. Existing Test and CI Assets

### Automated frameworks

- API: Vitest, Supertest, Nest testing utilities, Vitest coverage.
- Web: Vitest 4 and Vitest/React test assets.
- Client booking: Node built-in test runner for MJS library tests; no test script or Vitest configuration was found.
- Static/lint:
  - API: Oxlint type-aware lint.
  - Web: Next.js ESLint.
  - Client booking: ESLint and `tsc --noEmit`.
- CI: Docker image build checks, Compose validation, API unit tests, API build, and booking type-check.

### Executed baseline

| Suite | Result | Evidence |
| --- | --- | --- |
| API `bun run --filter api test` | 104 files passed, 16 skipped; 688 tests passed, 123 skipped; exit 0 | Vitest run completed in 254.08s |
| Web `bunx vitest run --config vitest.config.mts` | 88 files passed, 3 failed; 359 tests passed, 4 failed; exit 1 | 91 test files discovered |
| Client booking tests | NOT RUN in this step | Tests exist as `src/lib/*.test.mjs`, but no package test script was found |

Web failures observed:

1. `employee-hr-profile-display.spec.ts`: provisionary/evaluation due indicator assertion failed.
2. `employee-profile.spec.ts`: employee section layout source assertion failed.
3. `employee-profile.spec.ts`: My portal section layout source assertion failed.
4. `form-field-standard.spec.tsx`: native required-control indicator scan found unexpected controls.

No pass/fail decision is made for application release at this stage. These failures require triage before later QA agents retest.

### Coverage gaps

- API coverage command exists, but no current coverage report or threshold was found.
- Web has no package test script or coverage configuration.
- No browser E2E framework or Playwright/Cypress configuration was found.
- CI does not run web Vitest, booking MJS tests, database migrations against a real PostgreSQL instance, or end-to-end workflows.
- CI does not publish/deploy or run migrations.
- Compose is build-validation-only and is not a production environment.
- No synthetic test tenant/role matrix or seeded QA data was found.

## 6. Risk-Based Master Test Plan

| QA area | Priority | Required scenarios |
| --- | --- | --- |
| Authentication/sessions/passwords | Critical | Valid/invalid credentials, temporary passwords, forced reset, refresh/logout, session invalidation, account recovery, secret rotation |
| Multi-tenancy/module access | Critical | Cross-company and cross-branch reads/writes, disabled modules, stale session branch, branch manager scope, effective module access |
| HR employees/201 | Critical | Employee lifecycle, work/primary branches, department defaults, employment classifications, duplicate identifiers, document access and deletion |
| Attendance/DTR/payroll boundary | Critical | Import/reconciliation, schedule calculations, leave deduction, official business, cutoffs, locking, exports, GBR migration |
| Leave | Critical | Notice rules, policy versions, approval, cancellation/reschedule, credit preservation/deduction, branch scope, audit |
| Tasks/incidents | Critical | Multi-assignee authorization, independent approver, recurrence, confidential audiences, no-self-review, formal case actions, exports |
| Reservations/payments | Critical | Public availability, booking/draft expiry, cancellation, race conditions, payment proof, secret verification, mail failure |
| CRM inquiries | High | Tenant scope, inquiry ownership, export limits/formula safety, invalid file/input |
| Inventory | High | Branch isolation, quantity integrity, concurrent updates, invalid transitions |
| Reporting/analytics | High | Explicit branch subset, company derivation, metric correctness, no unauthorized module data, export/filter parity |
| Email/notifications/realtime | High | SMTP unavailable, deferred mail, recipient audience, retry/idempotency, unread state, SSE authorization |
| Database/migrations | Critical | Forward migration, rollback where supported, migration idempotency, existing/legacy data, migration order |
| Frontend UX/accessibility/responsive | High | Roles/routes, branch selectors, loading/empty/error states, keyboard, modal focus, mobile breakpoints |
| DevOps/security | Critical | Secret handling, Docker runtime, CORS/proxy trust, cookies/headers, rate limits, logging, backup/restore |

## 7. Test Execution Levels

1. Static inspection and configuration review.
2. Focused API unit/integration tests.
3. Frontend Vitest/component tests.
4. Database migration and data-integrity checks in a disposable PostgreSQL database.
5. Browser smoke tests for login and role entry points.
6. End-to-end positive/negative/edge workflows using synthetic users and records.
7. Security and tenancy adversarial tests.
8. Regression after defects are fixed.
9. Limited performance/load validation against non-production infrastructure.
10. UAT role walkthrough and explicit human approval.

## 8. Acceptance Criteria

- No Critical or High defect remains unresolved.
- Cross-company and cross-branch access attempts are denied by the API.
- Disabled or unauthorized modules are inaccessible by route and endpoint.
- Authentication, password, session, export, payment, leave, attendance, incident, and task workflows pass tenant and role checks.
- Migration and rollback evidence is documented for changed schemas.
- Required API, web, booking, lint/build, and browser smoke suites pass or have explicitly accepted exceptions.
- Coverage evidence is available where introduced or changed.
- Release candidate is on an approved revision and has no unexplained uncommitted application changes.
- Human release approval is recorded; this plan does not authorize deployment or a GO.

## 9. Required QA Agent Sequence

1. **MAVIC Access Control QA**: company/branch/module/role matrix and stale-session scope.
2. **MAVIC Backend API QA**: controllers, validation, business rules, API error contracts.
3. **MAVIC Security QA**: authentication, tenant isolation, secrets, rate limits, input/output safety.
4. **MAVIC Database QA**: migration safety, data integrity, transactions, branch isolation, rollback.
5. **MAVIC Functional QA**: employee, leave, attendance/DTR, tasks/incidents, reservations/workflows.
6. **MAVIC Data Import Export QA**: DTR/biometric import, Excel/CSV, formula safety, export limits.
7. **MAVIC Integration QA**: API/web/booking/SMTP/database/realtime dependencies.
8. **MAVIC Frontend UI/UX QA**: responsive behavior, accessibility, route/module visibility, four web failures.
9. **MAVIC Regression QA**: rerun affected suites after fixes and inspect current uncommitted changes.
10. **MAVIC Performance QA**: only after isolated infrastructure and bounded synthetic workload approval.
11. **MAVIC DevOps CI/CD QA**: workflow, Docker, Compose, migration and release readiness.
12. **MAVIC Test Automation QA**: close framework coverage gaps and add focused regression tests.
13. **MAVIC UAT Specialist**: role-based business acceptance scenarios.
14. **MAVIC QA Lead**: consolidate evidence and recommend GO/CONDITIONAL GO/NO-GO.

For the immediate next step, run **MAVIC Access Control QA** before broad functional testing, because tenant/module/branch isolation is a release-blocking prerequisite.

## 10. Blockers and Required Environment

| Blocker | Impact | Resolution |
| --- | --- | --- |
| No isolated test/staging environment verified | Tenant and browser E2E testing may affect real or shared data | Obtain disposable PostgreSQL and synthetic companies/branches/users |
| Database credentials and migration state unknown | Forward/rollback migration evidence unavailable | Approved test database with migration baseline and backup |
| Real SMTP/payment integrations not approved | Mail/payment behavior cannot be safely executed | Use local fake/provider sandbox or mocks only |
| 4 web unit failures | Potential employee profile/form regression | Triage and rerun after implementation or test expectation change |
| No web/booking CI test gate | Frontend regressions can merge unchecked | Add CI test/type/lint gates after review |
| No E2E test framework | Critical workflows lack executable coverage | Add bounded browser suite or document external UAT procedure |
| Compose uses placeholder credentials/dummy secrets | Cannot serve as staging or production evidence | Create separate reviewed staging/production configuration |
| Uncommitted changes in analytics and account credential files | Baseline release is not reproducible from HEAD alone | Freeze QA candidate or document exact diff and include in regression scope |
| Production human approval absent | Release recommendation cannot imply authorization | Obtain explicit role-based release approval |

## 11. Current Worktree and Change-Focused Scope

Tracked modifications and untracked files show active development in:

- Dashboard analytics API and frontend.
- Account credential email presentation.
- Authorized workspace presentation.
- People/workspace presentation and CSS.
- HRIS implementation inventory.
- Dashboard implementation and visual redesign documentation.

These changes require at least:

- API analytics unit/integration and authorization retest.
- Web analytics/component tests and visual responsive checks.
- Account credential email dialog, delivery guidance, and session/password behavior tests.
- Existing workspace route-access and account roles regression.

## 12. Release Recommendation at This Stage

**NO-GO for production release**, because this is planning evidence only and mandatory environment/test evidence is incomplete.

### Repair Retest — 2026-12-02

- Repaired the provisionary/evaluation due display contract and changed the employee display label to “Provisionary.”
- Updated stale employee profile/My portal layout assertions to verify the current URL/search-param-driven implementation.
- Added missing required-field indicators to inquiry, reminder, settings, and bulk-action forms.
- Updated the repository-wide required-control scanner to recognize shared and existing required markers without weakening native control coverage.
- Added an explicit timeout for the repository-wide required-control scan.
- `bunx tsc --noEmit` in `application/web`: passed.
- Complete web Vitest suite: **91 test files passed; 363 tests passed**.

The original four web failures are repaired. Production release remains **NO-GO** because staging/database, migration, browser E2E, external integration, and explicit human approval evidence remain outstanding.

The API unit baseline passes. The web baseline has four failures. No isolated tenant/staging database, browser E2E suite, migration evidence, or human release approval has been established. A later lead recommendation may be CONDITIONAL GO or GO only after blockers are resolved and all mandatory agent evidence is present.
