# MAVIC User Acceptance Test Report

**Date:** 2026-12-04  
**Revision inspected:** `33cba22` (`feature/new-update-branchs`)  
**Environment:** Windows; Bun 1.4.2; Node.js 24.19.0; local Next.js sites at ports 3000 and 3005  
**Scope:** Employee and manager self-service, HR attendance/DTR and leave, tasks/incidents, reservations/bookings, inquiries, inventory and system/access workflows  
**Safety:** No real credentials, employee/customer records, bookings, leave decisions, inventory movements, inquiries, notifications or incidents were submitted. Browser checks used public/local screens and synthetic fields. Database-backed or shared-data mutations were not executed.

## Stakeholder acceptance status

Actual business acceptance is **PENDING**. The AI agent can execute technical simulations and prepare scripts, but it cannot substitute for authorized employee, manager, HR, administrator or customer/stakeholder sign-off.

| Stakeholder | Required acceptance |
|---|---|
| Employee/Staff | Login, profile, own leave/attendance, tasks/incidents and public or staff reservation workflows |
| Branch Manager | Employee schedules/leave, tasks/incidents, scoped reservations and company/branch operations |
| HR Admin | Employees, attendance/DTR, leave policy/balances/approval, incident and reporting workflows |
| Super Admin / IT Admin | Accounts, branch/company scope, module access, system configuration and account security |
| Operations/Inventory staff | Inquiry, reservation, inventory catalog/stock/movement and company-specific procedures |
| Customer/Public representative | Public branch/space discovery, booking review, cancellation and payment instructions |

No stakeholder sign-off, approval or release decision is claimed.

## Verified business requirements

Scenarios were derived from the maintained implementation plans and current QA reports, including:

- [HRIS implementation plan](../../HRIS_IMPLEMENTATION_PLAN.md)
- [Leave user testing guide](../../LEAVE_USER_TESTING_GUIDE.md)
- [Attendance/DTR handover](../../DTR_ATTENDANCE_HANDOVER.md)
- [Client booking design](../../CLIENT_BOOKING.md)
- [Reservations design](../../RESERVATIONS_IMPLEMENTATION_DESIGN.md)
- [Inquiry management](../../modules/inquiry-management.md)
- [Inventory implementation plan](../../INVENTORY_IMPLEMENTATION_PLAN.md)
- [Tasks/incidents](../../TASKS_AND_INCIDENTS.md)
- [Simple incident workflow](../../INCIDENT_SIMPLE_WORKFLOW.md)

## Executed test matrix

### Execution commands

API role-aligned matrix:

```powershell
Set-Location application/api
bunx vitest run --maxWorkers=2 src/foundation/permissions/effective-module.service.spec.ts src/foundation/permissions/module-access.service.spec.ts src/hr/employees/employee.service.spec.ts src/hr/employees/employee-options.spec.ts src/hr/attendance/attendance.service.spec.ts src/hr/attendance/dtr.spec.ts src/hr/attendance/dtr-commit.spec.ts src/hr/leaves/leave-filing.spec.ts src/hr/leaves/leave.policy.spec.ts src/hr/leaves/leave-cancellation-review.spec.ts src/operations/reservations/reservation-management.service.spec.ts src/operations/reservations/public-booking.spec.ts src/operations/reservations/public-cancellation.spec.ts src/operations/reservations/manual-payment.security.spec.ts src/crm/inquiries/inquiry-management.spec.ts src/inventory/inventory.module.spec.ts src/inventory/inventory-branch-isolation.spec.ts src/work/work.policy.spec.ts src/work/incident-report.spec.ts src/notifications/notifications.module.spec.ts src/reporting/analytics.spec.ts src/system/system.module.spec.ts src/system/system-access.security.spec.ts
```

Result: 23 files passed, 251 tests passed, exit code 0.

Web role-aligned matrix:

```powershell
Set-Location application/web
bunx vitest run --maxWorkers=2 app/components/employee-employment-fields.spec.tsx app/attendance/attendance-schedule.spec.ts app/attendance/dtr-output-table.spec.tsx app/leave/filing-dates.spec.ts app/leave/balances.spec.tsx app/inquiries/inquiries.spec.tsx app/reservations/payment-verification-panel.spec.tsx app/components/workspace-notifications.spec.tsx app/work/task-overview.spec.tsx app/work/incident-workspace.spec.tsx app/analytics/overview.spec.tsx
```

Result: 11 files passed, 55 tests passed, exit code 0.

