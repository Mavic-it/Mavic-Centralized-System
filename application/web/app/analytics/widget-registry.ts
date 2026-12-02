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

type VisualWidget = { id: string; source: string; modes: AnalyticsMode[]; title: string; description: string; chart: 'status' | 'donut' | 'bars' | 'branch' | 'attendance' | 'heatmap' | 'trend'; wide?: boolean; unit?: string };

// Only panels returned by the authorized API can supply a dashboard slot.
export const dashboardComposition: readonly VisualWidget[] = [
  { id: 'tasks-status', source: 'tasks', modes: ['overview'], title: 'Task distribution', description: 'Current status of tasks created in the selected period', chart: 'status', unit: 'tasks' },
  { id: 'reservation-branches', source: 'reservations', modes: ['overview'], title: 'Branch reservations', description: 'Booking volume by authorized branch', chart: 'branch' },
  { id: 'booking-heatmap', source: 'reservations', modes: ['overview'], title: 'Reservation activity heatmap', description: 'When confirmed and completed bookings start', chart: 'heatmap', wide: true },
  { id: 'leave-types', source: 'leave', modes: ['hr', 'overview'], title: 'Leave distribution', description: 'Approved leave day units by leave type', chart: 'donut', unit: 'approved days' },
  { id: 'departments', source: 'workforce', modes: ['hr', 'overview'], title: 'Department headcount', description: 'Current employees by department', chart: 'bars', unit: 'employees' },
  { id: 'attendance-branches', source: 'attendance', modes: ['hr'], title: 'Attendance by branch', description: 'Recorded employee-days by reporting category; missing rows are not absences', chart: 'attendance', wide: true },
  { id: 'inquiry-status', source: 'inquiries', modes: ['overview'], title: 'Inquiry pipeline', description: 'Status distribution of the inquiry-date cohort', chart: 'status', unit: 'inquiries' },
  { id: 'spaces-status', source: 'spaces', modes: ['overview'], title: 'Space availability', description: 'Current availability, not capacity utilization', chart: 'status', unit: 'spaces' },
  { id: 'workforce-status', source: 'workforce', modes: ['hr'], title: 'Employment status', description: 'Current employee records', chart: 'status', unit: 'employees' },
  { id: 'leave-status', source: 'leave', modes: ['hr'], title: 'Leave requests', description: 'Requests overlapping the selected dates by current status', chart: 'status', unit: 'requests' },
  { id: 'attendance-trend', source: 'attendance', modes: ['overview'], title: 'Recorded attendance', description: 'Calculated DTR rows over time', chart: 'trend' },
  { id: 'ob-status', source: 'official-business', modes: ['hr', 'overview'], title: 'Official Business', description: 'Requests by work date and current status', chart: 'status', unit: 'requests' },
  { id: 'incidents-status', source: 'incidents', modes: ['hr', 'overview'], title: 'Incident overview', description: 'Authorized aggregate case statuses', chart: 'status', unit: 'incidents' },
  { id: 'hr-tasks-status', source: 'tasks', modes: ['hr'], title: 'Task distribution', description: 'Tasks created in the selected period', chart: 'status', unit: 'tasks' },
  { id: 'stock-status', source: 'inventory', modes: ['overview'], title: 'Stock availability', description: 'Current item and storage-location balances', chart: 'status', unit: 'locations' },
  { id: 'movement-trend', source: 'movements', modes: ['overview'], title: 'Inventory movements', description: 'Movement counts; unlike stock units are not combined', chart: 'trend' },
  { id: 'asset-status', source: 'assets', modes: ['overview'], title: 'Asset availability', description: 'Current registered asset statuses', chart: 'status', unit: 'assets' },
  { id: 'account-status', source: 'accounts', modes: ['overview'], title: 'Account status', description: 'Accounts within authorized branch scope', chart: 'status', unit: 'accounts' },
  { id: 'branch-status', source: 'branches', modes: ['overview'], title: 'Active branches', description: 'Current active branches in your scope', chart: 'status', unit: 'branches' },
];
