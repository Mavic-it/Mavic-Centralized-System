import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import type { EmailService, EmailDelivery } from '../../email/email.service.js';
import type { AuthService } from '../auth/auth.service.js';
import { generateTemporaryPassword } from '../auth/temporary-password.js';
import type { UserService } from './user.service.js';
import {
  AccountCredentialRepository,
  type DeliveryAccount,
} from './account-credential.repository.js';

type QueuedAccount = DeliveryAccount & {
  requestedBy: string;
  attempts: number;
};
const MAX_ATTEMPTS = 3;

/** Durable delivery intent lives on the account; plaintext credentials exist only during a send. */
export class AccountCredentialWorker {
  private readonly credentials: AccountCredentialRepository;
  private readonly logger = new Logger(AccountCredentialWorker.name);
  private timer?: ReturnType<typeof setInterval>;
  private active = false;
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly users: UserService,
    private readonly auth: AuthService,
    private readonly email: EmailService,
  ) {
    this.credentials = new AccountCredentialRepository(db);
  }

  start() {
    this.active = true;
    this.timer = setInterval(() => this.wake(), 5_000);
    this.timer.unref();
    this.wake();
  }
  stop() {
    this.active = false;
    if (this.timer) clearInterval(this.timer);
  }
  wake() {
    if (!this.active) return;
    setImmediate(() => {
      if (this.active)
        void this.flush().catch(() =>
          this.logger.warn(
            'Credential delivery interrupted; private details suppressed.',
          ),
        );
    }).unref();
  }

  async flush() {
    if (this.busy) return;
    this.busy = true;
    try {
      // Bound the work per pass; row locks and attempt IDs coordinate multiple API processes.
      for (let i = 0; i < 10; i++) {
        const claimed = await this.db.transaction(async (manager) => {
          await manager.query(
            `WITH exhausted AS (UPDATE users SET credential_email_status='FAILED',
            credential_email_failure='INTERRUPTED',credential_email_requested_by=NULL
            WHERE credential_email_requested_by IS NOT NULL AND credential_email_status='PROCESSING'
              AND credential_email_attempts >= $1 AND credential_email_started_at < now()-interval '2 minutes'
            RETURNING id,branch_id,credential_email_attempt_id)
            INSERT INTO audit_logs(id,user_id,branch_id,action,resource,details,created_at)
            SELECT gen_random_uuid()::text,NULL,branch_id,'ACCOUNT_CREDENTIAL_EMAIL_FINISHED','users',
              jsonb_build_object('targetUserId',id,'attemptId',credential_email_attempt_id,'status','FAILED','failure','INTERRUPTED'),now()
            FROM exhausted`,
            [MAX_ATTEMPTS],
          );
          const rows = await manager.query<QueuedAccount[]>(
            `SELECT id,email,name,role,status,
            branch_id AS "branchId",employee_id AS "employeeId",must_change_password AS "mustChangePassword",
            credential_email_status AS "credentialEmailStatus",credential_email_started_at AS "startedAt",
            credential_email_requested_by AS "requestedBy",credential_email_attempts AS attempts
            FROM users WHERE credential_email_requested_by IS NOT NULL AND credential_email_attempts < $1
              AND credential_email_available_at <= now() AND (
                credential_email_status='PENDING' OR
                credential_email_status='FAILED' AND credential_email_failure='SMTP_UNAVAILABLE' OR
                credential_email_status='PROCESSING' AND credential_email_started_at < now()-interval '2 minutes')
            ORDER BY credential_email_available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,
            [MAX_ATTEMPTS],
          );
          const target = rows[0];
          if (!target) return null;
          const actor = await this.users.findById(target.requestedBy);
          let allowed = Boolean(
            actor?.status === 'ACTIVE' &&
            ['SUPER_ADMIN', 'IT_ADMIN'].includes(actor.role) &&
            this.auth.canAccess(actor.role, 'users', 'CREATE', 'ALL') &&
            actor.id !== target.id &&
            (actor.role === 'SUPER_ADMIN' || target.role !== 'SUPER_ADMIN') &&
            target.status === 'ACTIVE' &&
            target.mustChangePassword,
          );
          if (allowed && actor?.role === 'IT_ADMIN') {
            const access = await this.auth.getBranchAccess(actor.id);
            allowed = Boolean(
              target.branchId &&
              access.branches.some((branch) => branch.id === target.branchId),
            );
          }
          if (!allowed) {
            await manager.query(
              `UPDATE users SET credential_email_status='FAILED',
              credential_email_failure='NOT_AUTHORIZED',credential_email_requested_by=NULL WHERE id=$1`,
              [target.id],
            );
            await manager.query(
              `INSERT INTO audit_logs(id,user_id,branch_id,action,resource,details,created_at)
              VALUES($1,$2,$3,'ACCOUNT_CREDENTIAL_EMAIL_CANCELLED','users',$4::jsonb,now())`,
              [
                randomUUID(),
                actor?.id ?? null,
                target.branchId ?? null,
                JSON.stringify({
                  targetUserId: target.id,
                  reason: 'NOT_AUTHORIZED',
                }),
              ],
            );
            return { cancelled: true } as const;
          }
          const password = generateTemporaryPassword();
          const attemptId = randomUUID();
          const expiresAt = new Date(
            Date.now() + this.email.temporaryPasswordHours * 3_600_000,
          );
          const account = await this.credentials.prepare(
            target.id,
            {
              hash: this.auth.hashPassword(password),
              expiresAt,
              attemptId,
              actorId: target.requestedBy,
              regenerated: false,
            },
            (current): asserts current is DeliveryAccount => {
              if (!current || current.id !== target.id)
                throw new Error('Credential account changed.');
            },
            manager,
            true,
          );
          return {
            cancelled: false,
            account,
            password,
            attemptId,
            expiresAt,
            actorId: target.requestedBy,
            attempts: target.attempts + 1,
          } as const;
        });
        if (!claimed) break;
        if (claimed.cancelled) continue;
        let delivery: EmailDelivery;
        try {
          await this.auth.revokeSessionsForUser(claimed.account.id);
          delivery = await this.email.sendCredential({
            name: claimed.account.name,
            email: claimed.account.email,
            password: claimed.password,
            expiresAt: claimed.expiresAt,
            purpose: 'CREATED',
          });
        } catch {
          delivery = { status: 'FAILED', failure: 'SMTP_UNAVAILABLE' };
        }
        const retry =
          delivery.failure === 'SMTP_UNAVAILABLE' &&
          claimed.attempts < MAX_ATTEMPTS;
        await this.credentials.finish(
          claimed.account,
          claimed.actorId,
          claimed.attemptId,
          delivery,
          retry,
        );
      }
    } finally {
      this.busy = false;
    }
  }
}
