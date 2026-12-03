import { describe, expect, it, vi } from 'vitest';
import { DataSource, type EntityManager } from 'typeorm';
import { AccountCredentialQueue1796256000000 } from '../../database/migrations/1796256000000-AccountCredentialQueue.js';
import { AuthService } from '../auth/auth.service.js';
import { UserService } from './user.service.js';
import { AccountProvisioningService } from './account-provisioning.service.js';
import { AccountCredentialWorker } from './account-credential.worker.js';
import {
  AccountCredentialRepository,
  type DeliveryAccount,
} from './account-credential.repository.js';
import type { EmailService } from '../../email/email.service.js';
import { randomUUID } from 'node:crypto';

describe.runIf(process.env.CREDENTIAL_QUEUE_DB_TEST === 'true')(
  'credential queue (rollback-only PostgreSQL)',
  () => {
    it('commits intent atomically, delivers later, recovers and bounds retries without storing plaintext', async () => {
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
        await runner.query(`CREATE TEMP TABLE users (
        id text PRIMARY KEY,email text UNIQUE,name text,password_hash text,role text,status text,
        branch_id text,employee_id text,must_change_password boolean DEFAULT false,
        temporary_password_expires_at timestamptz,credential_email_status varchar(30) DEFAULT 'NOT_REQUIRED',
        credential_email_attempt_id uuid,credential_email_started_at timestamptz,
        credential_email_sent_at timestamptz,credential_email_failure varchar(40)) ON COMMIT DROP;
        CREATE TEMP TABLE audit_logs(id text,user_id text,branch_id text,action text,resource text,details jsonb,created_at timestamptz) ON COMMIT DROP;
        INSERT INTO users(id,email,name,role,status) VALUES('admin','admin@example.invalid','Admin','SUPER_ADMIN','ACTIVE');`);
        await new AccountCredentialQueue1796256000000().up(runner);
        await new AccountCredentialQueue1796256000000().up(runner);
        const scoped = {
          query: runner.manager.query.bind(runner.manager),
          transaction: <T>(work: (manager: EntityManager) => Promise<T>) =>
            runner.manager.transaction(work),
        } as DataSource;
        const users = new UserService(scoped),
          auth = new AuthService(users);
        const sendCredential = vi
          .fn<EmailService['sendCredential']>()
          .mockResolvedValue({ status: 'ACCEPTED_BY_PROVIDER', failure: null });
        const email = {
          temporaryPasswordHours: 24,
          sendCredential,
        } as unknown as EmailService;
        const service = new AccountProvisioningService(
          scoped,
          users,
          auth,
          email,
        );
        const worker = new AccountCredentialWorker(scoped, users, auth, email);
        const actor = {
          userId: 'admin',
          role: 'SUPER_ADMIN',
          email: 'admin@example.invalid',
          branchId: null,
        } as const;
        const create = (name: string) =>
          service.create(
            { name, email: `${name}@example.invalid`, role: 'SUPER_ADMIN' },
            actor,
          );
        const state = async (id: string) =>
          (
            await runner.query('SELECT * FROM users WHERE id=$1', [id])
          )[0] as Record<string, unknown>;

        const queued = await create('first');
        expect(queued.emailDelivery).toBe('PENDING');
        expect(sendCredential).not.toHaveBeenCalled();
        expect(await state(queued.data.id)).toMatchObject({
          credential_email_status: 'PENDING',
          credential_email_requested_by: 'admin',
          must_change_password: true,
          password_hash: '!credential-pending!',
        });
        expect(
          await auth.verifyPassword('anything', '!credential-pending!'),
        ).toBe(false);
        await worker.flush();
        const first = await state(queued.data.id);
        expect(first).toMatchObject({
          credential_email_status: 'ACCEPTED_BY_PROVIDER',
          credential_email_attempts: 1,
          credential_email_requested_by: null,
        });
        const password = sendCredential.mock.calls[0][0].password;
        expect(
          await auth.verifyPassword(password, String(first.password_hash)),
        ).toBe(true);
        expect(JSON.stringify(first)).not.toContain(password);
        expect(
          JSON.stringify(await runner.query('SELECT details FROM audit_logs')),
        ).not.toContain(password);
        expect(JSON.stringify(queued)).not.toContain(password);
        expect(sendCredential.mock.calls[0][0].email).toBe(
          'first@example.invalid',
        );

        // An SMTP outage cannot keep creation pending on the request or consume unbounded retries.
        const retry = await create('retry');
        sendCredential.mockResolvedValueOnce({
          status: 'FAILED',
          failure: 'SMTP_UNAVAILABLE',
        });
        await worker.flush();
        expect(await state(retry.data.id)).toMatchObject({
          credential_email_status: 'PENDING',
          credential_email_attempts: 1,
        });
        const beforeRetry = sendCredential.mock.calls.length;
        await worker.flush();
        expect(sendCredential).toHaveBeenCalledTimes(beforeRetry);
        await runner.query(
          "UPDATE users SET credential_email_available_at=now()-interval '1 second' WHERE id=$1",
          [retry.data.id],
        );
        await worker.flush();
        expect(await state(retry.data.id)).toMatchObject({
          credential_email_status: 'ACCEPTED_BY_PROVIDER',
          credential_email_attempts: 2,
        });
        expect(sendCredential.mock.calls[1][0].password).not.toBe(
          sendCredential.mock.calls[2][0].password,
        );

        const exhausted = await create('exhausted');
        await runner.query(
          'UPDATE users SET credential_email_attempts=2 WHERE id=$1',
          [exhausted.data.id],
        );
        sendCredential.mockResolvedValueOnce({
          status: 'FAILED',
          failure: 'SMTP_UNAVAILABLE',
        });
        await worker.flush();
        expect(await state(exhausted.data.id)).toMatchObject({
          credential_email_status: 'FAILED',
          credential_email_attempts: 3,
          credential_email_requested_by: null,
        });

        const interrupted = await create('interrupted');
        await runner.query(
          `UPDATE users SET credential_email_status='PROCESSING',credential_email_attempts=1,
        credential_email_started_at=now()-interval '3 minutes' WHERE id=$1`,
          [interrupted.data.id],
        );
        await worker.flush();
        expect(await state(interrupted.data.id)).toMatchObject({
          credential_email_status: 'ACCEPTED_BY_PROVIDER',
          credential_email_attempts: 2,
        });
        const terminalCrash = await create('terminal');
        await runner.query(
          `UPDATE users SET credential_email_status='PROCESSING',credential_email_attempts=3,
        credential_email_started_at=now()-interval '3 minutes' WHERE id=$1`,
          [terminalCrash.data.id],
        );
        await worker.flush();
        expect(await state(terminalCrash.data.id)).toMatchObject({
          credential_email_status: 'FAILED',
          credential_email_failure: 'INTERRUPTED',
          credential_email_requested_by: null,
        });

        const revoked = await create('revoked');
        await runner.query(
          "UPDATE users SET status='INACTIVE' WHERE id='admin'",
        );
        const beforeRevocation = sendCredential.mock.calls.length;
        await worker.flush();
        expect(sendCredential).toHaveBeenCalledTimes(beforeRevocation);
        expect(await state(revoked.data.id)).toMatchObject({
          credential_email_status: 'FAILED',
          credential_email_failure: 'NOT_AUTHORIZED',
        });
        await runner.query("UPDATE users SET status='ACTIVE' WHERE id='admin'");

        const inactive = await create('inactive');
        await runner.query("UPDATE users SET status='INACTIVE' WHERE id=$1", [
          inactive.data.id,
        ]);
        const beforeInactive = sendCredential.mock.calls.length;
        await worker.flush();
        expect(sendCredential).toHaveBeenCalledTimes(beforeInactive);
        expect(await state(inactive.data.id)).toMatchObject({
          credential_email_failure: 'NOT_AUTHORIZED',
        });

        await runner.query(`INSERT INTO users(id,email,name,role,status,branch_id) VALUES('it','it@example.invalid','IT','IT_ADMIN','ACTIVE','makati');
        INSERT INTO users(id,email,name,role,status,branch_id,must_change_password,credential_email_status,credential_email_requested_by)
          VALUES('out-of-scope','outside@example.invalid','Outside','EMPLOYEE','ACTIVE','ortigas',true,'PENDING','it');`);
        const scopedAuth = {
          hashPassword: auth.hashPassword.bind(auth),
          canAccess: auth.canAccess.bind(auth),
          getBranchAccess: async () => ({
            branches: [{ id: 'makati', name: 'Makati' }],
          }),
          revokeSessionsForUser: auth.revokeSessionsForUser.bind(auth),
        } as unknown as AuthService;
        const beforeScope = sendCredential.mock.calls.length;
        await new AccountCredentialWorker(
          scoped,
          users,
          scopedAuth,
          email,
        ).flush();
        expect(sendCredential).toHaveBeenCalledTimes(beforeScope);
        expect(await state('out-of-scope')).toMatchObject({
          credential_email_status: 'FAILED',
          credential_email_failure: 'NOT_AUTHORIZED',
        });

        // IT Admin can provision every ordinary role through the real persistence path.
        await runner.query(`CREATE TEMP TABLE companies(id text PRIMARY KEY,status text) ON COMMIT DROP;
          CREATE TEMP TABLE branches(id text PRIMARY KEY,is_active boolean,company_id text) ON COMMIT DROP;
          CREATE TEMP TABLE employees(id text PRIMARY KEY,name text,email text,branch_id text) ON COMMIT DROP;
          CREATE TEMP TABLE user_company_access(user_id text,company_id text,created_by text,PRIMARY KEY(user_id,company_id)) ON COMMIT DROP;
          INSERT INTO companies VALUES('company','ACTIVE');
          INSERT INTO branches VALUES('makati',true,'company'),('ortigas',true,'company');`);
        const itProvisioning = new AccountProvisioningService(scoped, users, scopedAuth, email);
        const itActor = { userId: 'it', role: 'IT_ADMIN', email: 'it@example.invalid', branchId: 'makati' } as const;
        for (const role of ['IT_ADMIN','HR_ADMIN','BRANCH_MANAGER','STAFF','EMPLOYEE']) {
          const employeeId = randomUUID(), employeeEmail = `${employeeId}@example.invalid`;
          await runner.query('INSERT INTO employees VALUES($1,$2,$3,$4)', [employeeId, role, employeeEmail, 'makati']);
          const result = await itProvisioning.create({ name: role, email: employeeEmail, role, employeeId, branchId: 'makati' }, itActor);
          expect(result).toMatchObject({ emailDelivery: 'PENDING', data: { role, branchId: 'makati', employeeId } });
          await new AccountCredentialWorker(scoped, users, scopedAuth, email).flush();
          expect(await state(result.data.id)).toMatchObject({ credential_email_status: 'ACCEPTED_BY_PROVIDER', role });
        }
        await expect(itProvisioning.create({ name: 'Forbidden', email: 'forbidden@example.invalid', role: 'SUPER_ADMIN' }, itActor))
          .rejects.toThrow('Only a Super Admin');
        await runner.query("INSERT INTO employees VALUES('outside-employee','Outside','other@example.invalid','ortigas')");
        await expect(itProvisioning.create({ name: 'Outside', email: 'other@example.invalid', role: 'EMPLOYEE', employeeId: 'outside-employee', branchId: 'makati' }, itActor))
          .rejects.toThrow('Account company access denied');
        expect(await runner.query("SELECT id FROM users WHERE email IN ('forbidden@example.invalid','other@example.invalid')")).toHaveLength(0);

        // Failure after INSERT must roll back the account and its queued intent together.
        await runner.query(`CREATE FUNCTION pg_temp.fail_account_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.action='USER_ACCOUNT_CREATED' THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END $$;
        CREATE TRIGGER fail_account_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_account_audit();`);
        await expect(create('rolledback')).rejects.toThrow(
          'fixture audit failure',
        );
        expect(
          await runner.query(
            "SELECT id FROM users WHERE email='rolledback@example.invalid'",
          ),
        ).toHaveLength(0);
        await runner.query('DROP TRIGGER fail_account_audit ON audit_logs');

        // A late SMTP result cannot complete a more recent credential attempt.
        const newer = await create('newer');
        const credentials = new AccountCredentialRepository(scoped);
        const account = await users.findById(newer.data.id);
        const attemptId = randomUUID();
        await credentials.prepare(
          newer.data.id,
          {
            hash: auth.hashPassword('new-secret'),
            expiresAt: new Date(Date.now() + 60_000),
            attemptId,
            actorId: 'admin',
            regenerated: true,
          },
          (target): asserts target is DeliveryAccount => {
            if (!target) throw Error('missing');
          },
        );
        expect(
          await credentials.finish(
            { ...account!, startedAt: null },
            'admin',
            randomUUID(),
            { status: 'ACCEPTED_BY_PROVIDER', failure: null },
          ),
        ).toBe(false);
        expect(await state(newer.data.id)).toMatchObject({
          credential_email_status: 'PROCESSING',
          credential_email_attempt_id: attemptId,
          credential_email_requested_by: null,
        });
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
        await db.destroy();
      }
    }, 40_000);
  },
);
