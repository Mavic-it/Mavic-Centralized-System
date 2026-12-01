# MASTER CODEX IMPLEMENTATION PROMPT
# MAVIC Centralized System — Multi-Company, Multi-Branch, and Dynamic Module Management

## 1. Your role and responsibilities

Act as a senior full-stack software engineer, enterprise system architect, database architect, cybersecurity engineer, and UI/UX designer.

You are working on my existing MAVIC Centralized System.

Your responsibility is to analyze, plan, refactor, and implement a scalable multi-company, multi-branch, and dynamic module management architecture into the existing system.

Do not create an entirely new application. Improve and extend the existing working system while preserving its current functionality, business logic, database records, design consistency, and security.

Do not stop after creating a development plan. Proceed with implementation in controlled phases, validate each phase, resolve implementation errors, and document the completed changes.

---

## 2. Existing technology stack

The current MAVIC system uses:

- Frontend: Next.js
- Backend: NestJS REST API
- Database: PostgreSQL
- Existing authentication and authorization infrastructure
- Existing role-based access control
- Existing user access management
- Existing module access management
- Existing branch management
- Existing appearance settings
- Existing internal management frontend
- Existing separate client reservation booking frontend
- Docker and GitHub Actions CI/CD configuration, where already implemented

Expected application structure:

- `application/web` — Internal MAVIC frontend
- `application/api` — NestJS backend
- Existing public client reservation frontend — Locate its actual directory before implementing changes

Inspect the actual repository structure before making changes.

Reuse the existing ORM, database migration tooling, UI component library, validation approach, API conventions, authentication mechanism, and project coding standards.

Do not introduce unnecessary dependencies, alternative frameworks, or duplicate infrastructure.

---

## 3. Main business objective

MAVIC must become a centralized enterprise management system that can support multiple sister companies with different business processes.

Example organizations:

### Mspaces Company

Business type: Coworking Space

Branches:

- Mspaces Makati
- Mspaces Ortigas
- Future Mspaces branches

Applicable modules:

- Overview
- HR Dashboard
- My Profile
- Employees
- Attendance
- Leave Management
- Tasks
- Incidents and Discipline
- Reservations
- Inquiries
- Inventory
- Reports
- Future coworking-related modules

### GBR Company

Business type: Separate business organization

Branches:

- Existing GBR branch
- Future GBR branches

Potentially applicable modules:

- Overview
- HR Dashboard
- My Profile
- Employees
- Attendance
- Leave Management
- Tasks
- Incidents and Discipline
- Inventory, if applicable
- Reports
- Future GBR-specific business modules

GBR may not need Reservations, Inquiries, or other coworking-specific functionality.

### Future Companies

The system must support creating additional companies and branches without hardcoding their names, business types, or module requirements.

A future company may use existing modules, only selected modules, or newly developed business modules.

The system must be configurable through administration settings.

Never implement conditions that depend on a specific company or branch name.

Incorrect implementation:

```typescript
if (companyName === 'GBR') {
  hideReservations();
}
```

Correct architectural approach:

```typescript
if (effectiveModuleAccess.reservations.canView) {
  // Render the authorized module.
}
```

All module availability and access decisions must be dynamically resolved.

---

## 4. Mandatory development rules

Follow these rules throughout implementation:

1. Analyze the existing codebase before creating new components, entities, services, guards, or utilities.
2. Reuse existing functionality whenever possible.
3. Do not remove working business modules.
4. Do not unnecessarily rewrite existing pages.
5. Do not delete existing production or development business records.
6. Do not reset, drop, or recreate the database.
7. Do not generate a new application when the existing application can be extended.
8. Do not hardcode company names, branch names, user IDs, role IDs, or module availability.
9. Do not rely on frontend visibility as a security mechanism.
10. Do not introduce duplicate role or permission management systems.
11. Avoid temporary mock data in production code.
12. Preserve existing API contracts where practical.
13. Use proper database migrations instead of manual database modifications.
14. Ensure all new features support the existing light mode, dark mode, accent color, and typography preferences.
15. Ensure all new interfaces are responsive.
16. Apply content-specific loading skeletons.
17. Use a red asterisk for required form fields and omit unnecessary “Optional” labels.
18. Preserve existing user sessions and authentication behavior unless a necessary security change requires otherwise.
19. Do not expose secrets, credentials, tokens, or environment variable values.
20. Do not commit unrelated changes, overwrite uncommitted user work, push directly to main, or deploy to production without authorization.
21. Do not report implementation or testing as successful unless it has actually been performed.

---

# PHASE 1 — EXISTING SYSTEM ANALYSIS

## 5. Perform a complete repository assessment

Before implementing anything, inspect the following:

### Frontend

- Application routing structure
- Sidebar navigation configuration
- Navigation groups and nested menu items
- Layout components
- Authentication provider
- User session context
- Branch access context
- Existing role and permission hooks
- User access pages
- Module access pages
- Branch management pages
- Overview dashboard
- HR dashboard
- Reporting pages and exports
- Shared UI components
- Appearance and theme providers
- Loading skeleton components
- Existing API client
- Query caching and state management
- Public reservation frontend

### Backend

- NestJS application module structure
- Authentication module
- Session management
- Authorization guards
- Permission decorators
- User management
- Role management
- Module access management
- Branch management
- Employee management
- Attendance
- Leave management
- Tasks
- Incidents
- Reservations
- Inquiries
- Inventory
- Reporting
- Notifications
- Background jobs and scheduled tasks
- Public API endpoints
- File uploads and downloadable reports

### Database

Inspect:

- Existing database schema
- Existing ORM configuration
- Migration history
- User tables
- Role and permission tables
- Branch tables
- User-to-branch relationships
- Employee-to-branch relationships
- Existing module access tables
- Business module tables
- Foreign keys and unique constraints
- Database indexes
- Existing tenant or branch filtering mechanisms

### Security and data persistence

Identify:

- Endpoints that do not enforce branch access
- Hardcoded module visibility
- Missing permission checks
- Cross-branch data exposure risks
- Cross-company data exposure risks
- Direct URL access vulnerabilities
- Business records without reliable organization ownership
- Process-local or in-memory data storage
- Inconsistent authorization between frontend and backend
- Unscoped background jobs
- Unscoped report generation
- Insecure cache sharing between users or branches

Create a technical assessment document that identifies:

- Existing reusable functionality
- Required architectural changes
- Affected files and modules
- Migration requirements
- Module dependencies
- Security risks
- Backward compatibility concerns
- Recommended implementation sequence

Save the assessment in the existing documentation directory, or use:

`docs/architecture/multi-company-assessment.md`

Do not stop at the assessment. Continue with implementation.

---

# PHASE 2 — ORGANIZATION MANAGEMENT

## 6. Implement organization hierarchy

Introduce the following organizational structure:

```text
MAVIC Platform
│
├── Mspaces Company
│   ├── Mspaces Makati
│   ├── Mspaces Ortigas
│   └── Future Branches
│
├── GBR Company
│   ├── Existing GBR Branch
│   └── Future Branches
│
└── Future Companies
    └── Future Branches
```

The conceptual hierarchy is:

```text
Platform
  └── Company
      └── Branch
          └── Department / Team
              └── Employee
```

