# MAVIC Access Control QA Report

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Branch: `feature/new-update-branchs`
- Revision inspected: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Worktree: dirty at inspection; unrelated existing application/test/document changes were preserved. No application code or configuration was edited for this report.
- Scope: roles, module role defaults, company and branch module enablement, user overrides, selected/multiple/all branch semantics, navigation/direct routes, API guard/enforcement, reports/dashboards/exports, public booking, revocation and stale sessions.
- Environment: static repository audit plus mock/unit-only Vitest. No login page, localhost API, browser, live database, shared `mavic_db`, DB-backed E2E, synthetic seed, mutation, public booking call or external notification was used.
- The active environment remains described as `mavic_db` with `DB_SYNCHRONIZE=true`; isolation is unverified. Live testing remains deferred to an approved sanitized clone.
- Active HRIS boundary: this report does not advance unrelated HRIS phases. It covers Access Control only.
- Assumptions:
  - API/server enforcement is authoritative; hiding a frontend route or link is not access control.
  - Company A and Company B synthetic data are required for runtime tenant testing but were not created.
  - Synthetic branch A1/A2 and branch B1/B2 coverage is therefore static/mock-unit evidence unless named as executed.
  - A legacy `allBranches` flag must not expand scope without a current database-authorized branch assignment.

## 2. Actual Role and Permission Evidence

The implementation role set is `SUPER_ADMIN`, `IT_ADMIN`, `HR_ADMIN`, `BRANCH_MANAGER`, `STAFF`, and `EMPLOYEE`; no separate `ADMIN` role was found. Public/anonymous access is limited by `@Public()` route metadata and public-booking guards.

