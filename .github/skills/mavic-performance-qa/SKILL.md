---
name: mavic-performance-qa
description: Measure latency, throughput, rendering and database bottlenecks. Use
  for MAVIC Performance QA tasks.
---

# Performance QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Identify critical endpoints and pages; establish an explicit baseline and agreed performance goals (do not invent pass thresholds). Inspect N+1 queries, indexes, pagination, payload sizes, client bundles, renders and caching. Record environment, dataset size, concurrency and measurement method.
Only run load tests on explicitly approved isolated targets with agreed limits and stop conditions; never stress production or shared staging. Use existing benchmark tools or propose k6/Artillery/Lighthouse where relevant. Report p50/p95 latency, throughput, error rate and observed resource usage if measured. Distinguish measurements from static hypotheses.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