Departments may span branches if supported by the existing system. Do not unnecessarily redesign employee or department management.

A company can have multiple branches.

A branch must belong to one company.

A user may have access to:

- One branch
- Multiple branches within a company
- All authorized branches within a company
- Multiple companies
- All companies, if explicitly authorized

Company membership must not automatically grant access to every branch unless that access is explicitly configured.

---

## 7. Implement Companies Management

Add a Companies Management page under Administration or Organization.

Recommended navigation:

```text
ADMINISTRATION
├── Organization
│   ├── Companies
│   └── Branches
├── System Modules
├── User Access
├── Module Access
└── Appearance
```

Reuse existing sidebar patterns and route conventions.

### Companies Management features

Implement:

- Company list
- Company card view
- Company table view
- Search
- Pagination
- Sorting
- Status filters
- Business type filters
- Add company
- Edit company
- View company
- Activate company
- Deactivate company
- Archive company, if consistent with existing lifecycle management
- Manage company branches
- Manage company modules
- Manage authorized administrators
- View company activity logs

### Company information

Support the following fields where appropriate:

- Company ID
- Company name
- Company code
- Business type or industry
- Description
- Company logo
- Email address
- Contact number
- Company address
- Status
- Created by
- Created date
- Updated date

Company name and company code should be required.

Company codes must have appropriate uniqueness validation.

Business types should be configurable or extensible.

Do not restrict the system to Mspaces or GBR.

### Company detail page

Recommended tabs:

```text
Company Details
├── Overview
├── General Information
├── Branches
├── Modules
├── Users & Access
├── Business Settings
└── Activity Logs
```

Display dynamic statistics based on available modules:

- Total branches
- Active branches
- Total employees, where applicable
- Authorized users
- Enabled modules
- Module availability
- Relevant company operational statistics

Do not display reservation statistics for a company that does not use Reservations.

---

## 8. Improve existing Branch Management

Extend the existing Branches page rather than creating a duplicate branch module.

Add a company relationship to each branch.

### Branch list improvements

Include:

- Company name
- Branch name
- Branch code
- Branch location
- Branch manager
- Branch status
- Employee count, when applicable
- Enabled module count
- Company filter
- Search
- Existing card and table layouts

Module-specific statistics should appear only when applicable.

For example, show Rooms only when the branch uses Reservations or the related room-management capability.

### Branch actions

Add or integrate:

```text
Actions
├── View Branch
├── Edit Branch
├── Branch Settings
├── Configure Modules
├── Manage Users
├── Activity Logs
└── Activate / Deactivate
```

### Branch details

Recommended tabs:

```text
Branch Details
├── Overview
├── General Information
├── Employees
├── Modules
├── Users & Access
├── Business Settings
└── Activity Logs
```

Module-specific tabs must also follow effective availability and permissions.

For example, if Reservations is disabled, do not display reservation-related settings to ordinary branch users.

Authorized administrators may still access module configuration and activation controls.

---

# PHASE 3 — CENTRALIZED SYSTEM MODULE REGISTRY

## 9. Create or extend the System Module Registry

Implement a centralized registry that defines all supported MAVIC modules.

The registry must act as the authoritative source for module identification, metadata, lifecycle, dependencies, and configuration.

Use stable module keys that are independent of display names.

Example module keys:

```text
overview
hr-dashboard
my-profile
employees
attendance
leave-management
tasks
incidents
reservations
inquiries
inventory
reports
companies
branches
user-access
module-access
system-modules
appearance
```

First inspect the existing module keys and permission identifiers.

Preserve existing stable identifiers whenever possible. Do not rename working module keys without a compatibility migration.

### Module metadata

Each module should support appropriate metadata:

```typescript
interface SystemModuleDefinition {
  key: string;
  name: string;
  description: string;
  category: string;
  scope: 'PLATFORM' | 'COMPANY' | 'BRANCH';
  status: 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';
  isCore: boolean;
  isConfigurable: boolean;
  navigationOrder: number;
  navigationGroup?: string;
  route?: string;
  icon?: string;
  permissions: string[];
  dependencies: string[];
}
```

This interface is a conceptual reference.

Adapt it to existing project conventions and do not duplicate existing types.

### Registry architecture

Use developer-controlled, code-defined metadata for actual implemented modules, supported routes, permissions, and capabilities.

Use persistent database configuration for company and branch availability.

Synchronize or seed registry entries through an idempotent mechanism.

Administrators should not be able to create arbitrary executable routes, inject code, or register nonexistent business functionality through a configuration form.

A module must be implemented and deployed before it can be enabled.

### Module categories

Organize modules into:

#### Core Platform

- Authentication
- My Profile
- User Access
- Module Access
- Organization Management
- System Modules
- Appearance
- Security and Audit Logs

Core features must not be disabled in a way that prevents authentication, essential self-service, or administrative recovery.

Core does not mean every user is automatically authorized to access administrative features.

#### HR Management

- Employees
- Attendance
- Leave Management
- HR Dashboard
- Future HR modules

#### General Operations

- Tasks
- Incidents and Discipline
- Inventory
- Future operational modules

#### Business Modules

- Reservations
- Inquiries
- Future company-specific modules

#### Analytics

- Overview
- Reports
- Module-specific analytics

---

## 10. Create System Modules administration page

Create a dedicated System Modules management interface.

This is different from the existing Module Access page.

### System Modules responsibilities

- Display all registered modules
- Display module descriptions
- Display module categories
- Display module scope
- Display current platform status
- Display module dependencies
- Display module permissions
- Display companies and branches using each module
- Display usage summaries
- Manage supported module availability
- Manage maintenance state
- Review activation and deactivation impact
- View configuration history

Include search, category filters, status filters, and responsive layouts.

Example:

| Module | Category | Status | Usage |
|---|---|---|---|
| Attendance | HRIS | Active | Multiple companies |
| Reservations | Business | Active | Mspaces branches |
| Inventory | Operations | Active | Configured branches |
| Future GBR Module | Business | Planned | Not available |

Planned modules must not become operational until their implementation is deployed.

---

## 11. Separate three different configuration responsibilities

Maintain clear boundaries between:

### System Modules

Determines which implemented modules are available on the MAVIC platform.

### Company and Branch Module Configuration

Determines which modules a particular company or branch can use.

### Module Access and User Access

Determines which authorized users can access a module and perform specific actions.

Enabling a module must never automatically grant user permissions.

Granting a user permission must never override a prohibited company module or disabled branch module.

Avoid circular permission logic.

---

# PHASE 4 — COMPANY AND BRANCH MODULE CONFIGURATION

## 12. Implement company-level module settings

Each company must have persistent module configuration.

For each configurable module, support:

- Company availability: Allowed or Prohibited
- Default branch configuration: Enabled or Disabled

Example:

| Module | Company Allowed | Default for Branches |
|---|---|---|
| Attendance | Yes | Enabled |
| Leave Management | Yes | Enabled |
| Tasks | Yes | Enabled |
| Inventory | Yes | Enabled |
| Reservations | Yes | Enabled |
| Inquiries | Yes | Enabled |

For GBR, an administrator may configure:

| Module | Company Allowed | Default for Branches |
|---|---|---|
| Attendance | Yes | Enabled |
| Leave Management | Yes | Enabled |
| Tasks | Yes | Enabled |
| Inventory | Yes | Enabled |
| Reservations | No | Disabled |
| Inquiries | No | Disabled |