| Role / principal | Implemented default scope or ceiling | Evidence |
| --- | --- | --- |
| SUPER_ADMIN | Full branch/company role defaults; all active branches; protected from individual module overrides | [authorization.service.ts](../../../application/api/src/security/authorization/authorization.service.ts), [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [module-access.service.ts](../../../application/api/src/foundation/permissions/module-access.service.ts) |
| IT_ADMIN | Administrates users/module access; active branches limited to company membership; no employee/attendance/HR directory access inferred by role alone | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [module-registry.ts](../../../application/api/src/foundation/permissions/module-registry.ts) |
| HR_ADMIN | Branch/admin scope when assigned; company-wide default HR permission behavior is finite and database assignment remains authoritative | [branch-scope.ts](../../../application/api/src/foundation/auth/branch-scope.ts), [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts) |
| BRANCH_MANAGER | Explicit/saved selected, multiple or all assigned branches; no unassigned branch | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [branch-scope.ts](../../../application/api/src/foundation/auth/branch-scope.ts) |
| STAFF | Own profile/leave; role defaults for limited work/tasks/incidents/inventory/room/inquiry modules | [authorization.service.ts](../../../application/api/src/security/authorization/authorization.service.ts), [module-registry.ts](../../../application/api/src/foundation/permissions/module-registry.ts) |
| EMPLOYEE | Own profile/leave/portal; no employee directory or broad management role access unless an ordinary module grant opens a permitted module | [module-registry.ts](../../../application/api/src/foundation/permissions/module-registry.ts), [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts) |
| Public/anonymous | Password reset/public health/public booking only where explicitly `@Public()`; public booking additionally uses `PublicBookingGuard` | [auth.decorators.ts](../../../application/api/src/foundation/auth/auth.decorators.ts), [public-booking.controller.ts](../../../application/api/src/operations/reservations/public-booking.controller.ts) |

### Permission precedence

1. Authenticated and active account is required unless a route is explicitly public.
2. Critical administrator/module permissions are not overrideable.
3. Parent module `DENY` propagates to child permissions.
4. Ordinary individual overrides can grant `VIEW`, `EDIT`/`ALLOW`, or `DENY`, but role ceilings and branch scope still apply.
5. Company/module state can be `ENABLED`, `READ_ONLY`, `WIND_DOWN`, or `DISABLED`; a branch override can tighten but not expand company availability.
6. Branch override and company state are narrowed by dependency graph and unknown/cycle states fail closed.
7. Current database branch assignments take precedence over stale session branch claims.
8. Ambiguity: `HR_ADMIN` has `ALL` entries in the role matrix for leave/employees/branches and can also have a finite branch assignment. Runtime branch resolution must be based on the effective database assignment; the guard rewrites `branchId/branchIds` and uses finite scope for module owners. This precedence is implemented but should be retained as an explicit policy for live tests.

## 3. Granular Test Matrix

Status meanings: `PASS (STATIC)` for explicitly scoped source/mock inspection; `PASS (EXECUTED)` for unit/mock execution; `FAIL`, `BLOCKED`, `NOT RUN`, and `N/A (reason)`.

| ID | Module / tenant | Role | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AC-01 | Foundation | All roles | Anonymous protected API/navigation | Reject protected route/server call; redirect UI to login | Global guard authenticates and middleware clears invalid session | PASS (STATIC) | [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts), [auth.middleware.ts](../../../application/api/src/foundation/auth/auth.middleware.ts) |
| AC-02 | Foundation | Role matrix | Identify and enforce six actual roles; no `ADMIN` assumption | Unknown/unsupported role denied or no role default | Role enum and defaults explicitly enumerate six roles; absent keys default deny | PASS (STATIC) | [authorization.service.ts](../../../application/api/src/security/authorization/authorization.service.ts), [module-registry.ts](../../../application/api/src/foundation/permissions/module-registry.ts) |
| AC-03 | Foundation / synthetic Company A/B | SUPER_ADMIN | All branches | Super Admin can resolve all active branches but effective module/company state still applies | Implementation loads all active branches; company module and active company checks remain in effective scope | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [effective-module.service.ts](../../../application/api/src/foundation/permissions/effective-module.service.ts) |
| AC-04 | Foundation / synthetic Company A/B | IT_ADMIN | All active branches | Do not imply cross-company access; only company-membership branches | IT branch access is limited by `limitToCompanyMembership` | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts) |
| AC-05 | Foundation / Branch A1/A2 | HR_ADMIN/BRANCH_MANAGER | Single selected branch | Access only selected active branch | Mock/unit selected scope and direct filter rejection pass | PASS (EXECUTED) | Branch-selection unit suite: 67 focused tests |
| AC-06 | Foundation / Branch A1/A2 | HR_ADMIN/BRANCH_MANAGER | Multiple selected branches | Access exactly selected finite set | Mock/unit multiple branch set passes | PASS (EXECUTED) | [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts) |
| AC-07 | Foundation / Branch A1/A2/B1 | HR_ADMIN/BRANCH_MANAGER | Saved ALL assignments | Include future active assigned-company branches, not inactive/unassigned; ALL on IT/HR needs explicit database policy | ALL assignment preserves active branch set; stale old session recomputation is tested | PASS (EXECUTED) | [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts) |
| AC-08 | Foundation / Company B | All admin roles | Cross-company branch ID direct call | Deny | IT member limitation and selected-scope guard observed; live HTTP not run | PASS (STATIC) + BLOCKED live | [branch-scope.ts](../../../application/api/src/foundation/auth/branch-scope.ts) |
| AC-09 | Foundation / Branch A1/A2 | BRANCH_MANAGER | Cross-branch ID/list/detail/write | Deny unassigned branch; assigned branches allowed | Mock/unit direct DTR, leave and employee checks pass | PASS (EXECUTED) | [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts) |
| AC-10 | Inventory / Branch A1/A2 | BRANCH_MANAGER/roles | Direct cross-branch overview/items/stock/movements/write | Reject before persistence | Unit test passes for all named endpoints | PASS (EXECUTED) | [inventory-branch-isolation.spec.ts](../../../application/api/src/inventory/inventory-branch-isolation.spec.ts) |
| AC-11 | Inventory / Company A/B | SUPER_ADMIN/IT_ADMIN/HR_ADMIN | Role with no branch assignment | No active branch access; no global leak from role name | Unit test rejects undefined all scope for inventory | PASS (EXECUTED) | [inventory-branch-isolation.spec.ts](../../../application/api/src/inventory/inventory-branch-isolation.spec.ts) |
| AC-12 | Modules / disabled company/branch | All roles | Disabled company or branch module | Fail closed on list/detail/write | Effective module code and unit tests pass static/mock behavior | PASS (STATIC + EXECUTED) | [effective-module.service.spec.ts](../../../application/api/src/foundation/permissions/effective-module.service.spec.ts) |
| AC-13 | Modules / company override | Any | Branch override enables module when company disabled | Must be denied | Resolver uses severity and company restriction as effective result | PASS (STATIC) | [effective-module.service.ts](../../../application/api/src/foundation/permissions/effective-module.service.ts) |
| AC-14 | Modules / dependencies | Any | Missing dependency or graph cycle | Fail closed | Unit tests pass | PASS (EXECUTED) | [effective-module.service.spec.ts](../../../application/api/src/foundation/permissions/effective-module.service.spec.ts) |
| AC-15 | Modules / Wind Down | Auth user | Reads existing workflows | Read only; create/ordinary mutation denied; permitted existing workflow completion only | Unit tests cover READ_ONLY/WIND_DOWN distinctions | PASS (EXECUTED) | [effective-module.service.spec.ts](../../../application/api/src/foundation/permissions/effective-module.service.spec.ts) |
| AC-16 | User overrides | SUPER_ADMIN/IT_ADMIN | Individual override for ordinary module | VIEW/EDIT/DENY persisted and audited; role ceiling enforced | Unit tests pass direct/bulk and audit behavior | PASS (EXECUTED) | [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts) |
| AC-17 | User overrides | EMPLOYEE/STAFF | Employee directory vs self portal | Directory denied, own portal/leave remains allowed | Unit test passes | PASS (EXECUTED) | [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts) |
| AC-18 | User overrides | SUPER_ADMIN | Override critical system permission | Deny | Unit test rejects critical override | PASS (EXECUTED) | [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts) |
| AC-19 | User overrides | IT_ADMIN | Modify own or unauthorized cross-branch/cross-company target | Deny | Unit tests pass self, branch and target guard cases | PASS (EXECUTED) | [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts) |
| AC-20 | Parent/child override | HR_ADMIN/EMPLOYEE | Parent DENY with child VIEW/EDIT | Parent deny remains absolute | Unit test parent deny propagates to nested reports | PASS (EXECUTED) | [module-access.service.spec.ts](../../../application/api/src/foundation/permissions/module-access.service.spec.ts) |
| AC-21 | User overrides | All | Revocation from active session | New request must remove override immediately | Service queries user overrides per guard; stale token has no override cache evidence | PASS (STATIC), live revocation BLOCKED | [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts) |
| AC-22 | Session | All | Session role/account/status changed | Existing session invalid or revalidated on next request | Mock/unit role/status/branch tests pass | PASS (EXECUTED) | [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts), [session.service.spec.ts](../../../application/api/src/foundation/auth/session.service.spec.ts) |
| AC-23 | Session | All | Expiry, altered claims and revoked session | Expired/revoked/tampered session denied | Unit tests pass | PASS (EXECUTED) | [session.service.spec.ts](../../../application/api/src/foundation/auth/session.service.spec.ts) |
| AC-24 | Session | BRANCH_MANAGER/HR_ADMIN | Legacy narrowed branch cookie | Recompute complete database assignment; do not trust old cookie claim | Unit test passes | PASS (EXECUTED) | [branch-access.spec.ts](../../../application/api/src/foundation/auth/branch-access.spec.ts) |
| AC-25 | Session | All | Permission change/deactivation in cached session | Revoke or recheck before authorization | Account status/role/branch rechecked; module override queried request-time | PASS (STATIC), live stale HTTP BLOCKED | [auth.middleware.ts](../../../application/api/src/foundation/auth/auth.middleware.ts), [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts) |
| AC-26 | Navigation | All | Direct protected URL and denied landing page | Server-independent redirect/deny; never rely only on hidden menu | Frontend unit tests pass route and landing behavior | PASS (EXECUTED) | `application/web/app/lib/*-access.spec.ts`, [authorized-workspace-page.tsx](../../../application/web/app/components/authorized-workspace-page.tsx) |
| AC-27 | Navigation/direct URLs | All | Direct URL cross-role/cross-module | API guard denies regardless of UI | Static route guard evidence; HTTP runtime BLOCKED | PASS (STATIC) |
| AC-28 | API routes | All | `RequirePermission` role/action/scope route metadata | Guard evaluates metadata plus module and branch | Route metadata inspection plus the focused AuthGuard spec passed in follow-up | PASS (STATIC + EXECUTED) | [auth.guard.spec.ts](../../../application/api/src/security/auth.guard.spec.ts) |
| AC-29 | Reports/exports/dashboards | HR/BRANCH_MANAGER/SUPER_ADMIN | List/export/report/dashboard module/branch scope | Use effective branch/module; direct branch export denied | Static analytics permission and branch filter evidence; live/export execution BLOCKED | PASS (STATIC) + BLOCKED runtime | [analytics-access.ts](../../../application/api/src/reporting/analytics-access.ts) |
| AC-30 | Reservation exports | Branch users | Reservation reports/settings/export and direct reservation IDs | Scope and module owner; cross-company and cross-branch deny | Static owner mapping; live and direct-ID HTTP BLOCKED | PASS (STATIC) + BLOCKED runtime | [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts), [effective-module.service.ts](../../../application/api/src/foundation/permissions/effective-module.service.ts) |
| AC-31 | CRM | STAFF/manager | Inquiry list/detail/write/export/reminder | Role/module/branch effective scope | Static module owner and role defaults; live HTTP BLOCKED | PASS (STATIC) + BLOCKED runtime | [module-registry.ts](../../../application/api/src/foundation/permissions/module-registry.ts) |
| AC-32 | HR/attendance/leave | EMPLOYEE/STAFF/manager | Own vs management resource IDs | Employee own ID allowed; management ID requires role/module/branch | Static self-resource exception and direct branch scope; live HTTP BLOCKED | PASS (STATIC) + BLOCKED runtime | [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts) |
| AC-33 | Public booking | Anonymous | Quote/cancellation/branches/spaces/availability/reservation | Public endpoints validate no-auth; no-store; public guard/rate limits | Static controller and prior public/guard unit evidence; live request BLOCKED | PASS (STATIC) + BLOCKED runtime | [public-booking.controller.ts](../../../application/api/src/operations/reservations/public-booking.controller.ts) |
| AC-34 | GBR company slice | Synthetic GBR company | Attendance/employees enabled only | Only hr.employees/hr.attendance company rows are enabled; no reset of later decisions | Migration unit and static SQL pass | PASS (EXECUTED) | [1796083201000-EnableGbrAttendanceModules.spec.ts](../../../application/api/src/database/migrations/1796083201000-EnableGbrAttendanceModules.spec.ts) |
| AC-35 | Two-company isolation | Synthetic Company A/B | Record IDs from Company B used by Company A | API must fail closed | No live seeded data test performed | BLOCKED | Isolated clone unavailable |
| AC-36 | Live direct URL/API matrix | Two companies, 2+ branches, six roles, public | Allowed/denied navigation/API/list/detail/write/export | Complete server-side matrix | Not run | BLOCKED | Environment constraint and user instruction |
| AC-37 | Live export/dashboard | Synthetic Company A/B | Export and dashboard branch/company/module parity | Export rows equal authorized server scope; no cross-company rows | Not run | BLOCKED | Environment constraint |
| AC-38 | Live stale-session revocation | Distinct users | Remove branch, role, status, module override or account session | Next request denied/recomputed immediately | Unit/static only | BLOCKED runtime | Environment constraint |

