"use client";

import Link from 'next/link';
import { OverviewModule } from './overview';
import { number, type Filters, type Panel } from './contracts';
import css from './analytics.module.css';

export function HrReport({ panels, filters, selectedId, onSelect, onFocus, onShowAll, retry }: {
  panels: Panel[];
  filters: Filters;
  selectedId: string;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onShowAll: () => void;
  retry: () => void;
}) {
  const selected = panels.find(panel => panel.id === selectedId) ?? panels.find(panel => panel.id === 'workforce') ?? panels[0];
  const attention = panels.filter(panel => panel.state === 'ready' && panel.attentionLabel && panel.href && panel.id !== 'workforce')
    .map(panel => ({ panel, count: panel.rows.reduce((sum, row) => sum + row.attention, 0) }))
    .filter(item => item.count > 0);

  if (!selected) return <p className={css.empty}>No HR reports are available with your current permissions.</p>;

  return <>
    {attention.length > 0 && <section className={css.overviewAttention} aria-label="Needs attention">
      <div className={css.overviewSectionHeading}><h2>Needs attention</h2><span>Counts for selected dates and branches</span></div>
      <div className={css.priorityGrid}>{attention.slice(0, 3).map(({ panel, count }) => <Link key={panel.id} href={panel.href!}><span>{panel.attentionLabel}<small>{panel.title}</small></span><strong>{number(count)}</strong></Link>)}</div>
      {attention.length > 3 && <details className={css.moreAttention}><summary>Show {attention.length - 3} more</summary><div className={css.priorityGrid}>{attention.slice(3).map(({ panel, count }) => <Link key={panel.id} href={panel.href!}><span>{panel.attentionLabel}<small>{panel.title}</small></span><strong>{number(count)}</strong></Link>)}</div></details>}
    </section>}
    <section className={css.explorer} aria-label="Explore HR reports">
      <div className={css.overviewSectionHeading}><h2>Explore HR reports</h2>{filters.category === 'all' ? <button type="button" onClick={() => onFocus(selected.id)}>Filter this report</button> : <button type="button" onClick={onShowAll}>Show all reports</button>}</div>
      <label className={css.modulePicker}>Report <select value={selected.id} onChange={event => onSelect(event.target.value)}>{panels.map(panel => <option key={panel.id} value={panel.id}>{panel.title}</option>)}</select></label>
      <OverviewModule key={`${selected.id}-${filters.branchId}-${filters.from}-${filters.to}-${filters.grouping}-${filters.status}`} panel={selected} filters={filters} retry={retry} highlighted={false} singleChart />
    </section>
  </>;
}
