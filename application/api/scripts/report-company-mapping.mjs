// Read-only reconciliation report. Run against a safe copy before enabling company enforcement.
import pg from 'pg';

const client = new pg.Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USERNAME ?? 'mspaces_app',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'mspaces_db',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
});

try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  const ownership = await client.query(`SELECT b.id,b.code,b.name,b.company_id AS "companyId",c.code AS "companyCode",
    (SELECT COUNT(*)::int FROM employees e WHERE e.branch_id=b.id) AS employees,
    (SELECT COUNT(*)::int FROM reservations r WHERE r.branch_id=b.id) AS reservations,
    (SELECT COUNT(*)::int FROM inquiries i WHERE i.branch_id=b.id) AS inquiries
    FROM branches b LEFT JOIN companies c ON c.id=b.company_id ORDER BY b.code,b.id`);
  const recordCounts = {};
  const directBranchRecordCounts = {};
  for (const table of ['users','employees','attendance_records','leave_requests','work_tasks','workplace_incidents','reservations','inquiries','inventory_items','assets']) {
    const exists = await client.query('SELECT to_regclass($1) IS NOT NULL AS found', [table]);
    if (exists.rows[0].found) {
      const count = await client.query(`SELECT COUNT(*)::int AS count FROM ${table}`);
      recordCounts[table] = count.rows[0].count;
      const column = await client.query(`SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema=current_schema() AND table_name=$1 AND column_name='branch_id'
      ) AS found`, [table]);
      if (column.rows[0].found) {
        const rows = await client.query(`SELECT branch_id::text AS "branchId",COUNT(*)::int AS count
          FROM ${table} GROUP BY branch_id`);
        directBranchRecordCounts[table] = Object.fromEntries(rows.rows.map(row => [row.branchId ?? '(unassigned)', row.count]));
      }
    }
  }
  const branches = ownership.rows;
  process.stdout.write(`${JSON.stringify({
    generatedAt: new Date().toISOString(),
    branchCount: branches.length,
    mappedBranchCount: branches.filter(branch => branch.companyId).length,
    unmappedBranches: branches.filter(branch => !branch.companyId),
    branchOwnership: branches,
    recordCounts,
    directBranchRecordCounts,
    readyForRequiredCompanyConstraint: branches.every(branch => Boolean(branch.companyId)),
  }, null, 2)}\n`);
  await client.query('ROLLBACK');
} catch (error) {
  process.stderr.write(`Company mapping report failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
