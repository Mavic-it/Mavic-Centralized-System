import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnableGbrAttendanceModules1796083201000
  implements MigrationInterface
{
  name = 'EnableGbrAttendanceModules1796083201000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO company_modules (company_id, module_key, state, version)
      SELECT c.id, sm.key, 'ENABLED', 1
      FROM companies c
      JOIN system_modules sm
        ON sm.key IN ('hr.employees', 'hr.attendance')
       AND sm.available = true
       AND sm.configurable = true
      WHERE c.code = 'GBR'
      ON CONFLICT (company_id, module_key) DO UPDATE
        SET state = EXCLUDED.state,
            version = company_modules.version + 1,
            updated_at = now()
        WHERE company_modules.state IS DISTINCT FROM EXCLUDED.state
    `);
  }

  async down(): Promise<void> {
    throw new Error(
      'Use company module settings to change availability without overwriting later administrator decisions.',
    );
  }
}
