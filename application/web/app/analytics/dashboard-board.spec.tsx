import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DashboardBoard } from './dashboard-board';
import { chartOptions, OverviewChart } from './overview-charts';
import { visibleWidgets } from './widget-registry';
import { datePreset, queryString, type Filters, type Panel } from './contracts';

const filters: Filters = { branchId: '', from: '2026-11-01', to: '2026-11-30', category: 'all', grouping: 'day', status: '', reservationPage: 1 };
const reservations: Panel = {
  id: 'reservations', title: 'Reservations', description: 'Reservations in selected dates', snapshot: false,
  state: 'ready', href: '/reservations/list', attentionLabel: 'Pending reservations',
  metrics: [{ label: 'Reservations', value: 5, definition: 'Real reservations in scope' }],
  rows: [
    { period: '2026-11-01', branchId: 'a', branch: 'A', status: 'PENDING', count: 2, amount: 0, attention: 2 },
    { period: '2026-11-02', branchId: 'a', branch: 'A', status: 'CONFIRMED', count: 3, amount: 0, attention: 0 },
  ],
};
const workforce: Panel = { id: 'workforce', title: 'Workforce', description: 'Current workforce', snapshot: true, state: 'ready', href: '/employees', metrics: [{ label: 'Employees', value: 8, definition: 'Current employees' }, { label: 'Active employees', value: 7, definition: 'Current active employees' }], rows: [{ period: 'Current', branchId: 'a', branch: 'A', status: 'ACTIVE', count: 7, amount: 0, attention: 0 }] };

describe('visual dashboard board', () => {
  it('shows all returned authorized modules as charts, without a snapshot sparkline', () => {
    const html = renderToStaticMarkup(<DashboardBoard panels={[workforce, reservations]} mode="overview" filters={filters} retry={() => {}} />);
    expect(html).toContain('Operational analytics');
    expect(html).toContain('Reservations analytics');
    expect(html).toContain('Workforce analytics');
    expect(html).toContain('Pending reservations');
    expect(html).toContain('Operational performance');
    expect(html).toContain('Grouped bar chart');
    expect(html).not.toContain('Change chart');
    expect(html.match(/kpiSparkline/g)).toHaveLength(1);
    expect(html).not.toContain('<table');
  });

  it('uses only HR widgets and preserves a source error in its own widget', () => {
    expect(visibleWidgets([reservations, workforce], 'hr').map(widget => widget.panel.id)).toEqual(['workforce']);
    const html = renderToStaticMarkup(<DashboardBoard panels={[reservations, { ...workforce, state: 'unavailable', metrics: [], message: 'Source failed' }]} mode="hr" filters={filters} retry={() => {}} />);
    expect(html).toContain('Source failed');
    expect(html).toContain('Retry workforce');
    expect(html).not.toContain('Reservations analytics');
  });

  it('labels dated hires correctly and does not treat hiring as an alert', () => {
    const hired: Panel = { ...workforce, attentionLabel: 'Hired in period', metrics: [...workforce.metrics, { label: 'Hired in period', value: 2, definition: 'Employment start dates in period' }], rows: [{ ...workforce.rows[0], attention: 2 }] };
    const html = renderToStaticMarkup(<DashboardBoard panels={[hired]} mode="hr" filters={filters} retry={() => {}} />);
    expect(html).toContain('New hires');
    expect(html).toContain('Selected dates');
    expect(html).not.toContain('Needs attention');
  });

  it('uses Manila calendar date presets at year and week boundaries', () => {
    expect(datePreset('thisWeek', '2026-11-01')).toEqual({ from: '2026-10-26', to: '2026-11-01' });
    expect(datePreset('quarter', '2026-12-02')).toEqual({ from: '2026-10-01', to: '2026-12-02' });
    expect(datePreset('year', '2026-12-02')).toEqual({ from: '2026-01-01', to: '2026-12-02' });
  });

  it('serializes an authorized branch subset without a single-branch filter', () => {
    const params = new URLSearchParams(queryString('overview', { ...filters, branchIds: 'a,b' }));
    expect(params.get('branchIds')).toBe('a,b');
    expect(params.has('branchId')).toBe(false);
  });

  it('renders real confirmed reservation start-hour counts in a heatmap', () => {
    const panel: Panel = { ...reservations, heatmap: [{ day: 1, hour: 9, count: 2 }, { day: 2, hour: 14, count: 3 }] };
    expect(chartOptions(panel)).toContain('heatmap');
    const html = renderToStaticMarkup(<OverviewChart panel={panel} view="heatmap" selectedStatus="" onStatus={() => {}} />);
    expect(html).toContain('Peak booking hours');
    expect(html).toContain('Tuesday at 14:00');
    expect(html).toContain('Monday 09:00');
    expect(html).toContain('5 confirmed or completed reservations');
  });
});
