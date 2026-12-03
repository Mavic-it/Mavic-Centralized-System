import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';

type ForeignKey = {
  schema: string;
  table: string;
  column: string;
  referencedColumn: string;
  columnCount: number;
  parentSchema: string;
};
// Only disposable, account-owned settings/inbox rows may be removed automatically.
const ownedRecords = new Set([
  'user_company_access.user_id',
  'user_branch_access.user_id',
  'user_module_permissions.user_id',
  'user_appearance_preferences.user_id',
  'user_profiles.user_id',
  'notifications.user_id',
]);
const quoteIdentifier = (value: string) => `"${value.replaceAll('"', '""')}"`;
const relation = (key: ForeignKey) =>
  `${quoteIdentifier(key.schema)}.${quoteIdentifier(key.table)}`;
const historyMessage =
  'This account has operational history and cannot be permanently deleted. Keep it archived to preserve its records.';

export class AccountDeletionService {
  constructor(private readonly db: DataSource) {}

  async delete(
    id: string,
    allowedBranchIds?: string[],
    actorId?: string,
    actorRole?: string,
  ): Promise<void> {
    if (id === actorId) throw new Error('You cannot delete your own account.');
    try {
      await this.db.transaction(async (manager) => {
        const [account] = await manager.query<
          Array<{
            id: string;
            name: string;
            email: string;
            role: string;
            status: string;
            branchId: string | null;
            employeeId: string | null;
            lastLoginAt: Date | string | null;
          }>
        >(
          `SELECT id,name,email,role,status,branch_id AS "branchId",employee_id AS "employeeId",last_login_at AS "lastLoginAt"
           FROM users WHERE id=$1 FOR UPDATE`,
          [id],
        );
        if (!account) throw new Error('User account not found.');
        if (
          actorRole &&
          account.role === 'SUPER_ADMIN' &&
          actorRole !== 'SUPER_ADMIN'
        )
          throw new Error(
            'Only a Super Admin can delete a Super Admin account.',
          );
        if (
          allowedBranchIds &&
          (!account.branchId || !allowedBranchIds.includes(account.branchId))
        )
          throw new Error('Account company access denied.');
        if (account.status !== 'ARCHIVED')
          throw new Error('Only archived accounts can be deleted.');
        if (account.lastLoginAt)
          throw new Error(
            'This account has signed in before and cannot be permanently deleted. Keep it archived.',
          );
        const [activity] = await manager.query<Array<{ exists: boolean }>>(
          `SELECT EXISTS (
          SELECT 1 FROM audit_logs WHERE user_id=$1 UNION ALL SELECT 1 FROM app_sessions WHERE user_id=$1
        ) AS exists`,
          [id],
        );
        if (activity?.exists) throw new Error(historyMessage);

        // Include SET NULL/CASCADE references: history must not disappear simply because a FK permits deletion.
        const foreignKeys = await manager.query<
          ForeignKey[]
        >(`SELECT child_ns.nspname AS "schema",child.relname AS "table",
          child_col.attname AS "column",parent_col.attname AS "referencedColumn",cardinality(c.conkey) AS "columnCount",parent_ns.nspname AS "parentSchema"
          FROM pg_constraint c JOIN pg_class child ON child.oid=c.conrelid
          JOIN pg_namespace child_ns ON child_ns.oid=child.relnamespace
          JOIN pg_class parent ON parent.oid=c.confrelid JOIN pg_namespace parent_ns ON parent_ns.oid=parent.relnamespace
          JOIN pg_attribute child_col ON child_col.attrelid=c.conrelid AND child_col.attnum=c.conkey[1]
          JOIN pg_attribute parent_col ON parent_col.attrelid=c.confrelid AND parent_col.attnum=c.confkey[1]
          WHERE c.contype='f' AND c.confrelid='users'::regclass`);
        if (
          foreignKeys.some(
            (key) => key.columnCount !== 1 || key.referencedColumn !== 'id',
          )
        )
          throw new Error(
            'This account has related records that require review before deletion.',
          );
        const owned = (key: ForeignKey) =>
          key.schema === key.parentSchema &&
          ownedRecords.has(`${key.table}.${key.column}`);
        const protectedReferences = foreignKeys.filter((key) => !owned(key));
        if (protectedReferences.length) {
          const references = await manager.query<Array<{ exists: boolean }>>(
            protectedReferences
              .map(
                (key) =>
                  `SELECT EXISTS (SELECT 1 FROM ${relation(key)} WHERE ${quoteIdentifier(key.column)}=$1) AS exists`,
              )
              .join(' UNION ALL '),
            [id],
          );
          if (references.some((reference) => reference.exists))
            throw new Error(historyMessage);
        }
        for (const key of foreignKeys.filter(owned)) {
          await manager.query(
            `DELETE FROM ${relation(key)} WHERE ${quoteIdentifier(key.column)}=$1`,
            [id],
          );
        }
        if (actorId)
          await manager.query(
            `INSERT INTO audit_logs(id,user_id,branch_id,action,resource,details,created_at)
          VALUES($1,$2,$3,'USER_ACCOUNT_DELETED','users',$4::jsonb,now())`,
            [
              randomUUID(),
              actorId,
              account.branchId,
              JSON.stringify({
                targetUserId: id,
                employeeId: account.employeeId,
                name: account.name,
                email: account.email,
                role: account.role,
                reason: 'ARCHIVED_UNUSED_ACCOUNT',
              }),
            ],
          );
        const deleted = await manager.query<Array<{ id: string }>>(
          `WITH deleted AS (
          DELETE FROM users WHERE id=$1${allowedBranchIds ? ' AND branch_id=ANY($2::text[])' : ''} RETURNING id
        ) SELECT id FROM deleted`,
          allowedBranchIds ? [id, allowedBranchIds] : [id],
        );
        if (!deleted.length) throw new Error('Account company access denied.');
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23503')
        throw new Error(historyMessage);
      throw error;
    }
  }
}
