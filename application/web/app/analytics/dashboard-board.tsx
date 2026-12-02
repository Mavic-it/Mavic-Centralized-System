"use client";

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Activity, CalendarDays, ClipboardList, UsersRound, TableProperties } from 'lucide-react';
import { ModuleReportDrawer } from './overview';
import { number, type AnalyticsMode, type Filters, type Panel } from './contracts';
import { dashboardComposition, visibleWidgets } from './widget-registry';
import { attendanceSeries, branchValues, chartColors, distribution, seriesValues } from './dashboard-data';
import { AttendanceBranches, BookingHeatmap, ComparisonBars, DistributionDonut, SeriesChart } from './dashboard-visuals';
import visual from './dashboard-visuals.module.css';
import css from './analytics.module.css';

const hrCards = [
  { id: 'workforce', metric: 'Employees', label: 'Total employees' },
  { id: 'workforce', metric: 'Hired in period', label: 'New hires' },
  { id: 'attendance', metric: 'Approved overtime hours', label: 'Approved overtime hours' },
  { id: 'leave', metric: 'On approved leave today', label: 'On leave today' },
] as const;

function Sparkline({ panel, filters }: { panel: Panel; filters: Filters }) {
  if (panel.snapshot) return null;
  const byPeriod = new Map<string, number>();
  for (const row of panel.rows) byPeriod.set(row.period, (byPeriod.get(row.period) ?? 0) + row.count);
  const periods = [...byPeriod.keys()].sort();
  if (periods.length < 2) return null;
  const points = seriesValues([{ key: panel.id, label: panel.title, rows: panel.rows, color: 'var(--primary)' }], filters)[0].points.map(point => point.value);
  if (points.length < 2) return null;
  const maximum = Math.max(1, ...points);
  const path = points.map((value, index) => `${index ? 'L' : 'M'}${(index / (points.length - 1) * 100).toFixed(2)},${(30 - value / maximum * 26).toFixed(2)}`).join(' ');
  return <svg className={css.kpiSparkline} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d={path} fill="none" stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

function CardIcon({ id }: { id: string }) {
  if (id === 'workforce') return <UsersRound size={17} aria-hidden="true" />;
  if (id === 'reservations' || id === 'leave') return <CalendarDays size={17} aria-hidden="true" />;
  if (id === 'tasks' || id === 'official-business') return <ClipboardList size={17} aria-hidden="true" />;
  return <Activity size={17} aria-hidden="true" />;
}

function ChartCard({ title, description, panel, wide, children, onReport }: { title: string; description: string; panel?: Panel; wide?: boolean; children: ReactNode; onReport: (panel: Panel, status?: string) => void }) {
  return <section className={`${visual.card} ${wide ? visual.wide : ''}`} aria-label={panel ? `${panel.title} analytics · ${title}` : title}>
    <header className={visual.cardHeader}><div><h2>{title}</h2><p>{description}</p></div>{panel && <button type="button" className={visual.reportButton} title={`View ${panel.title.toLowerCase()} report data`} aria-label={`View ${panel.title.toLowerCase()} report data`} onClick={() => onReport(panel)}><TableProperties size={16} aria-hidden="true" /></button>}</header>
    {children}
    {panel && <footer className={visual.cardFooter}><span>{panel.snapshot ? 'Current snapshot' : 'Selected dates'}{panel.state === 'ready' ? '' : ' · Unavailable'}</span>{panel.href && <Link href={panel.href}>Open {panel.title.toLowerCase()}<ArrowUpRight size={14} aria-hidden="true" /></Link>}</footer>}
  </section>;
}

function OperationalChart({ panels, filters }: { panels: Panel[]; filters: Filters }) {
  const candidates = ['reservations', 'inquiries', 'tasks', 'movements', 'incidents'].flatMap(id => panels.filter(panel => panel.id === id && panel.state === 'ready' && !panel.snapshot));
  const [selection, setSelection] = useState<string[] | null>(null);
  const chosen = selection === null ? candidates.slice(0, 2) : candidates.filter(panel => selection.includes(panel.id));
  const series = chosen.map((panel, index) => ({ key: panel.id, label: panel.title, color: chartColors[index % chartColors.length], rows: panel.rows }));
  return <><fieldset className={visual.metricChoices}><legend>Compare activity</legend>{candidates.map(panel => <label key={panel.id}><input type="checkbox" checked={chosen.some(item => item.id === panel.id)} onChange={() => { const ids = chosen.map(item => item.id); if (ids.includes(panel.id)) { if (ids.length > 1) setSelection(ids.filter(id => id !== panel.id)); } else setSelection([...ids, panel.id]); }} />{panel.title}</label>)}</fieldset><SeriesChart series={series} filters={filters} /><p className={visual.notice}>Record counts grouped by {filters.grouping}. Each series uses its module’s event date; open the module report for definitions.</p></>;
}

export function DashboardBoard({ panels, mode, filters, retry }: { panels: Panel[]; mode: AnalyticsMode; filters: Filters; retry: () => void }) {
  const [report, setReport] = useState<{ panel: Panel; status: string } | null>(null);
  const widgets = visibleWidgets(panels, mode);
  const allowedPanels = widgets.map(widget => widget.panel);
  const onReport = (panel: Panel, status = '') => setReport({ panel, status });
  const ready = allowedPanels.filter(panel => panel.state === 'ready');
  const cards = mode === 'hr'
    ? hrCards.flatMap(item => { const panel = ready.find(panel => panel.id === item.id); const metric = panel?.metrics.find(metric => metric.label === item.metric); return panel && metric ? [{ panel, metric, label: item.label }] : []; })
    : [...ready].sort((a, b) => { const order = ['workforce', 'reservations', 'tasks', 'inquiries']; return (order.includes(a.id) ? order.indexOf(a.id) : 99) - (order.includes(b.id) ? order.indexOf(b.id) : 99); }).filter(panel => panel.metrics.length).slice(0, 4).map(panel => ({ panel, metric: panel.metrics[0], label: panel.id === 'workforce' ? 'Total employees' : panel.metrics[0].label }));
  const attention = ready.filter(panel => panel.id !== 'workforce' && panel.attentionLabel && panel.href).map(panel => ({ panel, value: panel.rows.reduce((sum, row) => sum + row.attention, 0) })).filter(item => item.value > 0);
  const attendance = ready.find(panel => panel.id === 'attendance');
  const operational = ready.some(panel => ['reservations', 'inquiries', 'tasks', 'movements', 'incidents'].includes(panel.id) && !panel.snapshot);
  const layouts = dashboardComposition.filter(config => config.modes.includes(mode)).flatMap(config => { const panel = ready.find(panel => panel.id === config.source); return panel ? [{ panel, config }] : []; });
  if (!widgets.length) return <p className={css.empty}>No dashboard visuals are available for your current permissions and filters.</p>;
  return <div className={visual.board}>
    {cards.length > 0 && <section className={css.dashboardKpis} aria-label="Key figures">{cards.map(({ panel, metric, label }) => <article key={`${panel.id}-${metric.label}`} className={css.dashboardKpi} title={metric.definition}>
      <div className={css.kpiTop}><span className={css.kpiLabel}>{label}</span><span className={css.kpiIcon}><CardIcon id={panel.id} /></span></div><strong>{number(metric.value)}</strong>
      <span className={css.kpiScope}>{metric.label === 'Hired in period' ? 'Selected dates' : metric.label.toLowerCase().includes('today') ? 'Today (Manila)' : panel.snapshot ? 'Current snapshot' : 'Selected dates'}</span>
      {metric === panel.metrics[0] && <Sparkline panel={panel} filters={filters} />}
      {panel.href && <Link className={css.kpiOpen} href={panel.href} aria-label={`Open ${panel.title}`}><ArrowUpRight size={15} aria-hidden="true" /></Link>}<span className={css.srOnly}>{metric.definition}</span>
    </article>)}</section>}
    <div className={visual.grid} aria-label={mode === 'hr' ? 'HR analytics' : 'Operational analytics'}>
      {mode === 'overview' && operational && <ChartCard title="Operational performance" description="Compare activity across your authorized modules" wide onReport={onReport}><OperationalChart key={`${filters.branchId}-${filters.branchIds}-${filters.category}`} panels={ready} filters={filters} /></ChartCard>}
      {mode === 'hr' && attendance && <ChartCard title="Attendance trends" description="Recorded present, late and calculated absence categories over time" panel={attendance} wide onReport={onReport}><SeriesChart series={attendanceSeries(attendance)} filters={filters} kind="area" /><p className={visual.notice}>Counts of calculated employee-days, not attendance rates. Records needing review, leave and rest-day categories remain visible in the branch breakdown and report.</p></ChartCard>}
      {layouts.map(({ panel, config }) => <ChartCard key={config.id} title={config.title} description={config.description} panel={panel} wide={config.wide} onReport={onReport}>
        {config.chart === 'status' && <DistributionDonut values={distribution(panel)} unit={config.unit ?? 'records'} onSelect={status => onReport(panel, status)} />}
        {config.chart === 'donut' && <DistributionDonut values={distribution(panel, true)} unit={config.unit ?? 'units'} />}
        {config.chart === 'bars' && <ComparisonBars values={distribution(panel, true)} unit={config.unit} />}
        {config.chart === 'branch' && <ComparisonBars values={branchValues(panel)} />}
        {config.chart === 'attendance' && <AttendanceBranches panel={panel} />}
        {config.chart === 'heatmap' && <BookingHeatmap values={panel.heatmap ?? []} />}
        {config.chart === 'trend' && <SeriesChart series={[{ key: panel.id, label: panel.title, rows: panel.rows, color: 'var(--primary)' }]} filters={filters} kind="area" />}
      </ChartCard>)}
      {allowedPanels.filter(panel => panel.state === 'unavailable').map(panel => <ChartCard key={panel.id} title={panel.title} description="This source is temporarily unavailable" panel={panel} onReport={onReport}><div className={css.error} role="alert"><p>{panel.message}</p><button type="button" onClick={retry}>Retry {panel.title.toLowerCase()}</button></div></ChartCard>)}
    </div>
    {attention.length > 0 && <section className={css.dashboardAttention} aria-label="Needs attention"><div className={css.overviewSectionHeading}><h2>Needs attention</h2><span>Authorized records requiring action</span></div><div className={css.dashboardAttentionList}>{attention.map(({ panel, value }) => <Link key={panel.id} href={panel.href!}><span>{panel.attentionLabel}<small>{panel.title}</small></span><strong>{number(value)}</strong><ArrowUpRight size={15} aria-hidden="true" /></Link>)}</div></section>}
    <p className={css.dashboardFootnote}>Charts use live authorized records. Snapshot counts and date-range activity have different time bases. Use each chart’s report action for definitions and exact values.</p>
    {report && <ModuleReportDrawer panel={report.panel} selectedStatus={report.status} onClose={() => setReport(null)} />}
  </div>;
}
