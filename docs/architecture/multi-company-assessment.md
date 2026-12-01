# Multi-company assessment

Status: foundation implementation in progress; production branch ownership remains unverified. The attached MAVIC master prompt is the target contract. This document records the existing implementation and the safe migration boundary.

## Implemented foundation and verification (2026-11-29)

- Added a forward-only company foundation migration with company membership, a system module registry, hard dependencies, company/branch module states and nullable branch ownership. Mspaces receives legacy module defaults only for its two known seeded branch IDs. GBR is created without inferred branch ownership or enabled modules.
- Added company CRUD, explicit unmapped-branch assignment, company membership changes, module configuration and impact checks. Company and branch module saves require the version last read by the administrator; stale saves return a conflict and prompt a refresh. The System Modules page exposes platform availability and dependency metadata. The Companies page offers company, branch, module and account administration with search and status controls.
- Workspace sessions revalidate branch grants and company membership. The workspace switcher groups authorized branches by company. API permission keys and central module checks narrow business module access; analytics and public booking paths also apply availability filters.
- Branch lookup now intersects company membership before returning grants to background workers and password actions. Inquiry preferred branches must share the handling branch's verified company, and reservation conversion refuses an inquiry from another company.
- Assigning an unmapped branch grants company membership only to accounts explicitly linked to that branch. A legacy `ALL` branch setting cannot silently grant access to the newly assigned company. The employee branch integration fixture now covers company membership, cross-company exclusion and session revocation after a grant change.
- IT Admin account listing now uses its authorized branch set, and scoped account responses omit branch labels outside the viewer's branch set. Account branch labels themselves use the target account's active company memberships; a legacy `ALL` setting no longer displays another company's branches. The account-list and rollback-only branch-label tests pass.
- IT Admin account creation, credential regeneration, status, role, deletion and administrator branch-grant edits now require the target branch to be in its current company-authorized scope. Account creation checks the linked employee's derived branch inside its transaction; credential regeneration rechecks the locked account row; status changes use a branch-conditional write; role changes recheck the locked account and employee destination; deletion uses a branch-conditional final write. Password reset queues and direct review actions use company-authorized scope; reset notifications go only to Super Admins and IT Admins who belong to the request branch's active company. A rollback-only PostgreSQL check verifies notification recipients for a company branch and a branchless account. Other account and module actions still require a systematic transaction-level access audit.
- Module permission previews and edits now deny branchless targets to IT Admins. A legacy `allBranches` flag with no finite branch IDs no longer opens module permission administration globally. Direct and bulk writes recheck the locked target account branch before changing permissions; the 14 module-access service checks include a concurrent branch-change simulation. A broader review is still needed for targets whose employee branch and account branch differ before the unified branch migration.
- The read-only local mapping report found four branches: the two historical Mspaces IDs are mapped, while GBR (`b71b515b-1221-4ada-8cff-cbd1ecd27d92`) and Mspaces Alabang (`d6076768-82d9-43cf-b1f7-7cb32c36ea12`) remain unmapped. Neither unmapped branch has a direct record in the report's account, employee, attendance, leave, task, incident, reservation, inquiry, inventory item or asset tables in this local database. The report now shows direct branch counts for each available table. These names and counts do not establish ownership; an administrator must confirm and assign both. The report says `readyForRequiredCompanyConstraint: false`.
- Frontend TypeScript and web production build passed before the latest backend changes. The API Nest build passed after the module permission changes. The combined authorization regression passed 89 tests across nine files, including the rollback-only company migration, unified employee branch, account-label and reset-notification checks. Earlier checks included 53 focused API tests, 21 public booking/manual payment PostgreSQL tests, 21 inquiry PostgreSQL tests and the administrator branch-access test. The full API test-file TypeScript check has older errors across many existing spec files; Nest build compiles the application.

## Remaining before production activation

