# Unused account deletion

The previous delete endpoint rejected every account whose email matched an employee. This prevented deleting even a newly created, archived account that had never signed in. The employee link now stays intact on the employee side while the unused account is removed.

Super Admin and authorized IT Admin use the existing Archived accounts > Actions > Delete permanently flow. Deletion requires an archived account, no successful sign-in timestamp, no sessions and no protected operational references. Credential email delivery and a required password change do not count as successful sign-in. Self-deletion and IT deletion of Super Admin or accounts outside authorized branches remain denied.

The service locks the account and checks the database's foreign-key catalog inside one transaction. Employee records, employment data and work branches are never deleted or modified. Existing administrator-authored creation and credential audit events retain their target account ID. A new deletion audit stores the administrator, account identity, linked employee and reason. Only account-owned company/branch grants, module permission settings, appearance/profile preferences and recipient notifications are removed. References recording assignments, business activity or module access audit block deletion, including references configured with SET NULL/CASCADE. Unknown composite/reference-key shapes fail closed.

An audit or persistence failure rolls back both the account deletion and related settings cleanup. On success the employee and email can be used to create a replacement account without duplicating the employee. The web screen updates immediately and refreshes account-link queries in the background; server rejections remain visible in the confirmation dialog.

No migration is required for this correction. Main HRIS Phase 1 remains active.

Validation on 2026-12-03:

- 90 focused backend tests passed across deletion, account/branch service, provisioning and authorization guards. The PostgreSQL regression uses temporary tables inside an always-rolled-back transaction and covers employee preservation, accepted credential email, audit preservation, account recreation, historical sign-in/session/business protection, scope, self/Super Admin protection and forced audit failure rollback.
- A read-only EXPLAIN check against the configured installed database covered all 89 foreign-key references to users.
- API production build and changed-file type-aware lint passed. Twenty focused frontend tests, frontend TypeScript and changed-file ESLint passed.
- The actual User Access component fixture passed deletion success and rejection at 390px and 1440px, with one DELETE per confirmation, immediate modal closure/removal despite a held list refresh, visible rejection messages and zero runtime exceptions. Fixture CSS omits the full Tailwind compilation. Evidence is local under `tmp/account-delete-review/checks.json`.

No real accounts were deleted, no real credential emails were sent, and no authenticated production session was changed during verification.
