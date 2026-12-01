---
name: mavic-data-import-qa
description: Validate Excel/CSV, biometric attendance imports and report exports.
  Use for MAVIC Data Import Export QA tasks.
---

# Data Import Export QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Inspect supported formats, branch-specific column mapping, date/time rules, employee identifiers and export schemas. Use synthetic .xlsx/.xls/.csv fixtures as supported; test malformed headers, missing values, duplicate rows, unknown employees, invalid dates, locale/timezone differences, overnight shifts and cross-branch records.
Verify preview/validation, error rows, atomicity or documented partial success, re-import behavior and totals (late, absent, overtime, hours, leave). Reconcile input records with persisted records and exported summaries. Check spreadsheet formula injection for user-supplied text and file-size limits. Do not use real employee data.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
