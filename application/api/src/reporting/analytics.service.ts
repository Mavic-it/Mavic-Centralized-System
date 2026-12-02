import { BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { AuthUserContext } from '../foundation/auth/auth.context.js';
import { WorkService } from '../work/work.service.js';
import { analyticsPermission, categoryInfo, permittedCategories, type ModuleOverride } from './analytics-access.js';
import { AnalyticsQuery, manilaDate, reportingRange, type AnalyticsCategory } from './analytics.dto.js';
import { sourceRows, sources } from './analytics-sources.js';
import type { AnalyticsPanel, AggregateRow } from './analytics.types.js';
import { EffectiveModuleService } from '../foundation/permissions/effective-module.service.js';

const categoryModule: Record<AnalyticsCategory, string | null> = {
  inquiries: 'crm.inquiries', workforce: 'hr.employees', reservations: 'operations.reservations',
  spaces: 'operations.reservations', attendance: 'hr.attendance', leave: 'hr.leave',
  'official-business': 'hr.attendance', inventory: 'inventory', movements: 'inventory',
  assets: 'inventory', tasks: 'work.tasks', incidents: 'work.incidents', accounts: null, branches: null,
};

export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  constructor(private readonly db: DataSource, private readonly effectiveModules?: EffectiveModuleService) {}

  private async access(user: AuthUserContext, q: AnalyticsQuery) {
    const selectedIds = q.branchIds?.split(',');
    if ((q.branchId && selectedIds) || (selectedIds && (
      selectedIds.length > 100 || new Set(selectedIds).size !== selectedIds.length ||
      selectedIds.some(id => !/^[A-Za-z0-9_-]+$/.test(id))
    )))
      throw new BadRequestException('Select at most 100 distinct branches using one branch filter.');
    const overrides = await this.db.query<ModuleOverride[]>(
      'SELECT permission_key,effect FROM user_module_permissions WHERE user_id=$1', [user.userId]);
    const key = q.mode === 'hr' ? 'hr.dashboard' : 'workspace.overview';
    if (!analyticsPermission(user, overrides, key)) throw new ForbiddenException('Dashboard access denied.');
    // Auth middleware refreshes finite grants on every request. No role-name global fallback.
    const scope = user.branchIds ?? (user.allBranches && user.scope === 'ALL' ? null : user.branchId ? [user.branchId] : []);
    let branches = await this.db.query<{ id: string; name: string }[]>(
      'SELECT id,name FROM branches WHERE is_active AND ($1::text[] IS NULL OR id=ANY($1)) ORDER BY name,id', [scope]);
    if (this.effectiveModules) {
      const dashboardScope = await this.effectiveModules.effectiveScope(user, key, false);
      branches = branches.filter(branch => dashboardScope.includes(branch.id));
    }
    if (q.branchId && !branches.some(b => b.id === q.branchId)) throw new ForbiddenException('Branch access denied or branch is inactive.');
    if (selectedIds?.some(id => !branches.some(branch => branch.id === id))) throw new ForbiddenException('Branch access denied or branch is inactive.');
    const allowed = permittedCategories(user, overrides, q.mode);
    const categoryBranches = new Map<AnalyticsCategory, string[]>();
    for (const category of allowed) {
      const module = categoryModule[category];
      const effective = module && this.effectiveModules ? await this.effectiveModules.effectiveScope(user, module, false) : branches.map(branch => branch.id);
      categoryBranches.set(category, branches.filter(branch => effective.includes(branch.id) && (!q.branchId || branch.id === q.branchId) && (!selectedIds || selectedIds.includes(branch.id))).map(branch => branch.id));
    }
    const available = allowed.filter(category => (categoryBranches.get(category)?.length ?? 0) > 0);
    if (q.category !== 'all' && !available.includes(q.category)) throw new ForbiddenException('Report category access denied.');
    return { overrides, branches, allowed: available, categoryBranches, selectedIds };
  }
  async context(user: AuthUserContext, q: AnalyticsQuery) {
    const access = await this.access(user, q);
    let companies: { id: string; name: string; branchIds: string[] }[] = [];
    if (access.branches.length > 1) {
      try {
        const rows = await this.db.query<{ id: string; name: string; branchId: string }[]>(`SELECT c.id,c.name,b.id AS "branchId" FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.id=ANY($1::text[]) AND c.status='ACTIVE' ORDER BY c.name,b.name`, [access.branches.map(branch => branch.id)]);
        for (const row of rows) {
          let company = companies.find(company => company.id === row.id);
          if (!company) { company = { id: row.id, name: row.name, branchIds: [] }; companies.push(company); }
          company.branchIds.push(row.branchId);
        }
      } catch {
        this.logger.warn('Dashboard company choices are unavailable.');
      }
    }
    return { branches: access.branches, companies, categories: access.allowed.map(id => ({ id, title: categoryInfo[id].title })), timeZone: 'Asia/Manila', today: manilaDate(),
      notes: ['Inquiry reporting uses handling-branch ownership and excludes archived records and unverified legacy conversions.', 'Payroll, recruitment, training and performance metrics are outside the currently implemented HRIS scope.'] };
  }
  async data(user: AuthUserContext, query: AnalyticsQuery) {
    const q: AnalyticsQuery & { from: string; to: string } = Object.assign(new AnalyticsQuery(), query, reportingRange(query));
    const access = await this.access(user, q);
    const branchIds = q.branchId ? [q.branchId] : access.selectedIds ?? access.branches.map(b => b.id);
    const ids = q.category === 'all' ? access.allowed : [q.category];
    if (q.mode === 'overview') {
      const order: AnalyticsCategory[] = ['reservations', 'inquiries', 'spaces', 'workforce', 'inventory', 'tasks', 'attendance', 'leave', 'official-business', 'movements', 'assets', 'incidents', 'accounts', 'branches'];
      ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    }
    const panels: AnalyticsPanel[] = [];
    // Sequential module queries bound pressure on the shared database pool.
    for (const id of ids) {
      const panelBranchIds = access.categoryBranches.get(id) ?? [];
      const scopedUser = { ...user, branchIds: panelBranchIds };
      const info = categoryInfo[id];
      const source = sources[id];
      const panel: AnalyticsPanel = { id, title: info.title, href: info.href, snapshot: !!source?.snapshot,
        description: source?.description ?? (id === 'tasks' ? 'Tasks created in the period, under current private-workspace visibility. Overdue uses today and excludes completed/cancelled tasks.' : 'Visible incidents by incident date and current status, with the same participant, reviewer and reporting-line access as the private workspace.'),
        state: 'ready', metrics: [], rows: [], amountLabel: source?.amountLabel,
        attentionLabel: source?.attentionLabel ?? (id === 'tasks' ? 'Overdue tasks' : id === 'incidents' ? 'Unresolved incidents' : undefined) };
      try {
        panel.rows = id === 'tasks' || id === 'incidents'
          ? await new WorkService(this.db).analytics(scopedUser, id, panelBranchIds, q.from, q.to, q.grouping, q.status)
          : await sourceRows(this.db, id, panelBranchIds, q, user.role);
        panel.metrics = this.metrics(panel, source?.countLabel ?? info.title);
        if (id === 'workforce') {
          const canOpen = analyticsPermission(user, access.overrides, 'hr.employee-profile');
          const people = await this.db.query<NonNullable<AnalyticsPanel['people']>>(`SELECT e.id,e.name,COALESCE(p.name,e.position) AS position,COALESCE(d.name,e.department) AS department,b.name AS branch FROM employees e JOIN branches b ON b.id=e.branch_id LEFT JOIN departments d ON d.id=e.department_id LEFT JOIN employee_positions p ON p.id=e.position_id WHERE e.branch_id=ANY($1::text[]) AND ($2::text IS NULL OR e.status=$2) ORDER BY CASE WHEN e.status='ACTIVE' THEN 0 ELSE 1 END,e.name,e.id LIMIT 6`, [panelBranchIds, q.status || null]);
          panel.people = people.map(person => ({ ...person, ...(canOpen ? { href: `/employees/${encodeURIComponent(person.id)}` } : {}) }));
          const departments = await this.db.query<{ label: string; value: number }[]>(`SELECT COALESCE(d.name,NULLIF(e.department,''),'Unassigned') AS label,count(*)::int AS value FROM employees e LEFT JOIN departments d ON d.id=e.department_id WHERE e.branch_id=ANY($1::text[]) AND ($2::text IS NULL OR e.status=$2) GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 201`, [panelBranchIds, q.status || null]);
          if (departments.length > 200) throw new BadRequestException('Narrow the branch filter to at most 200 departments.');
          panel.breakdown = { title: 'Employees by department', values: departments };
        }
        if (id === 'reservations') {
          const today = manilaDate();
          panel.heatmap = await this.db.query<NonNullable<AnalyticsPanel['heatmap']>>(`SELECT EXTRACT(ISODOW FROM r.start_date_time AT TIME ZONE 'Asia/Manila')::int AS day,EXTRACT(HOUR FROM r.start_date_time AT TIME ZONE 'Asia/Manila')::int AS hour,count(*)::int AS count FROM reservations r WHERE r.branch_id=ANY($1::text[]) AND r.start_date_time>=($2::date::timestamp AT TIME ZONE 'Asia/Manila') AND r.start_date_time<(($3::date+1)::timestamp AT TIME ZONE 'Asia/Manila') AND r.status IN ('CONFIRMED','CHECKED_IN','CHECKED_OUT') AND ($4::text IS NULL OR r.status=$4) GROUP BY 1,2 ORDER BY 1,2`, [panelBranchIds, q.from, q.to, q.status || null]);
          const where = `r.branch_id=ANY($1::text[]) AND r.start_date_time>=($2::date::timestamp AT TIME ZONE 'Asia/Manila') AND r.start_date_time<(($2::date+1)::timestamp AT TIME ZONE 'Asia/Manila') AND ($3::text IS NULL OR r.status=$3)`;
          const [total] = await this.db.query<{ count: number }[]>(`SELECT count(*)::int AS count FROM reservations r WHERE ${where}`, [panelBranchIds, today, q.status || null]);
          panel.reservationTotal = total.count;
          panel.metrics.push({ label: 'Reservations today', value: total.count, definition: 'Reservations starting on the current Manila calendar day in authorized branches; independent of the selected reporting period.' });
          panel.reservationPage = Math.min(q.reservationPage, Math.max(1, Math.ceil(total.count / 10)));
          panel.reservations = await this.db.query<NonNullable<AnalyticsPanel['reservations']>>(`SELECT r.id,r.start_date_time AS "startAt",r.customer_name AS customer,room.name AS room,b.name AS branch,r.status FROM reservations r JOIN rooms room ON room.id=r.room_id JOIN branches b ON b.id=r.branch_id WHERE ${where} ORDER BY r.start_date_time,r.id LIMIT 10 OFFSET $4`, [panelBranchIds, today, q.status || null, (panel.reservationPage - 1) * 10]);
        }
        if (id === 'leave') {
          const [today] = await this.db.query<{ count: number }[]>(`SELECT count(DISTINCT r.employee_id)::int AS count FROM leave_requests r JOIN leave_request_days d ON d.request_id=r.id WHERE r.branch_id=ANY($1::text[]) AND r.status='APPROVED' AND d.work_date=(now() AT TIME ZONE 'Asia/Manila')::date`, [panelBranchIds]);
          panel.metrics.push({ label: 'On approved leave today', value: today.count, definition: 'Distinct employees with approved leave day units today in authorized branches, independent of period/status filters.' });
          const types = await this.db.query<{ label: string; value: number }[]>(`SELECT t.name AS label,sum(d.units)::float8 AS value FROM leave_requests r JOIN leave_types t ON t.id=r.type_id JOIN leave_request_days d ON d.request_id=r.id WHERE r.branch_id=ANY($1::text[]) AND r.status='APPROVED' AND d.work_date BETWEEN $2::date AND $3::date AND ($4::text IS NULL OR r.status=$4) GROUP BY t.id,t.name ORDER BY 2 DESC,t.name LIMIT 201`, [panelBranchIds, q.from, q.to, q.status || null]);
          if (types.length > 200) throw new BadRequestException('Narrow the branch filter to at most 200 leave types.');
          panel.breakdown = { title: 'Approved leave days by type', values: types };
        }
      } catch (error) {
        if (error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
        this.logger.error(`Analytics source failed: ${id}`);
        panel.state = 'unavailable'; panel.message = 'This data source could not be loaded. Refresh to retry.';
        panel.rows = []; panel.metrics = []; delete panel.people; delete panel.reservations; delete panel.reservationTotal; delete panel.reservationPage; delete panel.breakdown; delete panel.heatmap;
      }
      panels.push(panel);
    }
    return { generatedAt: new Date().toISOString(), timeZone: 'Asia/Manila', filters: q,
      branches: access.branches.filter(b => branchIds.includes(b.id)), panels };
  }
  private metrics(panel: AnalyticsPanel, countLabel: string) {
    const sum = (field: keyof Pick<AggregateRow, 'count' | 'amount' | 'attention'>) => panel.rows.reduce((total, row) => total + Number(row[field]), 0);
    const metrics = [{ label: countLabel, value: sum('count'), definition: panel.description }];
    if (panel.amountLabel) metrics.push({ label: panel.amountLabel, value: Math.round(sum('amount') * 100) / 100, definition: panel.description });
    if (panel.attentionLabel) metrics.push({ label: panel.attentionLabel, value: sum('attention'), definition: panel.description });
    if (panel.id === 'workforce') for (const status of ['ACTIVE', 'INACTIVE']) metrics.push({ label: `${status === 'ACTIVE' ? 'Active' : 'Inactive'} employees`, value: panel.rows.filter(r => r.status === status).reduce((n, r) => n + r.count, 0), definition: `Current employees with exact ${status} status. Other employment statuses appear separately in the distribution.` });
    return metrics;
  }
}
