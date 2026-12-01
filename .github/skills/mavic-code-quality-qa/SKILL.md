---
name: mavic-code-quality-qa
description: Review maintainability, architecture and testability. Use for MAVIC Code
  Quality QA tasks.
---

# Code Quality QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Review changed and related code for architectural boundaries, duplicated logic, excessive complexity, typing, dead code, dependency cycles, inconsistent error handling, module registration and testability. Check frontend shared components and design tokens, backend service separation, data access boundaries and tenant-aware query reuse.
Use repository lint/typecheck/build scripts where safe. Separate correctness defects from maintainability suggestions; avoid unrelated refactors. Provide file/line evidence and narrowly scoped recommendations. Never modify files in review mode.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
