import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Additive pricing settings; existing reservation amounts are intentionally untouched. */
export class ReservationPackagePricing1796342400000 implements MigrationInterface {
  name = 'ReservationPackagePricing1796342400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE rooms
      ADD COLUMN IF NOT EXISTS pricing_model varchar(16) NOT NULL DEFAULT 'HOURLY',
      ADD COLUMN IF NOT EXISTS package_price numeric(12,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS included_duration_minutes integer NOT NULL DEFAULT 240,
      ADD COLUMN IF NOT EXISTS extension_interval_minutes integer NOT NULL DEFAULT 30,
      ADD COLUMN IF NOT EXISTS extension_price numeric(12,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS max_extension_minutes integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS extensions_allowed boolean NOT NULL DEFAULT false;
      ALTER TABLE rooms DROP CONSTRAINT IF EXISTS rooms_pricing_values;
      ALTER TABLE rooms ADD CONSTRAINT rooms_pricing_values CHECK (
        pricing_model IN ('HOURLY','PACKAGE') AND package_price >= 0 AND hourly_rate >= 0 AND
        included_duration_minutes BETWEEN 1 AND 1440 AND extension_interval_minutes BETWEEN 1 AND 1440 AND
        extension_price >= 0 AND max_extension_minutes BETWEEN 0 AND 1440
      );`);
  }

  async down(): Promise<void> {
    throw new Error('Keep additive reservation pricing configuration during rollback.');
  }
}
