---
name: mavic-backend-qa
description: Test NestJS REST API contracts and business logic. Use for MAVIC Backend
  API QA tasks.
---

# Backend API QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Inventory controllers, DTOs, guards, services and API contract; use existing API tests and local test server only. Check valid/invalid payloads, required fields, malformed IDs, status codes, response schemas, pagination, sorting, idempotency, exceptions and serialization.
Verify service-level rules and transaction behavior, concurrency, retries, duplicate requests and disabled module handling. Test unauthenticated and unauthorized requests, wrong-company/branch identifiers and response data leakage. Check logs and error responses for sensitive data; no live external notifications.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
