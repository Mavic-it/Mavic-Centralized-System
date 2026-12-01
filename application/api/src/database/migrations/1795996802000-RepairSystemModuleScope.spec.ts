import type { QueryRunner } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { RepairSystemModuleScope1795996802000 } from './1795996802000-RepairSystemModuleScope.js';

describe('system module scope repair migration', () => {
  it('adds the missing scope column and restores platform and branch classifications', async () => {
    const statements: string[] = [];
    const query = vi.fn(async (sql: string) => {
      statements.push(sql);
      return [];
    });

    await new RepairSystemModuleScope1795996802000().up({
      query,
    } as unknown as QueryRunner);

    expect(statements[0]).toContain('ADD COLUMN IF NOT EXISTS scope varchar(20)');
    expect(statements[0]).toContain("DEFAULT 'BRANCH'");
    expect(statements[1]).toContain("WHEN key='workspace.overview' THEN 'BRANCH'");
    expect(statements[1]).toContain("WHEN category IN ('CORE','ADMINISTRATION') THEN 'PLATFORM'");
  });

  it('preserves existing module configuration on rollback', async () => {
    await expect(
      new RepairSystemModuleScope1795996802000().down(),
    ).rejects.toThrow('preserve system module scopes');
  });
});