## 4. Defects

No runtime tenant escape or server authorization bypass was asserted. Static/unit evidence does not establish live HTTP isolation.
Correction: an earlier draft incorrectly stated that no standalone AuthGuard spec existed. [auth.guard.spec.ts](../../../application/api/src/security/auth.guard.spec.ts) exists and passed in the follow-up run; that draft finding is removed.

| ID | Severity | Title | Affected area | Evidence | Reproduction | Expected vs Actual | Impact | Recommendation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-D-001 | **High verification blocker** | Live role/company/branch isolation is unverified | API, web, booking, exports, dashboards | Active `mavic_db`; `DB_SYNCHRONIZE=true`; isolation unverified; user selected wait for sanitized clone. Prior reports 03/04/05 | Do not reproduce against `mavic_db`. On an approved clone, use two synthetic companies, four branches and role matrix, including direct URLs/API IDs and exports. | Expected: complete live allow/deny matrix and server-enforced isolation. Actual: only static and unit/mock evidence; no live runtime matrix. | Critical workflows, tenant escapes and revocation may remain undetected. | Provision/verify an isolated sanitized clone, synthetic tenants/accounts and module state, then rerun AC-35 through AC-38 and all direct resource IDs. |

## 5. Executed Verification

API focused command:

`cd application/api; bunx vitest run --maxWorkers=2 src/foundation/auth/branch-access.spec.ts src/foundation/auth/branch-selection.spec.ts src/foundation/auth/auth.controller.module-access.spec.ts src/foundation/auth/session.service.spec.ts src/foundation/permissions/effective-module.service.spec.ts src/foundation/permissions/module-access.service.spec.ts src/inventory/inventory-branch-isolation.spec.ts src/database/migrations/1796083201000-EnableGbrAttendanceModules.spec.ts`

