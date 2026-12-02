# Shared table design audit

2026-12-02. Audited all 33 native tables in 28 source files, including skeletons: 30 standard, one dense attendance output and two weekly schedule matrices. No additional ARIA table/grid implementations were found.

One shared stylesheet applies theme-aware headers, body typography, cell spacing, neutral dividers, scroll frames, keyboard focus and pagination spacing. Modules keep their column widths, actions, sorting, selection, status indicators, grouped headers and responsive card transformations. Schedule matrices retain their day/time layout; dense attendance output retains compact grouped cells. Inquiry first-column sizing now only applies to checkbox cells.

| Source | Variant |
| --- | --- |
| application/web/app/(workspace)/inventory/workspace.tsx:596 | standard |
| application/web/app/analytics/charts.tsx:124 | standard |
| application/web/app/analytics/overview-charts.tsx:156 | standard |
| application/web/app/analytics/panel.tsx:16 | standard |
| application/web/app/analytics/panel.tsx:40 | standard |
| application/web/app/attendance/dtr-import.tsx:607 | standard |
| application/web/app/attendance/dtr-import.tsx:691 | standard |
| application/web/app/attendance/dtr-ledger.tsx:164 | standard |
| application/web/app/attendance/dtr-output-table.tsx:69 | dense |
| application/web/app/attendance/dtr-workspace.tsx:494 | standard |
| application/web/app/attendance/weekly-work-roster.tsx:251 | matrix |
| application/web/app/attendance/workspace.tsx:1071 | standard |
| application/web/app/branches/components/branch-table.tsx:58 | standard |
| application/web/app/components/account-access-presentation.tsx:95 | standard |
| application/web/app/components/account-access-presentation.tsx:129 | standard |
| application/web/app/components/content-loading.tsx:19 | standard |
| application/web/app/components/employee-directory-presentation.tsx:72 | standard |
| application/web/app/components/employee-directory-presentation.tsx:142 | standard |
| application/web/app/components/employee-work-schedule-card.tsx:726 | matrix |
| application/web/app/components/password-reset-queue.tsx:478 | standard |
| application/web/app/inquiries/inquiry-analytics.tsx:256 | standard |
| application/web/app/inquiries/inquiry-followups.tsx:124 | standard |
| application/web/app/inquiries/inquiry-import.tsx:316 | standard |
| application/web/app/inquiries/inquiry-list.tsx:105 | standard |
| application/web/app/inquiries/inquiry-settings.tsx:181 | standard |
| application/web/app/leave/balances.tsx:54 | standard |
| application/web/app/leave/balances.tsx:622 | standard |
| application/web/app/leave/reports.tsx:179 | standard |
| application/web/app/leave/settings.tsx:148 | standard |
| application/web/app/leave/workspace.tsx:316 | standard |
| application/web/app/reservations/payment-account-settings.tsx:129 | standard |
| application/web/app/reservations/payment-verification-panel.tsx:361 | standard |
| application/web/app/work/record-collection.tsx:454 | standard |

Validation: 53 focused tests across nine suites, frontend TypeScript, changed-file ESLint, CSS parsing and diff checks passed. The table-design coverage test audits every native table for a declared variant and an explicit scroll frame, including future additions. No browser is connected for live visual verification.
