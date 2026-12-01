import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RepairSystemModuleScope1795996802000 implements MigrationInterface {
  name = 'RepairSystemModuleScope1795996802000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE system_modules
      ADD COLUMN IF NOT EXISTS scope varchar(20) NOT NULL DEFAULT 'BRANCH'
      CHECK (scope IN ('PLATFORM','BRANCH'))`);
    await runner.query(`UPDATE system_modules
      SET scope=CASE
        WHEN key='workspace.overview' THEN 'BRANCH'
        WHEN category IN ('CORE','ADMINISTRATION') THEN 'PLATFORM'
        ELSE 'BRANCH'
      END`);
  }

  async down(): Promise<void> {
    throw new Error('Use a forward migration to preserve system module scopes.');
  }
}
