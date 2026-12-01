---
name: mavic-functional-qa
description: Test business workflows, validations and state transitions. Use for MAVIC
  Functional QA tasks.
---

# Functional QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Derive expected results from requirements and actual domain rules; flag unclear requirements rather than inventing them. For each enabled module test create, view, update, archive/delete where supported, search, filters, pagination, empty data and duplicate submissions.
Cover reservation conflicts, inquiry conversion, stock adjustments, task assignment, incident handling, leave balances and attendance rules where implemented. Verify approval/rejection/cancellation transitions and invalid transitions, notifications and persisted outcomes.
Test boundaries, required and optional fields, error recovery and concurrent updates. Check behavior across enabled and disabled company/branch modules.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
