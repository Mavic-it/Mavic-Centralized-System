import { Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { AuthUserContext } from '../auth/auth.context.js';
import { selectedBranchScope } from '../auth/branch-scope.js';

export type ModuleState = 'ENABLED' | 'READ_ONLY' | 'WIND_DOWN' | 'DISABLED';
export type ModuleRow = {
  moduleKey?: string;
  requiredKeys?: string[];
  branchId: string;
  companyId: string | null;
  branchStatus: string;
  companyStatus: string | null;
  available: boolean | null;
  configurable: boolean | null;
  legacyDefaults: boolean | null;
  companyState: ModuleState | null;
  branchState: ModuleState | 'INHERIT' | null;
};

const severity: Record<ModuleState, number> = {
  ENABLED: 0,
  WIND_DOWN: 1,
  READ_ONLY: 2,
  DISABLED: 3,
};

/** A branch override may tighten, but never expand, company availability. */
export function resolveModuleState(row: ModuleRow): ModuleState {
  if (!row.companyId || row.branchStatus !== 'ACTIVE' || row.companyStatus !== 'ACTIVE' || row.available !== true) return 'DISABLED';
  const company = row.companyState ?? (row.legacyDefaults ? 'ENABLED' : 'DISABLED');
  const branch = row.branchState === 'INHERIT' || !row.branchState ? 'ENABLED' : row.branchState;
  return severity[company] >= severity[branch] ? company : branch;
}

/** Hard dependency states can only narrow a module's own state. Cycles fail closed. */
export function resolveModuleGraphState(rows: Map<string, ModuleRow>, key: string, visiting = new Set<string>()): ModuleState {
  const row = rows.get(key);
  if (!row || visiting.has(key)) return 'DISABLED';
  const own = resolveModuleState(row);
  if (own === 'DISABLED') return own;
  const next = new Set(visiting);
  next.add(key);
  return (row.requiredKeys ?? []).reduce<ModuleState>((current, required) => {
    const dependency = resolveModuleGraphState(rows, required, next);
    return severity[current] >= severity[dependency] ? current : dependency;
  }, own);
}

@Injectable()
export class EffectiveModuleService {
  constructor(private readonly dataSource: DataSource) {}

  async branchStates(moduleKey: string, branchIds: string[]): Promise<Map<string, ModuleState>> {
    if (!branchIds.length) return new Map();
    const rows = await this.dataSource.query<ModuleRow[]>(`
      WITH RECURSIVE requested(key) AS (
        SELECT $1::varchar(100)
        UNION
        SELECT d.required_key FROM system_module_dependencies d JOIN requested r ON r.key=d.module_key
      )
      SELECT requested.key AS "moduleKey", b.id AS "branchId", b.company_id AS "companyId", b.status AS "branchStatus",
        c.status AS "companyStatus", c.legacy_module_defaults AS "legacyDefaults",
        sm.available, sm.configurable, cm.state AS "companyState", bm.state AS "branchState",
        dependencies.keys AS "requiredKeys"
      FROM branches b CROSS JOIN requested
      LEFT JOIN companies c ON c.id=b.company_id
      LEFT JOIN system_modules sm ON sm.key=requested.key
      LEFT JOIN company_modules cm ON cm.company_id=b.company_id AND cm.module_key=sm.key
      LEFT JOIN branch_modules bm ON bm.branch_id=b.id AND bm.module_key=sm.key
      LEFT JOIN LATERAL (SELECT COALESCE(array_agg(d.required_key),ARRAY[]::varchar[]) AS keys
        FROM system_module_dependencies d WHERE d.module_key=requested.key) dependencies ON true
      WHERE b.id=ANY($2::text[])`, [moduleKey, branchIds]);
    const byBranch = new Map<string, Map<string, ModuleRow>>();
    for (const row of rows) {
      if (!byBranch.has(row.branchId)) byBranch.set(row.branchId, new Map());
      byBranch.get(row.branchId)!.set(row.moduleKey ?? moduleKey, row);
    }
    return new Map([...byBranch].map(([branchId, modules]) => [branchId, resolveModuleGraphState(modules, moduleKey)]));
  }

  async effectiveScope(user: AuthUserContext, moduleKey: string, mutation: boolean, completingExisting = false): Promise<string[]> {
    const selected = selectedBranchScope(user);
    const branches = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT id FROM branches WHERE status='ACTIVE' AND ($1::text[] IS NULL OR id=ANY($1::text[]))`,
      [selected ?? null],
    );
    const states = await this.branchStates(moduleKey, branches.map(branch => branch.id));
    return branches.filter(branch => {
      const state = states.get(branch.id);
      return state === 'ENABLED' || (!mutation && (state === 'READ_ONLY' || state === 'WIND_DOWN')) || (completingExisting && state === 'WIND_DOWN');
    }).map(branch => branch.id);
  }
}

/** Permission subkeys resolve to their owning business module. */
export function moduleOwner(permissionKey: string): string | null {
  if (permissionKey.startsWith('crm.inquiries')) return 'crm.inquiries';
  if (permissionKey.startsWith('operations.reservations')) return 'operations.reservations';
  if (permissionKey.startsWith('inventory')) return 'inventory';
  if (permissionKey.startsWith('hr.employee-profile')) return 'hr.employees';
  if (permissionKey.startsWith('hr.leave')) return 'hr.leave';
  if (permissionKey.startsWith('system.')) return null;
  if (permissionKey.startsWith('people.')) return null;
  return permissionKey;
}

/** Only operations on an existing workflow may continue during Wind down. */
export function completesExistingWorkflow(path: string, method: string): boolean {
  // Business records use UUID identifiers. Requiring that shape prevents
  // configuration routes such as /reservations/payment-policy from being
  // mistaken for an existing reservation during wind down.
  const id = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  if (method === 'PATCH' || method === 'PUT') {
    return new RegExp(`^/(?:reservations|inquiries)/${id}$`, 'i').test(path);
  }
  if (method !== 'POST') return false;
  return new RegExp(`^/reservations/${id}/(?:payments|approve|reject|cancel|check-in|check-out|no-show)$`, 'i').test(path) ||
    new RegExp(`^/reservations/payment-verifications/${id}/(?:verify|reject|request-resubmission|confirm-refund)$`, 'i').test(path) ||
    new RegExp(`^/work/(?:tasks|incidents)/${id}/(?:actions|stop-series)$`, 'i').test(path) ||
    new RegExp(`^/leave/(?:me/)?requests/${id}/(?:approve|reject|cancel|cancellation-proposal|cancellation-response|cancellation-decision)$`, 'i').test(path) ||
    new RegExp(`^/inquiries/${id}/(?:action|activities|tasks/${id})$`, 'i').test(path);
}
