# MAVIC Database QA and Migration Report

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Worktree: `feature/new-update-branchs`
- Revision inspected: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Scope:
  - PostgreSQL schema and migration state
  - Primary keys, foreign keys, check constraints, uniqueness
  - Duplicate and orphan records
  - Company/branch isolation metadata
  - Transaction/savepoint/lock behavior
  - Representative tenant and date indexes
- Execution mode:
  - Static migration and ORM inspection
  - Runtime migrations and integrity checks in one uniquely named disposable PostgreSQL database
- Runtime:
  - PostgreSQL `18.6`
  - TypeORM migrations enabled
  - Database synchronization disabled for migration startup
  - Disposable database: `mavic_qa_20261202063241`
  - Disposable database was dropped after testing
- No production database was migrated, queried for business data, modified, or deleted.

## 2. Previous QA Inputs

- Master test plan: [01-qa-test-plan.md](01-qa-test-plan.md)
- Code quality audit: [02-code-quality.md](02-code-quality.md)
- DevOps/environment report: [03-devops-environment.md](03-devops-environment.md)
- Prior database blockers:
  - Test isolation was not established.
  - The active local environment enabled schema synchronization.
  - Migration upgrade/rollback evidence was incomplete.

## 3. Migration Execution

An isolated database was created with a timestamped name and migrated by starting the compiled API on alternate port `4101`, with:

- `DB_DATABASE=mavic_qa_20261202063241`
- `DB_SYNCHRONIZE=false`
- `DB_MIGRATIONS_RUN=true`

Results:

| Check | Actual | Status |
| --- | --- | --- |
| Migration startup | API initialized successfully | PASS |
| API database health on isolated database | `status=ok`, correct database name | PASS |
| Applied migrations | 93 migration records | PASS |
| Migration range | `1760000000000` through `1796083201000` | PASS |
| Public tables | 100 | PASS |
| Foreign keys | 237 | PASS |
| Indexes | 230 | PASS |
| Disposable database size | 14 MB | PASS |

No migration startup error occurred in the isolated run. The earlier port `4000` collision happened because an existing local API was running and did not indicate a migration failure.

## 4. Schema and Constraint Results

Static and runtime inspection found:

- 237 foreign key constraints in the isolated schema.
- 230 PostgreSQL indexes.
- Primary-key constraints across domain tables.
- Unique constraints for stable business keys, including:
  - Branch codes
  - Company codes
  - Employee numbers
  - Branch/module pairs
  - Employee/work-date pairs
  - Task series occurrences
  - Leave cancellation open-review uniqueness
  - Inventory item/branch/location balances
- Check constraints cover status allowlists, date ranges, salary/quantity bounds, attendance times, document sizes, employee/work schedule values, leave units, and reservation/inventory state.
- The migrated schema includes tenant ownership fields on branch-backed tables.

Representative constraint examples:

- `attendance_dtr_periods`: date range and positive revision
- `attendance_records`: source/status/time validity
- `branches`: status and coordinate pairs
- `employees`: employee number length
- `inventory_balances`: reservations/quarantine cannot exceed on-hand stock
- `inventory_movements`: movement quantity and before/after balance consistency
- `leave_request_days`: 0.5 or 1 unit only
- `inquiries`: positive pax and nonnegative budget
- `leave_cancellation_reviews`: valid origin/status and ordered proposed dates

## 5. Duplicate and Orphan Checks

Executed in the isolated migrated database:

| Check | Result | Status |
| --- | --- | --- |
| Duplicate lower-case user emails | 0 | PASS |
| Duplicate lower-case branch codes | 0 | PASS |
| Duplicate lower-case company codes | 0 | PASS |
| Branches with missing company | 0 | PASS |
| Employees with missing branch | 0 | PASS |
| Reservations with missing branch | 0 | PASS |
| Duplicate column metadata | 0 | PASS |

Because the disposable database was empty except for migrations and bootstrap data, duplicate/orphan results prove constraint behavior and post-migration structural integrity, but not production historical data quality.

