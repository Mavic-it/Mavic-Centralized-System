import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RepairSystemModuleDependencies1795996801000 implements MigrationInterface {
  name = 'RepairSystemModuleDependencies1795996801000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE IF NOT EXISTS system_module_dependencies (
      module_key varchar(100) NOT NULL REFERENCES system_modules(key) ON DELETE CASCADE,
      required_key varchar(100) NOT NULL REFERENCES system_modules(key) ON DELETE RESTRICT,
      PRIMARY KEY(module_key,required_key),
      CHECK (module_key <> required_key)
    )`);
    await runner.query(`INSERT INTO system_module_dependencies(module_key,required_key) VALUES
      ('hr.attendance','hr.employees'),('hr.leave','hr.employees')
      ON CONFLICT DO NOTHING`);
  }

  async down(): Promise<void> {
    throw new Error('Use a forward migration to preserve module dependency settings.');
  }
}
