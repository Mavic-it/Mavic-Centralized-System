# MAVIC Regression QA Report

**Date:** 2026-12-04  
**Revision inspected:** `33cba22` (`feature/new-update-branchs`)  
**Target branch comparison:** `origin/main` (33cba22) to the current worktree  
**Environment:** Windows; Bun 1.4.2; Node.js 24.19.0; Vitest 4.1.11  
**Worktree:** Dirty. The current branch has no committed diff against `origin/main`; 47 tracked entries and 4 untracked entries are uncommitted. Existing and unrelated changes were preserved.

## Scope and limitations

This report reviews the current Git worktree diff against `origin/main`, current test inventory, and previous QA reports 01-12. Report 09 and 13 were not present. Browser/database live testing was limited to existing environment evidence: no shared or production database mutation, live role matrix, browser E2E submission, or data-dependent booking submission was performed.

Database-backed API tests were disabled with the same explicit database-test environment flags used by prior automation QA. No migration or database file is changed in this diff.

## Changed-feature impact

| Area | Changed surface | Shared dependencies | Impact |
|---|---|---|---|
| System modules | Removed system-module controller/service/UI routes and module-registry entry; removed module routes and proxy pages | `foundation.module.ts`, company service, module registry, app shell/navigation, module-access permissions | Medium: navigation/API compatibility and Super Admin module behavior require retest |
| User profile and account menu | Added `GET /users/identity` and identity response fields; profile controller/service specs updated; new account-menu components | Authentication session, employee/profile records, profile picture service | Medium: login shell, account identity, profile picture fallback, and profile routes |
| Reservations and booking | Removed buffer expansion behavior, changed public room capacity output to buffer 0, updated reservation management and public booking specs | `booking-capacity.ts`, public booking service, reservation management, rooms, payment/availability flows, public web proxy | High: booking slot conflicts, coworking capacity, blocked intervals, public availability and reservation writes |
| Notifications | Updated workspace notification destination parsing and incident notification text | App shell, notification inbox, incident/work flows | Medium: notification links, destination behavior and incident messages |
| Work and incidents | Updated incident workspace, work service notification text, incident overview/detail/presentation, task export PDF | Work API, task export, notifications, incident UI | Medium: incident workflows, export behavior, task presentation |
| Leave | Updated personal overview, workspace, styles and leave UI specs | Leave API, auth/workspace access, shared form/table components | Medium: leave navigation, balances, filing and table presentation |
| People/employee | Updated people workspace and employee emergency/work-schedule presentation | Profile APIs, employee API, shared account/profile components | Medium: employee directory, emergency contacts and schedules |
| Inventory | Updated inventory workspace and added inventory category options implementation/spec | Inventory API, branch access, shared workspace/table components | Medium: category selection and inventory navigation |
| Shared navigation/loading | Updated app shell, page loading, organization loading, workspace notifications | Route access, module permissions, login/session state | High: navigation and route availability across modules |

## Test matrix

| ID | Module / scope | Scenario | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| RG-01 | API unit/mocked suite | Existing critical API and changed-module tests | Suite completes without functional failures | 105 files passed, 18 skipped; 714 tests passed, 125 skipped; exit 0 | PASS (EXECUTED) | API Vitest run with database flags false |
| RG-02 | API typecheck | Source and test TypeScript contracts | No repository API type errors | Exit 0 | PASS (EXECUTED) | `bunx tsc --noEmit -p tsconfig.json` |
| RG-03 | Web complete suite | Existing web component/unit tests | Suite completes without functional failures | Full rerun after timeout repair: 96 files passed; 383 tests passed; exit 0 | PASS (EXECUTED) | `application/web` Vitest run with 2 workers |
| RG-04 | Web lint | Web application static analysis | No blocking lint errors | Exit 0 | PASS (EXECUTED) | `bun run lint` |
| RG-05 | Public booking | Booking draft, validation, key, storage and phone accessibility suites | Previously fixed F1 phone association and storage behavior remains correct | 12 tests passed; 0 failed | PASS (EXECUTED) | `node --test` in `application/client-booking` |
| RG-06 | Public booking typecheck | Public booking source typing | No TypeScript errors | Exit 0 | PASS (EXECUTED) | `bun run typecheck` |
| RG-07 | Reservation capacity | Room/block/booking overlap and coworking seat peak | Capacity and conflict calculations remain correct | Mocked/unit suite passed within RG-01, including public reservation specs | PASS (EXECUTED) | API Vitest suite |
| RG-08 | Login/session/profile | Identity endpoint, account menu and profile behavior | Active authenticated account resolves, stale/unauthorized identity fails | Not executed over HTTP; existing unit suite covered profile behavior | BLOCKED | No verified isolated live API/database |
| RG-09 | Permissions/module access | Removed system-modules route versus module registry/navigation | UI and server routes fail consistently, without stale links or permissions | Static diff reviewed; no live role matrix executed | BLOCKED/PARTIAL | Worktree diff + existing access-control report |
| RG-10 | Database-backed API | Reservations, branches, employees, work, migrations and tenant persistence | Synthetic data persists without cross-company/branch leakage | Not run | BLOCKED | Database isolation is not verified for this run |
| RG-11 | Browser E2E | Login, navigation, leave, incident, inventory, reservation and booking workflows | Critical workflows operate end-to-end | Not run | NOT RUN | No Playwright/Cypress suite or approved browser fixture was available |

