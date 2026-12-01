import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { InquiryReferenceFunctionRepair1795910404000 } from '../dist/database/migrations/1795910404000-InquiryReferenceFunctionRepair.js';

const apiDirectory = fileURLToPath(new URL('../', import.meta.url));
const envPath = resolve(apiDirectory, '.env');
if (process.env.NODE_ENV !== 'production' && existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const host = process.env.DB_HOST ?? 'localhost';
const apply = process.argv.includes('--apply');
if (apply && !['localhost', '127.0.0.1', '::1'].includes(host)) {
  throw new Error(
    'This targeted repair script applies only to a local PostgreSQL host. Use the reviewed migration deployment process elsewhere.',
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
  migrations: [InquiryReferenceFunctionRepair1795910404000],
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

async function referenceGeneratorState() {
  const [state] = await db.query(`
    SELECT
      to_regprocedure('next_inquiry_reference()') IS NOT NULL AS function_exists,
      to_regclass('inquiry_reference_seq') IS NOT NULL AS sequence_exists
  `);
  return state;
}

try {
  await db.initialize();
  const applied = [];
  let repairedAppliedMigration = false;
  if (apply) {
    applied.push(...(await db.runMigrations({ transaction: 'all' })));
    const state = await referenceGeneratorState();
    if (!state.function_exists || !state.sequence_exists) {
      const runner = db.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      try {
        await new InquiryReferenceFunctionRepair1795910404000().up(runner);
        await runner.commitTransaction();
        repairedAppliedMigration = true;
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      } finally {
        await runner.release();
      }
    }
  }
  console.log(
    JSON.stringify({
      applied: applied.map(({ name }) => name),
      pending: await db.showMigrations(),
      repairedAppliedMigration,
      referenceGenerator: await referenceGeneratorState(),
    }),
  );
} finally {
  if (db.isInitialized) await db.destroy();
}
