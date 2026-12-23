import { describe, expect, it, vi } from 'vitest';
import type { DataSource, EntityManager } from 'typeorm';
import { ManualPaymentWorker } from './manual-payment.worker.js';

describe('manual payment worker', () => {
  it('does not cancel reservations or create deadline reminders', async () => {
    const query = vi.fn(async (_sql?: string, _params?: unknown[]) => []);
    const worker = new ManualPaymentWorker(
      {
        transaction: (run: (manager: EntityManager) => Promise<unknown>) =>
          run({ query } as unknown as EntityManager),
      } as unknown as DataSource,
      {
        sendReservationPaymentNotice: vi.fn(async () => ({
          status: 'ACCEPTED_BY_PROVIDER' as const,
          failure: null,
        })),
      },
    );

    await worker.flush();

    const statements = query.mock.calls.map(([sql]) => String(sql)).join('\n');
    expect(statements).not.toContain("status='CANCELLED'");
    expect(statements).not.toContain("event='PAYMENT_REMINDER'");
  });
});
