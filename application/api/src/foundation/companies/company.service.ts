import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { CreateCompanyDto, UpdateCompanyDto } from './company.dto.js';
import { resolveModuleGraphState, type ModuleRow } from '../permissions/effective-module.service.js';

export type Company = {
  id: string; code: string; name: string; businessType: string | null;
  description: string | null; email: string | null; phone: string | null;
  address: string | null; status: 'ACTIVE' | 'INACTIVE';
  branchCount: number; activeBranchCount: number; createdAt: string; updatedAt: string;
};

const companySelect = `SELECT c.id,c.code,c.name,c.business_type AS "businessType",c.description,
  c.email,c.phone,c.address,c.status,c.created_at AS "createdAt",c.updated_at AS "updatedAt",
  (SELECT COUNT(*)::int FROM branches b WHERE b.company_id=c.id) AS "branchCount",
  (SELECT COUNT(*)::int FROM branches b WHERE b.company_id=c.id AND b.status='ACTIVE') AS "activeBranchCount"
  FROM companies c`;

@Injectable()
export class CompanyService {
  constructor(private readonly db: DataSource) {}

  async accessibleFromBranches(branchIds: string[]): Promise<string[]> {
    if (!branchIds.length) return [];
    const rows = await this.db.query<Array<{ id: string }>>(
      `SELECT DISTINCT c.id FROM companies c JOIN branches b ON b.company_id=c.id
       WHERE b.id=ANY($1::text[]) AND c.status='ACTIVE'`, [branchIds]);
    return rows.map(row => row.id);
  }

  async list(search = '', status = 'ALL', page = 1, pageSize = 20, accessibleIds?: string[]) {
    const params: unknown[] = [`%${search.toLowerCase()}%`, status, accessibleIds ?? null, pageSize, (page - 1) * pageSize];
    const where = `WHERE (lower(c.name) LIKE $1 OR lower(c.code) LIKE $1 OR lower(COALESCE(c.business_type,'')) LIKE $1)
      AND ($2='ALL' OR c.status=$2) AND ($3::text[] IS NULL OR c.id=ANY($3::text[]))`;
    const [items, count] = await Promise.all([
      this.db.query<Company[]>(`${companySelect} ${where} ORDER BY c.name,c.id LIMIT $4 OFFSET $5`, params),
      this.db.query<Array<{ total: number }>>(`SELECT COUNT(*)::int AS total FROM companies c ${where}`, params.slice(0, 3)),
    ]);
    return { items, total: Number(count[0]?.total ?? 0), page, pageSize };
  }

  async get(id: string): Promise<Company> {
    const [company] = await this.db.query<Company[]>(`${companySelect} WHERE c.id=$1`, [id]);
    if (!company) throw new NotFoundException('Company not found');
    return company;
  }