1. Confirm ownership for the two unmapped branches found in the local report and explicitly assign them; repeat the read-only report against each deployment before a required company constraint. A database backup and staging rehearsal are required before the forward migration reaches production.
2. Complete module templates, Company Admin role and role limits, fuller System Modules maintenance, dynamic dashboards and notifications, and systematic cross-company relation-ID checks across every business module and bulk/export/background path. Current code is a foundation, not full master-prompt acceptance.
3. Expand integration tests for cross-company denial, read-only and wind-down actions on each module, public booking lifecycle, report scoping and workspace refresh. Test a production-like migration with actual data before making `branches.company_id` mandatory.

## Existing system

- `application/api` is a NestJS REST API using TypeORM migrations and PostgreSQL. `application/web` is the internal Next.js workspace. `application/client-booking` is the separate public reservation site.
- `branches` is currently the organization root. Users and employees have a primary `branch_id`; administrator access also uses `user_branch_access` and the `employee_branch_access` view. `selectedBranchScope` supplies finite branch IDs or an unbounded legacy administrator scope.
- Session payloads and `/auth/me` contain branch selection and effective user module permissions. They do not contain company identity. `AuthGuard` resolves API paths against the code-defined `MODULE_PERMISSION_REGISTRY`; `user_module_permissions` controls individual overrides. The sidebar uses a static navigation tree filtered by `/auth/me` permission keys.
- Every major business area is already branch-linked: employees, attendance, leave, tasks, incidents, rooms/reservations, customers/inquiries, inventory/assets, analytics, notifications and audit. Several tables use indirect ownership through employee, room, request, or reservation IDs. The public booking API is under `/public/booking` and receives branch IDs from clients.
- HR reporting work is in progress under the existing HRIS Phase 1 boundary. Organization work must not implicitly start later HRIS workflows.

## Trust boundaries and gaps

1. A branch may be in a user's selection but have no verified company owner. Its company must never be guessed from its name. The two Mspaces branches have stable IDs in a historical seed migration; GBR's live identifier is not known from source.
2. `allBranches` currently spans every active branch. A company selection must intersect this with the user's authorized branches on the server; a client-supplied company ID cannot grant access.
3. Individual `user_module_permissions` can grant a module even when it is unsuitable for a company. Platform, company and branch availability must be evaluated before individual grants, for both API and sidebar responses.
4. Aggregate reports and background jobs can read multiple branches. A route guard alone cannot safely restrict an aggregate if a disabled branch is still included in the service query. The request's effective branch scope must be finite when availability differs.
5. Public booking uses `@Public()`, so the normal guard does not protect it. Its branch listing, quote, availability, reservation creation, payments and cancellation flows require direct module and branch checks.
6. Cross-branch relation IDs (employee, room, inquiry, inventory item) must be checked against the effective branch/company in service transactions, including import/export and bulk paths.

## Safe migration contract

- Add companies and nullable `branches.company_id`, plus module registry/configuration tables, by forward-only migration. Preserve all existing IDs, records and permissions.
- Do not infer GBR ownership from a name or apply example module defaults to production. Produce a read-only unmapped-branch report and require an explicit company assignment for every ambiguous branch.
- Keep ownership nullable until mapping and data counts are verified. Block company-scoped access to unmapped branches during activation; do not silently put them in a different company.
- The additive schema can be deployed independently. Activation of restrictive enforcement requires a verified mapping and a tested backfill on staging. No production migration or data rewrite is part of repository implementation.

## Module inventory and intended scope

| Area | Current ownership | Integration point |
| --- | --- | --- |
| Employees / HR | primary and work branches, employee-linked requests | employee service, attendance, leave, HR reports |
| Tasks / incidents | branch and assignee references | work services and notifications |
| Reservations / public booking | branch, room, customer and payment records | reservation services and every public booking endpoint |
| Inquiries / CRM | branch plus preferred branches and reservation link | inquiry service, import/export, conversion |
| Inventory / assets | branch balances and movements | inventory services and reports |
| Overview / analytics / reports | selected branch scope | aggregation queries and exports |
| Users / module access / branches | global and branch admin scope | authorization guard, session, `/auth/me`, workspace navigation |

## Acceptance gates

The implementation is complete only after company CRUD, branch assignment, module configuration and effective access are wired across API, internal workspace and public booking; unknown ownership fails closed; migrations are tested without data loss; focused cross-company tests and both builds pass. Record counts and actual GBR mapping need a database verification report before production activation.
