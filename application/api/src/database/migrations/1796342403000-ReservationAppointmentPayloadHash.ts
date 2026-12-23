import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Add retry-payload storage to appointment tables that predate idempotent submission. */
export class ReservationAppointmentPayloadHash1796342403000 implements MigrationInterface {
  name = 'ReservationAppointmentPayloadHash1796342403000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE reservation_appointments
      ADD COLUMN IF NOT EXISTS public_payload_hash varchar(64)`);
  }

  async down(): Promise<void> {
    throw new Error('Keep appointment idempotency data during rollback.');
  }
}
