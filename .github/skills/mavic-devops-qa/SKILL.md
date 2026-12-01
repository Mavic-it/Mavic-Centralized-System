---
name: mavic-devops-qa
description: Review Docker, CI workflows, configuration and release readiness. Use
  for MAVIC DevOps CI CD QA tasks.
---

# DevOps CI CD QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Inspect Dockerfiles, Compose, workflow YAML, lockfiles, environment templates, service health checks and build/deploy steps. Verify secret handling, least-privilege CI permissions, reproducible builds, migration ordering, artifact handling, startup/readiness and backup/restore plans.
Run local lint/build or container validation only when safe and tools exist; do not deploy, push, modify secrets or publish images. Use non-production configurations. Check failure paths, CI test gates and rollback procedures; report what is statically inspected versus actually executed.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
