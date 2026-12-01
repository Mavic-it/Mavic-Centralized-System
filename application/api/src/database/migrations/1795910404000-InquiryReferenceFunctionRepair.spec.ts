import type { QueryRunner } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { InquiryReferenceFunctionRepair1795910404000 } from './1795910404000-InquiryReferenceFunctionRepair.js';

describe('inquiry reference function repair migration', () => {
  it('restores the sequence and function without reusing issued references', async () => {
    const statements: string[] = [];
    const query = vi.fn(async (sql: string) => {
      statements.push(sql);
      return [];
    });

    await new InquiryReferenceFunctionRepair1795910404000().up({
      query,
    } as unknown as QueryRunner);

    const sql = statements.join('\n');
    expect(sql).toContain('CREATE SEQUENCE IF NOT EXISTS inquiry_reference_seq');
    expect(sql).toContain('LOCK TABLE inquiries IN SHARE ROW EXCLUSIVE MODE');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION next_inquiry_reference()');
    expect(sql).toContain("FROM inquiries\n            WHERE reference ~ '^INQ-[0-9]{4}-[0-9]+$'");
    expect(sql).toContain("nextval('inquiry_reference_seq')");
    expect(sql).toContain("now() AT TIME ZONE 'Asia/Manila'");
  });

  it('retains issued references on rollback', async () => {
    await expect(
      new InquiryReferenceFunctionRepair1795910404000().down(),
    ).rejects.toThrow('Retain the inquiry reference generator');
  });
});
