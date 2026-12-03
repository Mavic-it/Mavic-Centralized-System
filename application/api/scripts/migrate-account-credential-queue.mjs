import { existsSync, readFileSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { AccountCredentialQueue1796256000000 } from '../dist/database/migrations/1796256000000-AccountCredentialQueue.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const dbHost = process.env.DB_HOST ?? 'localhost';
if (
  process.argv.includes('--local-only') &&
  !['localhost', '127.0.0.1', '::1'].includes(dbHost)
)
  throw new Error(
    'Local-only migration refused: configured database is not on loopback.',
  );
const db = new DataSource({
  type: 'postgres',
  host: dbHost,
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME ?? 'mspaces_app',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'mspaces_db',
  ssl:
    process.env.DB_SSL === 'true'
      ? {
          rejectUnauthorized: true,
          ...(process.env.DB_SSL_CA_PATH
            ? { ca: readFileSync(process.env.DB_SSL_CA_PATH, 'utf8') }
            : {}),
        }
      : false,
  synchronize: false,
  migrations: [AccountCredentialQueue1796256000000],
});
try {
  await db.initialize();
  if (process.argv.includes('--apply')) {
    const applied = await db.runMigrations({ transaction: 'all' });
    console.log(
      JSON.stringify({ applied: applied.map((migration) => migration.name) }),
    );
  }
  const columns = await db.query(`SELECT count(*)::int AS count FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name='users'
      AND column_name IN ('credential_email_requested_by','credential_email_available_at','credential_email_attempts')`);
  console.log(JSON.stringify({ pending: await db.showMigrations(), queueColumnsInstalled: columns[0]?.count === 3 }));
} finally {
  if (db.isInitialized) await db.destroy();
}
