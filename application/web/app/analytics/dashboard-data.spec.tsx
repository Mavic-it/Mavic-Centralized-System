import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DashboardBoard } from './dashboard-board';
import { attendanceSeries, branchValues, dashboardPeriods, distribution, seriesValues } from './dashboard-data';
import { BookingHeatmap, DistributionDonut } from './dashboard-visuals';
import type { Filters, Panel } from './contracts';

const filters: Filters = { branchId: '', from: '2026-11-01', to: '2026-11-03', category: 'all', grouping: 'day', status: '', reservationPage: 1 };
const row = { period: filters.from, branchId: 'a', branch: 'Same name', status: 'PRESENT', count: 4, amount: 0, attention: 0 };
const attendance: Panel = { id: 'attendance', title: 'Attendance & DTR', description: 'Calculated rows', state: 'ready', snapshot: false, metrics: [{ label: 'Recorded employee-days', value: 11, definition: 'Calculated employee-days' }], rows: [row, { ...row, status: 'LATE', count: 2 }, { ...row, branchId: 'b', status: 'CALCULATED_ABSENCE', count: 1 }, { ...row, status: 'NEEDS_REVIEW', count: 3 }, { ...row, status: 'ON_LEAVE', count: 1 }] };

describe('dashboard reference composition and real aggregations', () => {
  it('fills date gaps without making up activity or changing source rows', () => {
    const series = seriesValues([{ key: 'a', label: 'Attendance', color: 'red', rows: [row, { ...row, count: 2 }] }], filters);
    expect(series[0].points.map(point => point.value)).toEqual([6, 0, 0]);
    expect(row.count).toBe(4);
    expect(dashboardPeriods({ from: '2026-12-31', to: '2027-01-02', grouping: 'month' })).toEqual(['2026-12-01', '2027-01-01']);
    expect(dashboardPeriods({ ...filters, from: 'invalid' })).toEqual([]);
  });

  it('does not confuse status counts with departments or leave types', () => {
    expect(distribution(attendance, true)).toEqual([]);
    expect(distribution({ ...attendance, breakdown: { title: 'Approved days', values: [{ label: 'Annual', value: 1.5 }] } }, true)[0].value).toBe(1.5);
    expect(distribution(attendance).reduce((sum, item) => sum + item.value, 0)).toBe(11);
  });

  it('keeps recorded attendance categories separate and preserves branch IDs with duplicate names', () => {
    const series = attendanceSeries(attendance);
    expect(series.map(item => item.key)).toEqual(['PRESENT', 'LATE', 'CALCULATED_ABSENCE']);
    expect(series.map(item => item.rows.reduce((sum, r) => sum + r.count, 0))).toEqual([4, 2, 1]);
    expect(branchValues(attendance).map(item => item.value)).toEqual([10, 1]);
  });

  it('always draws valid zero and single-value distribution rings', () => {
    const empty = renderToStaticMarkup(<DistributionDonut values={[]} unit="requests" />);
    expect(empty).toContain('<circle');
    expect(empty).toContain('0 requests');
    expect(empty).not.toContain('NaN');
    const single = renderToStaticMarkup(<DistributionDonut values={[{ key: 'a', label: 'Approved', color: 'green', value: 3 }]} unit="days" />);
    expect(single).toContain('stroke-dasharray="100 100"');
    expect(single).toContain('100%');
  });

  it('bins every actual booking start, including overnight hours', () => {
    const html = renderToStaticMarkup(<BookingHeatmap values={[{ day: 1, hour: 0, count: 2 }, { day: 1, hour: 1, count: 3 }, { day: 7, hour: 23, count: 4 }]} />);
    expect(html).toContain('Mon 00:00–02:00: 5 reservations');
    expect(html).toContain('Sun 22:00–24:00: 4 reservations');
    expect(html).toContain('9 confirmed or completed starts');
  });

  it('renders the HR reference hierarchy without inventing attendance rates', () => {
    const workforce: Panel = { ...attendance, id: 'workforce', title: 'Workforce', snapshot: true, rows: [{ ...row, period: 'Current', status: 'ACTIVE' }], breakdown: { title: 'Departments', values: [{ label: 'Operations', value: 4 }] } };
    const leave: Panel = { ...attendance, id: 'leave', title: 'Leave', rows: [{ ...row, status: 'APPROVED', count: 1 }], breakdown: { title: 'Approved leave days by type', values: [{ label: 'Annual', value: 1.5 }] } };
    const html = renderToStaticMarkup(<DashboardBoard panels={[attendance, workforce, leave]} mode="hr" filters={filters} retry={() => {}} />);
    expect(html).toContain('Attendance trends');
    expect(html).toContain('Area line chart');
    expect(html).toContain('Leave distribution');
    expect(html).toContain('Department headcount');
    expect(html).toContain('Attendance by branch');
    expect(html).toContain('Needs review');
    expect(html).toContain('approved days');
    expect(html).not.toContain('Attendance rate');
    expect(html).not.toContain('<table');
  });

  it('does not leave a module in the comparison or card grid when it is absent or unauthorized', () => {
    const html = renderToStaticMarkup(<DashboardBoard panels={[attendance]} mode="hr" filters={filters} retry={() => {}} />);
    expect(html).not.toContain('Leave distribution');
    expect(html).not.toContain('Department headcount');
    expect(html).not.toContain('Reservation');
  });
});
