"use client";

import { useEffect, useId, useRef, useState } from 'react';
import { countAxis, periodLabel } from './charts';
import { number, type Filters, type Panel } from './contracts';
import { branchValues, distribution, seriesValues, type ChartSeries, type ChartValue } from './dashboard-data';
import styles from './dashboard-visuals.module.css';

function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function SeriesChart({ series, filters, kind = 'bar' }: { series: ChartSeries[]; filters: Filters; kind?: 'bar' | 'area' }) {
  const { ref, width } = useChartWidth();
  const [hidden, setHidden] = useState<string[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const id = useId();
  const all = seriesValues(series, filters);
  const active = all.filter(item => !hidden.includes(item.key));
  const points = all[0]?.points ?? [];
  const index = Math.min(selected ?? Math.max(0, points.findLastIndex(point => active.some(item => item.points.find(p => p.period === point.period)?.value))), points.length - 1);
  const axis = countAxis(Math.max(0, ...active.flatMap(item => item.points.map(point => point.value))));
  const left = 38, right = width - 12, top = 18, bottom = 228;
  const unit = (right - left) / Math.max(1, points.length);
  const x = (i: number) => left + unit * (i + .5);
  const y = (value: number) => bottom - value / axis.maximum * (bottom - top);
  const ticks = [...new Set(Array.from({ length: Math.min(width < 450 ? 3 : 7, points.length) }, (_, n) => Math.round(n * (points.length - 1) / Math.max(1, Math.min(width < 450 ? 3 : 7, points.length) - 1))))];
  const hasRecords = active.some(item => item.points.some(point => point.value > 0));
  return <div className={styles.series} ref={ref}>
    <svg viewBox={`0 0 ${width} 267`} width="100%" height="267" role="img" aria-label={`${kind === 'bar' ? 'Grouped bar' : 'Area line'} chart. ${active.map(item => `${item.label}: ${number(item.points.reduce((sum, point) => sum + point.value, 0))} recorded events`).join('. ')}`} onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(); setSelected(Math.max(0, Math.min(points.length - 1, Math.floor(((event.clientX - rect.left) * width / rect.width - left) / unit)))); }}>
      {axis.ticks.map(tick => <g key={tick}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeDasharray="4 5" /><text x={left - 9} y={y(tick) + 4} textAnchor="end" fill="var(--text-secondary)" fontSize="11">{number(tick)}</text></g>)}
      {kind === 'area' && active.map(item => {
        const path = item.points.map((point, i) => `${i ? 'L' : 'M'}${x(i)},${y(point.value)}`).join(' ');
        return <g key={item.key}><path d={`${path} L${x(points.length - 1)},${bottom} L${x(0)},${bottom} Z`} fill={item.color} opacity=".07" /><path d={path} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" /></g>;
      })}
      {kind === 'bar' && points.map((point, i) => <g key={point.period}>{active.map((item, s) => { const barWidth = Math.min(26, unit * .72 / Math.max(1, active.length)); return <rect key={item.key} x={x(i) - barWidth * active.length / 2 + s * barWidth} y={y(item.points[i].value)} width={Math.max(1, barWidth - 2)} height={bottom - y(item.points[i].value)} rx="3" fill={item.color}><title>{`${periodLabel(point.period, filters.grouping)} · ${item.label}: ${number(item.points[i].value)}`}</title></rect>; })}</g>)}
      {ticks.map(i => <text key={i} x={x(i)} y="253" textAnchor="middle" fill="var(--text-secondary)" fontSize="11">{periodLabel(points[i].period, filters.grouping, true)}</text>)}
      {points.length > 0 && <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke="var(--border-strong)" strokeDasharray="3 4" />}
    </svg>
    {!hasRecords && <p className={styles.chartEmpty}>{active.length ? 'No recorded activity in the selected period' : 'Select a series below to display its activity'}</p>}
    <div className={styles.legend} aria-label="Chart series">{all.map(item => <button type="button" key={item.key} aria-pressed={!hidden.includes(item.key)} onClick={() => setHidden(current => current.includes(item.key) ? current.filter(key => key !== item.key) : [...current, item.key])}><i style={{ background: item.color }} />{item.label}</button>)}</div>
    {points[index] && <div className={styles.inspector}><label htmlFor={id}>{periodLabel(points[index].period, filters.grouping)}<span>{active.map(item => `${item.label}: ${number(item.points[index]?.value ?? 0)}`).join(' · ') || 'Select a series above'}</span></label><input id={id} type="range" min="0" max={Math.max(0, points.length - 1)} value={index} onChange={event => setSelected(Number(event.target.value))} aria-label="Inspect chart period" aria-valuetext={`${periodLabel(points[index].period, filters.grouping)}: ${active.map(item => `${item.label} ${item.points[index].value}`).join(', ')}`} /></div>}
  </div>;
}

