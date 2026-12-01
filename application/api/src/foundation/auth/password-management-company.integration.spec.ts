import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource, type QueryRunner } from 'typeorm';
import { PasswordManagementService } from './password-management.service.js';

describe.runIf(process.env.ADMIN_BRANCH_DB_TEST === 'true')(
  'password reset notification company scope (rollback-only PostgreSQL)',
  () => {
    let db: DataSource;
    let runner: QueryRunner;
    let service: PasswordManagementService;

    beforeAll(async () => {
      process.loadEnvFile('.env');
      if (!['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST ?? 'localhost'))
        throw new Error('Password reset company fixture only runs against local PostgreSQL.');
      db = new DataSource({
        type: 'postgres', host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432), username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
        synchronize: false,
      });
      await db.initialize();
      runner = db.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      await runner.query(`
        CREATE TEMP TABLE users(id text PRIMARY KEY,email text,name text,role text,branch_id text,status text,employee_id text) ON COMMIT DROP;
        CREATE TEMP TABLE employees(id text PRIMARY KEY,employee_number text) ON COMMIT DROP;
        CREATE TEMP TABLE companies(id text PRIMARY KEY,status text) ON COMMIT DROP;
        CREATE TEMP TABLE branches(id text PRIMARY KEY,company_id text) ON COMMIT DROP;
        CREATE TEMP TABLE user_company_access(user_id text,company_id text) ON COMMIT DROP;
        CREATE TEMP TABLE password_reset_requests(id text PRIMARY KEY,user_id text,branch_id text,reason text,status text DEFAULT 'PENDING') ON COMMIT DROP;
        CREATE UNIQUE INDEX password_reset_open_user ON password_reset_requests(user_id)
          WHERE status IN ('PENDING','VERIFIED','APPROVED');
        CREATE TEMP TABLE notifications(id text,user_id text,branch_id text,title text,message text,type text,read boolean,created_at timestamptz,href text,sender_name text) ON COMMIT DROP;
        INSERT INTO companies VALUES ('a','ACTIVE'),('b','ACTIVE');
        INSERT INTO branches VALUES ('branch-a','a'),('branch-b','b');
        INSERT INTO users VALUES
          ('requester-a','a@example.invalid','Requester A','STAFF','branch-a','ACTIVE',NULL),
          ('requester-global','global@example.invalid','Global requester','IT_ADMIN',NULL,'ACTIVE',NULL),
          ('it-a','ita@example.invalid','IT A','IT_ADMIN',NULL,'ACTIVE',NULL),
          ('it-b','itb@example.invalid','IT B','IT_ADMIN',NULL,'ACTIVE',NULL),
          ('super','super@example.invalid','Super','SUPER_ADMIN',NULL,'ACTIVE',NULL);
        INSERT INTO user_company_access VALUES ('it-a','a'),('it-b','b');
      `);
      service = new PasswordManagementService({ query: runner.manager.query.bind(runner.manager) } as DataSource,
        {} as ConstructorParameters<typeof PasswordManagementService>[1],
        {} as ConstructorParameters<typeof PasswordManagementService>[2]);
    });

    afterAll(async () => {
      if (runner) { await runner.rollbackTransaction(); await runner.release(); }
      if (db?.isInitialized) await db.destroy();
    });

    it('notifies only Super Admin and IT Admin members of the request company', async () => {
      await service.request('a@example.invalid', 'Help', 'source-a');
      const recipients = await runner.query<Array<{ user_id: string }>>(
        `SELECT user_id FROM notifications ORDER BY user_id`);
      expect(recipients.map(row => row.user_id)).toEqual(['it-a', 'super']);
      await service.request('global@example.invalid', 'Help', 'source-global');
      const globalRecipients = await runner.query<Array<{ user_id: string }>>(
        `SELECT user_id FROM notifications WHERE branch_id IS NULL ORDER BY user_id`);
      expect(globalRecipients.map(row => row.user_id)).toEqual(['super']);
    });
  },
);