These examples are illustrative. Do not automatically impose them on existing production data without an approved configuration.

### Company-wide restrictions

When a company prohibits a module:

- No branch belonging to that company can enable it.
- Existing branch overrides cannot bypass the restriction.
- The backend must enforce the restriction.
- Existing data must be preserved.
- Affected users must lose normal module access.
- Historical branch configuration should be retained for controlled restoration.

Before prohibiting a module, evaluate active transactions and lifecycle requirements.

For company-scoped modules, use company-level lifecycle settings directly. Branch overrides must only apply to supported branch-scoped modules.

---

## 13. Implement branch-level module settings

Each branch must support configuration of individual modules.

For every supported configurable branch module, implement:

```typescript
type BranchModuleOverride =
  | 'INHERIT'
  | 'ENABLED'
  | 'DISABLED';
```

### INHERIT

The branch follows the company's default module configuration.

### ENABLED

The branch explicitly enables the module, provided the company allows it and all dependencies are satisfied.

### DISABLED

The branch explicitly disables the module regardless of the company default.

### Effective module resolution

Use the following precedence:

```text
1. Platform module availability
2. Company and branch operating status
3. Company module availability
4. Branch module override
5. Company default when the branch inherits
6. Module dependency availability
7. Effective module lifecycle restrictions
8. User scope and action permissions
```

Example behavior:

| Company Allowed | Company Default | Branch Override | Result |
|---|---|---|---|
| Yes | Enabled | Inherit | Enabled |
| Yes | Disabled | Inherit | Disabled |
| Yes | Enabled | Disabled | Disabled |
| Yes | Disabled | Enabled | Enabled |
| No | Disabled | Enabled | Disabled |

Maintain the difference between the configured value and effective value.

An override may be configured as enabled but effectively unavailable because the company prohibits the module or a required dependency is unavailable.

### Branch module configuration interface

Create a Modules tab with:

- Branch and company information
- Module search
- Category filters
- Enabled module count
- Disabled module count
- Inherited module count
- Company restrictions
- Module dependencies
- Individual module controls
- Bulk actions
- Restore company defaults
- Unsaved changes indicator
- Save confirmation
- Configuration history
- Effective availability preview
- Sidebar preview

Suggested table:

| Module | Company Default | Branch Setting | Effective Status |
|---|---|---|---|
| Attendance | Enabled | Inherit | Enabled |
| Reservations | Enabled | Disabled | Disabled |
| Inventory | Enabled | Inherit | Enabled |
| Inquiries | Enabled | Enabled | Enabled |

Display company-prohibited modules as restricted.

Explain why a module cannot be enabled.

Prevent invalid configurations through both frontend validation and backend validation.

Use transactional saves so partial configuration changes cannot leave the branch in an inconsistent state.

Use optimistic concurrency control or equivalent protection against administrators overwriting simultaneous changes.

---

## 14. Implement reusable business module templates

Provide reusable templates during company creation and branch configuration.

Recommended initial templates:

### HRIS Only

- Employees
- Attendance
- Leave Management
- HR Dashboard

### General Business

- HRIS modules
- Tasks
- Incidents
- Inventory

### Coworking Business

- HRIS modules
- Tasks
- Incidents
- Inventory
- Reservations
- Inquiries

### Custom Business

- Administrator manually selects applicable modules

Support:

- Create template
- Edit template
- Duplicate template
- Preview template
- Apply template
- Archive template

Templates must not automatically change every company already using them when edited.

A template should behave as a configuration preset.

Applying a template to an existing company or branch must display its impact and require explicit confirmation.

Do not allow templates to override company restrictions or critical module dependencies.

---

## 15. Implement module dependencies

Modules may require other modules or shared platform services.

Examples:

- Attendance requires employee and organization data.
- Leave Management requires employee information.
- Reservations may require room or resource management.
- HR Dashboard may consume Attendance and Leave Management data.
- Reports may consume data from multiple enabled modules.

Inspect actual dependencies in the existing application.

Distinguish between:

- Hard dependencies: Required for correct operation.
- Optional integrations: Useful but not required.
- Internal platform services: Can remain operational without exposing a separate user-facing module.

Do not automatically disable an entire dashboard because one optional data source becomes unavailable.

Implement dependency validation.

Reject circular dependency definitions.

When disabling a module with dependent functionality, show the affected modules and require administrators to resolve the impact.

Do not silently enable dependencies or grant new user permissions without administrator approval.

---

# PHASE 5 — DATABASE ARCHITECTURE AND MIGRATION

## 16. Proposed database architecture

Use the existing PostgreSQL database.

Do not create separate databases for each company unless a future explicitly approved isolation requirement demands it.

Implement a shared database with strict organization ownership and authorization.

Potential tables:

```text
companies
branches
system_modules
company_modules
branch_modules
user_company_access
user_branch_access
module_dependencies
module_templates
module_template_items
audit_logs
```

These names are conceptual.

Inspect and extend existing tables where possible.

### Companies

Suggested fields:

```text
id
name
code
business_type
description
logo
email
contact_number
address
status
created_by
created_at
updated_at
```

### Existing Branches

Add or reuse:

```text
company_id
```

Maintain existing branch IDs and relationships.

### Company Modules

Suggested fields:

```text
id
company_id
module_id
is_allowed
default_enabled
lifecycle_state
created_at
updated_at
updated_by
```

Add a unique constraint for company and module.

Validate that prohibited modules cannot have an enabled company default.

### Branch Modules

Suggested fields:

```text
id
branch_id
module_id
override_mode
lifecycle_state_override
created_at
updated_at
updated_by
```

Add a unique constraint for branch and module.

Use a nullable lifecycle override where inheritance is supported.

### User Company Access

Suggested fields:

```text
user_id
company_id
access_scope
created_at
created_by
```

Reuse existing user and role assignment structures if they already support equivalent functionality.

### Audit Logs

Capture:

```text
actor_user_id
company_id
branch_id
module_id
action
previous_value
new_value
reason
timestamp
request_id
```

Store configuration changes, not secrets or unnecessary sensitive business information.

### Database integrity

Implement:

- Foreign key constraints
- Appropriate deletion restrictions
- Unique constraints
- Scope-aware indexes
- Valid status constraints
- Company and branch relationship validation
- Transactional writes
- Safe migration scripts

Prevent mismatched company and branch IDs.

If business tables contain both IDs, enforce consistency using database constraints or equivalent reliable relational integrity.

---

## 17. Existing data migration requirements

The existing system contains branches including:

- GBR
- Mspaces Makati
- Mspaces Ortigas

The intended conceptual migration is:

```text
Mspaces Company
├── Existing Mspaces Makati branch
└── Existing Mspaces Ortigas branch

GBR Company
└── Existing GBR branch
```

Do not delete or recreate these branches.

Do not rename GBR unnecessarily.

Preserve existing branch codes and identifiers.

### Migration sequence

