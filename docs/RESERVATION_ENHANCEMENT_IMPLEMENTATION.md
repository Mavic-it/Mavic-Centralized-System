# Reservation Enhancement Implementation Plan

## Scope and current architecture

The repository uses two Next.js applications (`application/web` for authenticated operations and `application/client-booking` for public reservations) backed by a NestJS API in `application/api`. Reservation persistence uses PostgreSQL through TypeORM's `DataSource` with parameterized SQL. Existing schema changes use forward TypeORM migrations; production schema synchronization and migration auto-run are disabled in the deployment configuration. This work does not deploy or run migrations against production.

The current reservation workflow stores space reservations in `reservations`; each row has a nullable `room_id`, customer fields, status, timestamps, purpose, guest count, and a numeric `amount` snapshot. Statuses `PENDING`, `CONFIRMED`, and `CHECKED_IN` block inventory. Expired payment holds on pending public bookings are excluded. Existing history, status transitions, payments, cancellation requests, and inquiry links must remain compatible.

## Findings from the implementation

- Public and admin booking quote/create paths calculate `hourly_rate * duration`. There is no package pricing configuration, so a package price is currently interpreted as an hourly rate. The saved `reservations.amount` is already a useful historical price snapshot.
- Coworking already has overlap-aware shared seat capacity in `booking-capacity.ts`; public and admin submissions lock the room row in a transaction before checking capacity. Keep and extend this behavior rather than rebuilding it.
- Separate physical rooms already have independent reservations. Combined configurations and cross-resource allocation are absent.
- `reservations.room_id` is nullable, and purpose styling supports inquiry/ocular/visit reservations, but no dedicated appointment entity or complete roomless appointment CRUD flow was found.
- The operations calendar reads reservation rows across room types and branches. It does not include a separate appointment collection because none exists.
- Existing space settings are stored on `rooms`; branch policy is in `reservation_settings`. Public booking's DTO and API currently expect one `roomId`, which must remain accepted for compatibility.

## Intended data and service design

1. Add nullable/defaulted room pricing fields for model, package price, included duration, extension interval/price, maximum extension, and extension enablement. Keep `hourly_rate` as the legacy hourly model and retain each saved reservation's `amount` unchanged.
2. Put pricing calculation in one backend utility/service used by public quote, public create, admin create, and admin update. Use integer minor units for calculations and configurable rules. Existing reservations are never repriced.
3. Preserve shared coworking occupancy and its status policy. Validate and allocate under the existing transaction/room lock.
4. Add an additive physical-resource combination model and reservation allocations. Lock involved physical rooms in stable order inside one transaction; reject component conflicts for both individual and combined choices. Keep existing `room_id` data readable and preserve historical rows.
5. Add a separate appointment model and authorized management APIs. Appointment creation does not allocate a room or reduce seats. Optional room assignment uses the same reservation conflict service.
6. Extend the admin/public UI and calendar through additive response fields and routes. Keep authorization server-side and keep the current single-room API usable.

## Compatibility, migration, and rollback

- Use forward-only, additive PostgreSQL migrations. Do not alter historical reservation amounts/status/customer data or delete existing columns/records.
- Preserve current API response fields and existing request shapes. New DTO fields are optional until the new UI sends them.
- Validate migrations only against an isolated test database. Production migration execution remains a controlled deployment task; automatic migration execution stays disabled.
- Roll back application code only while additive columns/tables remain present. Do not drop new schema in the first rollback step. Any later cleanup requires a separately reviewed migration and verified backup/restore.
- No environment, Docker, CI, or deployment changes are currently planned.

## Implementation sequence and acceptance checks

1. Central package/hourly pricing and admin configuration; test configured duration examples, currency rounding, public quote/create parity, and historical snapshot behavior.
2. Confirm and test existing shared coworking capacity/transaction behavior; extend coverage only for changed behavior.
3. Combined room configurations and atomic allocations; test individual/combined overlaps and cancellation/status behavior using PostgreSQL integration tests.
4. Separate appointment records and calendar integration; test branch authorization, no inventory consumption, optional assigned-resource conflicts, and status handling.
5. Add calendar room/type/status/date filters and clear pending/reserved/blocked labels.
6. Run focused tests, API/web type checks and lint, builds, migration integration tests, and final diff review. Report checks that cannot run separately.

## Current status

- Analysis: complete for the current API, schema, public booking, admin management, and calendar paths.
- Package pricing: the admin space editor and public/admin quote/create paths use a centralized server calculator. Existing reservation amounts remain historical snapshots.
- Coworking capacity: the existing peak-overlap seat calculation remains the source of truth and is used with combined-resource conflict checks.
- Combined meeting rooms: admin configuration is additive; memberships are validated by branch/type/status, locked in stable order for bookings, and treated as immutable once configured. Public room lists and calendar reservations include combined spaces.
- Standalone appointments: an additive appointment and event schema, public idempotent submission route, authorized management/detail/status routes, and shared calendar display are implemented. Unassigned appointments do not consume room inventory; assigned rooms use the shared conflict checks.
- Calendar: reservation purposes and appointment events appear in one calendar, with branch/date scope and existing reservation filters.
- Validation: API lint/build and focused service/pricing tests passed; web lint/typecheck passed; client booking lint/typecheck passed. Database integration cases were added but not run because they require the explicitly configured isolated test database. Web production build was not rerun because this environment previously failed fetching the configured Google font.
- Production deployment and migration execution: not authorized and not performed.