export function DistributionDonut({ values, unit, onSelect }: { values: ChartValue[]; unit: string; onSelect?: (value: string) => void }) {
  const total = values.reduce((sum, item) => sum + item.value, 0);
  const positive = values.filter(item => item.value > 0);
  return <div className={styles.distribution}>
    <svg viewBox="0 0 240 240" className={styles.donut} role="img" aria-label={`${number(total)} ${unit}. ${values.map(item => `${item.label}: ${number(item.value)}`).join('; ')}`}>
      <circle cx="120" cy="120" r="90" fill="none" stroke="var(--surface-muted)" strokeWidth="30" />
      {positive.map((item, index) => { const start = positive.slice(0, index).reduce((sum, value) => sum + value.value, 0) / total * 100; return <circle key={item.key} cx="120" cy="120" r="90" fill="none" stroke={item.color} strokeWidth="30" pathLength="100" strokeDasharray={`${Math.max(.1, item.value / total * 100 - (positive.length > 1 ? 1.3 : 0))} 100`} strokeDashoffset={-start} transform="rotate(-90 120 120)"><title>{`${item.label}: ${number(item.value)} ${unit}`}</title></circle>; })}
      <text x="120" y="118" textAnchor="middle" fill="var(--text-primary)" fontSize="38" fontWeight="650">{number(total)}</text><text x="120" y="143" textAnchor="middle" fill="var(--text-secondary)" fontSize="13">{unit}</text>
    </svg>
    {values.length ? <ul className={styles.distributionLegend}>{values.map(item => { const content = <><i style={{ background: item.color }} /><span>{item.label}</span><strong>{number(item.value)}</strong><small>{total ? `${Math.round(item.value / total * 100)}%` : '0%'}</small></>; return <li key={item.key}>{onSelect ? <button type="button" onClick={() => onSelect(item.key)}>{content}</button> : <div className={styles.legendValue}>{content}</div>}</li>; })}</ul> : <p className={styles.zero}>No records match these filters.</p>}
  </div>;
}

export function ComparisonBars({ values, unit = 'records' }: { values: ChartValue[]; unit?: string }) {
  const maximum = Math.max(1, ...values.map(item => item.value));
  return values.length ? <ul className={styles.comparisons}>{values.map(item => <li key={item.key}><div><span>{item.label}</span><strong>{number(item.value)}</strong></div><div className={styles.track} role="img" aria-label={`${item.label}: ${number(item.value)} ${unit}`}><span style={{ width: `${item.value / maximum * 100}%`, background: item.color }} /></div></li>)}</ul> : <p className={styles.zero}>No records match these filters.</p>;
}

export function AttendanceBranches({ panel }: { panel: Panel }) {
  const statuses = distribution(panel);
  const branches = branchValues(panel);
  return <div className={styles.branchChart}>
    {branches.length ? branches.map(branch => <div className={styles.branchRow} key={branch.key}><span>{branch.label}</span><div className={styles.stackedTrack} role="img" aria-label={`${branch.label}: ${statuses.map(status => `${status.label}: ${panel.rows.filter(row => row.branchId === branch.key && row.status === status.key).reduce((sum, row) => sum + row.count, 0)}`).join('; ')}`}>{statuses.map(status => { const value = panel.rows.filter(row => row.branchId === branch.key && row.status === status.key).reduce((sum, row) => sum + row.count, 0); return <span key={status.key} style={{ width: `${branch.value ? value / branch.value * 100 : 0}%`, background: status.color }} title={`${status.label}: ${number(value)}`} />; })}</div><strong>{number(branch.value)}</strong></div>) : <p className={styles.zero}>No calculated attendance records in this period.</p>}
    <div className={styles.staticLegend}>{statuses.map(status => <span key={status.key}><i style={{ background: status.color }} />{status.label}</span>)}</div>
  </div>;
}

export function BookingHeatmap({ values }: { values: NonNullable<Panel['heatmap']> }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cells = new Map<string, number>();
  for (const value of values) { const key = `${value.day}:${Math.floor(value.hour / 2) * 2}`; cells.set(key, (cells.get(key) ?? 0) + value.count); }
  const maximum = Math.max(1, ...cells.values());
  const minimumHour = values.length ? Math.min(8, Math.floor(Math.min(...values.map(v => v.hour)) / 2) * 2) : 8;
  const maximumHour = values.length ? Math.max(18, Math.floor(Math.max(...values.map(v => v.hour)) / 2) * 2) : 18;
  const hours = Array.from({ length: (maximumHour - minimumHour) / 2 + 1 }, (_, index) => minimumHour + index * 2);
  return <div className={styles.heatmap}>
    <div className={styles.heatmapGrid}><span />{days.map(day => <strong key={day}>{day}</strong>)}{hours.map(hour => <div key={hour} className={styles.heatmapRow}><span>{hour % 12 || 12} {hour < 12 ? 'AM' : 'PM'}</span>{days.map((day, i) => { const count = cells.get(`${i + 1}:${hour}`) ?? 0; return <span key={day} className={styles.heatmapCell} tabIndex={0} role="img" aria-label={`${day} ${String(hour).padStart(2, '0')}:00–${String(hour + 2).padStart(2, '0')}:00: ${number(count)} reservations`} title={`${day}, ${hour}:00–${hour + 2}:00 · ${number(count)} reservations`} style={{ background: count ? `color-mix(in srgb, var(--primary) ${20 + count / maximum * 70}%, var(--surface))` : 'var(--surface-muted)' }}>{count > 0 ? number(count) : ''}</span>; })}</div>)}</div>
    <div className={styles.heatmapFooter}><span>{number(values.reduce((sum, value) => sum + value.count, 0))} confirmed or completed starts · Manila time · 2-hour bins</span><span>Low {[15, 35, 55, 75, 95].map(value => <i key={value} style={{ background: `color-mix(in srgb, var(--primary) ${value}%, var(--surface))` }} />)} High</span></div>
  </div>;
}