1. Inspect the existing database schema.
2. Create the Companies structure.
3. Add nullable company relationships to existing branches.
4. Create or identify the required company records.
5. Backfill existing branch-to-company relationships using verified mappings.
6. Identify all business data that depends on branch ownership.
7. Backfill company ownership where necessary.
8. Validate existing user and employee relationships.
9. Migrate existing module configurations and permissions.
10. Preserve existing authorized behavior without expanding user access.
11. Validate record counts and foreign keys.
12. Enforce required company relationships after validation.
13. Add indexes and constraints.
14. Test the migration against a safe local or staging database.
15. Document backup, verification, and rollback procedures.

If ownership is ambiguous, do not assign records to an arbitrary company.

Create a migration validation report listing records that require manual mapping.

Do not expose unassigned records to all companies.

### Migration safeguards

- Use additive migrations where practical.
- Preserve existing primary keys.
- Make seed and backfill procedures safely repeatable.
- Do not overwrite administrator-edited module settings during subsequent deployments.
- Do not execute migrations against production without explicit authorization.
- Do not broaden user access during migration.
- Preserve current business records and historical reporting.

---

## 18. Enforce company and branch ownership across business modules

Review every existing business module and enforce appropriate organization scope.

| Module | Recommended Scope |
|---|---|
| Employees | Employing company and authorized branch assignments |
| Attendance | Company and branch |
| Leave Management | Employing company with applicable branch scope |
| Tasks | Company and assigned branch or team |
| Incidents | Company and applicable branch |
| Reservations | Company and branch |
| Inquiries | Company and branch |
| Inventory | Company and branch |
| Assets | Company and branch, if implemented |
| Customers | Company and applicable branch scope, if implemented |
| Reports | Authorized organization scope |
| Notifications | Recipient and authorized organization scope |
| User Settings | Individual user |

Do not force unnecessary branch ownership onto records that are genuinely company-scoped.

Inspect the actual business model.

Ensure organization ownership is enforced during:

- Create
- Read
- Update
- Delete
- Search
- Bulk operations
- File imports
- File exports
- Reports
- Dashboard aggregation
- Notification access
- Background processing

Apply restrictions to nested relations and referenced records.

Never trust company IDs or branch IDs from client requests without server-side validation.

---

# PHASE 6 — BACKEND AUTHORIZATION AND SECURITY

## 19. Implement centralized effective module authorization

Create or extend a reusable NestJS authorization service responsible for resolving effective module availability and user access.

Possible service responsibilities:

```typescript
getEffectiveModuleConfiguration()
getAuthorizedWorkspaceScopes()
getAvailableModulesForUser()
isModuleEnabled()
canAccessModule()
canPerformModuleAction()
validateModuleDependencies()
```

Use existing service naming conventions.

Avoid spreading duplicate authorization logic across business services.

### Authorization logic

Access must be granted only when all applicable conditions are satisfied:

```text
Authenticated user
AND active user account
AND authorized company
AND authorized branch, where applicable
AND platform module available
AND company permits module
AND effective branch module enabled
AND required dependencies available
AND module lifecycle permits requested action
AND role or individual permission permits action
AND record belongs to authorized organization scope
```

Use fail-closed authorization for unknown modules, unresolved organization scopes, or missing permission definitions.

Core authentication and public endpoints must follow their own explicitly defined authorization policies.

Do not accidentally block login or administrative recovery through ordinary branch module settings.

---

## 20. Extend existing authorization guards

Inspect the existing NestJS guards and decorators.

Reuse or extend them.

Potential conceptual guard layers:

```text
Authentication Guard
Organization Scope Guard
Module Availability Guard
Permission Guard
Resource Ownership Validation
```

Do not introduce duplicate guards if existing guards can be safely extended.

Example conceptual decorator:

```typescript
@RequireModule('reservations')
@RequirePermission('reservations.create')
```

Use the actual existing permission keys.

Apply equivalent authorization to all protected endpoints.

### Security requirements

Prevent:

- Direct URL access to disabled modules
- Direct API access to disabled modules
- Unauthorized cross-company data access
- Unauthorized cross-branch data access
- IDOR vulnerabilities
- Privilege escalation
- Unauthorized role assignment
- Unauthorized module configuration changes
- Cross-company exports
- Cross-company file access
- Unauthorized report generation
- Cache leakage
- Unauthorized access through nested API endpoints

Use appropriate HTTP status codes.

Examples:

- `401` for unauthenticated requests
- `403` for authenticated requests lacking required authorization
- `404` for inaccessible resources when hiding their existence is appropriate

Do not expose confidential organization information through error messages.

---

## 21. Integrate existing User Access and Module Access

Keep existing functionality.

### User Access

Extend it to support:

- Company assignments
- Branch assignments
- Multiple company assignments
- Multiple branch assignments
- Company-scoped roles
- Branch-scoped permissions
- Explicit all-branches access
- Explicit platform-wide access

When selecting a company, only display eligible branches belonging to that company.

Prevent mismatched assignments.

### Module Access

Display:

- Module name
- Company availability
- Branch availability
- Role-based permission
- Individual user permission
- Effective access
- Reason access is denied

Example:

```text
Reservations

Company availability: Allowed
Branch configuration: Disabled
Role permission: Allowed
Individual permission: Allowed

Effective access: Denied

Reason: Reservations is disabled for this branch.
```

Preserve existing permission precedence where secure and appropriate.

Explicit security restrictions must take precedence over ordinary access grants.

Do not allow a branch manager to assign permissions beyond their delegated administrative authority.

Do not grant future company or branch access implicitly unless the administrator selects an explicitly defined dynamic access scope.

---

## 22. Administrative roles

Support the following conceptual administrative scopes:

### Super Admin

- Manage all companies
- Manage all branches
- Manage System Modules
- Configure company module availability
- Configure branch module availability
- Manage platform users and permissions
- Review platform audit logs

### Company Admin

- Manage assigned companies
- Manage authorized company branches
- Configure company and branch modules when delegated
- Manage users within authorized company scope
- View company reports and audit logs

### Branch Manager

- Manage assigned branches
- Manage branch operations
- Manage branch employees
- Configure branch modules only when explicitly delegated
- View authorized branch reports

### Staff

- Access assigned workspaces
- Use enabled and authorized modules
- Manage permitted personal and business records

Reuse existing roles if they already support these responsibilities.

Separate administrative configuration privileges from normal business module access.

A Super Admin's ability to manage a disabled module does not automatically mean normal business transactions may bypass its disabled state.

---

# PHASE 7 — DYNAMIC WORKSPACE AND FRONTEND

## 23. Implement company and branch workspace switcher

Add a workspace switcher in the existing sidebar or application header.

Example:

```text
MAVIC
WORKSPACE OS

Current Workspace
[Mspaces Makati ▼]

Available Workspaces

Mspaces Company
  ├── All Authorized Branches
  ├── Mspaces Makati
  └── Mspaces Ortigas

GBR Company
  └── GBR Branch
```

Show only organizations that the user is authorized to access.

### Workspace behavior

Single-branch user:

- Automatically select assigned branch.
- Hide unnecessary workspace selection controls.

Multiple-branch user:

- Allow switching among assigned branches.
- Support aggregated views when authorized.

Multiple-company user:

- Allow company selection.
- Display authorized branches under each company.

Platform administrator:

- Allow platform-wide administration.
- Allow organization-specific workspace selection.

### Workspace persistence

Remember the user's last valid workspace using the existing preference mechanism.

On login or refresh, validate the saved workspace against current permissions.

