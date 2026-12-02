# Drawer header audit

Completed 2026-12-02. Reviewed all 56 shared modal declarations: 43 right-side drawer declarations across 25 files and 13 explicit centered dialogs. Reservation also has five local variants using the audited shared wrapper. Searches for native dialogs, dialog roles, portals and fixed panels found no additional right-side modal drawer implementation; notifications use an anchored popover and the mobile navigation is a separate left-side panel.

Every drawer now marks its actual header with data-drawer-header. Nested frames are explicit, so header spacing no longer depends on a standard form being present. Shared desktop headers use 18px vertical / 24px horizontal padding, 24px titles, a bottom divider and a close action. Mobile uses 16px padding. Frame offsets cancel outer padding to avoid doubling the header inset. Busy close actions stay disabled.

| Source | Drawer declarations |
| --- | ---: |
| application/web/app/(workspace)/inventory/workspace.tsx | 6 |
| application/web/app/analytics/overview.tsx | 1 |
| application/web/app/attendance/dtr-import.tsx | 1 |
| application/web/app/attendance/dtr-review.tsx | 1 |
| application/web/app/attendance/official-business/request-drawer.tsx | 1 |
| application/web/app/attendance/official-business/request-form.tsx | 1 |
| application/web/app/branches/components/branch-delete-dialog.tsx | 1 |
| application/web/app/branches/components/branch-form-dialog.tsx | 1 |
| application/web/app/components/account-branch-dialog.tsx | 1 |
| application/web/app/components/account-credential-email.tsx | 1 |
| application/web/app/components/admin-branch-access-dialog.tsx | 1 |
| application/web/app/components/employee-documents-section.tsx | 1 |
| application/web/app/components/password-reset-queue.tsx | 1 |
| application/web/app/components/people-workspace.tsx | 7 |
| application/web/app/inquiries/inquiry-detail.tsx | 1 |
| application/web/app/inquiries/inquiry-form.tsx | 1 |
| application/web/app/inquiries/inquiry-import.tsx | 1 |
| application/web/app/inquiries/workspace.tsx | 1 |
| application/web/app/leave/balances.tsx | 4 |
| application/web/app/leave/request-drawer.tsx | 1 |
| application/web/app/leave/request-form.tsx | 1 |
| application/web/app/leave/settings.tsx | 2 |
| application/web/app/reservations/payment-verification-panel.tsx | 3 |
| application/web/app/reservations/workspace.tsx | 1 |
| application/web/app/work/workspace.tsx | 2 |

Special cases corrected: attendance preview and inquiry bulk actions had bare headings; payment review loading and error states had no header. Headers missing a close action now have a labeled close button. Existing centered dialogs retain their presentation.

Validation: drawer coverage regression test checks every declaration for an explicit header and close action. TypeScript, changed-file ESLint, CSS parsing, diff checks and 34 focused tests passed. Live browser visual verification could not run because the browser runtime reports no available browser.

HRIS Phase 1 remains active; no later phase or business workflow was started.