  async create(input: CreateCompanyDto, actorId: string): Promise<Company> {
    const id = randomUUID();
    try {
      await this.db.transaction(async manager => {
        await manager.query(`INSERT INTO companies(id,code,name,business_type,description,email,phone,address,created_by)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [id, input.code, input.name, input.businessType ?? null, input.description ?? null,
            input.email?.toLowerCase() ?? null, input.phone ?? null, input.address ?? null, actorId]);
        await this.audit(manager, actorId, 'COMPANY_CREATED', id, { name: input.name, code: input.code });
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Company code already exists');
      throw error;
    }
    return this.get(id);
  }

  async update(id: string, input: UpdateCompanyDto, actorId: string): Promise<Company> {
    const fields: Record<string, unknown> = {
      name: input.name, business_type: input.businessType, description: input.description,
      email: input.email?.toLowerCase(), phone: input.phone, address: input.address, status: input.status,
    };
    const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
    if (!entries.length) return this.get(id);
    await this.db.transaction(async manager => {
      const [before] = await manager.query<Array<{ status: string }>>('SELECT status FROM companies WHERE id=$1 FOR UPDATE', [id]);
      if (!before) throw new NotFoundException('Company not found');
      if (input.status === 'INACTIVE' && before.status !== 'INACTIVE') {
        const [active] = await manager.query<Array<{ count: number }>>(`SELECT COUNT(*)::int AS count FROM branches WHERE company_id=$1 AND status='ACTIVE'`, [id]);
        if (Number(active?.count) > 0) throw new ConflictException('Deactivate company branches before deactivating the company.');
      }
      const values = entries.map(([, value]) => value);
      const assignments = entries.map(([column], index) => `${column}=$${index + 2}`);
      await manager.query(`UPDATE companies SET ${assignments.join(',')},updated_at=now() WHERE id=$1`, [id, ...values]);
      await this.audit(manager, actorId, 'COMPANY_UPDATED', id, { changes: input });
    });
    return this.get(id);
  }

  async assignUnmappedBranch(branchId: string, companyId: string, actorId: string) {
    return this.db.transaction(async manager => {
      const [company] = await manager.query<Array<{ id: string; status: string }>>('SELECT id,status FROM companies WHERE id=$1 FOR SHARE', [companyId]);
      if (!company || company.status !== 'ACTIVE') throw new BadRequestException('Select an active company.');
      const [branch] = await manager.query<Array<{ id: string; companyId: string | null }>>('SELECT id,company_id AS "companyId" FROM branches WHERE id=$1 FOR UPDATE', [branchId]);
      if (!branch) throw new NotFoundException('Branch not found');
      if (branch.companyId) throw new ConflictException('Branch ownership is already assigned. A transfer requires a reviewed migration.');
      await manager.query('UPDATE branches SET company_id=$2,updated_at=now() WHERE id=$1', [branchId, companyId]);
      await manager.query(`INSERT INTO user_company_access(user_id,company_id,created_by)
        SELECT DISTINCT u.id,$2,$3 FROM users u LEFT JOIN employee_branch_access access ON access.user_id=u.id
        WHERE u.role<>'SUPER_ADMIN' AND (u.branch_id=$1 OR access.mode='SELECTED' AND $1=ANY(access.branch_ids))
        ON CONFLICT DO NOTHING`, [branchId,companyId,actorId]);
      await this.audit(manager, actorId, 'BRANCH_COMPANY_ASSIGNED', branchId, { companyId });
      return { branchId, companyId };
    });
  }

  async setCompanyModule(companyId: string, moduleKey: string, state: string, expectedVersion: number, actorId: string) {
    await this.db.transaction(async manager => {
      await this.assertConfigurable(manager, moduleKey);
      const [company] = await manager.query<Array<{ id: string }>>('SELECT id FROM companies WHERE id=$1 FOR UPDATE', [companyId]);
      if (!company) throw new NotFoundException('Company not found');
      if (state === 'DISABLED') await this.assertNoOpenWork(manager, companyId, moduleKey);
      const [current] = await manager.query<Array<{ version: number }>>(
        'SELECT version FROM company_modules WHERE company_id=$1 AND module_key=$2 FOR UPDATE', [companyId,moduleKey]);
      if (Number(current?.version ?? 0) !== expectedVersion)
        throw new ConflictException('Module settings changed. Refresh the page and review the latest state.');
      if (current) await manager.query(`UPDATE company_modules SET state=$3,version=version+1,updated_by=$4,updated_at=now()
        WHERE company_id=$1 AND module_key=$2`, [companyId,moduleKey,state,actorId]);
      else await manager.query(`INSERT INTO company_modules(company_id,module_key,state,updated_by)
        VALUES($1,$2,$3,$4)`, [companyId,moduleKey,state,actorId]);
      await this.audit(manager, actorId, 'COMPANY_MODULE_UPDATED', companyId, { moduleKey, state });
    });
    return { companyId,moduleKey,state,version:expectedVersion + 1 };
  }

  async setBranchModule(branchId: string, moduleKey: string, state: string, expectedVersion: number, actorId: string) {
    await this.db.transaction(async manager => {
      await this.assertConfigurable(manager, moduleKey);
      const [branch] = await manager.query<Array<{ companyId: string | null }>>('SELECT company_id AS "companyId" FROM branches WHERE id=$1 FOR UPDATE', [branchId]);
      if (!branch) throw new NotFoundException('Branch not found');
      if (!branch.companyId) throw new ConflictException('Assign this branch to a company first.');
      if (state === 'DISABLED') await this.assertNoOpenWork(manager, branchId, moduleKey, true);
      const [current] = await manager.query<Array<{ version: number }>>(
        'SELECT version FROM branch_modules WHERE branch_id=$1 AND module_key=$2 FOR UPDATE', [branchId,moduleKey]);
      if (Number(current?.version ?? 0) !== expectedVersion)
        throw new ConflictException('Module settings changed. Refresh the page and review the latest state.');
      if (current) await manager.query(`UPDATE branch_modules SET state=$3,version=version+1,updated_by=$4,updated_at=now()
        WHERE branch_id=$1 AND module_key=$2`, [branchId,moduleKey,state,actorId]);
      else await manager.query(`INSERT INTO branch_modules(branch_id,module_key,state,updated_by)
        VALUES($1,$2,$3,$4)`, [branchId,moduleKey,state,actorId]);
      await this.audit(manager, actorId, 'BRANCH_MODULE_UPDATED', branchId, { moduleKey, state });
    });
    return { branchId,moduleKey,state,version:expectedVersion + 1 };
  }

  async modules(companyId: string, branchId?: string) {
    if (branchId) {
      const [branch] = await this.db.query<Array<{ id: string }>>('SELECT id FROM branches WHERE id=$1 AND company_id=$2', [branchId,companyId]);
      if (!branch) throw new NotFoundException('Branch not found in this company');
    }
    const rows = await this.db.query<Array<ModuleRow & {key:string;label:string;category:string;description:string|null}>>(`
      SELECT sm.key,sm.key AS "moduleKey",sm.label,sm.category,sm.description,sm.available,sm.configurable,
        c.id AS "companyId",c.status AS "companyStatus",c.legacy_module_defaults AS "legacyDefaults",
        COALESCE(b.id,'') AS "branchId",COALESCE(b.status,'ACTIVE') AS "branchStatus",
        cm.state AS "companyState",cm.version AS "companyVersion",
        bm.state AS "branchState",bm.version AS "branchVersion",dependencies.keys AS "requiredKeys"
      FROM system_modules sm LEFT JOIN company_modules cm ON cm.module_key=sm.key AND cm.company_id=$1
      LEFT JOIN branch_modules bm ON bm.module_key=sm.key AND bm.branch_id=$2
      LEFT JOIN LATERAL (SELECT COALESCE(array_agg(d.required_key),ARRAY[]::varchar[]) AS keys
        FROM system_module_dependencies d WHERE d.module_key=sm.key) dependencies ON true
      JOIN companies c ON c.id=$1 LEFT JOIN branches b ON b.id=$2 AND b.company_id=c.id
      ORDER BY sm.category,sm.label`, [companyId,branchId ?? null]);
    const graph = new Map(rows.map(row => [row.key, row]));
    return rows.map(row => ({ ...row, effectiveState: resolveModuleGraphState(graph, row.key) }));
  }

  async unmappedBranches() {
    return this.db.query<Array<{ id: string; code: string; name: string; employeeCount: number; reservationCount: number }>>(`
      SELECT b.id,b.code,b.name,(SELECT COUNT(*)::int FROM employees e WHERE e.branch_id=b.id) AS "employeeCount",
        (SELECT COUNT(*)::int FROM reservations r WHERE r.branch_id=b.id) AS "reservationCount"
      FROM branches b WHERE b.company_id IS NULL ORDER BY b.name,b.id`);
  }

  async userAccess(companyId: string, search = '') {
    await this.get(companyId);
    return this.db.query<Array<{ id: string; name: string; email: string; role: string; branchName: string | null; allowed: boolean }>>(`
      SELECT u.id,u.name,u.email,u.role,b.name AS "branchName",
        EXISTS(SELECT 1 FROM user_company_access a WHERE a.user_id=u.id AND a.company_id=$1) AS allowed
      FROM users u LEFT JOIN branches b ON b.id=u.branch_id
      WHERE u.role<>'SUPER_ADMIN' AND u.status='ACTIVE'
        AND ($2='' OR lower(u.name) LIKE $3 OR lower(u.email) LIKE $3)
      ORDER BY allowed DESC,u.name,u.id LIMIT 50`, [companyId,search.toLowerCase(),`%${search.toLowerCase()}%`]);
  }

  async setUserAccess(companyId: string, userId: string, allowed: boolean, actorId: string) {
    await this.db.transaction(async manager => {
      const [company] = await manager.query<Array<{ status: string }>>('SELECT status FROM companies WHERE id=$1 FOR SHARE', [companyId]);
      if (!company) throw new NotFoundException('Company not found');
      if (allowed && company.status !== 'ACTIVE') throw new BadRequestException('Activate the company before granting access.');
      const [user] = await manager.query<Array<{ role: string; status: string }>>('SELECT role,status FROM users WHERE id=$1 FOR UPDATE', [userId]);
      if (!user) throw new NotFoundException('Account not found');
      if (user.role === 'SUPER_ADMIN' || user.status !== 'ACTIVE') throw new BadRequestException('Select an active, non-platform account.');
      if (allowed) await manager.query(`INSERT INTO user_company_access(user_id,company_id,created_by)
        VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [userId,companyId,actorId]);
      else await manager.query('DELETE FROM user_company_access WHERE user_id=$1 AND company_id=$2', [userId,companyId]);
      await this.audit(manager, actorId, allowed ? 'COMPANY_ACCESS_GRANTED' : 'COMPANY_ACCESS_REVOKED', companyId, { userId });
    });
    return { companyId,userId,allowed };
  }

  async systemModules(search = '', category = 'ALL', status = 'ALL') {
    return this.db.query<Array<{ key: string; label: string; category: string; description: string | null; scope: string; available: boolean; configurable: boolean; dependencies: Array<{ key: string; label: string }>; configuredCompanies: number; configuredBranches: number }>>(`
      SELECT sm.key,sm.label,sm.category,sm.description,sm.scope,sm.available,sm.configurable,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('key',required.key,'label',required.label) ORDER BY required.label)
          FROM system_module_dependencies d JOIN system_modules required ON required.key=d.required_key
          WHERE d.module_key=sm.key),'[]'::jsonb) AS dependencies,
        (SELECT COUNT(*)::int FROM company_modules cm WHERE cm.module_key=sm.key AND cm.state<>'DISABLED') AS "configuredCompanies",
        (SELECT COUNT(*)::int FROM branch_modules bm WHERE bm.module_key=sm.key AND bm.state NOT IN ('INHERIT','DISABLED')) AS "configuredBranches"
      FROM system_modules sm
      WHERE ($1='' OR lower(sm.label) LIKE $2 OR lower(sm.key) LIKE $2)
        AND ($3='ALL' OR sm.category=$3) AND ($4='ALL' OR sm.available=($4='AVAILABLE'))
      ORDER BY sm.category,sm.label`, [search.toLowerCase(),`%${search.toLowerCase()}%`,category,status]);
  }

  async setSystemModuleAvailability(moduleKey: string, available: boolean, actorId: string) {
    await this.db.transaction(async manager => {
      const [module] = await manager.query<Array<{ available: boolean; configurable: boolean }>>(
        'SELECT available,configurable FROM system_modules WHERE key=$1 FOR UPDATE', [moduleKey]);
      if (!module) throw new NotFoundException('System module not found');
      if (!module.configurable) throw new BadRequestException('Core platform modules cannot be changed here.');
      if (!available && module.available) {
        const [usage] = await manager.query<Array<{ count: number }>>(`SELECT COUNT(*)::int AS count FROM branches b
          JOIN companies c ON c.id=b.company_id
          LEFT JOIN company_modules cm ON cm.company_id=c.id AND cm.module_key=$1
          LEFT JOIN branch_modules bm ON bm.branch_id=b.id AND bm.module_key=$1
          WHERE b.status='ACTIVE' AND c.status='ACTIVE'
            AND COALESCE(cm.state,CASE WHEN c.legacy_module_defaults THEN 'ENABLED' ELSE 'DISABLED' END)<>'DISABLED'
            AND COALESCE(bm.state,'INHERIT')<>'DISABLED'`, [moduleKey]);
        if (Number(usage?.count) > 0) throw new ConflictException('Disable this module in every active company and branch before changing platform availability.');
      }
      await manager.query('UPDATE system_modules SET available=$2,updated_at=now() WHERE key=$1', [moduleKey,available]);
      await this.audit(manager, actorId, 'SYSTEM_MODULE_AVAILABILITY_UPDATED', moduleKey, { available });
    });
    return { moduleKey,available };
  }

  async moduleImpact(companyId: string, moduleKey: string, branchId?: string) {
    await this.get(companyId);
    if (branchId) {
      const [branch] = await this.db.query<Array<{ id: string }>>('SELECT id FROM branches WHERE id=$1 AND company_id=$2', [branchId,companyId]);
      if (!branch) throw new NotFoundException('Branch not found in this company');
    }
    const affectedModules = await this.dependentKeys(this.db, moduleKey);
    const openRecords = (await Promise.all([moduleKey,...affectedModules.map(item => item.key)].map(key =>
      this.openWorkCount(this.db, branchId ?? companyId, key, Boolean(branchId))))).reduce((sum,count) => sum + count, 0);
    return { companyId, branchId: branchId ?? null, moduleKey, openRecords, affectedModules,
      canDisable: openRecords === 0, message: openRecords ? 'Complete or close active records before disabling this module.' : 'No open workflow records were found.' };
  }

  private async assertNoOpenWork(manager: EntityManager, scopeId: string, moduleKey: string, branch = false) {
    const affectedModules = await this.dependentKeys(manager, moduleKey);
    const keys = [moduleKey,...affectedModules.map(item => item.key)];
    for (const key of keys) if (await this.openWorkCount(manager, scopeId, key, branch))
      throw new ConflictException('Complete or close active records before disabling this module. Use Wind down to stop new work.');
  }

  private async dependentKeys(source: Pick<EntityManager, 'query'>, moduleKey: string) {
    return source.query<Array<{ key: string; label: string }>>(`WITH RECURSIVE affected(key) AS (
      SELECT d.module_key FROM system_module_dependencies d WHERE d.required_key=$1
      UNION
      SELECT d.module_key FROM system_module_dependencies d JOIN affected a ON a.key=d.required_key
    ) SELECT sm.key,sm.label FROM affected a JOIN system_modules sm ON sm.key=a.key ORDER BY sm.label`, [moduleKey]);
  }

  private async openWorkCount(source: Pick<EntityManager, 'query'>, scopeId: string, moduleKey: string, branch: boolean): Promise<number> {
    const sourceByModule: Record<string, { table: string; condition: string }> = {
      'operations.reservations': { table: 'reservations', condition: `record.status IN ('PENDING','CONFIRMED','CHECKED_IN') AND record.end_date_time>now()` },
      'work.tasks': { table: 'work_tasks', condition: `record.status NOT IN ('COMPLETED','CANCELLED')` },
      'work.incidents': { table: 'workplace_incidents', condition: `record.status NOT IN ('CLOSED','RESOLVED','WITHDRAWN','DISMISSED')` },
      'hr.leave': { table: 'leave_requests', condition: `record.status='PENDING'` },
      'crm.inquiries': { table: 'inquiries', condition: `record.status NOT IN ('CLOSED','CONVERTED','LOST','CANCELLED')` },
    };
    const config = sourceByModule[moduleKey];
    if (!config) return 0;
    const [result] = await source.query<Array<{ count: number }>>(`SELECT COUNT(*)::int AS count FROM ${config.table} record
      JOIN branches b ON b.id=record.branch_id WHERE ${branch ? 'b.id' : 'b.company_id'}=$1 AND ${config.condition}`, [scopeId]);
    return Number(result?.count ?? 0);
  }

  private async assertConfigurable(manager: EntityManager, moduleKey: string) {
    const [module] = await manager.query<Array<{ configurable: boolean; available: boolean }>>('SELECT configurable,available FROM system_modules WHERE key=$1', [moduleKey]);
    if (!module) throw new NotFoundException('System module not found');
    if (!module.configurable || !module.available) throw new BadRequestException('This system module cannot be configured.');
  }

  private async audit(manager: EntityManager, actorId: string, action: string, entityId: string, details: unknown) {
    await manager.query(`INSERT INTO audit_logs(id,user_id,action,resource,details,created_at)
      VALUES($1,$2,$3,$4,$5::jsonb,now())`, [randomUUID(),actorId,action,`company:${entityId}`,JSON.stringify(details)]);
  }
}