If access has been removed, select another valid authorized workspace or show a controlled no-access state.

Do not trust a workspace ID stored in local storage as proof of authorization.

---

## 24. Implement dynamic sidebar generation

Refactor the existing sidebar to generate navigation from:

- Registered system modules
- Current workspace
- Company module settings
- Branch module settings
- Effective module availability
- User roles
- Individual permissions
- Existing navigation groups

Avoid duplicating module visibility logic in every sidebar component.

### Example Mspaces sidebar

```text
WORKSPACE
├── Overview
└── HR Dashboard

MY WORKSPACE
├── My Profile
├── Leave
├── Tasks
└── Incidents

HR MANAGEMENT
├── Employees
├── Attendance
└── Leave Management

BUSINESS
├── Reservations
├── Inquiries
└── Inventory
```

### Example GBR sidebar

```text
WORKSPACE
├── Overview
└── HR Dashboard

MY WORKSPACE
├── My Profile
├── Leave
├── Tasks
└── Incidents

HR MANAGEMENT
├── Employees
├── Attendance
└── Leave Management

BUSINESS
└── Inventory
```

If GBR does not use any business modules, hide the Business navigation group entirely.

Do not display unavailable menu items as empty or unnecessarily disabled links.

Administrative navigation must follow its own administrative permission scope.

### Nested menu handling

Support modules containing multiple pages.

Examples:

```text
Leave Management
├── Requests & Approvals
├── Policy Settings
└── Credit Reports

Inquiries
├── Inquiry List
├── Monitoring
└── Reports
```

Evaluate parent and child permissions properly.

Hide a parent navigation group when none of its child routes are accessible.

Do not incorrectly grant access to every child route simply because the parent module is available.

Personal leave and administrative leave management should share the appropriate module availability rules while retaining distinct action permissions.

---

## 25. Protect frontend routes

Frontend route protection must use the same effective access policy as backend authorization.

If a user attempts to visit a disabled or unauthorized module:

- Prevent protected content from rendering.
- Display a controlled access-denied or module-unavailable page.
- Offer navigation back to an authorized workspace.
- Do not briefly display sensitive data before redirecting.

If a user switches from Mspaces to GBR while viewing Reservations:

- Clear or isolate previous workspace data.
- Recalculate module availability.
- Redirect to the nearest authorized page or Overview.
- Do not retain Mspaces reservation data in the GBR workspace.

---

## 26. Workspace data refresh and caching

When switching company or branch:

- Refresh effective module configuration.
- Refresh permissions.
- Refresh sidebar navigation.
- Refresh dashboard data.
- Refresh report availability.
- Refresh notification context.
- Refresh module-specific queries.
- Cancel or ignore obsolete in-flight requests.
- Clear or isolate previous workspace-sensitive state.

Cache keys must include appropriate organization and user context.

Do not reuse sensitive cached data across companies or branches.

When administrators change module availability or user permissions:

- Invalidate relevant server-side authorization caches.
- Refresh affected frontend configuration.
- Ensure new backend requests enforce the updated settings immediately or according to a documented consistent invalidation policy.

Do not require users to log out merely to enforce revoked module permissions.

Avoid process-local-only configuration caches that can become inconsistent across multiple API replicas.

Use existing shared infrastructure where available.

---

# PHASE 8 — EXISTING MODULE INTEGRATION

## 27. Integrate all existing modules

Review and update every currently implemented module.

Do not limit the implementation to the sidebar.

### Employees

- Scope employee lists to authorized companies and branches.
- Validate employing company and branch assignments.
- Prevent unauthorized employee record access.

### Attendance

- Apply company and branch filters.
- Validate attendance imports against selected branches.
- Prevent cross-company attendance records.
- Preserve branch-specific biometric import formats.
- Restrict attendance exports and payroll-related summaries.

### Leave Management

- Apply employing-company scope.
- Preserve employee leave balances.
- Validate approval authority.
- Support existing company or branch leave policy configurations where applicable.
- Prevent unauthorized leave balance changes.

### Tasks

- Restrict task creation and assignment to authorized users and organization scopes.
- Prevent cross-company task assignment unless a future explicitly supported workflow permits it.
- Preserve existing task progress and history.

### Incidents and Discipline

- Restrict confidential employee incident records.
- Enforce appropriate HR, manager, and individual user access.
- Preserve existing response and disciplinary workflows.

### Reservations

- Apply company and branch module availability.
- Scope rooms, resources, booking calendars, reservations, and customer records.
- Restrict reservation management to authorized users.
- Preserve payment verification and existing booking workflows.

### Inquiries

- Apply organization ownership to inquiry records.
- Restrict inquiry monitoring and assigned staff.
- Preserve existing tracking and reporting workflows.

### Inventory

- Scope items, stock movements, equipment, warehouses, and assets.
- Validate transfers between authorized locations.
- Do not permit cross-company stock transfers unless explicitly supported by a separate controlled workflow.

### Additional modules

Discover other existing modules and integrate them with the same authorization model.

Do not create unnecessary replacement modules.

---

## 28. Integrate the public client reservation frontend

The existing client reservation frontend must continue using the existing NestJS backend and PostgreSQL database.

Do not create a new reservation backend.

Update public reservation availability to respect:

- Active company status
- Active branch status
- Reservations module availability
- Public booking configuration
- Branch operating hours
- Room or resource availability
- Existing booking rules

If Reservations is disabled for GBR:

- GBR must not appear as an available booking location.
- GBR rooms must not be exposed through public booking endpoints.
- Direct requests to create GBR reservations must be rejected.

Apply checks to:

- Public branch lists
- Public room lists
- Availability calendars
- Booking submissions
- Price or quotation endpoints
- Payment instructions
- Booking confirmation flows

Revalidate module and branch availability when a booking is submitted.

Do not trust availability previously loaded by the client.

Existing booking confirmations, customer obligations, and permitted cancellation processes must be handled safely during module wind-down.

Do not expose confidential internal company configuration through public APIs.

---

# PHASE 9 — DYNAMIC DASHBOARDS, REPORTS, AND NOTIFICATIONS

## 29. Refactor Overview Dashboard

The Overview dashboard should display relevant widgets based on:

- Current company
- Current branch
- Enabled modules
- User permissions
- Applicable business data

Example Mspaces widgets:

- Total employees
- Attendance summary
- Upcoming reservations
- Room utilization
- Inquiry conversion
- Inventory alerts
- Pending tasks
- Pending leave requests

Example GBR widgets:

- Total employees
- Attendance summary
- Pending leave requests
- Tasks
- Incidents
- Inventory, when applicable
- Future GBR-specific operational widgets

Do not render reservation widgets when Reservations is disabled.

Do not render zero-value cards as substitutes for unavailable modules.

Distinguish between:

- Module unavailable
- User unauthorized
- Module available with no records
- Data loading
- Data retrieval failure

### Dashboard widget registry

Introduce a reusable registry or equivalent architecture.

Example conceptual definition:

```typescript
interface DashboardWidgetDefinition {
  key: string;
  requiredModule?: string;
  requiredPermissions: string[];
  supportedScopes: string[];
}
```

Keep widget rendering and data loading connected to implemented components.

Do not allow arbitrary executable dashboard definitions from database configuration.

Use:

