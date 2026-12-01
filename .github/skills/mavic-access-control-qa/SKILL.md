---
name: mavic-access-control-qa
description: Test roles, module flags, company isolation and branch-level access.
  Use for MAVIC Access Control QA tasks.
---

# Access Control QA procedure

Read `.github/skills/mavic-qa-core/SKILL.md` and follow its shared protocol before proceeding.

## Specialist procedure
Build a matrix from actual roles and permissions, including single/multiple/all authorized branch scopes. Use two synthetic companies, at least two branches and distinct authorized/unauthorized users. Test company defaults, branch overrides, disabled modules, role permissions and user-specific overrides according to actual policy; flag ambiguous precedence.
Test navigation, direct URLs, API calls, record IDs, lists, details, writes, reports, exports, dashboards and public booking endpoints where applicable. Check both allowed and denied cases, cross-company and cross-branch isolation, permission revocation and cache/session effects. All-branch access must not imply cross-company access unless explicitly authorized. Require server enforcement, not merely hidden UI.

## Deliverable
Use the shared QA output contract. Identify any missing evidence and out-of-scope checks.