| ID | Module | Company/branch | Role | Scenario | Expected business outcome | Actual | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| UAT-01 | Login | Any | Anonymous | Open login and submit blank required fields | Clear work-email/password validation without authentication or account mutation | `Enter your work email.` and `Enter your password.` appeared; fields were marked invalid | PASS — BROWSER | `http://localhost:3000/login` |
| UAT-02 | Public booking | Mspaces Makati / synthetic | Customer | Browse public spaces and select a coworking space | Location, space type, capacity and availability controls are understandable | 3 spaces were visible; Coworking (Half day) offered 20 capacity and entered booking details | PASS — BROWSER | `http://localhost:3005/` and `/book` |
| UAT-03 | Public booking | Mspaces Makati / synthetic | Customer | Choose a valid start and end time | Booking time options follow operating hours and no invalid submission is allowed | 5:00 PM selected; end options began at 5:30 PM and ended at 7:00 PM; `0.5–2.0 hrs` options displayed | PASS — BROWSER | Synthetic `/book` draft only |
| UAT-04 | API functional rules | Synthetic | Employee/Manager/HR | Employee, attendance, DTR, leave, reservations, inquiries, inventory and work policies | Core rule helpers preserve valid workflow outcomes and reject invalid transitions | 23 API files passed; 251 tests passed; 0 failed | PASS — EXECUTED UNIT | Role-aligned Vitest matrix |
| UAT-05 | Web functional rules | Synthetic | Employee/Manager/HR | Employment fields, attendance, DTR, leave, inquiries, reservations, notifications, tasks/incidents and analytics | Component behavior and presentation match current implemented rules | 11 web files passed; 55 tests passed; 0 failed | PASS — EXECUTED UNIT | Role-aligned Vitest matrix |
| UAT-06 | Employee leave filing | Synthetic active employee | Employee | Check eligible paid/unpaid types and submit a future request | Credits preview, pending reservation and request history reflect the filing; no unauthorized deduction | The leave filing/policy specs in UAT-04 passed; no live request or credit ledger mutation | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 leave-filing and leave-policy specs |
| UAT-07 | Leave approval | Synthetic branch | Manager/HR/Super Admin | Approve or reject one pending request | A different authorized reviewer completes one decision; usage/reservation/attendance/history remain consistent | Unit rules passed; no live approval or ledger/DTR update | PASS — EXECUTED UNIT / LIVE BLOCKED | Prior leave rules and UAT-04 matrix |
| UAT-08 | Attendance/DTR | Synthetic branch employee | HR/Manager | Import, reconcile and approve a payroll-input period | Approved totals use saved sources/schedules; unresolved or locked rows do not become payable totals | Unit rules passed; no real workbook, payroll or DTR state changed | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 DTR specs |
| UAT-09 | Employee lifecycle | Synthetic branch | HR/Admin | Create/update employee and account independently | One employee identity, branch assignment and account relationship remain consistent | Unit rules passed; no real employee/account change | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 employee specs |
| UAT-10 | Task completion | Synthetic branch | Assignee/Manager | Start, report progress, submit review and obtain independent acceptance | One task history/progress is updated; independent manager accepts or requests changes | Unit rules passed; no live task or notification | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 work-policy specs |
| UAT-11 | Incident | Synthetic branch | Reporter/Manager/Reviewer | Submit, review, clarify, decide or close within privacy audiences | Reporter/subject/reviewer receive only authorized content; terminal states are read-only | Unit rules passed; no live incident, evidence or notification | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 incident specs |
| UAT-12 | Reservation | Synthetic branch/space | Staff/Manager | Create valid booking and conflict/overlap checks | A conflict cannot create duplicate availability; valid changes preserve one reservation | Unit rules passed; no live reservation | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 reservation specs |
| UAT-13 | Public cancellation/payment | Synthetic reference | Customer/Staff | Cancel or verify payment | Mismatch is non-disclosing; review/update occurs once and does not expose another customer | Unit/security rules passed; no live payment, email or booking | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 public-cancellation/manual-payment specs |
| UAT-14 | Inquiry | Synthetic handling branch | Staff/Manager | Create, follow up, change status and convert with evidence | Handling branch and version rules preserve one inquiry history; conversion is scoped and idempotent | Unit rules passed; no live inquiry or reservation link | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 inquiry specs |
| UAT-15 | Inventory | Synthetic branch/item | Inventory/Manager | Create catalog item, receive and issue stock | Stock is nonnegative, branch-scoped and one movement/audit record is created per idempotent action | Unit rules passed; no real stock or movement changed | PASS — EXECUTED UNIT / LIVE BLOCKED | UAT-04 inventory specs |
| UAT-16 | Inventory later milestones | Any | Operations | Transfer, purchasing, counts, reconciliation, custody or expanded valuation | These are later milestones and are not represented as complete | Not implemented in the current milestone inventory | NOT RUN / N/A | Inventory implementation plan |
| UAT-17 | Admin configuration | Synthetic company/branch | Super Admin/HR | Configure module access, policies, branches and accounts | Scope and module state are authoritative; no role or cross-company expansion | Static/unit evidence exists; no live administrator mutation | BLOCKED | Existing access-control/functional reports |
| UAT-18 | Cross-company isolation | Company A/B; Branch A1/A2/B1 | All roles | Use another company's or branch's direct IDs, lists and exports | Every read/write/export denies unauthorized company and branch | No live isolated database or HTTP matrix executed | BLOCKED | Existing access-control report |
| UAT-19 | Live leave lifecycle | Synthetic employee/HR/Manager | Employee + reviewer | Request, reserve, approve/reject/cancel and reconcile balance/DTR | One approval, correct ledger/attendance result, notifications and report totals | Not executed with persisted synthetic records | BLOCKED | Requires isolated database and synthetic accounts |
| UAT-20 | Live public booking | Synthetic branch/room/customer | Customer + staff | Search, availability, review, submit, payment instructions and staff processing | Booking, payment state and notifications complete once | Browser reached availability; submission deliberately not executed | BLOCKED | No approved isolated mutation target |

