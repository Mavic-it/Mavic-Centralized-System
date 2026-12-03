import { describe, expect, it } from 'vitest';
import { DataSource, type EntityManager } from 'typeorm';
import { UserService } from './user.service.js';

describe.runIf(process.env.ACCOUNT_DELETION_DB_TEST === 'true')(
  'unused account deletion (rollback-only PostgreSQL)',
  () => {
    it('removes only unused archived accounts, preserves employees/audit and protects all operational references', async () => {
      process.loadEnvFile('.env');
      const db = new DataSource({
        type: 'postgres',
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        synchronize: false,
      });
      await db.initialize();
      const runner = db.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      try {
        await runner.query(`CREATE TEMP TABLE employees(id text PRIMARY KEY,name text,email text,employment jsonb) ON COMMIT DROP;
        CREATE TEMP TABLE users(id text PRIMARY KEY,name text,email text UNIQUE,role text,status text,branch_id text,
          employee_id text UNIQUE REFERENCES employees(id),last_login_at timestamptz,must_change_password boolean,
          credential_email_status text,credential_email_requested_by text) ON COMMIT DROP;
        CREATE TEMP TABLE audit_logs(id text,user_id text REFERENCES users(id),branch_id text,action text,resource text,details jsonb,created_at timestamptz) ON COMMIT DROP;
        CREATE TEMP TABLE app_sessions(user_id text,session_id text) ON COMMIT DROP;
        CREATE TEMP TABLE notifications(id text PRIMARY KEY,user_id text REFERENCES users(id),message text) ON COMMIT DROP;
        CREATE TEMP TABLE user_company_access(user_id text REFERENCES users(id) ON DELETE CASCADE,company_id text,created_by text REFERENCES users(id)) ON COMMIT DROP;
        CREATE TEMP TABLE operational_records(id text PRIMARY KEY,actor_id text REFERENCES users(id) ON DELETE SET NULL) ON COMMIT DROP;
        INSERT INTO users(id,name,email,role,status) VALUES('admin','Admin','admin@example.invalid','SUPER_ADMIN','ACTIVE');
        INSERT INTO employees VALUES('employee','Employee','employee@example.invalid','{"workBranchIds":["makati","ortigas"]}');
        INSERT INTO users(id,name,email,role,status,branch_id,employee_id,must_change_password,credential_email_status,credential_email_requested_by)
          VALUES('unused','Employee','employee@example.invalid','STAFF','ARCHIVED','makati','employee',true,'ACCEPTED_BY_PROVIDER','admin');
        INSERT INTO notifications VALUES('welcome','unused','Welcome');
        INSERT INTO user_company_access VALUES('unused','company','admin');
        INSERT INTO audit_logs VALUES('creation','admin','makati','USER_ACCOUNT_CREATED','users','{"targetUserId":"unused"}',now());`);
        const scoped = {
          query: runner.manager.query.bind(runner.manager),
          transaction: <T>(work: (manager: EntityManager) => Promise<T>) =>
            runner.manager.transaction(work),
        } as DataSource;
        const service = new UserService(scoped);
        const [employeeBefore] = await runner.query(
          'SELECT * FROM employees WHERE id=$1',
          ['employee'],
        );
        await service.deleteAccount(
          'unused',
          ['makati'],
          'admin',
          'SUPER_ADMIN',
        );
        expect(
          await runner.query("SELECT id FROM users WHERE id='unused'"),
        ).toHaveLength(0);
        expect(
          (
            await runner.query("SELECT * FROM employees WHERE id='employee'")
          )[0],
        ).toEqual(employeeBefore);
        expect(
          await runner.query("SELECT id FROM audit_logs WHERE id='creation'"),
        ).toHaveLength(1);
        const [deletion] = await runner.query(
          "SELECT details FROM audit_logs WHERE action='USER_ACCOUNT_DELETED'",
        );
        expect(deletion.details).toMatchObject({
          targetUserId: 'unused',
          employeeId: 'employee',
          reason: 'ARCHIVED_UNUSED_ACCOUNT',
        });
        expect(
          await runner.query(
            "SELECT * FROM notifications WHERE user_id='unused'",
          ),
        ).toHaveLength(0);
        expect(
          await runner.query(
            "SELECT * FROM user_company_access WHERE user_id='unused'",
          ),
        ).toHaveLength(0);
        // A replacement account can reuse the existing employee and email without a duplicate HR record.
        await runner.query(
          "INSERT INTO users(id,email,employee_id,status,role) VALUES('replacement','employee@example.invalid','employee','ARCHIVED','STAFF')",
        );
        expect(
          await runner.query("SELECT id FROM employees WHERE id='employee'"),
        ).toHaveLength(1);

        await runner.query(`INSERT INTO users(id,email,role,status,branch_id,last_login_at) VALUES
        ('used','used@example.invalid','EMPLOYEE','ARCHIVED','makati',now()),
        ('active','active@example.invalid','EMPLOYEE','ACTIVE','makati',NULL),
        ('history','history@example.invalid','EMPLOYEE','ARCHIVED','makati',NULL),
        ('legacy','legacy@example.invalid','EMPLOYEE','ARCHIVED','makati',NULL),
        ('audit-actor','audit@example.invalid','EMPLOYEE','ARCHIVED','makati',NULL),
        ('outside','outside@example.invalid','EMPLOYEE','ARCHIVED','ortigas',NULL),
        ('super','super@example.invalid','SUPER_ADMIN','ARCHIVED','makati',NULL),
        ('rollback','rollback@example.invalid','EMPLOYEE','ARCHIVED','makati',NULL);
        INSERT INTO operational_records VALUES('work','history');
        INSERT INTO app_sessions VALUES('legacy','old-session');
        INSERT INTO audit_logs VALUES('activity','audit-actor','makati','UPDATE','work','{}',now());
        INSERT INTO notifications VALUES('rollback-notice','rollback','Keep until commit');`);
        await expect(
          service.deleteAccount('used', undefined, 'admin', 'SUPER_ADMIN'),
        ).rejects.toThrow('signed in before');
        await expect(
          service.deleteAccount('active', undefined, 'admin', 'SUPER_ADMIN'),
        ).rejects.toThrow('Only archived');
        for (const id of ['history', 'legacy', 'audit-actor'])
          await expect(
            service.deleteAccount(id, undefined, 'admin', 'SUPER_ADMIN'),
          ).rejects.toThrow('operational history');
        expect(
          (
            await runner.query(
              "SELECT actor_id FROM operational_records WHERE id='work'",
            )
          )[0].actor_id,
        ).toBe('history');
        await expect(
          service.deleteAccount('outside', ['makati'], 'admin', 'IT_ADMIN'),
        ).rejects.toThrow('Account company access denied');
        await expect(
          service.deleteAccount('super', ['makati'], 'admin', 'IT_ADMIN'),
        ).rejects.toThrow('Only a Super Admin');
        await expect(
          service.deleteAccount('admin', undefined, 'admin', 'SUPER_ADMIN'),
        ).rejects.toThrow('own account');
        await expect(
          service.deleteAccount('missing', undefined, 'admin', 'SUPER_ADMIN'),
        ).rejects.toThrow('not found');

        await runner.query(`CREATE FUNCTION pg_temp.reject_deletion_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.action='USER_ACCOUNT_DELETED' THEN RAISE EXCEPTION 'fixture audit failure';END IF;RETURN NEW;END $$;
        CREATE TRIGGER reject_deletion_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_deletion_audit();`);
        await expect(
          service.deleteAccount('rollback', undefined, 'admin', 'SUPER_ADMIN'),
        ).rejects.toThrow('fixture audit failure');
        expect(
          await runner.query("SELECT id FROM users WHERE id='rollback'"),
        ).toHaveLength(1);
        expect(
          await runner.query(
            "SELECT id FROM notifications WHERE id='rollback-notice'",
          ),
        ).toHaveLength(1);
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
        await db.destroy();
      }
    }, 40_000);
  },
);
