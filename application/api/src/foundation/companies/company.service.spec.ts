import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { CompanyService } from './company.service.js';

function accessFixture(companyStatus = 'ACTIVE', userRole = 'STAFF') {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const manager = { query: vi.fn(async (sql: string, params: unknown[] = []) => {
    queries.push({ sql, params });
    if (sql.includes('SELECT status FROM companies')) return [{ status: companyStatus }];
    if (sql.includes('SELECT role,status FROM users')) return [{ role: userRole, status: 'ACTIVE' }];
    return [];
  }) };
  const db = { transaction: (fn: (value: typeof manager) => Promise<unknown>) => fn(manager) } as unknown as DataSource;
  return { service: new CompanyService(db), queries };
}

describe('company membership changes', () => {
  it('grants and revokes only the requested company and audits both changes', async () => {
    const { service, queries } = accessFixture();
    await service.setUserAccess('company-a', 'user-a', true, 'admin');
    await service.setUserAccess('company-a', 'user-a', false, 'admin');
    expect(queries.find(row => row.sql.includes('INSERT INTO user_company_access'))?.params)
      .toEqual(['user-a', 'company-a', 'admin']);
    expect(queries.find(row => row.sql.includes('DELETE FROM user_company_access'))?.params)
      .toEqual(['user-a', 'company-a']);
    expect(queries.filter(row => row.sql.includes('INSERT INTO audit_logs'))).toHaveLength(2);
  });

  it('rejects grants into inactive companies and changes to platform accounts', async () => {
    const inactive = accessFixture('INACTIVE');
    await expect(inactive.service.setUserAccess('company-a', 'user-a', true, 'admin'))
      .rejects.toThrow('Activate the company');
    expect(inactive.queries.some(row => row.sql.includes('INSERT INTO user_company_access'))).toBe(false);
    const platform = accessFixture('ACTIVE', 'SUPER_ADMIN');
    await expect(platform.service.setUserAccess('company-a', 'user-a', false, 'admin'))
      .rejects.toThrow('non-platform account');
    expect(platform.queries.some(row => row.sql.includes('DELETE FROM user_company_access'))).toBe(false);
  });
});
