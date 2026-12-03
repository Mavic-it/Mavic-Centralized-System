# Account and employee creation responsiveness

Updated 2026-12-03. HRIS Phase 1 remains active.

Account creation previously saved the account, generated its temporary password twice, waited for SMTP acceptance, and then waited for two sequential directory refreshes before closing the form. Employee creation also waited for its directory refresh after saving the employee and any selected photo.

## Result

`POST /users` now commits the account and delivery intent in the same users-table INSERT, then returns `emailDelivery: PENDING` with safe account fields. The new account cannot authenticate until a delivery worker prepares a real temporary password. The response contains no password or hash. User Access inserts the returned account into its cache, closes the form immediately, refreshes lists without blocking the form, and polls every three seconds while delivery is pending or processing. It does not claim provider acceptance for a queued email.

Employee creation seeds the new profile cache and navigates without awaiting a directory refresh. A selected photo still completes before navigation so its upload is not abandoned; the submit button explicitly shows “Uploading photo...” during that step. Existing partial-photo-failure handling is preserved.

## Delivery lifecycle

The API's existing account-provisioning provider starts a worker with a five-second poll and a deferred wake after a successful creation. Delivery intent is persisted using `credential_email_requested_by`, `credential_email_available_at` and `credential_email_attempts`. Existing delivery status, attempt ID, timestamps and audit records are reused. No plaintext password, recoverable password payload, email body or SMTP credentials are stored in the queue.

The worker claims a committed account under `FOR UPDATE SKIP LOCKED`. It rechecks the requesting administrator's active status, role permissions and IT branch scope, plus the target's active and first-login state. It generates and hashes a fresh temporary password, sets its expiry from delivery preparation, commits the attempt, revokes any outstanding sessions, and sends email outside the database transaction. Provider acceptance and permanent failure become terminal states. Temporary SMTP unavailability returns the status to Pending with 30/60-second delays, up to three total attempts. Missing SMTP configuration or rejected email remains Failed for an administrator to address through the existing Regenerate & email action.

An interrupted Processing attempt can be reclaimed after two minutes. Exhausted interrupted work becomes Failed with an audit record. Each retry creates a new temporary password, so a recovered attempt never needs a persisted plaintext secret. Attempt IDs, recipient matching and first-login state prevent a late result from completing a newer credential attempt. Manual regeneration retains its existing synchronous delivery behavior and cancels automatic queued retries when it prepares a new credential.

SMTP acknowledgement cannot guarantee inbox delivery or exactly-once email delivery after a process crash. An ambiguous interruption may produce another email; only the newest prepared password remains valid. Multi-process row-claim behavior uses PostgreSQL locks, but a multi-process load test was not performed.

## Rollout

Apply additive migration `1796256000000-AccountCredentialQueue` before running the updated API. Existing accounts are not automatically enqueued. The configured local database reports this migration installed; other environments need their normal migration rollout.

The existing migration runner can load the new migration, or run from `application/api`:

```powershell
node scripts/migrate-account-credential-queue.mjs --apply
```

The helper uses the configured database and verifies TLS when enabled. `--local-only` refuses a non-loopback database. No existing account's role, password or delivery state is backfilled by the migration.

## Verification

Focused backend tests include a real rollback-only PostgreSQL lifecycle over isolated temporary tables. It verifies atomic account/intent rollback, deferred delivery, no plaintext persistence, bounded/backoff retries, fresh credentials, interrupted attempts, creator/target revocation, IT branch denial and stale attempt finalization. Existing provisioning and email tests retain manual regeneration and status handling coverage.

An actual-component browser fixture deliberately blocks directory GET responses after a successful creation POST. Both employee and user-account forms close while those GETs are still blocked; exactly one creation POST occurs. A pending account appears immediately and changes to Accepted through polling without a manual refresh. The fixture uses synthetic local API responses and creates no real accounts or emails.

Validation passed: 72 focused backend tests, including the PostgreSQL lifecycle; 21 foundation/temporary-password checks; 27 frontend checks; API and frontend production builds; frontend TypeScript; changed-file frontend ESLint and backend type-aware lint. The sandboxed web build initially failed to download its existing Google Font; rerunning with network access completed successfully. Browser fixture checks passed with zero runtime exceptions. Signed-in production latency and multi-process load were not measured.
