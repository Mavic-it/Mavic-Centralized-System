import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { CompanyFoundation1795996800000 } from '../dist/database/migrations/1795996800000-CompanyFoundation.js';
import { RepairSystemModuleDependencies1795996801000 } from '../dist/database/migrations/1795996801000-RepairSystemModuleDependencies.js';
import { RepairSystemModuleScope1795996802000 } from '../dist/database/migrations/1795996802000-RepairSystemModuleScope.js';

const apiDirectory = fileURLToPath(new URL('../', import.meta.url));
const envPath = resolve(apiDirectory, '.env');
if (process.env.NODE_ENV !== 'production' && existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const host = process.env.DB_HOST ?? 'localhost';
const apply = process.argv.includes('--apply');
if (apply && process.env.NODE_ENV === 'production') {
  throw new Error('Production migrations require the reviewed deployment process.');
}
if (apply && !['localhost', '127.0.0.1', '::1'].includes(host)) {
  throw new Error(
    'This targeted migration applies only to a local PostgreSQL host. Use the reviewed migration deployment process elsewhere.',
  );
}

const db = new DataSource({
  type: 'postgres',
  host,
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME ?? 'mspaces_app',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'mspaces_db',
  synchronize: false,
  migrationsRun: false,
  migrations: [
    CompanyFoundation1795996800000,
    RepairSystemModuleDependencies1795996801000,
    RepairSystemModuleScope1795996802000,
  ],
  ssl:
    process.env.DB_SSL === 'true'
      ? {
          rejectUnauthorized: true,
          ...(process.env.DB_SSL_CA_PATH
            ? {
                ca: readFileSync(
                  isAbsolute(process.env.DB_SSL_CA_PATH)
                    ? process.env.DB_SSL_CA_PATH
                    : resolve(apiDirectory, process.env.DB_SSL_CA_PATH),
                  'utf8',
                ),
              }
            : {}),
        }
      : false,
});

try {
  await db.initialize();
  const pending = await db.showMigrations();

  if (apply && pending) {
    const requiredTables = await db.query(`
      SELECT required.name FROM unnest(ARRAY['users', 'branches', 'employee_branch_access']) AS required(name)
      WHERE to_regclass(required.name) IS NULL
    `);
    if (requiredTables.length) {
      throw new Error(
        `Company foundation prerequisites are missing: ${requiredTables.map(({ name }) => name).join(', ')}`,
      );
    }
    const applied = await db.runMigrations({ transaction: 'all' });
    console.log(JSON.stringify({ applied: applied.map(({ name }) => name) }));
  }

  const [verifiedSchema] = await db.query(`
    SELECT
      to_regclass('companies') IS NOT NULL AS companies,
      to_regclass('system_modules') IS NOT NULL AS system_modules,
      to_regclass('system_module_dependencies') IS NOT NULL AS dependencies,
      to_regclass('company_modules') IS NOT NULL AS company_modules,
      to_regclass('branch_modules') IS NOT NULL AS branch_modules,
      EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema=current_schema() AND table_name='system_modules' AND column_name='scope') AS module_scope
  `);
  if (!verifiedSchema.dependencies || !verifiedSchema.module_scope) {
    throw new Error('Company foundation schema is incomplete. Check migration history and the active PostgreSQL schema.');
  }
  console.log(
    JSON.stringify({
      pending: await db.showMigrations(),
      schema: {
        companies: verifiedSchema.companies,
        systemModules: verifiedSchema.system_modules,
        dependencies: verifiedSchema.dependencies,
        companyModules: verifiedSchema.company_modules,
        branchModules: verifiedSchema.branch_modules,
        moduleScope: verifiedSchema.module_scope,
      },
    }),
  );
} finally {
  if (db.isInitialized) await db.destroy();
}
