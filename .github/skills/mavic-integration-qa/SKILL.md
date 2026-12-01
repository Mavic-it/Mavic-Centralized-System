---
name: mavic-integration-qa
description: Test cross-module and frontend/backend/database workflows. Use for MAVIC
  Integration QA tasks.
---

# Integration QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Map actual module dependencies and events. Verify frontend request -> API -> database -> downstream response. Cover inquiry-to-reservation, reservation availability/payment verification, leave-to-attendance, inventory movements and notifications only where implemented.
Test partial failures, retries, duplicate events, rollback/compensation, stale data and disabled dependent modules. Ensure cross-company context propagates correctly across integrations. Stub external email/payment services; do not send real messages or payments. Validate contract compatibility and persisted side effects.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
