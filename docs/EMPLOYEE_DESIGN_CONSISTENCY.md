# Employee workspace design consistency

Updated 2026-12-03. Presentation work within active HRIS Phase 1.

The Employee directory and six 201-file sections previously combined independent card styles: differing padding, borders, header hierarchy, icon sizes, toolbar spacing, and empty-state layouts. Emergency contact added a collapsible shell around a second header. Assignment history and work schedule had additional top margins. The page grid also allowed content-sized columns, and keyboard navigation could scroll ancestors while revealing a tab.

The shared `EmployeeSectionHeader` and `EmployeeSectionEmpty` components now define the section heading, description, icon, action area and empty state. All six file sections use the same 20px frame (16px on phones), 12px radius, flat surface and divider. Existing app appearance variables supply colors and text sizing. Employment fields retain their searchable disclosure groups with tighter spacing. Emergency contact opens directly with two equal-width contact cards; they stack on phones. Assignment event headings are subordinate to the section title. Document and incident empty states share one layout.

The directory retains its existing table and summary, with grouped filters and a reset action. Profile navigation retains URL-backed selection, manual keyboard activation and accessible tab/panel relationships. Revealing a focused tab scrolls only its own rail. The people page grid uses `minmax(0, 1fr)` so wide schedule content stays within its own scroll container. A stable root scrollbar gutter prevents the workspace width jumping between long and short sections. Tabs have compact touch targets, an explicit active indicator and reduced-motion support. The initial profile loading frame and heading follow the new layout.

This does not alter APIs, permissions, employee data, schedule calculation, document authorization or incident workflows. Existing employee-manager role/branch restrictions and employee date-order changes in this workspace remain intact.

Browser verification passed all six sections at 390, 768 and 1440px: equal frame edges and padding, one active tab, one section header, no document overflow and no sidebar overlap. Also verified profile search, expand-all, keyboard rail scrolling, contact editor and upload dialog opening, and document empty/error states. Browser runtime exceptions: zero. Evidence: `tmp/employee-design-review/checks.json` and section screenshots. Representative desktop profile/schedule/documents/contact and mobile profile/contact captures were inspected.

The fixture uses actual employee components, shared shell CSS and synthetic API responses, with a simplified sidebar and without the full Tailwind utility pipeline. It validates component layout and interactions, not a signed-in production session or final Tailwind button styling. Final checks/build are recorded in the implementation tracker. No live employee data was modified.