- Responsive cards
- Reusable statistics components
- Dynamic charts
- Consistent loading skeletons
- Proper empty states
- Accessible tooltips
- Subtle animation
- Existing theme tokens

Use actual authorized backend data.

---

## 30. Refactor HR Dashboard

HR Dashboard availability and content must depend on supported HR modules and user permissions.

Potential widgets:

- Employee headcount
- Active employees
- Attendance rate
- Absences
- Tardiness
- Overtime
- Leave utilization
- Pending leave approvals
- Employee distribution
- Incident summaries, when authorized

If Attendance is disabled, hide attendance-related widgets while retaining other available HR widgets.

Use company and branch filters based on authorized workspace scope.

Do not reveal confidential HR statistics to users lacking appropriate permissions.

---

## 31. Refactor Reports module

Reports should dynamically display supported report categories.

Example:

```text
Reports
├── HR Reports
│   ├── Employee Reports
│   ├── Attendance Reports
│   └── Leave Reports
├── Operations Reports
│   ├── Task Reports
│   ├── Incident Reports
│   └── Inventory Reports
└── Business Reports
    ├── Reservation Reports
    └── Inquiry Reports
```

Only show report categories for enabled modules and authorized users.

Apply authorization to actual report generation, not just report menus.

For aggregate views:

- Include only branches the user is authorized to access.
- Include only branches where the corresponding module permits reporting.
- Do not silently include disabled module data.
- Clearly identify the included reporting scope.
- Require an eligible specific branch when creating branch-owned transactions.

Preserve existing export formats where implemented.

Protect exported files and download endpoints.

---

## 32. Integrate Notifications and background processing

Notifications must respect user access and organization scope.

Implement:

- Company-aware notifications
- Branch-aware notifications
- Module-aware notifications
- Authorized recipients
- Permission-aware notification links
- Workspace-sensitive notification filtering where applicable

When a module becomes disabled:

- Prevent unauthorized notification content from being exposed.
- Prevent links from opening unavailable pages.
- Stop creating ordinary operational notifications for prohibited new transactions.
- Preserve required security, audit, and existing-transaction notifications according to lifecycle policy.

Review background jobs, queues, webhooks, scheduled reports, and automated business workflows.

Do not allow background processing to bypass company and module restrictions.

Use appropriately scoped service identities for legitimate system operations.

---

# PHASE 10 — MODULE LIFECYCLE MANAGEMENT

## 33. Implement safe module activation and deactivation

For modules with ongoing business transactions, support:

```typescript
type ModuleLifecycleState =
  | 'ENABLED'
  | 'READ_ONLY'
  | 'WIND_DOWN'
  | 'DISABLED';
```

Keep lifecycle state separate from the configured inheritance mode.

### ENABLED

Allow normal operations according to user permissions.

### READ_ONLY

Allow authorized viewing of permitted existing records.

Reject ordinary write operations.

### WIND_DOWN

Prevent new business transactions.

Allow explicitly defined actions required to resolve existing transactions.

Examples:

- Complete or cancel existing bookings.
- Resolve pending inquiries.
- Close existing tasks.
- Complete existing approval workflows.

Each module must define which actions are permitted during wind-down.

Do not treat wind-down as unrestricted write access.

### DISABLED

Remove normal user-facing availability and deny ordinary module operations.

Preserve existing records.

Authorized administrative configuration and audit access may remain available.

### Effective lifecycle

A lower-level configuration must never bypass a stricter platform or company restriction.

Validate compatible lifecycle combinations.

When restrictions overlap, allow only actions permitted by every applicable layer.

---

## 34. Module deactivation impact analysis

Before disabling a module, inspect relevant operational records.

Example:

```text
Disable Reservations

Branch: Mspaces Makati

Upcoming reservations: 8
Pending confirmations: 3
Historical reservations: 248

Recommended action:
Resolve active transactions or select Wind-down mode.
```

Display:

- Affected branches
- Affected users
- Dependent modules
- Active transactions
- Pending approvals
- Scheduled jobs
- Public frontend impact
- Historical data retention

Do not automatically delete, cancel, or complete business records when a module is disabled.

Prevent immediate full deactivation if unresolved records require continued operational access, unless an explicitly authorized exception workflow exists.

Record the administrator, reason, previous configuration, and new configuration in audit logs.

When re-enabling a module:

- Restore authorized access to retained data.
- Revalidate dependencies.
- Respect existing user permissions.
- Do not automatically reactivate previously cancelled transactions or grant permissions.

---

# PHASE 11 — UI/UX AND DESIGN CONSISTENCY

## 35. Follow existing MAVIC design standards

Do not create a separate visual identity for new administration features.

Reuse:

- Existing sidebar
- Existing header
- Existing breadcrumb components
- Existing typography
- Existing table components
- Existing cards
- Existing filters
- Existing pagination
- Existing dialog components
- Existing form controls
- Existing notification and toast components
- Existing icons
- Existing badges
- Existing loading components

Maintain a modern, clean, professional enterprise management interface.

### Appearance compatibility

Every new page must support:

- Light mode
- Dark mode
- System theme, if already supported
- User-selected accent color
- Header font size preferences
- Title font size preferences
- Body font size preferences

Use existing semantic theme variables and design tokens.

Do not hardcode red, white, teal, or other accent colors into components unless required for semantic meaning.

Red must remain reserved for appropriate error, destructive-action, or required-field indicators.

In dark mode:

- Avoid unintended white cards.
- Use consistent dark surface layers.
- Use appropriate border colors.
- Maintain readable text contrast.
- Ensure dropdowns, modals, tables, and skeletons follow the active theme.

### Responsive design

Support:

- Large desktop
- Standard desktop
- Laptop
- Tablet
- Mobile

Prevent:

- Horizontal page overflow
- Clipped action menus
- Unusable module configuration tables
- Overlapping forms
- Broken dialogs
- Excessive unused whitespace

Use responsive card and list alternatives for dense tables on smaller screens.

### Loading states

Every new page must have a content-specific loading skeleton.

Examples:

- Companies page skeleton should resemble company cards or company table rows.
- Branch settings skeleton should resemble tabs and module configuration controls.
- Dashboard skeleton should resemble actual widget layouts.
- Module access skeleton should resemble its permissions table.

Do not display unauthorized navigation while waiting for effective module access to load.

### Forms

- Mark required fields using a red `*`.
- Do not add unnecessary “Optional” labels.
- Provide clear validation messages.
- Prevent duplicate submissions.
- Display save progress.
- Confirm destructive or high-impact configuration changes.
- Support keyboard navigation.
- Use accessible labels.
- Maintain visible focus states.

---

# PHASE 12 — API DESIGN

## 36. Implement or extend necessary REST APIs

Use existing route conventions and API versioning.

Suggested conceptual endpoints:

### Companies

```text
GET    /companies
POST   /companies
GET    /companies/:companyId
PATCH  /companies/:companyId
GET    /companies/:companyId/branches
GET    /companies/:companyId/modules
PUT    /companies/:companyId/modules
GET    /companies/:companyId/activity
```

### Branch configuration

```text
GET    /branches/:branchId/modules
PUT    /branches/:branchId/modules
GET    /branches/:branchId/modules/effective
POST   /branches/:branchId/modules/preview
POST   /branches/:branchId/modules/reset
```

