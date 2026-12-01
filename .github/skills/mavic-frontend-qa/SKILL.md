---
name: mavic-frontend-qa
description: Test Next.js interfaces, accessibility, responsive layouts and visual
  consistency. Use for MAVIC Frontend UI UX QA tasks.
---

# Frontend UI UX QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Discover routes and shared components; test loading skeletons, empty, error, retry and success states. Check desktop, tablet and mobile viewport widths (e.g. 1440, 768, 390 CSS pixels), overflow, touch targets and keyboard navigation.
Verify light/dark themes, accent colors, typography preferences, form labels, red required markers plus programmatic required semantics, focus, contrast and accessible errors. Check disabled modules disappear from navigation and unauthorized pages are not exposed; defer server enforcement to access QA.
Use existing browser or Playwright tools if available. Record viewport, browser, route, screenshots or trace paths and console/network errors; mark visual checks blocked if no browser runs.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
