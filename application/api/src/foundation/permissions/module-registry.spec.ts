import { describe, expect, it } from 'vitest';
import { MODULE_PERMISSION_REGISTRY, defaultModuleAccess } from './module-registry.js';
import type { RoleName } from '../roles/role.service.js';

const roles: RoleName[] = ['SUPER_ADMIN','IT_ADMIN','HR_ADMIN','BRANCH_MANAGER','STAFF','EMPLOYEE'];
const expected: Record<string, string> = {
  'workspace.overview':'VVVVVV', 'hr.dashboard':'V-VV--',
  'hr.employees':'E-EE--', 'hr.employee-profile':'E-EE--',
  'hr.attendance':'E-EE--', 'hr.leave':'E-EE--',
  'hr.leave.balances':'E-EE--', 'hr.leave.reports':'V-VV--',
  'hr.leave.settings':'E-EE--',
  'work.tasks':'EEEEEE', 'work.incidents':'EEEEEE',
  'operations.reservations.list':'E-EE--',
  'operations.reservations.spaces':'E-EE--',
  'operations.reservations.reports':'V-VV--',
  'operations.reservations.settings':'E-EE--',
  'inventory':'EEEEV-',
  'inventory.overview':'EEEEV-',
  'inventory.catalog':'EEEEV-',
  'inventory.stock':'EEEEV-',
  'inventory.movements':'EEEEV-',
  'system.users':'EE----', 'system.password-resets':'EE----',
  'system.module-access':'EE----', 'system.branches':'EVVV--',
  'people.my-profile':'EEEEEE', 'people.my-portal':'EEEEEE',
  'people.my-leave':'EEEEEE',
};
describe('role module defaults', () => {
  it('matches the requested matrix and denies unconfigured modules', () => {
    for (const [key, levels] of Object.entries(expected)) {
      const item = MODULE_PERMISSION_REGISTRY.find(entry => entry.key === key);
      expect(item, key).toBeDefined();
      expect(roles.map(role => ({ VIEW:'V', EDIT:'E', DENY:'-' })[defaultModuleAccess(item!, role)]).join(''), key).toBe(levels);
    }
    expect(defaultModuleAccess({ key:'future.module',label:'Future',path:'/future',ceiling:[] },'SUPER_ADMIN')).toBe('DENY');
  });

  it('keeps HR Admin and Branch Manager module defaults equal while protecting system administration', () => {
    for (const item of MODULE_PERMISSION_REGISTRY) {
      expect(defaultModuleAccess(item, 'BRANCH_MANAGER'), item.key).toBe(
        defaultModuleAccess(item, 'HR_ADMIN'),
      );
    }
    for (const key of ['system.users', 'system.password-resets', 'system.module-access', 'system.companies']) {
      const item = MODULE_PERMISSION_REGISTRY.find((permission) => permission.key === key)!;
      expect(defaultModuleAccess(item, 'HR_ADMIN')).toBe('DENY');
      expect(defaultModuleAccess(item, 'BRANCH_MANAGER')).toBe('DENY');
    }
  });
});
