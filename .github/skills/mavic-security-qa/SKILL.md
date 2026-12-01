---
name: mavic-security-qa
description: Review authentication, sessions, secrets and application security. Use
  for MAVIC Security QA tasks.
---

# Security QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Use authorized local/staging scope only. Review session persistence/revocation, password reset, expiration, cookie attributes, CSRF/CORS, rate limits, validation, injection prevention, output encoding, file uploads and sensitive logs. Check for exposed secrets without printing secret values; inspect dependency advisories using approved tools.
Use bounded non-destructive negative tests with synthetic accounts. Verify authentication/authorization fail closed and server-side checks cannot be bypassed by UI changes. Do not brute-force, exfiltrate, exploit live systems, or run unapproved scanners. Report affected code, safe reproduction, impact and recommended remediation.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