## Stakeholder UAT scripts

### UAT-S1 Employee daily start

1. Sign in with the employee synthetic account.
2. Open My Portal/My Profile and confirm name, employee branch and profile image.
3. Open Attendance and confirm the current schedule and own DTR/records only.
4. Open My Leave and confirm eligibility and available credit.
5. Open Tasks and complete only a task assigned to the account.
6. Open Notifications and follow an authorized task/leave link.

Acceptance:

- Identity and branch are correct.
- No another employee's attendance, leave or DTR record is exposed.
- Navigation and actions complete without page-level or horizontal overflow.

### UAT-S2 Employee leave lifecycle

1. Use a future working date and a distinct paid leave type.
2. Record the starting available/pending/usage balances.
3. Submit one request with a clear UAT reason.
4. Confirm PENDING and paid-credit reservation.
5. As a different authorized reviewer, approve once.
6. Confirm approved usage, released reservation, history, notification and matching DTR effect.
7. Repeat independently for rejection and, where policy allows, cancellation.

Acceptance:

- The same credit is not deducted twice.
- The request, ledger, DTR and report show the same outcome.
- Own request, insufficient credit and unrelated-branch cases behave safely.

### UAT-S3 HR attendance/DTR

1. Select an authorized branch and save a documented schedule/policy baseline.
2. Preview a synthetic attendance import.
3. Review unmatched employees, missing punches and unresolved exceptions.
4. Commit only valid synthetic rows.
5. Save or approve the intended payroll cutoff.
6. Export XLSX/CSV and compare totals with the review ledger.
7. Reopen only for a documented correction and verify audit/revision behavior.

Acceptance:

- Unresolved rows never become payroll totals.
- A protected period cannot be changed silently.
- The branch, employee filter and export totals agree.

### UAT-S4 Manager tasks/incidents

1. Assign one synthetic task to an authorized employee.
2. Employee starts and submits progress.
3. Manager requests one change, then accepts a later completion.
4. Report one synthetic incident and follow only the authorized audit/response path.
5. For disciplinary action, confirm separate authority is required and no payroll/attendance effect occurs automatically.

Acceptance:

- Only authorized participants see confidential incident content.
- The task/incident history is one append-only outcome.
- Closed records are not editable.

### UAT-S5 Public/customer booking

1. Open the public portal in one browser profile.
2. Search by branch and public space type.
3. Choose a synthetic date and 30-minute-compatible time.
4. Enter synthetic customer details and proceed to review.
5. Do not submit unless the target and payment workflow are explicitly approved as a safe UAT environment.

Acceptance:

- Available choices are accurate and clearly priced.
- Required and invalid fields are explained.
- Review shows no private event details.
- Submit/cancel/payment outcomes agree after an approved live UAT run.

### UAT-S6 Staff reservation/inquiry

1. Authorized staff opens Reservations for a permitted branch.
2. Create a synthetic valid booking and verify capacity/conflict behavior.
3. Open Inquiries and create, assign, follow up and close one synthetic inquiry.
4. If approved, connect the inquiry to a synthetic reservation using the scoped conversion workflow.
5. Confirm duplicate/retry behavior does not create two bookings or two inquiry conversions.

Acceptance:

- Branch scope and module permissions match the role.
- One reservation/conversion outcome exists.
- Cancellation/payment/review actions retain an audit trail.

### UAT-S7 Inventory

