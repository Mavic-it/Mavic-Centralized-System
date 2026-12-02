# MAVIC Security QA Report

## 1. Scope, Revision, and Environment

- Repository: `Mavic-it/Mavic-Centralized-System`
- Revision inspected: `1e7c02136de9fe5a66a7cbef9599a749ac4e4ba5`
- Worktree: dirty; existing application, test, and documentation changes were preserved.
- Scope: authentication/logout, password hashing/reset, session expiry/revocation, cookie handling, login/reset rate limiting, SQL injection, XSS/output encoding, sensitive data and logging, file uploads, CORS/security headers, public reservation security, server-side authorization and tenant scope.
- Environment: repository/static review only. The local environment has been described as using `mavic_db`, with isolation unverified. No live endpoint, browser/login page, shared database, mutation, E2E test, scanner, dependency installation, or secret access was performed.
- First-pass narrow `security-review` result was “No security vulnerabilities found in the reviewed changes.” It was treated only as evidence for that limited review, not as repository-wide assurance.
- Assumptions and expected behavior:
  - Authentication must fail closed.
  - Server-side role, module, company, branch, and resource ownership checks remain authoritative.
  - Password and payment secrets must remain outside source and logs.
  - Public endpoints must validate input and apply bounded persistent rate limits.
  - Sessions must expire and be revocable across API replicas.

## 2. Static and Executed Test Matrix