- Exit: `0`
- Test files: `8 passed`
- Tests: `67 passed`

Web focused command:

`cd application/web; bunx vitest run --maxWorkers=2 app/lib/route-access.spec.ts app/lib/workspace-access.spec.ts app/lib/access-control.spec.ts app/lib/branch-access.spec.ts app/components/workspace-route-loading.spec.ts`

- Exit: `0`
- Test files: `5 passed`
- Tests: `17 passed`

Auth guard follow-up command from `application/api`:

`bunx vitest run --maxWorkers=2 src/security/auth.guard.spec.ts`

- Exit: `0`
- Test files: `1 passed`
- Tests: `26 passed`

No API or web service was started for this access-control retest. No live HTTP call was made. The prior API full suite in 02/05 remains historical evidence and is not reclassified as this report's runtime matrix.

## 6. Summary Counts

### Executed

| Status | Count |
| --- | ---: |
| PASS (EXECUTED) | 110 |
| FAIL | 0 |
| BLOCKED | 0 at unit execution level |
| NOT RUN | 0 |

The counts are test cases where Vitest reported pass: `67` API focused tests + `26` AuthGuard tests + `17` web tests.

### Static / matrix

| Status | Count |
| --- | ---: |
| PASS (STATIC) or static + executed PASS | 28 |
| PASS (STATIC) but live runtime BLOCKED | 11 |
| BLOCKED live matrix/runtime | 11 |
| NOT RUN | 0 |

