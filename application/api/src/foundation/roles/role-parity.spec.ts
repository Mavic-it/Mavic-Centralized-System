import { describe, expect, it } from 'vitest';
import { RoleService } from './role.service.js';
import { AuthorizationService } from '../../security/authorization/authorization.service.js';

const operationalModules = [
  'leave',
  'inventory',
  'inventory_valuation',
  'attendance',
  'employees',
  'branches',
  'rooms',
  'inquiries',
  'profile',
] as const;
const actions = [
  'VIEW',
  'CREATE',
  'UPDATE',
  'DELETE',
  'APPROVE',
  'REJECT',
  'EXPORT',
  'IMPORT',
] as const;

describe('HR Admin and Branch Manager branch permission parity', () => {
  it('keeps branch-scoped RoleService permissions equal for operational modules', () => {
    const roles = new RoleService();
    const scoped = (role: 'HR_ADMIN' | 'BRANCH_MANAGER') =>
      roles
        .listPermissions(role)
        .filter(
          (permission) =>
            permission.scope === 'BRANCH' &&
            operationalModules.includes(
              permission.module as (typeof operationalModules)[number],
            ),
        )
        .map(({ module, action }) => `${module}:${action}`)
        .sort();

    expect(scoped('BRANCH_MANAGER')).toEqual(scoped('HR_ADMIN'));
  });

  it('keeps branch-scoped AuthorizationService decisions equal for operational modules', () => {
    const authorization = new AuthorizationService();
    for (const module of operationalModules) {
      for (const action of actions) {
        expect(
          authorization.authorize({
            userId: 'branch-scoped-user',
            role: 'BRANCH_MANAGER',
            branchId: 'authorized-branch',
            module,
            action,
            scope: 'BRANCH',
          }).allowed,
          `${module}:${action}`,
        ).toBe(
          authorization.authorize({
            userId: 'branch-scoped-user',
            role: 'HR_ADMIN',
            branchId: 'authorized-branch',
            module,
            action,
            scope: 'BRANCH',
          }).allowed,
        );
      }
    }
  });
});
