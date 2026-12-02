import type { AnalyticsMode, Panel } from './contracts';
import type { OverviewChartType } from './overview-charts';

type Widget = { id: string; modes: AnalyticsMode[]; order: number; preferred: OverviewChartType; group: string; wide?: boolean };

export const dashboardWidgets: readonly Widget[] = [
  { id: 'reservations', modes: ['overview'], order: 1, preferred: 'heatmap', group: 'Operations', wide: true },
  { id: 'inquiries', modes: ['overview'], order: 2, preferred: 'trend', group: 'Operations' },
  { id: 'spaces', modes: ['overview'], order: 3, preferred: 'status', group: 'Operations' },
  { id: 'workforce', modes: ['overview', 'hr'], order: 4, preferred: 'breakdown', group: 'People' },
  { id: 'attendance', modes: ['overview', 'hr'], order: 5, preferred: 'trend', group: 'People', wide: true },
  { id: 'leave', modes: ['overview', 'hr'], order: 6, preferred: 'breakdown', group: 'People' },
  { id: 'official-business', modes: ['overview', 'hr'], order: 7, preferred: 'status', group: 'People' },
  { id: 'tasks', modes: ['overview', 'hr'], order: 8, preferred: 'status', group: 'Work' },
  { id: 'incidents', modes: ['overview', 'hr'], order: 9, preferred: 'status', group: 'Work' },
  { id: 'inventory', modes: ['overview'], order: 10, preferred: 'status', group: 'Inventory' },
  { id: 'movements', modes: ['overview'], order: 11, preferred: 'trend', group: 'Inventory' },
  { id: 'assets', modes: ['overview'], order: 12, preferred: 'status', group: 'Inventory' },
  { id: 'accounts', modes: ['overview'], order: 13, preferred: 'status', group: 'Administration' },
  { id: 'branches', modes: ['overview'], order: 14, preferred: 'branch', group: 'Administration' },
];

export function visibleWidgets(panels: Panel[], mode: AnalyticsMode): { panel: Panel; config: Widget }[] {
  const registry = new Map(dashboardWidgets.filter(widget => widget.modes.includes(mode)).map(widget => [widget.id, widget]));
  return panels.flatMap(panel => {
    const config = registry.get(panel.id);
    return config ? [{ panel, config }] : [];
  }).sort((a, b) => a.config.order - b.config.order);
}