1. Create or select a synthetic item and category.
2. Receive stock at the permitted branch.
3. Retry the same movement key and confirm no duplicate stock change.
4. Issue within available quantity.
5. Attempt an overissue and unauthorized branch movement.
6. Review the movement ledger.

Acceptance:

- Stock is never negative.
- Retry is idempotent.
- Unauthorized branch/rank attempts fail.
- Movement history cannot be silently rewritten.

### UAT-S8 Administrator and access control

1. Use an approved synthetic company/branch/role matrix.
2. Test Super Admin, IT Admin, HR Admin, Branch Manager, Staff and Employee.
3. Open direct links and call direct API/resource IDs for allowed and denied targets.
4. Test module disabled/READ_ONLY states and individual overrides.
5. Change or revoke a session role/branch/override and retry the same operation.

Acceptance:

- Hidden UI does not grant access.
- Cross-company and cross-branch direct resources fail.
- Revocation takes effect on the next request.
- IT, Employee and Staff receive no unintended HR, incident or payroll access.

## Defects and validation blockers

| ID | Severity | Title | Affected area | Evidence | Expected vs actual | Impact | Recommendation |
|---|---|---|---|---|---|---|---|
| UAT-D-001 | High verification blocker | Live stakeholder workflows are not yet executable in an approved isolated target | Leave, attendance, reservations, inquiries, inventory, accounts and incidents | No isolated database, synthetic user/role matrix or approved live mutation environment was available | Unit/browser navigation passes, but real persisted business outcomes remain unexecuted | HR, managers and authorized staff cannot complete final business acceptance | Provision a disposable staging database and synthetic role fixtures; run UAT-S1 through UAT-S8 with witnesses |
| UAT-D-002 | Medium scope blocker | Public booking submission was not executed | Customer booking/payment workflow | Public browser reached availability; no submission was made | Search and availability passed; payment/reservation receipt and staff processing remain unexecuted | End-to-end customer acceptance remains pending | Run UAT-S5 only in an approved synthetic Mspaces/staging target |
| UAT-D-003 | Medium scope limitation | Inventory later milestones are not implemented | Transfers, purchasing, counts, custody and reconciliation | The maintained inventory plan marks them later/not started | Current acceptance must stop at the implemented catalog/stock/movement foundation | Stakeholders should not assume those procurement workflows exist | Add a separate UAT after later milestones are authorized and implemented |

No new product defect was asserted. UAT-D-001 and UAT-D-002 are environment/scope blockers; UAT-D-003 is an explicit phase boundary.

## Summary

- Executed browser observations: 3 PASS.
- Executed unit/component test files: 34 PASS across API and web (306 tests total).
- API matrix: 23 files and 251 tests passed.
- Web matrix: 11 files and 55 tests passed.
- Live/isolated database and browser mutation scenarios: 4 BLOCKED (UAT-17 through UAT-20); 1 NOT RUN / N/A (UAT-16).
- Application code repair: **No confirmed UAT defect required a code change**. Remaining items require an approved synthetic/staging environment or stakeholder confirmation.

## Business readiness

**Technical readiness:** Conditioned/Pending  
**Human UAT readiness:** Pending

Reasons:

- 251 focused API tests and 55 focused web tests pass.
- Public login required-field behavior and public booking browse/availability behavior pass in the browser.
- Existing unit/component evidence covers employee, attendance/DTR, leave, work, reservations, inquiries, inventory and access policy.
- Live leave approval, payroll/DTR period, employee/account changes, reservation submission, inquiry conversion, inventory movement and incident decision were not executed.
- No approved stakeholder witnessed and signed the scripts.

Recommended decision:

- **Do not mark business ready for production.**
- Do proceed with stakeholder UAT once a disposable/staging environment and synthetic role fixtures are approved.
- Keep DTR statutory/payroll, real payroll valuation and other later HRIS phases outside the current Phase 1 acceptance unless separately requested and documented.

## Human acceptance record

| Stakeholder/role | Name | Date | Scenario IDs | Result | Comments/signature |
|---|---|---|---|---|---|
| Employee/Staff | Pending | Pending | UAT-S1, UAT-S2 | Pending | No AI sign-off |
| Branch Manager | Pending | Pending | UAT-S2, UAT-S4, UAT-S6 | Pending | No AI sign-off |
| HR Admin | Pending | Pending | UAT-S2, UAT-S3, UAT-S8 | Pending | No AI sign-off |
| Super Admin / IT Admin | Pending | Pending | UAT-S8 | Pending | No AI sign-off |
| Inventory/Operations Staff | Pending | Pending | UAT-S7 | Pending | No AI sign-off |
| Public/customer representative | Pending | Pending | UAT-S5 | Pending | No AI sign-off |