## 6. NOT VALID Constraints

The migrated database contains two `NOT VALID` constraints:

| Constraint | Table | Purpose |
| --- | --- | --- |
| `inquiry_staff_fk` | `inquiries.assigned_staff_id` | Foreign key to `users(id)` |
| `inquiry_budget_check` | `inquiries.budget` | Nonnegative budget |

Both are added by the inquiry migration as `NOT VALID`, intended to permit legacy data during migration and later validation.

Runtime checks in the migrated empty database found:

- Negative/null budget violations: 0
- Assigned staff references missing a user: 0

This is a documented migration concern:

- Severity: **Low/Medium** until real legacy data is validated.
- No violation exists in the isolated empty baseline.
- Before release, run `ALTER TABLE inquiries VALIDATE CONSTRAINT inquiry_staff_fk;` and `ALTER TABLE inquiries VALIDATE CONSTRAINT inquiry_budget_check;` against an approved backup/production clone with synthetic or real counts.
- Do not validate against unknown legacy data without a reviewed data-cleanup plan.

## 7. Transaction, Rollback, and Concurrency

Passed checks:

- Savepoint rollback restored the original temporary counter value.
- Full transaction commit preserved the expected value.
- Transactional advisory locking completed and committed.
- Repeatable-read update transaction smoke passed.
- Duplicate insert used `ON CONFLICT DO NOTHING` and preserved the unique constraint.

No destructive application transaction or business-data transaction was executed.

## 8. Company and Branch Isolation

Static/index evidence:

- Company ownership is linked from branches through `branches.company_id`.
- Branch-backed domain tables include branch identifiers and tenant indexes.
- Representative branch indexes include:
  - `branches(company_id,status,id)`
  - `employees(branch_id)`
  - `reservations(branch_id,start_date_time)`
  - `attendance_records(branch_id,work_date)`
  - `leave_requests(branch_id,status,start_date)`
  - `workplace_incidents(branch_id,status,created_at)`
- Partial and composite indexes support active-scope, employee, date, and branch queries.
- User/company and user/branch access tables provide tenant membership relationships.

Database isolation is structurally present through foreign keys and branch/company identifiers, but database constraints alone do not prove API authorization.

## 9. Index and Query Efficiency Findings

No synthetic workload-size data was available, so no production query-plan claim is made.

Positive observations:

- Composite tenant/date indexes exist for attendance, leaves, reservations, incidents, tasks, audit, and inquiries.
- Unique indexes cover employee-date, branch-module, branch-setting, work-series occurrence, and open leave cancellation constraints.
- Partial indexes exist for active/archived records and outbox deduplication.

Remaining review items:

- Capture `EXPLAIN (ANALYZE, BUFFERS)` plans on representative synthetic datasets.
- Review high-volume tables:
  - `attendance_source_rows`
  - `leave_request_days`
  - `reservation_events`
  - `notifications`
  - `audit_logs`
  - `inventory_movements`
- Confirm that composite index column order matches production filters and sorts.
- Add or change indexes only after synthetic cardinality and query-plan evidence.

## 10. Migration Integrity and Rollback

Forward migration upgrade:

- PASS for empty disposable schema through all 93 migrations.
- Migration range reached the latest inspected migration.
- 100 public tables, 237 foreign keys, and 230 indexes were created.

Rollback:

- Transaction savepoint and full-transaction rollback behavior passed.
- Database migration `down()` behavior was not executed as a whole.
- Forward-only migrations and migration-specific rollback limitations require documentation by affected migration.
- Representative migration unit tests exist and should remain in API Vitest CI.

## 11. Defects

### DB-D-001 — Two unvalidated inquiry constraints remain

- Severity: **Medium**
- Affected area: Inquiry migration/schema
- Evidence:
  - `inquiry_staff_fk`
  - `inquiry_budget_check`