| ID | Module / tenant role | Scenario | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-01 | Auth / all roles | Login input and account/password failures | Generic failure; no account enumeration | Generic `Invalid email or password`; active account, password, and temporary-password checks are server-side | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts) |
| SEC-02 | Auth / all roles | Password storage | PBKDF2 or bcrypt verification; no plaintext | Supports bcrypt and salted PBKDF2-SHA512 120,000 iterations for new hashes | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts) |
| SEC-03 | Auth / all roles | Login rate limiting | Atomic, cross-replica account/IP limits | Account 10/15 minutes and source 50/15 minutes through persistent provider | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [persistent-rate-limiter.ts](../../../application/api/src/security/persistent-rate-limiter.ts) |
| SEC-04 | Auth / all roles | Password reset abuse | Generic response and persistent bounded limiting | Shared PostgreSQL-backed source limit is applied before account lookup; throttled requests retain the same generic response | PASS (STATIC + EXECUTED) | [password-management.service.ts](../../../application/api/src/foundation/auth/password-management.service.ts#L27), focused tests in section 8 |
| SEC-05 | Password change / all authenticated roles | Password change verification | Strong policy, current-password verification, session revocation | 12+ character complexity check, old-password verification, conditional update, and revoke-for-user | PASS (STATIC) | [password-management.service.ts](../../../application/api/src/foundation/auth/password-management.service.ts) |
| SEC-06 | Password reset / admins | Reset approval and branch scope | Separate administrator, approved request, and authorized branch scope | Separate actor check, approved state, branch scope, and scoped SQL | PASS (STATIC) | [password-management.service.ts](../../../application/api/src/foundation/auth/password-management.service.ts) |
| SEC-07 | Session / all roles | 24-hour expiry and payload integrity | Reject expired, unknown, modified, or revoked sessions | HMAC-SHA256 signed body, 24-hour expiry, shared PostgreSQL record/hash/revocation validation | PASS (STATIC) | [session.service.ts](../../../application/api/src/foundation/auth/session.service.ts), [session.storage.ts](../../../application/api/src/foundation/auth/session.storage.ts) |
| SEC-08 | Session / all roles | Stale role/account/branch state | Revalidate authoritative database state each request | Account status/role and branch/company scope rechecked in workspace-session validation | PASS (STATIC) | [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts), [auth.middleware.ts](../../../application/api/src/foundation/auth/auth.middleware.ts) |
| SEC-09 | Cookie / all roles | HttpOnly, SameSite, Secure in production, logout revocation | Safe cookie attributes; logout invalidates server record | HttpOnly; SameSite=Lax; Secure in production; logout revokes session ID and clears cookie | PASS (STATIC) | [auth.controller.ts](../../../application/api/src/foundation/auth/auth.controller.ts), [auth.service.ts](../../../application/api/src/foundation/auth/auth.service.ts) |
| SEC-10 | CORS / all origins | Explicit origins and credentials | No wildcard origin; credentials only for configured origins | Origin allowlist; credentials enabled; no wildcard origin observed | PASS (STATIC) | [main.ts](../../../application/api/src/main.ts) |
| SEC-11 | API headers / all roles | Baseline security headers | CSP/frame/HSTS/content-type protections as applicable | Bootstrap applies `nosniff`, frame denial, and no-referrer; HSTS is conditional on production HTTPS. Focused policy tests pass. | PASS (STATIC + EXECUTED) | [main.ts](../../../application/api/src/main.ts#L14), [api-security-headers.spec.ts](../../../application/api/src/security/api-security-headers.spec.ts) |
| SEC-12 | SQL / all modules | Dynamic and user-sourced SQL | Parameterized values and allowlisted dynamic columns | Most queries use PostgreSQL parameters; dynamic company update assignments derive from an allowlisted DTO field map | PASS (STATIC) | [company.service.ts](../../../application/api/src/foundation/companies/company.service.ts), [public-booking.service.ts](../../../application/api/src/operations/reservations/public-booking.service.ts) |
| SEC-13 | XSS / web and booking | User-generated output | Destination-safe rendering; no raw HTML sinks | No `dangerouslySetInnerHTML`, `innerHTML`, `v-html`, or equivalent sink found in application source | PASS (STATIC) | Repository static search |
| SEC-14 | Logging / all roles | Password, token, cookie and secret logs | No secrets or reset codes in application logs | No secret/password/token/cookie logging pattern found in API source; only bounded operational warnings observed | PASS (STATIC) | API static search |
| SEC-15 | File upload / employees/work/CRM | Type, size and content validation | Reject oversized, wrong MIME, wrong extension/content | Multer 5 MB/other limits, filename checks, and magic-byte/PDF validation observed | PASS (STATIC) | [employee-document.controller.ts](../../../application/api/src/hr/documents/employee-document.controller.ts), [employee-profile-picture.controller.ts](../../../application/api/src/hr/employees/employee-profile-picture.controller.ts), [manual-payment.security.ts](../../../application/api/src/operations/reservations/manual-payment.security.ts) |
| SEC-16 | Public booking / guests | Validation and booking abuse | Strict DTO validation, booking-window checks, idempotency and capacity/concurrency guards | Strict DTO validation, payment secret fail-close, advisory transaction lock, payload hash and public/persistent limits | PASS (STATIC) | [public-booking.dto.ts](../../../application/api/src/operations/reservations/public-booking.dto.ts), [public-booking.service.ts](../../../application/api/src/operations/reservations/public-booking.service.ts), [public-booking.guard.ts](../../../application/api/src/operations/reservations/public-booking.guard.ts) |
| SEC-17 | Public booking / guests | Public cancellation and personal data | Enumeration-safe generic response | Reference/email mismatch is handled with the same response; cancellation remains pending approval | PASS (STATIC) | [public-booking.service.ts](../../../application/api/src/operations/reservations/public-booking.service.ts) |
| SEC-18 | Server authorization / company/branch/role | UI-independent denial | Server checks on every protected route/resource | Global guard, module permissions, role/action scope, branch/company scope and resource ownership helpers | PASS (STATIC) | [auth.guard.ts](../../../application/api/src/foundation/auth/auth.guard.ts), [authorization.service.ts](../../../application/api/src/security/authorization/authorization.service.ts) |
| SEC-19 | Session/auth unit behavior | Existing focused unit tests | Security-focused tests pass | Initial run: 5 files/52 tests passed. Remediation run: 3 files/26 tests passed; exit 0. | PASS (EXECUTED) | Commands and results in section 8 |
| SEC-20 | Live HTTP role/tenant matrix | Anonymous, wrong role, wrong company/branch | Fail closed with sanitized responses | Not run: isolation unverified and live pages/database were excluded | BLOCKED | Environment constraint |
| SEC-21 | Database-backed E2E | Session, reset, public booking and tenant persistence | Isolated synthetic accounts only | Not run | BLOCKED | User requested wait for approved sanitized clone |
| SEC-22 | Vulnerable dependencies | Known dependency advisories | No exploitable vulnerable dependency identified | Not run: no approved preinstalled/offline advisory tool was available for this constrained review | NOT RUN | Dependency advisory check excluded; no network or scanner used |

## 3. Findings

| ID | Severity | Title | Affected area | Evidence | Impact | Safe reproduction / verification | Remediation | Confidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | --- |
| SEC-D-001 | 🟡 MEDIUM | API security headers were absent at bootstrap | API-wide | The bootstrap now applies policy from [main.ts lines 14-22](../../../application/api/src/main.ts#L14-L22) and [api-security-headers.ts lines 1-15](../../../application/api/src/security/api-security-headers.ts#L1-L15); unit cases are in [api-security-headers.spec.ts](../../../application/api/src/security/api-security-headers.spec.ts). | The original gap could increase clickjacking, MIME confusion, and downgrade/HSTS exposure in browser-facing deployments. JSON API risk is reduced by no HTML rendering. | Unit verification passed. Live header inspection remains blocked; when an isolated target exists, inspect `/health/db` and representative API responses over HTTPS and HTTP. | Implemented baseline `nosniff`, `DENY`, and `no-referrer` headers. HSTS is emitted only for production HTTPS requests; CSP remains the responsibility of HTML-serving applications. | 8/10 | RESOLVED IN CODE; LIVE HTTP CHECK BLOCKED |
| SEC-D-002 | 🟡 MEDIUM | Password reset and password-change counters were process-local | Public reset and authenticated password-change | The service now calls the shared limiter at [password-management.service.ts lines 27-28](../../../application/api/src/foundation/auth/password-management.service.ts#L27-L28) and [lines 137-156](../../../application/api/src/foundation/auth/password-management.service.ts#L137-L156); production wiring supplies `PostgresRateLimiter` in [foundation.module.ts lines 91-94](../../../application/api/src/foundation/foundation.module.ts#L91-L94). | The original in-memory counters could diverge across replicas or restart, weakening the intended 5/hour reset and 10/15-minute change limits. | Focused tests verify the service calls the shared limiter and existing limiter tests verify state shared across instances. Live replica/database verification remains blocked. | Replaced process-local counters with namespaced PostgreSQL-backed limits; successful password changes reset the user's change counter. | 9/10 | RESOLVED IN CODE; LIVE DATABASE CHECK BLOCKED |

### No defect asserted: public password reset account privacy

The public reset response is generic and no active account is exposed in the success response. Static evidence supports an account-enumeration control, but live cross-checking remains blocked.

### No defect asserted: CORS

CORS uses an explicit origin allowlist and credentials, rather than `*`. Live preflight behavior was not tested.

### No defect asserted: JWT variables

The `.env` template lists JWT variables, but the inspected authentication implementation uses a custom HMAC-signed session token and PostgreSQL session storage. No proof of JWT reuse or JWT weakness was found in the reviewed implementation.

## 4. Sanitized Findings Summary

| Severity | Open | Resolved in follow-up | Finding summary |
| --- | ---: | ---: | --- |
| 🔴 CRITICAL | 0 | 0 | No tenant escape or repository-proven sensitive exposure was identified in static review. |
| 🟠 HIGH | 0 | 0 | No repository-proven authentication, authorization, or reset-bypass defect was identified. |
| 🟡 MEDIUM | 0 | 2 | API security-header baseline and shared password reset/change throttling were implemented and focused-tested. |
| ⚪ LOW | 0 | 0 | No confirmed low-severity defect. |

The findings are static confidence; no live exploit or shared-data test was performed.

## 5. Scope Checks Performed

### Executed

- Targeted Vitest security tests:
  - Working directory: `application/api`
  - Command exit: `0`
  - Test files: 5 passed
  - Tests: 52 passed
- Static searches:
  - Git revision/status
  - Authentication/session/password/rate-limit source
  - CORS/header/bootstrap source
  - SQL construction patterns
  - Raw HTML/XSS sink search
  - Sensitive logging search
  - File upload/magic-byte validation
  - Public booking/payment and server authorization source

### Not executed / blocked

- Live login, logout, password reset/change, or session revocation
- Cross-company/cross-branch and cross-role HTTP authorization matrix
- Public booking/cancellation/payment-proof HTTP behavior
- Database-backed E2E suite
- Shared `mavic_db` reads/mutations
- Browser login or browser-page access
- Brute-force, load testing, or automated scanning
- Network dependency advisory scan
- Secret or credential disclosure

## 6. Remaining Risks and Retest Plan

1. Prepare a separately verified disposable database and synthetic accounts for each company/branch/role.
2. Retest login, temporary-password expiry, logout, forced password change, password reset approval/fulfillment, and password-change revocation in a live isolated environment.
3. Run two API replicas and verify login/reset/change limits and session revocation are shared and survive restart; this also verifies `PostgresSessionStorage` and `PostgresRateLimiter`.
4. Run cross-company/branch/owner-negative HTTP tests for HR, reservations, inquiries, work, inventory, documents, analytics, and module permissions. Use UI bypass attempts only as inputs to server calls.
5. Inspect response headers, cookie `Set-Cookie` attributes, CORS preflight, public cache headers, and payment-proof/private-download responses.
6. Exercise fake/oversized/malformed PDF, image, XLSX, CSV and attachment uploads only against synthetic files.
7. Verify public booking idempotency, capacity races, cancellation enumeration protection, payment deadline behavior and payment-token failure-close using an isolated clone.
8. If approved tooling and network access exist, run a read-only, non-invasive dependency advisory scan; otherwise keep dependency risk NOT RUN.

## 7. Limitations and Confidence

- Static confidence is high for source findings and test-file behavior, but it is not evidence of deployed runtime behavior.
- Executed confidence includes the initial 52-test security run and the 26-test remediation retest; these remain unit-level evidence, not live deployment verification.
- The initial narrow review did not establish repository-wide assurance; two Medium static findings were identified and resolved in code in section 8.
- No live tenant escape, data leak, secret exposure, or successful exploit is asserted.
- No release approval is implied.

## 8. Remediation Follow-up

- Implemented SEC-D-001 and SEC-D-002 after user selection; no database, environment file, infrastructure, or live service was changed.
- Added API baseline response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer`. HSTS is conditional on both production mode and a secure request; no CSP was added to the JSON API.
- Replaced process-local password reset and password-change counters with the existing PostgreSQL-backed `PostgresRateLimiter`, using separate namespaces and preserving the generic reset response.
- Focused test command from `application/api`: `bunx vitest run src/foundation/auth/password-management.service.spec.ts src/security/persistent-rate-limiter.spec.ts src/security/api-security-headers.spec.ts` — **3 files passed; 26 tests passed**.
- `bun run --filter api lint`: passed with no warnings.
- From `application/api`, `bunx tsc --noEmit -p tsconfig.json`: passed; `bun run build`: passed.
- Still unverified: actual response headers behind deployment proxies, multi-replica rate-limit behavior against PostgreSQL, live role/tenant tests, and dependency advisories. These remain subject to the isolated environment and approved scanner limitations above.
