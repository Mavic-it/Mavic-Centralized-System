import { humanize, type Filters, type Panel } from './contracts';

export type ChartValue = { key: string; label: string; value: number; color: string };
export type ChartSeries = { key: string; label: string; color: string; rows: Panel['rows'] };
export const chartColors = ['var(--primary)', 'var(--chart-secondary)', 'var(--status-info)', 'var(--chart-purple)', 'var(--text-secondary)'];

export function statusColor(status: string, index = 0) {
  if (/^(COMPLETED|RESOLVED|APPROVED|PRESENT|ACTIVE|AVAILABLE|IN_STOCK|CHECKED_OUT)$/.test(status)) return 'var(--status-success)';
  if (/LATE|PENDING|PROGRESS|REVIEW|LOW_STOCK/.test(status)) return 'var(--status-warning)';
  if (/ABSENCE|REJECTED|CANCELLED|OUT_OF_STOCK|OVERDUE/.test(status)) return 'var(--status-danger)';
  return chartColors[index % chartColors.length];
}

export function distribution(panel: Panel, breakdown = false): ChartValue[] {
  if (breakdown) return (panel.breakdown?.values ?? []).map((item, index) => ({ ...item, key: item.label, color: chartColors[index % chartColors.length] }));
  const values = new Map<string, number>();
  for (const row of panel.rows) values.set(row.status, (values.get(row.status) ?? 0) + row.count);
  return [...values].map(([key, value], index) => ({ key, label: humanize(key), value, color: statusColor(key, index) }));
}

export function branchValues(panel: Panel): ChartValue[] {
  const values = new Map<string, ChartValue>();
  for (const row of panel.rows) {
    const previous = values.get(row.branchId);
    values.set(row.branchId, { key: row.branchId, label: row.branch, value: (previous?.value ?? 0) + row.count, color: 'var(--primary)' });
  }
  return [...values.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function dashboardPeriods(filters: Pick<Filters, 'from' | 'to' | 'grouping'>) {
  const start = new Date(`${filters.from}T00:00:00Z`);
  const end = new Date(`${filters.to}T00:00:00Z`);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end < start) return [];
  if (filters.grouping === 'week') start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  if (filters.grouping === 'month') start.setUTCDate(1);
  if (filters.grouping === 'year') { start.setUTCMonth(0); start.setUTCDate(1); }
  const periods: string[] = [];
  for (const date = start; date <= end && periods.length < 367;) {
    periods.push(date.toISOString().slice(0, 10));
    if (filters.grouping === 'year') date.setUTCFullYear(date.getUTCFullYear() + 1);
    else if (filters.grouping === 'month') date.setUTCMonth(date.getUTCMonth() + 1);
    else date.setUTCDate(date.getUTCDate() + (filters.grouping === 'week' ? 7 : 1));
  }
  return periods;
}

export function seriesValues(series: ChartSeries[], filters: Filters) {
  const periods = dashboardPeriods(filters);
  return series.map(item => {
    const values = new Map<string, number>();
    for (const row of item.rows) values.set(row.period, (values.get(row.period) ?? 0) + row.count);
    return { ...item, points: periods.map(period => ({ period, value: values.get(period) ?? 0 })) };
  });
}

export function attendanceSeries(panel: Panel): ChartSeries[] {
  // These are the reporting API's recorded categories, not a computed attendance rate.
  return ['PRESENT', 'LATE', 'CALCULATED_ABSENCE'].map((key, index) => ({ key, label: key === 'PRESENT' ? 'Present status' : key === 'LATE' ? 'Late status' : 'Calculated absence', color: statusColor(key, index), rows: panel.rows.filter(row => row.status === key) }));
}