Matrix counts overlap static and runtime checks; they are matrix coverage counts, not separate defects or test cases.

## 7. Remaining Risks

- Live cross-company and cross-branch authorization is not proven.
- Direct API IDs, list/detail/write paths and protected file/attachment routes were not exercised.
- Reports, exports and dashboards lack live filter/result parity evidence.
- Disabled module runtime mutations and wind-down existing-record exceptions lack live HTTP evidence.
- Individual override revocation and stale-session behavior lack live HTTP evidence.
- Public-booking live behavior remains blocked despite static/public unit controls.
- IT, HR and all-branch company semantics must be validated against synthetic Company A/B assignments, not only in-memory fixtures.
- No browser navigation/direct URL was used; frontend unit behavior is not live-browser evidence.

## 8. Retest Plan

1. Provision an approved disposable/sanitized clone with Company A and Company B, at least branches A1/A2 and B1/B2, and synthetic accounts for SUPER_ADMIN, IT_ADMIN, HR_ADMIN, BRANCH_MANAGER, STAFF, EMPLOYEE and public guest.
2. Set `DB_SYNCHRONIZE=false`; verify migration and module baseline, including the GBR-only attendance migration.
3. Execute single/multiple/ALL branch assignments and a finite, company-constrained IT scope; never infer ALL from a legacy flag.
4. Exercise navigation, direct URL, list, detail, create/update/delete, report, dashboard and export as both authorized and unauthorized users.
5. Repeat Company B record IDs, branch IDs, employee IDs, leave requests, reservations, inquiries, inventory movements and tasks against Company A identities.
6. Revoke role, status, branch assignment and user module override while retaining an already-issued session; verify the next request uses authoritative database state.
7. Verify disabled and READ_ONLY/WIND_DOWN modules for reads, writes, exports and existing-workflow completion.
8. Test public booking quote, branch/space/availability, reservation and cancellation with synthetic data only.
9. Report live HTTP statuses, route/endpoint, sanitized request shape and actual response; do not classify static/unit evidence as live PASS.

## 9. Release Boundary

- No release pass is implied.
- Critical live tenancy evidence is incomplete, so production release is **not approved** by this report.
- The unit/static controls show substantive implementation of branch revalidation, company module constraints and individual override guards.
