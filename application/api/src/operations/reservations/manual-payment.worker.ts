import {
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { bookingPaymentToken } from './manual-payment.security.js';
import type { EmailService } from '../../email/email.service.js';

export class ManualPaymentWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;
  private readonly logger = new Logger(ManualPaymentWorker.name);
  constructor(
    private readonly db: DataSource,
    private readonly email: Pick<EmailService, 'sendReservationPaymentNotice'>,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async flush() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let i = 0; i < 20; i++) {
        const sent = await this.db.transaction(async (m) => {
          const [job] = await m.query<
            Array<{
              id: string;
              customer_email: string;
              reference: string;
              public_key_hash: string;
              message: string;
              event: string;
              payment_status: string;
              status: string;
              submission_status: string | null;
            }>
          >(`SELECT o.id,o.message,o.event,r.payment_status,r.status,r.reference,r.customer_email,r.public_key_hash,s.verification_status AS submission_status
            FROM reservation_payment_mail o JOIN reservations r ON r.id=o.reservation_id
            LEFT JOIN reservation_payment_submissions s ON s.id::text=split_part(o.event_key,':',1)
            WHERE o.sent_at IS NULL AND o.attempts<8 AND o.available_at<=now()
            ORDER BY o.available_at LIMIT 1 FOR UPDATE OF o SKIP LOCKED`);
          if (!job) return false;
          const staleInstructions =
            job.event === 'PAYMENT_INSTRUCTIONS' &&
            (job.status !== 'PENDING' ||
              !['NOT_SUBMITTED', 'PARTIALLY_PAID'].includes(
                job.payment_status,
              ));
          const obsoleteDeadlineReminder = job.event === 'PAYMENT_REMINDER';
          const staleSubmission =
            job.event === 'PAYMENT_SUBMITTED' &&
            job.submission_status !== 'AWAITING_VERIFICATION';
          const staleRejection =
            ['PAYMENT_REJECTED', 'PAYMENT_RESUBMISSION_REQUESTED'].includes(
              job.event,
            ) &&
            !['REJECTED', 'RESUBMISSION_REQUESTED'].includes(
              job.submission_status ?? '',
            );
          if (
            staleInstructions ||
            obsoleteDeadlineReminder ||
            staleSubmission ||
            staleRejection
          ) {
            await m.query(
              "UPDATE reservation_payment_mail SET attempts=8,failure='STATUS_SUPERSEDED' WHERE id=$1",
              [job.id],
            );
            return true;
          }
          const token = bookingPaymentToken(job.reference, job.public_key_hash);
          const url = new URL(
            '/payment',
            process.env.CLIENT_BOOKING_URL ?? 'http://localhost:3005',
          );
          url.hash = new URLSearchParams({
            reference: job.reference,
            token,
          }).toString();
          const result = await this.email.sendReservationPaymentNotice(
            job.customer_email,
            job.reference,
            job.message,
            url.href,
          );
          await m.query(
            `UPDATE reservation_payment_mail SET attempts=attempts+1,sent_at=CASE WHEN $2 THEN now() ELSE NULL END,
            failure=$3,available_at=now()+make_interval(secs=>LEAST(3600,60*power(2,attempts)::int)) WHERE id=$1`,
            [job.id, result.status === 'ACCEPTED_BY_PROVIDER', result.failure],
          );
          return true;
        });
        if (!sent) break;
      }
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String(error.code)
          : 'UNKNOWN';
      this.logger.warn(
        `Manual payment maintenance deferred (${code}); inspect payment outbox and database health.`,
      );
    } finally {
      this.busy = false;
    }
  }
}