- Expected: Constraints validated after legacy data cleanup.
- Actual: Both remain `NOT VALID`.
- Impact: PostgreSQL enforces both on new writes, but historical rows can remain outside FK/check guarantees until validation/repair.
- Recommendation: Validate on a production clone or approved migration sequence after confirming legacy rows and rejections.
- Reproduction: Query `pg_constraint WHERE NOT convalidated`.

### DB-D-002 — Production historical data quality remains unverified

- Severity: **Medium**
- Affected area: Duplicate/orphan/tenant integrity
- Evidence:
  - Empty disposable database after migrations
  - Zero representative duplicates/orphans in synthetic baseline
- Impact: Existing production historical data may contain legacy orphans/duplicates not visible in a clean migration.
- Recommendation: Run read-only duplicate/orphan reports on an approved production clone or sanitized backup.

### DB-D-003 — Migration rollback/restore not fully exercised

- Severity: **Medium**
- Affected area: Migration and recovery
- Evidence:
  - Forward upgrade passed.
  - Savepoint rollback passed.
  - Full migration rollback suite was not run.
- Impact: Release rollback behavior is not proven end-to-end.
- Recommendation: On a disposable clone, perform representative upgrade, backup/restore, and documented forward-only/rollback behavior in a release rehearsal.

## 12. Test Matrix

| ID | Module | Company/Branch | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DB-01 | Migrations | Disposable | Apply all migrations from empty database | 93 migrations, startup success | 93 migrations, 100 tables | PASS | Isolated PostgreSQL run |
| DB-02 | Foreign keys | Disposable | Inspect schema constraints | Valid relationships for new records | 237 foreign keys | PASS/STATIC | PostgreSQL catalog |
| DB-03 | Duplicate records | Disposable | Lower-case user/branch/company duplicates | 0 duplicates | 0 duplicates | PASS | SQL aggregate checks |
| DB-04 | Orphans | Disposable | Branch/company, employee/branch, reservation/branch | 0 orphan references | 0 orphan references | PASS | LEFT JOIN checks |
| DB-05 | Transactions | Disposable | Savepoint rollback | Partial update undone | Correct original value restored | PASS | Transaction smoke |
| DB-06 | Locking | Disposable | Transactional advisory lock | Lock committed safely | Lock and update committed | PASS | PostgreSQL advisory lock smoke |
| DB-07 | Concurrency | Disposable | Repeatable-read update transaction | Transaction completion | Completed | PASS | Repeatable-read smoke |
| DB-08 | Inquiry constraints | Synthetic/empty | Inspect NOT VALID and representative violations | 0 baseline violations | 0 violations | PASS (empty baseline) | PostgreSQL catalog/data checks |
| DB-09 | Indexes | Disposable | Tenant/date index inventory | Composite tenant/date indexes exist | 230 indexes with expected patterns | PASS/STATIC | `pg_indexes` |
| DB-10 | Rollback | Disposable | Savepoint/full rollback | State restored | State restored | PASS | SQL transaction smoke |

## 13. Cleanup and Residual Risk

- Disposable database `mavic_qa_20261202063241` was dropped.
- PostgreSQL verification confirmed it no longer exists.
- The isolated API process on port `4101` was stopped.
- No application source code was modified for this database audit.

Remaining risks:

- No real/legacy historical data was inspected.
- No full migration rollback/backup restore was executed.
- No synthetic high-cardinality `EXPLAIN ANALYZE` workload was run.
- No two-session row-lock conflict was tested beyond an advisory-lock smoke.
- API authorization remains an application/API QA concern, not a database-only test.

## 14. Release Readiness

**CONDITIONAL GO for database migration against a clean synthetic schema**

The clean schema migration, primary/foreign/unique/check constraints, duplicate/orphan baseline, and transaction smoke checks pass.

Before production migration or release:

1. Validate inquiry constraints on an approved production clone or sanitized backup.
2. Run read-only historical duplicate/orphan reports.
3. Execute backup, restore, upgrade, and rollback rehearsal.
4. Run synthetic high-cardinality `EXPLAIN (ANALYZE, BUFFERS)` query-plan checks.
5. Obtain explicit human approval for production migration and data cleanup.
