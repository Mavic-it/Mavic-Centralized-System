import { describe, expect, it, vi } from 'vitest';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuthUserContext } from '../../foundation/auth/auth.context.js';
import type { TypeDto } from './leave.dto.js';
import { LeaveService } from './leave.service.js';

const globalAdmin: AuthUserContext = {
  userId: 'admin',
  email: 'admin@example.test',
  role: 'SUPER_ADMIN',
  branchId: 'branch-1',
  branchIds: ['branch-1'],
  allBranches: false,
  scope: 'ALL',
  leaveSettingsAccess: 'GLOBAL',
};

const policyInput: TypeDto = {
  code: 'VL',
  name: 'Vacation Leave',
  description: '',
  active: true,
  version: 1,
  effectiveFrom: '2026-12-01',
  annualDays: 10,
  paid: true,
  eligibility: 'ACTIVE',
  frequency: 'ANNUAL',
  halfDay: false,
  attachmentRule: 'OPTIONAL',
  automaticAllocation: false,
  blockInsufficient: true,
  minimumServiceMonths: 0,
  employmentTypes: [],
  branchId: null,
  allowApprovedCancellation: false,
};

describe('Leave global policy access', () => {
  it('lets an all-branch manager configure scoped settings without credit controls', async () => {
    const manager: AuthUserContext = {
      ...globalAdmin,
      role: 'BRANCH_MANAGER',
      branchIds: ['branch-1'],
      leaveSettingsAccess: 'SCOPED',
    };
    const query = vi.fn(async () => [
      { id: 'branch-1', name: 'Branch One' },
    ]);
    const service = new LeaveService({ query } as unknown as DataSource);
    vi.spyOn(service, 'own').mockResolvedValue(undefined);
    vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);

    const context = await service.context(manager);

    expect(context.canConfigure).toBe(true);
    expect(context.canAdjustCredits).toBe(true);
    expect(context.canEditGlobalPolicies).toBe(true);
    expect(context.globalScope).toBe(false);
    expect(context.branches).toEqual([{ id: 'branch-1', name: 'Branch One' }]);
  });

  it.each(['VIEW', 'DENY'] as const)(
    'does not expose global policy editing when a manager has a %s settings override',
    async (effect) => {
      const manager: AuthUserContext = {
        ...globalAdmin,
        role: 'BRANCH_MANAGER',
        branchIds: ['branch-1'],
        leaveSettingsAccess: 'SCOPED',
      };
      const query = vi.fn(async (sql: string) => {
        if (sql.includes('user_module_permissions'))
          return [{ permissionKey: 'hr.leave.settings', effect }];
        if (sql.startsWith('SELECT id,name FROM branches'))
          return [{ id: 'branch-1', name: 'Branch One' }];
        return [];
      });
      const service = new LeaveService({ query } as unknown as DataSource);
      vi.spyOn(service, 'own').mockResolvedValue(undefined);
      vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);

      const context = await service.context(manager);

      expect(context.canConfigure).toBe(false);
      expect(context.canEditGlobalPolicies).toBe(false);
    },
  );

  it('shows global policy editing while keeping returned branches within effective scope', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith('SELECT id,name FROM branches'))
        return [{ id: 'branch-1', name: 'Branch One' }];
      return [];
    });
    const service = new LeaveService({ query } as unknown as DataSource);
    vi.spyOn(service, 'own').mockResolvedValue(undefined);
    vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);

    const context = await service.context(globalAdmin);

    expect(context.globalScope).toBe(true);
    expect(context.canConfigure).toBe(true);
    expect(context.canAdjustCredits).toBe(true);
    expect(context.branches).toEqual([{ id: 'branch-1', name: 'Branch One' }]);
  });

  it('lets authorized scoped HR and Branch Managers edit global policy values without changing policy scope', async () => {
    const managerQuery = vi.fn(async (sql: string) =>
      sql.startsWith('SELECT * FROM leave_types WHERE id=$1 FOR UPDATE')
        ? [{ id: 'type-1', version: 1, code: 'VL' }]
        : [],
    );
    const manager = { query: managerQuery } as unknown as EntityManager;
    const transaction = vi.fn(
      async (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager),
    );
    const service = new LeaveService({
      transaction,
      query: vi.fn(async () => [{ id: 'branch-1' }]),
    } as unknown as DataSource);
    vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);
    vi.spyOn(service, 'policy').mockResolvedValue({
      policy: { branchId: null },
      version: 1,
    } as never);
    vi.spyOn(service, 'audit').mockResolvedValue(undefined);

    await expect(
      service.saveType(globalAdmin, policyInput, 'type-1'),
    ).resolves.toEqual({ id: 'type-1', version: 2 });
    await expect(
      service.saveType(
        { ...globalAdmin, role: 'HR_ADMIN' },
        policyInput,
        'type-1',
      ),
    ).resolves.toEqual({ id: 'type-1', version: 2 });
    expect(managerQuery).toHaveBeenCalledWith(
      'UPDATE leave_types SET name=$2,description=$3,active=$4,version=$5 WHERE id=$1',
      ['type-1', 'Vacation Leave', '', true, 2],
    );

    const branchScopedAdmin = {
      ...globalAdmin,
      role: 'HR_ADMIN' as const,
      leaveSettingsAccess: 'SCOPED' as const,
    };
    const allBranchManager = {
      ...globalAdmin,
      role: 'BRANCH_MANAGER' as const,
    };
    await expect(
      service.saveType(allBranchManager, policyInput, 'type-1'),
    ).resolves.toEqual({ id: 'type-1', version: 2 });
    await expect(
      service.saveType(branchScopedAdmin, policyInput, 'type-1'),
    ).resolves.toEqual({ id: 'type-1', version: 2 });
    const scopedManager = {
      ...allBranchManager,
      leaveSettingsAccess: 'SCOPED' as const,
    };
    service.configure(scopedManager);
    await expect(
      service.saveType(scopedManager, policyInput, 'type-1'),
    ).resolves.toEqual({ id: 'type-1', version: 2 });
    const branchPolicy = structuredClone(policyInput);
    branchPolicy.branchId = 'branch-1';
    await expect(
      service.saveType(
        scopedManager,
        branchPolicy,
        'type-1',
      ),
    ).rejects.toThrow(
      'Only accounts with all-branch access can change a leave policy scope.',
    );
    await expect(
      service.saveType(scopedManager, policyInput),
    ).rejects.toThrow(
      'This system-wide leave policy operation is not permitted for this account.',
    );
    await expect(
      service.adjust(scopedManager, 'employee', {
        typeId: 'type-1',
        year: 0,
        days: 1,
        reason: 'Policy parity authorization check',
        key: 'manager-adjustment',
      }),
    ).rejects.toThrow('Choose a supported credit year.');
    expect(transaction).toHaveBeenCalledTimes(6);
  });

  it('allows a GLOBAL Branch Manager to create a global policy', async () => {
    const managerQuery = vi.fn(async (_sql: string) => []);
    const manager = { query: managerQuery } as unknown as EntityManager;
    const transaction = vi.fn(
      async (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager),
    );
    const service = new LeaveService({
      transaction,
      query: vi.fn(async () => []),
    } as unknown as DataSource);
    vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);
    vi.spyOn(service, 'audit').mockResolvedValue(undefined);
    const globalManager = {
      ...globalAdmin,
      role: 'BRANCH_MANAGER' as const,
      leaveSettingsAccess: 'GLOBAL' as const,
    };

    await expect(
      service.saveType(globalManager, policyInput),
    ).resolves.toMatchObject({ version: 1 });
    expect(
      managerQuery.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO leave_types'),
      ),
    ).toBe(true);
  });

  it.each(['VIEW', 'DENY'] as const)(
    'rejects direct global policy updates when hr.leave has a %s override',
    async (effect) => {
      const transaction = vi.fn();
      const service = new LeaveService({
        transaction,
        query: vi.fn(async () => [
          { permissionKey: 'hr.leave', effect },
        ]),
      } as unknown as DataSource);
      const manager = {
        ...globalAdmin,
        role: 'HR_ADMIN' as const,
      };

      await expect(
        service.saveType(manager, policyInput, 'type-1'),
      ).rejects.toThrow('Leave settings edit access is required.');
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('rejects direct global policy updates when hr.leave.settings is VIEW-only', async () => {
    const transaction = vi.fn();
    const service = new LeaveService({
      transaction,
      query: vi.fn(async () => [
        { permissionKey: 'hr.leave.settings', effect: 'VIEW' },
      ]),
    } as unknown as DataSource);
    const manager = {
      ...globalAdmin,
      role: 'HR_ADMIN' as const,
    };

    await expect(
      service.saveType(manager, policyInput, 'type-1'),
    ).rejects.toThrow('Leave settings edit access is required.');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not allow a scoped manager to modify a policy in another branch', async () => {
    const managerQuery = vi.fn(async (sql: string) =>
      sql.startsWith('SELECT * FROM leave_types WHERE id=$1 FOR UPDATE')
        ? [{ id: 'type-1', version: 1, code: 'VL' }]
        : [],
    );
    const transaction = vi.fn(
      async (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback({ query: managerQuery } as unknown as EntityManager),
    );
    const service = new LeaveService({
      transaction,
      query: vi.fn(async () => []),
    } as unknown as DataSource);
    vi.spyOn(service, 'scope').mockResolvedValue(['branch-1']);
    vi.spyOn(service, 'policy').mockResolvedValue({
      policy: { branchId: 'branch-2' },
      version: 1,
    } as never);
    const scopedManager = {
      ...globalAdmin,
      role: 'BRANCH_MANAGER' as const,
      leaveSettingsAccess: 'SCOPED' as const,
    };

    await expect(
      service.saveType(scopedManager, policyInput, 'type-1'),
    ).rejects.toThrow('Branch policy access is required.');
    expect(
      managerQuery.mock.calls.some(([sql]) =>
        sql.startsWith('UPDATE leave_types'),
      ),
    ).toBe(false);
  });

  it('blocks parent VIEW overrides on direct settings, credit, and reset mutations', async () => {
    const transaction = vi.fn();
    const service = new LeaveService({
      transaction,
      query: vi.fn(async () => [
        { permissionKey: 'hr.leave', effect: 'VIEW' },
      ]),
    } as unknown as DataSource);
    const manager = {
      ...globalAdmin,
      role: 'HR_ADMIN' as const,
    };

    await expect(
      service.assign(manager, {
        typeId: '11111111-1111-4111-8111-111111111111',
        employeeId: 'employee',
        eligible: true,
        silVerified: false,
        reason: 'Eligibility change',
      }),
    ).rejects.toThrow('Leave settings edit access is required.');
    await expect(
      service.allocate(manager, {
        year: 2026,
        reason: 'Annual allocation',
      }),
    ).rejects.toThrow('Leave settings edit access is required.');
    await expect(
      service.adjust(manager, 'employee', {
        typeId: '11111111-1111-4111-8111-111111111111',
        year: 2026,
        days: 1,
        reason: 'Credit correction',
        key: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.toThrow('Leave balance edit access is required.');
    await expect(
      service.saveResetSchedule(manager, 'employee', {
        typeId: '11111111-1111-4111-8111-111111111111',
      }),
    ).rejects.toThrow('Leave balance edit access is required.');
    await expect(
      service.resetBalance(manager, 'employee', {
        typeId: '11111111-1111-4111-8111-111111111111',
        key: '22222222-2222-4222-8222-222222222222',
        reason: 'Annual reset',
      }),
    ).rejects.toThrow('Leave balance edit access is required.');

    expect(transaction).not.toHaveBeenCalled();
  });

  it.each(['VIEW', 'DENY'] as const)(
    'blocks direct credit adjustments with a %s override on hr.leave.balances',
    async (effect) => {
      const transaction = vi.fn();
      const service = new LeaveService({
        transaction,
        query: vi.fn(async () => [
          { permissionKey: 'hr.leave.balances', effect },
        ]),
      } as unknown as DataSource);
      const manager = {
        ...globalAdmin,
        role: 'HR_ADMIN' as const,
      };

      await expect(
        service.adjust(manager, 'employee', {
          typeId: '11111111-1111-4111-8111-111111111111',
          year: 2026,
          days: 1,
          reason: 'Credit correction',
          key: '22222222-2222-4222-8222-222222222222',
        }),
      ).rejects.toThrow('Leave balance edit access is required.');
      expect(transaction).not.toHaveBeenCalled();
    },
  );
});