### System modules

```text
GET    /system-modules
GET    /system-modules/:moduleKey
PATCH  /system-modules/:moduleKey/status
GET    /system-modules/:moduleKey/dependencies
GET    /system-modules/:moduleKey/usage
```

### Module templates

```text
GET    /module-templates
POST   /module-templates
PATCH  /module-templates/:templateId
POST   /module-templates/:templateId/preview
POST   /module-templates/:templateId/apply
```

### Current user workspace

```text
GET    /me/workspaces
GET    /me/effective-modules
GET    /me/effective-permissions
```

These are suggested endpoints.

Reuse existing routes when equivalent functionality exists.

### API requirements

- DTO validation
- Authentication
- Authorization
- Scope validation
- Input sanitization
- Pagination
- Filtering
- Stable response contracts
- Transactional configuration updates
- Concurrency protection
- Audit logging
- Appropriate error handling
- Existing Swagger/OpenAPI integration, where applicable

Provide effective module information in a frontend-friendly response.

Example:

```json
{
  "workspace": {
    "companyId": "company-id",
    "branchId": "branch-id"
  },
  "modules": [
    {
      "key": "attendance",
      "companyAllowed": true,
      "companyDefaultEnabled": true,
      "branchOverride": "INHERIT",
      "effectiveEnabled": true,
      "lifecycleState": "ENABLED",
      "permissions": {
        "view": true,
        "create": true,
        "update": false
      }
    },
    {
      "key": "reservations",
      "companyAllowed": false,
      "companyDefaultEnabled": false,
      "branchOverride": "INHERIT",
      "effectiveEnabled": false,
      "reason": "COMPANY_MODULE_PROHIBITED",
      "permissions": {
        "view": false,
        "create": false,
        "update": false
      }
    }
  ]
}
```

Return administrative configuration reasons only to users permitted to view them.

Frontend responses must not expose unauthorized company metadata.

---

# PHASE 13 — FUTURE MODULE EXTENSIBILITY

## 37. Standardize future module development

MAVIC must support future business modules without substantial changes to organization management.

When developers introduce a new module, the process should be:

```text
Develop backend functionality
        ↓
Create database entities and migrations
        ↓
Create frontend pages
        ↓
Define permissions
        ↓
Register module metadata
        ↓
Register navigation
        ↓
Register dependencies
        ↓
Register supported widgets and reports
        ↓
Deploy and synchronize registry
        ↓
Super Admin allows module for company
        ↓
Configure selected branches
        ↓
Assign authorized user permissions
        ↓
Module appears in eligible workspaces
```

New non-core business modules should be unavailable to companies by default until explicitly configured.

Do not automatically enable a newly deployed business module for every existing company.

Create a reusable module development guide containing:

- Module folder conventions
- Registry registration procedure
- Organization ownership requirements
- Permission requirements
- API authorization requirements
- Sidebar integration
- Dashboard integration
- Report integration
- Notification integration
- Loading skeleton requirements
- Appearance requirements
- Testing requirements

Save the guide as:

`docs/architecture/module-development-guide.md`

Use a modular monolith architecture unless the existing application has an explicitly established different architectural requirement.

Do not introduce microservices unnecessarily.

---

# PHASE 14 — TESTING AND QUALITY ASSURANCE

## 38. Implement automated testing

Reuse the existing test framework.

Add unit, integration, and end-to-end tests where appropriate.

### Module resolution tests

Test:

- Company module allowed
- Company module prohibited
- Branch inherits enabled default
- Branch inherits disabled default
- Branch explicitly enabled
- Branch explicitly disabled
- Global module unavailable
- Dependency unavailable
- Read-only lifecycle
- Wind-down lifecycle
- Disabled lifecycle
- Unknown module
- Core module protection
- Concurrent configuration updates

### Organization access tests

Test:

- Single-company user
- Single-branch user
- Multiple-branch user
- Multiple-company user
- All-branches access
- Platform administrator
- Unauthorized company
- Unauthorized branch
- Mismatched company and branch IDs
- Removed company access
- Removed branch access
- Inactive company
- Inactive branch

### Cross-company security tests

Use isolated test fixtures representing Mspaces and GBR.

Verify:

- GBR cannot retrieve Mspaces employee records.
- GBR cannot retrieve Mspaces reservations.
- GBR cannot retrieve Mspaces inquiries.
- GBR cannot retrieve Mspaces inventory.
- Mspaces cannot retrieve GBR confidential records.
- Changing a company ID does not bypass authorization.
- Changing a branch ID does not bypass authorization.
- Changing a record ID does not bypass resource ownership.
- Unauthorized reports and exports are rejected.
- Unauthorized file downloads are rejected.
- Bulk operations cannot include unauthorized records.

### Frontend tests

Verify:

- Sidebar displays effective modules.
- Disabled modules disappear.
- Empty navigation groups disappear.
- Workspace switching refreshes data.
- Direct URL access is denied.
- Old workspace data is not briefly displayed.
- Dashboard widgets are dynamic.
- Module Access displays effective permissions.
- Company and branch settings work.
- Module templates work.
- Loading states match page content.
- Dark and light modes work.
- Accent color preferences work.
- Responsive layouts remain usable.

### Public reservation tests

Verify:

- Only eligible branches appear.
- Disabled Reservations branches are excluded.
- Direct booking submissions are rejected.
- Existing transactions are handled according to lifecycle.
- Availability is revalidated on submission.

### Regression tests

Verify existing working functionality:

- Login
- Logout
- Forgot password
- User management
- Role management
- Employee management
- Attendance imports
- Leave requests
- Leave approvals
- Tasks
- Incidents
- Reservations
- Inquiries
- Inventory
- Notifications
- Reports
- Appearance settings

Do not mark tests as passed if they were not actually executed.

Document unavailable tests and their blockers.

---

## 39. Required acceptance scenarios

Implementation is considered complete only when the following scenarios are verified.

### Scenario A — Mspaces Makati

Given Reservations and Inquiries are enabled, an authorized Mspaces Makati user must see and use those modules.

### Scenario B — GBR

Given Reservations and Inquiries are prohibited for GBR, a GBR user must not see those modules or access their data through direct URLs or API requests.

### Scenario C — Branch override

Given Mspaces allows Reservations, Makati may enable Reservations while Ortigas disables it.

Each branch must have independent effective behavior.

### Scenario D — Company restriction

Given a company prohibits Reservations, a branch administrator must not be able to override the restriction.

### Scenario E — Individual user permissions

Given Inventory is enabled for a branch, an employee without Inventory permission must not see or access it.

### Scenario F — Workspace switching

When an authorized administrator switches from Mspaces to GBR, the sidebar, dashboards, reports, notifications, and data must update to the selected workspace.

### Scenario G — Historical data preservation

When a module is disabled and later re-enabled, existing records must remain intact.

### Scenario H — Future company

An administrator must be able to create a new company and branch, apply a module template, configure permitted modules, and assign users without changing company-specific source code.

### Scenario I — Future business module

A newly implemented and registered business module must be assignable to selected companies and branches without rewriting the existing sidebar authorization architecture.

### Scenario J — Security isolation

No ordinary user may access unauthorized company records by manipulating request parameters.

### Scenario K — Revoked access

