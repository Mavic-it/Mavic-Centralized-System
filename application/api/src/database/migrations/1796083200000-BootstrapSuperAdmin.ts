import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { MigrationInterface, QueryRunner } from 'typeorm';

const SUPER_ADMIN_EMAIL = 'it.mspaces@gmail.com';

export class BootstrapSuperAdmin1796083200000 implements MigrationInterface {
  name = 'BootstrapSuperAdmin1796083200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const superAdmins = await queryRunner.query(
      `SELECT id FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1`,
    );
    if (superAdmins.length > 0) return;

    const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
    if (!isStrongPassword(password)) {
      throw new Error(
        'Set BOOTSTRAP_SUPER_ADMIN_PASSWORD to a 12-128 character password with uppercase, lowercase, numeric, and symbol characters before creating the default Super Admin.',
      );
    }

    const conflictingUsers = await queryRunner.query(
      'SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1',
      [SUPER_ADMIN_EMAIL],
    );
    if (conflictingUsers.length > 0) {
      throw new Error(
        `Cannot create the default Super Admin because ${SUPER_ADMIN_EMAIL} is already assigned to a non-Super Admin account.`,
      );
    }

    const passwordHash = await hash(password, 12);
    await queryRunner.query(
      `INSERT INTO users (
        id, email, name, password_hash, role, branch_id, employee_id, status,
        must_change_password, credential_email_status, created_at
      ) VALUES ($1, $2, $3, $4, 'SUPER_ADMIN', NULL, NULL, 'ACTIVE', true, 'NOT_REQUIRED', now())`,
      [randomUUID(), SUPER_ADMIN_EMAIL, 'Super Admin', passwordHash],
    );
  }

  async down(): Promise<void> {
    // Keep the privileged account if schema migrations are rolled back.
  }
}

function isStrongPassword(password: string | undefined): password is string {
  return Boolean(
    password &&
    password.length >= 12 &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password),
  );
}
