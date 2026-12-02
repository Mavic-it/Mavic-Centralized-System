import { Skeleton } from '../components/ui/skeleton';
import css from './analytics.module.css';
import visual from './dashboard-visuals.module.css';
export function AnalyticsLoading({ contentOnly = false, mode = 'overview' }: { contentOnly?: boolean; mode?: 'overview' | 'hr' }) {
  return <div className={css.workspace} role="status" aria-label="Loading analytics" aria-busy="true">{!contentOnly && <><Skeleton className={css.headingSkeleton} /><div className={css.filters}>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className={css.filterSkeleton} />)}</div></>}<div className={css.dashboardKpis}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className={css.metricSkeleton} />)}</div><div className={visual.grid}>{Array.from({ length: 4 }, (_, i) => <div key={i} className={`${visual.card} ${i === 0 || i === 3 ? visual.wide : ''}`}><Skeleton className={css.filterSkeleton} /><Skeleton className={css.chartSkeleton} style={{ height: i === 3 && mode === 'overview' ? 230 : 320 }} /></div>)}</div><span className={css.srOnly}>Loading authorized report data</span></div>;
}
