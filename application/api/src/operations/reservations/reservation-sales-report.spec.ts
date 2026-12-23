import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { DataSource } from 'typeorm';
import type { AuthUserContext } from '../../foundation/auth/auth.context.js';
import { ReservationManagementService } from './reservation-management.service.js';
import { ReservationSalesReportQueryDto } from './reservation.dto.js';

const manager: AuthUserContext = {
  userId: 'manager-1',
  email: 'manager@example.test',
  role: 'BRANCH_MANAGER',
  branchId: 'branch-1',
};

const validQuery = {
  from: '2026-12-01T00:00:00+08:00',
  to: '2027-01-01T00:00:00+08:00',
  period: 'month',
  page: '2',
  pageSize: '25',
};

describe('reservation sales report query', () => {
  it('validates supported periods and transforms pagination values', async () => {
    const query = plainToInstance(ReservationSalesReportQueryDto, validQuery);
    expect(await validate(query)).toHaveLength(0);
    expect(query.page).toBe(2);
    expect(query.pageSize).toBe(25);
  });

  it('rejects invalid periods, date ranges and unbounded page sizes', async () => {
    const query = plainToInstance(ReservationSalesReportQueryDto, {
      ...validQuery,
      period: 'year',
      from: 'not-a-date',
      pageSize: '5000',
    });
    const errors = await validate(query);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['period', 'from', 'pageSize']),
    );
  });
});

describe('ReservationManagementService.salesReport', () => {
  it('returns scoped receipt/refund totals and paged records for Manila date buckets', async () => {
    const query = vi.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.includes('AT TIME ZONE'))
        return [{ date: '2026-12-21', grossSales: '1200', refunds: '200', netSales: '1000', transactionCount: 3 }];
      if (sql.includes('"grossSales"'))
        return [{
          grossSales: '1200', refunds: '200', netSales: '1000',
          transactionCount: 3, paymentCount: 2, refundCount: 1, reservationCount: 2,
        }];
      return [{
        id: 'refund-1', transactionType: 'REFUND', reservationId: 'reservation-1',
        reference: 'RSV-1', transactionAt: new Date('2026-12-22T02:00:00Z'),
        branchName: 'Makati', spaceName: 'Meeting room', customerName: 'Alex Santos',
        method: 'REFUND', transactionReference: 'REF-1', amount: '-200',
        reservationAmount: '1200', paymentStatus: 'PARTIALLY_PAID',
      }];
    });
    const service = new ReservationManagementService({ query } as unknown as DataSource);
    const result = await service.salesReport(manager, {
      from: '2026-12-21T00:00:00+08:00',
      to: '2026-12-28T00:00:00+08:00',
      period: 'week',
      branchId: 'branch-1',
      page: 2,
      pageSize: 25,
    });

    expect(result.summary).toEqual({
      grossSales: 1200,
      refunds: 200,
      netSales: 1000,
      transactionCount: 3,
      paymentCount: 2,
      refundCount: 1,
      reservationCount: 2,
    });
    expect(result.dailyBreakdown[0]).toMatchObject({ date: '2026-12-21', netSales: 1000 });
    expect(result.records[0]).toMatchObject({ transactionType: 'REFUND', amount: -200 });
    expect(result).toMatchObject({ totalRecords: 3, page: 2, pageSize: 25 });
    expect(query).toHaveBeenCalledTimes(3);
    for (const [sql, params] of query.mock.calls) {
      expect(sql).toContain('UNION ALL');
      expect(sql).toContain('r.branch_id=ANY($1)');
      expect(params?.[0]).toEqual(['branch-1']);
    }
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT $4 OFFSET $5'),
      [
        ['branch-1'],
        new Date('2026-12-20T16:00:00.000Z'),
        new Date('2026-12-27T16:00:00.000Z'),
        25,
        25,
      ],
    );
  });

  it('rejects an out-of-scope branch without querying report data', async () => {
    const query = vi.fn();
    const service = new ReservationManagementService({ query } as unknown as DataSource);
    await expect(service.salesReport(manager, {
      from: '2026-12-01T00:00:00+08:00',
      to: '2027-01-01T00:00:00+08:00',
      period: 'month',
      branchId: 'branch-2',
      page: 1,
      pageSize: 25,
    })).rejects.toThrow('Reservation access denied');
    expect(query).not.toHaveBeenCalled();
  });

  it('bounds a week query to seven days', async () => {
    const query = vi.fn();
    const service = new ReservationManagementService({ query } as unknown as DataSource);
    await expect(service.salesReport(manager, {
      from: '2026-12-01T00:00:00+08:00',
      to: '2026-12-09T00:00:00+08:00',
      period: 'week',
      page: 1,
      pageSize: 25,
    })).rejects.toThrow('at most 7 days');
    expect(query).not.toHaveBeenCalled();
  });
});
