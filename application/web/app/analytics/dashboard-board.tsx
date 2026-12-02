"use client";

import Link from 'next/link';
import { ArrowUpRight, Activity, CalendarDays, ClipboardList, UsersRound } from 'lucide-react';
import { OverviewModule } from './overview';
import { humanize, number, type AnalyticsMode, type Filters, type Panel } from './contracts';
import { visibleWidgets } from './widget-registry';
import css from './analytics.module.css';

const hrCards = [
  { id: 'workforce', metric: 'Active employees', label: 'Active employees' },
  { id: 'workforce', metric: 'Hired in period', label: 'New hires' },
  { id: 'attendance', metric: 'Approved overtime hours', label: 'Approved overtime hours' },
  { id: 'leave', metric: 'On approved leave today', label: 'On leave today' },
] as const;

function Sparkline({ panel }: { panel: Panel }) {
  if (panel.snapshot) return null;
  const byPeriod = new Map<string, number>();
  for (const row of panel.rows) byPeriod.set(row.period, (byPeriod.get(row.period) ?? 0) + row.count);
  const periods = [...byPeriod.keys()].sort();
  if (periods.length < 2) return null;
  const points = periods.map(period => byPeriod.get(period) ?? 0);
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

export function DashboardBoard({ panels, mode, filters, retry }: { panels: Panel[]; mode: AnalyticsMode; filters: Filters; retry: () => void }) {
  const widgets = visibleWidgets(panels, mode);
  const groups = [...new Set(widgets.map(widget => widget.config.group))];
  const cards = mode === 'hr'
    ? hrCards.flatMap(item => {
      const panel = panels.find(panel => panel.id === item.id && panel.state === 'ready');
      const metric = panel?.metrics.find(metric => metric.label === item.metric);
      return panel && metric ? [{ panel, metric, label: item.label }] : [];
    })
    : widgets.filter(({ panel }) => panel.state === 'ready' && panel.metrics.length).slice(0, 6).map(({ panel }) => ({ panel, metric: panel.metrics[0], label: panel.metrics[0].label }));
  const attention = widgets.filter(({ panel }) => panel.id !== 'workforce' && panel.state === 'ready' && panel.attentionLabel && panel.href)
    .map(({ panel }) => ({ panel, value: panel.rows.reduce((sum, row) => sum + row.attention, 0) })).filter(item => item.value > 0);

  if (!widgets.length) return <p className={css.empty}>No dashboard visuals are available for your current permissions and filters.</p>;
  return <>
    {cards.length > 0 && <section className={css.dashboardKpis} aria-label="Key figures">{cards.map(({ panel, metric, label }) => <article key={`${panel.id}-${metric.label}`} className={css.dashboardKpi} title={metric.definition}>
      <div className={css.kpiTop}><span className={css.kpiIcon}><CardIcon id={panel.id} /></span>{panel.href && <Link href={panel.href} aria-label={`Open ${panel.title}`}><ArrowUpRight size={16} aria-hidden="true" /></Link>}</div>
      <span className={css.kpiLabel}>{label}</span><strong>{number(metric.value)}</strong>
      <span className={css.kpiScope}>{metric.label === 'Hired in period' ? 'Selected dates' : metric.label.toLowerCase().includes('today') ? 'Today (Manila)' : panel.snapshot ? 'Current snapshot' : 'Selected dates'}</span>
      {metric === panel.metrics[0] && <Sparkline panel={panel} />}
      <span className={css.srOnly}>{metric.definition}</span>
    </article>)}</section>}
    {attention.length > 0 && <section className={css.dashboardAttention} aria-label="Needs attention"><div className={css.overviewSectionHeading}><h2>Needs attention</h2><span>Live counts from authorized modules</span></div><div className={css.dashboardAttentionList}>{attention.map(({ panel, value }) => <Link key={panel.id} href={panel.href!}><span>{panel.attentionLabel}<small>{panel.title}</small></span><strong>{number(value)}</strong><ArrowUpRight size={15} aria-hidden="true" /></Link>)}</div></section>}
    <section aria-label={mode === 'hr' ? 'HR analytics' : 'Operational analytics'}><div className={css.overviewSectionHeading}><h2>{mode === 'hr' ? 'Workforce and HR analytics' : 'Operational analytics'}</h2><span>{widgets.length} {widgets.length === 1 ? 'module' : 'modules'} available</span></div>
      {groups.map(group => <div className={css.dashboardGroup} key={group}><h3>{group}</h3><div className={css.dashboardGrid}>{widgets.filter(widget => widget.config.group === group).map(({ panel, config }) => <section key={panel.id} className={`${css.dashboardWidget} ${config.wide ? css.dashboardWidgetWide : ''}`} aria-label={`${panel.title} analytics`}>
        <OverviewModule panel={panel} filters={filters} retry={retry} highlighted={false} singleChart preferredChart={config.preferred} headingLevel={4} />
      </section>)}</div></div>)}
    </section>
    <p className={css.dashboardFootnote}>Current snapshots and date-range activity have different time bases. Open each report for its exact metric definitions. Status labels such as {humanize('NEEDS_REVIEW')} describe stored records only.</p>
  </>;
}
