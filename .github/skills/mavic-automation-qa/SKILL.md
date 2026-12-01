---
name: mavic-automation-qa
description: Design, implement and run maintainable automated tests when authorized.
  Use for MAVIC Test Automation QA tasks.
---

# Test Automation QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Discover existing test runners and package scripts. Prefer repository conventions; candidate tools include Jest for NestJS unit/integration, Supertest for HTTP, Playwright for browser E2E, and the existing frontend unit runner. Propose installation/configuration changes separately before making them.
Prioritize risk-based tests, deterministic fixtures, synthetic users, isolated database, explicit assertions, stable locators, clean teardown and repeatability. Cover happy paths and negative authorization tests; avoid fixed sleeps, flaky selectors and shared mutable state.
Only modify test files/fixtures when the user explicitly authorizes test changes. Do not weaken assertions, skip failing tests or alter production code to obtain a pass. Report exact commands and results.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
