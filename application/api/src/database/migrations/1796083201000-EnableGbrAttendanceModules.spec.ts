import type { QueryRunner } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { EnableGbrAttendanceModules1796083201000 } from './1796083201000-EnableGbrAttendanceModules.js';

describe('EnableGbrAttendanceModules migration', () => {
  it('enables only GBR employee and attendance modules without resetting unchanged versions', async () => {
    const query = vi.fn(async (_sql: string) => []);

    await new EnableGbrAttendanceModules1796083201000().up({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledOnce();
    const sql = query.mock.calls[0][0];
    expect(sql).toContain("WHERE c.code = 'GBR'");
    expect(sql).toContain("sm.key IN ('hr.employees', 'hr.attendance')");
    expect(sql).toContain("sm.available = true");
    expect(sql).toContain("sm.configurable = true");
    expect(sql).toContain(
      'WHERE company_modules.state IS DISTINCT FROM EXCLUDED.state',
    );
  });

  it('does not automatically reverse administrator module decisions on rollback', async () => {
    await expect(
      new EnableGbrAttendanceModules1796083201000().down(),
    ).rejects.toThrow('Use company module settings');
  });
});
