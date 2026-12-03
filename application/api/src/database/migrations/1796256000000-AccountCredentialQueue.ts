import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountCredentialQueue1796256000000 implements MigrationInterface {
  name = 'AccountCredentialQueue1796256000000';
  async up(runner: QueryRunner): Promise<void> {
    // Existing accounts are deliberately not enqueued. No passwords or message bodies are stored.
    await runner.query(`ALTER TABLE users
      ADD COLUMN IF NOT EXISTS credential_email_requested_by text,
      ADD COLUMN IF NOT EXISTS credential_email_available_at timestamptz NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS credential_email_attempts integer NOT NULL DEFAULT 0`);
    await runner.query(`CREATE INDEX IF NOT EXISTS users_credential_email_queue_idx
      ON users (credential_email_available_at, id)
      WHERE credential_email_requested_by IS NOT NULL`);
  }
  async down(): Promise<void> {
    /* Preserve delivery history and queued work. */
  }
}
