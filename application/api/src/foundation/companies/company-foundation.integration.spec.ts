import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource, type QueryRunner } from 'typeorm';
import { CompanyFoundation1795996800000 } from '../../database/migrations/1795996800000-CompanyFoundation.js';
import { RepairSystemModuleDependencies1795996801000 } from '../../database/migrations/1795996801000-RepairSystemModuleDependencies.js';
import { EffectiveModuleService } from '../permissions/effective-module.service.js';
import { CompanyService } from './company.service.js';

describe.runIf(process.env.COMPANY_DB_TEST === 'true')('company foundation PostgreSQL migration (isolated, rolled back)', () => {
  let db: DataSource;
  let runner: QueryRunner;

  beforeAll(async () => {
    process.loadEnvFile('.env');
    if (!['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST ?? 'localhost'))
      throw new Error('Company migration fixture only runs against a local PostgreSQL host.');
    db = new DataSource({
      type: 'postgres', host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 5432), username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
      synchronize: false, migrationsRun: false,
    });
    await db.initialize();
    runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    const schema = `company_fixture_${randomUUID().replaceAll('-', '')}`;
    await runner.query(`CREATE SCHEMA "${schema}"; SET LOCAL search_path TO "${schema}",public;
      CREATE TABLE users(id varchar(100) PRIMARY KEY,role text,branch_id varchar(100),status text);
      CREATE TABLE branches(id varchar(100) PRIMARY KEY,code text,name text,status text,updated_at timestamptz);
      CREATE TABLE employee_branch_access(user_id varchar(100),mode text,branch_ids text[]);
      CREATE TABLE employees(id varchar(100) PRIMARY KEY,branch_id varchar(100));
      CREATE TABLE reservations(id varchar(100) PRIMARY KEY,branch_id varchar(100),status text,end_date_time timestamptz);
      CREATE TABLE audit_logs(id varchar(100) PRIMARY KEY,user_id varchar(100),branch_id varchar(100),action text,resource text,details text,created_at timestamptz);
      INSERT INTO branches(id,code,name,status) VALUES
        ('00000000-0000-4000-8000-000000000001','MSPACES-1','Mspaces seeded','ACTIVE'),
        ('00000000-0000-4000-8000-000000000099','GBR-UNKNOWN','Ambiguous branch','ACTIVE');
      INSERT INTO users(id,role,branch_id,status) VALUES
        ('admin','SUPER_ADMIN',NULL,'ACTIVE'),
        ('staff','STAFF','00000000-0000-4000-8000-000000000001','ACTIVE'),
        ('legacy-all','HR_ADMIN','00000000-0000-4000-8000-000000000001','ACTIVE'),
        ('selected-admin','HR_ADMIN','00000000-0000-4000-8000-000000000001','ACTIVE'),
        ('gbr-staff','STAFF','00000000-0000-4000-8000-000000000099','ACTIVE');`);
    await runner.query(`INSERT INTO employee_branch_access(user_id,mode,branch_ids) VALUES
      ('legacy-all','ALL',ARRAY[]::text[]),
      ('selected-admin','SELECTED',ARRAY['00000000-0000-4000-8000-000000000099']::text[])`);
    await new CompanyFoundation1795996800000().up(runner);
    await runner.query('DROP TABLE system_module_dependencies');
    await new RepairSystemModuleDependencies1795996801000().up(runner);
  });

  afterAll(async () => {
    if (runner) {
      await runner.rollbackTransaction();
      await runner.release();
    }
    if (db?.isInitialized) await db.destroy();
  });

  it('maps only the known branch and grants only existing authorized company access', async () => {
    const branches = await runner.manager.query<Array<{ id: string; companyId: string | null }>>(
      'SELECT id,company_id AS "companyId" FROM branches ORDER BY id');
    expect(branches[0].companyId).toBe('00000000-0000-4000-8000-100000000001');
    expect(branches[1].companyId).toBeNull();
    const grants = await runner.manager.query<Array<{ user_id: string }>>('SELECT user_id FROM user_company_access');
    expect(grants.map(row => row.user_id).sort()).toEqual(['legacy-all', 'selected-admin', 'staff']);
  });

  it('creates a company, assigns an unmapped branch and resolves module state', async () => {
    const scoped = {
      query: runner.manager.query.bind(runner.manager),
      transaction: async <T>(callback: (manager: typeof runner.manager) => Promise<T>) => callback(runner.manager),
    } as unknown as DataSource;
    const companies = new CompanyService(scoped);
    const company = await companies.create({ code: 'GBR-LIVE', name: 'GBR Live' }, 'admin');
    expect(company.branchCount).toBe(0);
    await companies.assignUnmappedBranch('00000000-0000-4000-8000-000000000099', company.id, 'admin');
    const grants = await runner.manager.query<Array<{ user_id: string }>>(
      'SELECT user_id FROM user_company_access WHERE company_id=$1', [company.id]);
    expect(grants.map(row => row.user_id).sort()).toEqual(['gbr-staff', 'selected-admin']);
    const modules = new EffectiveModuleService(scoped);
    const states = await modules.branchStates('operations.reservations', [
      '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000099']);
    expect(states.get('00000000-0000-4000-8000-000000000001')).toBe('ENABLED');
    expect(states.get('00000000-0000-4000-8000-000000000099')).toBe('DISABLED');
    await companies.setCompanyModule(company.id, 'operations.reservations', 'ENABLED', 0, 'admin');
    expect((await modules.branchStates('operations.reservations', ['00000000-0000-4000-8000-000000000099']))
      .get('00000000-0000-4000-8000-000000000099')).toBe('ENABLED');
    await expect(companies.setCompanyModule(company.id, 'operations.reservations', 'READ_ONLY', 0, 'admin'))
      .rejects.toThrow('Module settings changed');
    await companies.setBranchModule('00000000-0000-4000-8000-000000000099', 'operations.reservations', 'READ_ONLY', 0, 'admin');
    await expect(companies.setBranchModule('00000000-0000-4000-8000-000000000099', 'operations.reservations', 'WIND_DOWN', 0, 'admin'))
      .rejects.toThrow('Module settings changed');
    expect((await modules.branchStates('operations.reservations', ['00000000-0000-4000-8000-000000000099']))
      .get('00000000-0000-4000-8000-000000000099')).toBe('READ_ONLY');
  });
});
