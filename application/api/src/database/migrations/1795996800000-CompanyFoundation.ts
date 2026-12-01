import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Additive organization foundation. Unknown branch ownership is intentionally left unset. */
export class CompanyFoundation1795996800000 implements MigrationInterface {
  name = 'CompanyFoundation1795996800000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE companies (
      id varchar(100) PRIMARY KEY,
      code varchar(50) NOT NULL UNIQUE,
      name varchar(200) NOT NULL,
      business_type varchar(120),
      description text,
      email varchar(320),
      phone varchar(30),
      address text,
      logo_url text,
      legacy_module_defaults boolean NOT NULL DEFAULT false,
      status varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
      created_by varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`ALTER TABLE branches ADD COLUMN company_id varchar(100) REFERENCES companies(id)`);
    await runner.query(`CREATE INDEX branches_company_status_idx ON branches(company_id,status,id)`);
    await runner.query(`CREATE TABLE user_company_access (
      user_id varchar(100) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id varchar(100) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      created_by varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(user_id,company_id)
    )`);
    await runner.query(`CREATE INDEX user_company_access_company_idx ON user_company_access(company_id,user_id)`);
    await runner.query(`CREATE TABLE system_modules (
      key varchar(100) PRIMARY KEY,
      label varchar(120) NOT NULL,
      category varchar(80) NOT NULL,
      description text,
      parent_key varchar(100) REFERENCES system_modules(key),
      scope varchar(20) NOT NULL DEFAULT 'BRANCH' CHECK (scope IN ('PLATFORM','BRANCH')),
      available boolean NOT NULL DEFAULT true,
      configurable boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE TABLE company_modules (
      company_id varchar(100) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      module_key varchar(100) NOT NULL REFERENCES system_modules(key),
      state varchar(20) NOT NULL CHECK (state IN ('ENABLED','READ_ONLY','WIND_DOWN','DISABLED')),
      version integer NOT NULL DEFAULT 1,
      updated_by varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(company_id,module_key)
    )`);
    await runner.query(`CREATE TABLE system_module_dependencies (
      module_key varchar(100) NOT NULL REFERENCES system_modules(key) ON DELETE CASCADE,
      required_key varchar(100) NOT NULL REFERENCES system_modules(key) ON DELETE RESTRICT,
      PRIMARY KEY(module_key,required_key),
      CHECK (module_key <> required_key)
    )`);
    await runner.query(`CREATE TABLE branch_modules (
      branch_id varchar(100) NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      module_key varchar(100) NOT NULL REFERENCES system_modules(key),
      state varchar(20) NOT NULL CHECK (state IN ('INHERIT','ENABLED','READ_ONLY','WIND_DOWN','DISABLED')),
      version integer NOT NULL DEFAULT 1,
      updated_by varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(branch_id,module_key)
    )`);
    await runner.query(`INSERT INTO system_modules(key,label,category,configurable) VALUES
      ('workspace.overview','Overview','CORE',true),
      ('hr.dashboard','HR dashboard','HR',true),
      ('hr.employees','Employees','HR',true),
      ('hr.attendance','Attendance','HR',true),
      ('hr.leave','Leave management','HR',true),
      ('work.tasks','Tasks','OPERATIONS',true),
      ('work.incidents','Incidents','OPERATIONS',true),
      ('operations.reservations','Reservations','BUSINESS',true),
      ('crm.inquiries','Inquiries','BUSINESS',true),
      ('inventory','Inventory','BUSINESS',true),
      ('analytics.reports','Reports','ANALYTICS',true),
      ('people.my-profile','My profile','CORE',false),
      ('people.my-portal','My portal','CORE',false),
      ('people.my-leave','My leave','CORE',false),
      ('system.users','User access','ADMINISTRATION',false),
      ('system.module-access','Module access','ADMINISTRATION',false),
      ('system.branches','Branches','ADMINISTRATION',false),
      ('system.companies','Companies','ADMINISTRATION',false),
      ('system.modules','System modules','ADMINISTRATION',false)`);
    await runner.query(`UPDATE system_modules sm SET description=details.description,
      scope=CASE WHEN sm.key='workspace.overview' THEN 'BRANCH'
        WHEN sm.category IN ('CORE','ADMINISTRATION') THEN 'PLATFORM' ELSE 'BRANCH' END
      FROM (VALUES
        ('workspace.overview','Live summary of permitted company and branch activity.'),
        ('hr.dashboard','Interactive workforce and HR activity reports.'),
        ('hr.employees','Employee directory and employment records.'),
        ('hr.attendance','Attendance records and DTR workflows.'),
        ('hr.leave','Leave requests, review and balances.'),
        ('work.tasks','Assigned work and task follow-up.'),
        ('work.incidents','Private incident records and resolution.'),
        ('operations.reservations','Spaces, reservations and related payments.'),
        ('crm.inquiries','Customer inquiries and follow-up.'),
        ('inventory','Items, stock, movements and assets.'),
        ('analytics.reports','Aggregate reports from enabled business modules.'),
        ('people.my-profile','Personal account and profile.'),
        ('people.my-portal','Employee self-service.'),
        ('people.my-leave','Personal leave requests.'),
        ('system.users','User accounts and access.'),
        ('system.module-access','Individual module permissions.'),
        ('system.branches','Branch administration.'),
        ('system.companies','Company administration.'),
        ('system.modules','Platform module registry.')
      ) details(key,description) WHERE details.key=sm.key`);
    await runner.query(`INSERT INTO system_module_dependencies(module_key,required_key) VALUES
      ('hr.attendance','hr.employees'),('hr.leave','hr.employees')`);

    // These identifiers come from the historical BranchManagement seed. No
    // name matching or arbitrary assignment is performed for other branches.
    await runner.query(`INSERT INTO companies(id,code,name,business_type,legacy_module_defaults)
      VALUES('00000000-0000-4000-8000-100000000001','MSPACES','Mspaces','Coworking',true)`);
    await runner.query(`UPDATE branches SET company_id='00000000-0000-4000-8000-100000000001'
      WHERE id IN ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002')`);
    await runner.query(`INSERT INTO companies(id,code,name,legacy_module_defaults)
      VALUES('00000000-0000-4000-8000-100000000002','GBR','GBR',false)`);
    // Copy only companies reachable through an existing branch grant. This
    // preserves authorized behavior without granting future companies.
    await runner.query(`INSERT INTO user_company_access(user_id,company_id)
      SELECT DISTINCT u.id,b.company_id FROM users u
      JOIN branches b ON b.company_id IS NOT NULL
      LEFT JOIN employee_branch_access a ON a.user_id=u.id
      WHERE u.role<>'SUPER_ADMIN' AND (
        b.id=u.branch_id OR
        a.mode='SELECTED' AND b.id=ANY(a.branch_ids) OR
        a.mode='ALL' OR
        u.role IN ('IT_ADMIN','HR_ADMIN') AND u.branch_id IS NULL AND a.mode='ASSIGNED'
      ) ON CONFLICT DO NOTHING`);
  }

  async down(): Promise<void> {
    throw new Error('Use a forward migration to preserve company ownership and module settings.');
  }
}
