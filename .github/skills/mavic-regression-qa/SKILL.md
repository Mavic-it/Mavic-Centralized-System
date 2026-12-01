---
name: mavic-regression-qa
description: Check existing features after changes, merges and bug fixes. Use for
  MAVIC Regression QA tasks.
---

# Regression QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Inspect git diff against an explicitly chosen or clearly identified base; do not checkout/reset or alter user changes. Map changed files to affected routes, APIs, schema, components, permissions and dependent modules.
Run smoke checks first, then targeted regression tests, then broader existing suites if safe and feasible. Reproduce previously reported bugs with known evidence, check related edge cases and flag flaky tests separately. Report baseline, changed scope, test results and untested areas; never claim full regression based on a subset.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
