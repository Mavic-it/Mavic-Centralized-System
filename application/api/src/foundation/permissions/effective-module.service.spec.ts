import { describe, expect, it } from 'vitest';
import { resolveModuleState, resolveModuleGraphState, moduleOwner, completesExistingWorkflow, EffectiveModuleService } from './effective-module.service.js';
import type { DataSource } from 'typeorm';

const row = {
  branchId: 'branch-1', companyId: 'company-1', branchStatus: 'ACTIVE', companyStatus: 'ACTIVE',
  available: true, configurable: true, legacyDefaults: false, companyState: 'ENABLED' as const,
  branchState: 'INHERIT' as const,
};

describe('effective company module access', () => {
  it('fails closed for missing ownership, inactive organizations and unknown modules', () => {
    expect(resolveModuleState({ ...row, companyId: null })).toBe('DISABLED');
    expect(resolveModuleState({ ...row, companyStatus: 'INACTIVE' })).toBe('DISABLED');
    expect(resolveModuleState({ ...row, branchStatus: 'INACTIVE' })).toBe('DISABLED');
    expect(resolveModuleState({ ...row, available: null })).toBe('DISABLED');
  });

  it('never lets a branch override a company restriction', () => {
    expect(resolveModuleState({ ...row, companyState: 'DISABLED', branchState: 'ENABLED' })).toBe('DISABLED');
    expect(resolveModuleState({ ...row, companyState: 'READ_ONLY', branchState: 'ENABLED' })).toBe('READ_ONLY');
    expect(resolveModuleState({ ...row, companyState: 'ENABLED', branchState: 'WIND_DOWN' })).toBe('WIND_DOWN');
    expect(resolveModuleState({ ...row, companyState: 'WIND_DOWN', branchState: 'READ_ONLY' })).toBe('READ_ONLY');
    expect(resolveModuleState({ ...row, companyState: 'READ_ONLY', branchState: 'WIND_DOWN' })).toBe('READ_ONLY');
    expect(resolveModuleState({ ...row, companyState: null, legacyDefaults: false })).toBe('DISABLED');
    expect(resolveModuleState({ ...row, companyState: null, legacyDefaults: true })).toBe('ENABLED');
  });

  it('propagates hard dependencies and fails closed on a cycle', () => {
    const graph = new Map([
      ['hr.attendance', { ...row, requiredKeys: ['hr.employees'] }],
      ['hr.employees', { ...row, companyState: 'READ_ONLY' as const }],
    ]);
    expect(resolveModuleGraphState(graph, 'hr.attendance')).toBe('READ_ONLY');
    graph.set('hr.employees', { ...row, requiredKeys: ['hr.attendance'] });
    expect(resolveModuleGraphState(graph, 'hr.attendance')).toBe('DISABLED');
    expect(resolveModuleGraphState(graph, 'missing')).toBe('DISABLED');
  });

  it('keeps read, creation and completion scopes distinct', async () => {
    const db = { query: async (sql: string) => sql.includes('SELECT id FROM branches')
      ? [{ id: 'branch-1' }, { id: 'branch-2' }]
      : [{ ...row, branchId: 'branch-1', companyState: 'WIND_DOWN' }, { ...row, branchId: 'branch-2', companyState: 'DISABLED' }] } as unknown as DataSource;
    const service = new EffectiveModuleService(db);
    const user = { userId: 'u', email: 'u@example.invalid', role: 'SUPER_ADMIN' as const, branchId: null };
    expect(await service.effectiveScope(user, 'operations.reservations', false)).toEqual(['branch-1']);
    expect(await service.effectiveScope(user, 'operations.reservations', true)).toEqual([]);
    expect(await service.effectiveScope(user, 'operations.reservations', true, true)).toEqual(['branch-1']);
  });

  it('resolves permission subkeys to their configurable owner', () => {
    expect(moduleOwner('operations.reservations.list')).toBe('operations.reservations');
    expect(moduleOwner('hr.leave.settings')).toBe('hr.leave');
    expect(moduleOwner('system.companies')).toBeNull();
  });

  it('lets wind down finish existing records without opening new workflows', () => {
    const recordId = '11111111-1111-4111-8111-111111111111';
    const taskId = '22222222-2222-4222-8222-222222222222';
    expect(completesExistingWorkflow(`/reservations/${recordId}/approve`, 'POST')).toBe(true);
    expect(completesExistingWorkflow(`/leave/requests/${recordId}/approve`, 'POST')).toBe(true);
    expect(completesExistingWorkflow(`/work/tasks/${recordId}/actions`, 'POST')).toBe(true);
    expect(completesExistingWorkflow(`/inquiries/${recordId}/tasks/${taskId}`, 'POST')).toBe(true);
    expect(completesExistingWorkflow(`/reservations/${recordId}`, 'PATCH')).toBe(true);
    expect(completesExistingWorkflow('/reservations', 'POST')).toBe(false);
    expect(completesExistingWorkflow('/leave/types/type-1', 'PATCH')).toBe(false);
    expect(completesExistingWorkflow(`/inquiries/${recordId}/tasks`, 'POST')).toBe(false);
    expect(completesExistingWorkflow('/reservations/settings', 'PATCH')).toBe(false);
    expect(completesExistingWorkflow('/reservations/payment-policy', 'PATCH')).toBe(false);
    expect(completesExistingWorkflow('/inquiries/settings/reminders', 'PATCH')).toBe(false);
  });
});
