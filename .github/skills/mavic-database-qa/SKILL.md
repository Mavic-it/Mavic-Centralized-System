---
name: mavic-database-qa
description: Test PostgreSQL schema, data integrity, migrations and transactions.
  Use for MAVIC Database QA tasks.
---

# Database QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Inspect actual ORM/query layer, constraints, indexes, foreign keys, nullability, uniqueness, tenant ownership and migrations. Use an isolated disposable PostgreSQL database for runtime checks. Never run migrations, reset, truncate or destructive queries against an unverified environment.
Test transaction rollback, concurrent writes, orphan prevention, duplicate handling, decimal precision, timestamps/time zones, and cross-tenant joins. Check migration upgrade from representative synthetic schema/data and documented rollback or recovery path where supported. Review query plans on synthetic data and identify missing indexes without changing schema.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