When an administrator revokes a user's module or branch access, subsequent protected backend requests must be rejected according to the documented invalidation policy.

### Scenario L — Active transactions

Disabling a module with unresolved operational transactions must invoke the defined impact validation and lifecycle rules.

### Scenario M — Migration safety

Existing branch IDs, employee relationships, business records, and previously authorized workflows must remain intact after migration.

---

# PHASE 15 — DOCUMENTATION, BUILD, AND CI/CD

## 40. Create implementation documentation

Follow existing documentation conventions.

If no equivalent structure exists, create:

```text
docs/
└── architecture/
    ├── multi-company-assessment.md
    ├── multi-company-architecture.md
    ├── multi-company-implementation-plan.md
    ├── company-branch-module-flow.md
    ├── database-migration-guide.md
    ├── module-development-guide.md
    ├── authorization-and-security.md
    └── implementation-test-report.md
```

Documentation must include:

- Architecture overview
- Organization hierarchy
- Module registry structure
- Configuration precedence
- Database relationships
- Authorization rules
- Data ownership rules
- Migration procedures
- Rollback procedures
- API endpoints
- User flows
- Future module integration
- Testing results
- Known limitations

Update existing documentation rather than duplicating equivalent documents.

---

## 41. Validate builds and deployment configuration

Inspect existing package scripts and CI/CD workflows.

Execute the applicable checks:

- TypeScript type checking
- Frontend build
- Backend build
- Public reservation frontend build
- Lint checks
- Unit tests
- Integration tests
- End-to-end tests
- Database migration validation

Review:

- Existing Dockerfiles
- Docker Compose configuration
- GitHub Actions workflows
- Environment variable templates
- Database migration deployment sequence
- API replica consistency
- Production startup behavior

Do not require Docker Desktop if the existing local workflow does not require it.

Do not install unnecessary global dependencies.

Do not commit secrets.

Do not bypass failing tests or disable security checks to make CI pass.

If an existing build failure is unrelated to this implementation, document it separately.

---

# PHASE 16 — IMPLEMENTATION ORDER

## 42. Follow this controlled sequence

### Step 1 — Assessment

Analyze the existing system and document the current architecture.

### Step 2 — Database foundation

Implement organization entities and safe migrations.

### Step 3 — Organization authorization

Implement company and branch access resolution.

### Step 4 — Module registry

Create or extend centralized module definitions.

### Step 5 — Module configuration

Implement company defaults, branch overrides, dependencies, and effective availability.

### Step 6 — Backend protection

Integrate centralized module and organization authorization before exposing new configuration features.

### Step 7 — Administration interfaces

Implement Companies, Branch Module Settings, System Modules, and templates.

### Step 8 — User access integration

Extend existing role, user, and module access management.

### Step 9 — Dynamic workspace

Implement workspace switching, dynamic sidebar, and route protection.

### Step 10 — Business module integration

Update all existing modules and the public reservation frontend.

### Step 11 — Dashboard and reports

Implement dynamic dashboards, reports, and notifications.

### Step 12 — Lifecycle and audit

Implement safe deactivation, impact analysis, and audit history.

### Step 13 — Testing

Perform authorization, migration, regression, and UI testing.

### Step 14 — Production readiness

Validate builds, CI/CD, configuration, and deployment documentation.

Validate each phase before proceeding to dependent functionality.

Do not expose a partially implemented multi-company architecture that allows unscoped access.

Use controlled rollout or feature gating if necessary.

If a phase has a critical blocker, document it and continue only with independent changes that can be implemented safely.

---

# PHASE 17 — FINAL IMPLEMENTATION REPORT

## 43. Provide a comprehensive completion report

After implementation, provide the following:

### Executive summary

- What was implemented
- Main architecture changes
- Business capabilities added

### Existing functionality reused

Identify existing services, components, permissions, and tables that were reused.

### New functionality

List completed features and their locations.

### Modified files

List important modified files grouped by:

- Frontend
- Backend
- Database
- Shared components
- Tests
- Documentation
- CI/CD

### Database migrations

Provide:

- Migration names
- Schema changes
- Data backfill behavior
- Migration execution instructions
- Required backups
- Rollback instructions

### API changes

List new and modified endpoints.

### Security changes

Explain:

- Company isolation
- Branch isolation
- Module authorization
- Resource ownership
- Permission validation
- Public API restrictions

### Testing results

For each test category, report:

- Passed
- Failed
- Not executed
- Blocked

Include actual commands executed.

### Known limitations

Identify incomplete functionality, architectural decisions, risks, and blockers.

Do not hide implementation issues.

### Manual verification guide

Provide step-by-step instructions for testing:

1. Creating a company.
2. Creating a branch.
3. Applying a module template.
4. Disabling Reservations for GBR.
5. Enabling Reservations for Mspaces.
6. Configuring an individual branch override.
7. Assigning user permissions.
8. Switching workspaces.
9. Testing direct URL access.
10. Testing unauthorized API requests.
11. Reviewing dashboards and reports.
12. Re-enabling a disabled module.

### Future improvements

List additional improvements separately from the completed implementation.

---

# FINAL TARGET ARCHITECTURE

The expected conceptual architecture is:

```text
MAVIC CENTRALIZED SYSTEM
│
├── CORE PLATFORM
│   ├── Authentication
│   ├── Users
│   ├── Roles
│   ├── Permissions
│   ├── Notifications
│   ├── Appearance
│   └── Audit Logs
│
├── ORGANIZATION MANAGEMENT
│   ├── Companies
│   ├── Branches
│   ├── Departments
│   └── Workspace Access
│
├── MODULE MANAGEMENT
│   ├── System Module Registry
│   ├── Company Module Settings
│   ├── Branch Module Settings
│   ├── Module Templates
│   ├── Module Dependencies
│   ├── Module Lifecycle
│   └── Effective Module Access
│
├── SHARED HRIS
│   ├── Employees
│   ├── Attendance
│   ├── Leave Management
│   └── Employee Self-Service
│
├── GENERAL OPERATIONS
│   ├── Tasks
│   ├── Incidents & Discipline
│   └── Inventory
│
├── BUSINESS MODULES
│   ├── Reservations
│   ├── Inquiries
│   ├── Future GBR Modules
│   └── Future Business Modules
│
├── ANALYTICS
│   ├── Dynamic Overview
│   ├── Dynamic HR Dashboard
│   └── Dynamic Reports
│
└── PUBLIC APPLICATIONS
    └── Client Reservation Booking
```

# FINAL INSTRUCTION

Start by thoroughly inspecting the existing MAVIC repository.

Create the implementation plan based on the actual application architecture, not assumptions.

Then implement the required changes incrementally.

Prioritize security, data preservation, reusability, maintainability, backward compatibility, scalability, and consistent user experience.

Do not rebuild working features unnecessarily.

Do not hardcode any company-specific module behavior.

Do not treat hiding frontend navigation as complete authorization.

The final result must allow MAVIC Super Admins and authorized administrators to configure which system modules each company and branch can use, while ensuring that users can only access the modules, actions, and records they are authorized to use.

MAVIC must become a flexible, centralized, multi-company enterprise management platform capable of supporting current and future sister companies with different business requirements.

Proceed with repository analysis, implementation planning, development, testing, validation, and documentation.