## Previously fixed defect retest

| Prior finding | Current result | Status |
|---|---|---|
| Public booking F1: phone error not associated with the field | Inline phone error association, `aria-invalid`, `aria-describedby`, and invalid-submit focus are covered by the 12-test booking suite | PASS |
| Reservation calendar waterfall: independent loads were awaited serially | Source change remains in the worktree; API mock suite passed, but no current browser resource timing was executed | PARTIAL/NOT LIVE |
| Workspace employee-directory retry/connection recovery | Source/spec diff reviewed; no live browser retest performed | NOT RUN |
| Security password reset/change process-local counters | No security source changed in this diff; prior focused security evidence remains static/executed evidence, not a live re-execution | NOT RERUN |
| API lint warning remediation | API suite and strict typecheck pass; no API lint rerun in this report | NOT RERUN |
| Inquiry migration NOT VALID constraints | No migration changed in this diff; migration constraints remain a prior database release risk | NOT RERUN |

## Defects

| ID | Severity | Title | Affected area | Evidence | Reproduction | Expected vs actual | Impact | Recommendation |
|---|---|---|---|---|---|---|---|---|
| RQ-D-001 | Low | Full web suite timed out in two static coverage tests | `form-field-standard.spec.tsx`, `drawer-headers.spec.ts` | Initial full run timed out; the two files passed on isolated rerun, and the repaired full run passed 383/383 | Run web Vitest with 2 workers | Expected assertions complete; actual test runner timeout at 15 and 5 seconds before repair | The timeout indicated suite/resource sensitivity and could hide regressions in a cold or overloaded CI runner. | RESOLVED: set the web Vitest test timeout to 60 seconds in `application/web/vitest.config.mts`; rerun the complete suite successfully |
| RQ-D-002 | Medium verification risk | Live login, permissions and profile identity not verified | Auth, app shell, account menu, module access | No isolated live API and synthetic role matrix run | Requires verified disposable database/accounts | Expected live identity and permission behavior; actual HTTP behavior unexecuted | Critical login/navigation authorization could drift despite passing unit tests | Run a synthetic role/company/branch matrix against an isolated database |
| RQ-D-003 | Medium verification risk | Live public reservation workflow not verified | Public booking, capacity, payments, cancellation | Public suite passed unit-level checks; browser no-spaces and live database conditions remain blocked | Requires synthetic room/branch and disposable DB | Unit behavior passes; live availability and booking persistence unverified | Capacity races or booking/payment regressions could remain hidden | Retest against synthetic branch/rooms with mocked/stubbed payment and email |

No new production defect is asserted for RQ-D-002 or RQ-D-003; these are verification blockers.

## Shared components and dependencies

- Shared application shell and workspace route-loading components affect every protected module.
- Shared profile/account identity is consumed by app shell, account menu and employee/profile surfaces.
- Shared notification destination and workspace notification components affect incidents, work, leave and reservations.
- Shared form/table/loading/modal styles affect employee, leave, inventory and reservation interfaces.
- Shared API `AuthGuard`, module permission metadata, branch/company scope and profile services affect login and authorization behavior.
- No migration or schema definition changed in the reviewed diff. Reservation capacity logic changed without database schema edits.

## Summary

- Executed suites: API PASS 714 passed / 125 skipped; web PASS 383/383 after adding the 60-second test timeout; public booking PASS 12/12.
- Static/executed gates: API strict typecheck PASS; web lint PASS; public booking typecheck PASS.
- Not run: live HTTP authorization/tenant matrix, database-backed API/E2E, browser E2E, live reservation workflow, live profile identity and migration rollback.
- Blocked: live role/company/branch testing and database-backed tests because an isolated approved target was not run in this session.
- Residual risks: the removed system-module UI/API may leave stale route assumptions; reservation capacity behavior changed and needs isolated API/browser coverage.

## Retest recommendations

1. Keep the full web suite and 60-second test timeout in CI; investigate further only if a static scan exceeds the new 60-second limit or is consistently much slower.
2. Run login, logout, identity, module navigation and role/branch denial tests against a disposable database with synthetic companies, branches and users.
3. Exercise public and managed reservation creation, coworking seat peaks, overlapping blocks/bookings, cancellation and payment hold expiry against synthetic records.
4. Browser-retest account menu, employee emergency contacts/work schedule, leave workspace, inventory category options, incident detail/export and reservation loading.
5. Re-run database migrations and database-backed Vitest/E2E suites only in the approved disposable database.
6. Do not mark live authorization, database persistence, migration or browser workflows as passed until they are executed.
