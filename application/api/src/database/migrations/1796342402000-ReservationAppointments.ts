import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Separate customer visit records from space bookings; appointments consume no inventory by default. */
export class ReservationAppointments1796342402000 implements MigrationInterface {
  name = 'ReservationAppointments1796342402000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS reservation_appointments (
      id varchar(100) PRIMARY KEY,
      reference varchar(40) NOT NULL UNIQUE,
      idempotency_key uuid UNIQUE,
      public_payload_hash varchar(64),
      branch_id varchar(100) NOT NULL REFERENCES branches(id),
      appointment_type varchar(40) NOT NULL CHECK(appointment_type IN ('INQUIRY','OCULAR','OFFICE_VISIT','FACILITY_TOUR','CLIENT_CONSULTATION','OTHER')),
      customer_name varchar(200) NOT NULL,
      customer_email varchar(320) NOT NULL,
      customer_phone varchar(50) NOT NULL,
      start_at timestamptz NOT NULL,
      end_at timestamptz NOT NULL,
      visitor_count integer NOT NULL CHECK(visitor_count BETWEEN 1 AND 10000),
      assigned_staff_id varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      room_id varchar(100) REFERENCES rooms(id) ON DELETE SET NULL,
      notes text,
      status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','CANCELLED','COMPLETED','NO_SHOW')),
      source varchar(20) NOT NULL CHECK(source IN ('INTERNAL','PUBLIC_PORTAL')),
      created_by varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK(start_at<end_at)
    );
    CREATE INDEX IF NOT EXISTS reservation_appointments_branch_time ON reservation_appointments(branch_id,start_at,end_at);
    CREATE INDEX IF NOT EXISTS reservation_appointments_room_time ON reservation_appointments(room_id,start_at,end_at) WHERE room_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS reservation_appointment_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      appointment_id varchar(100) NOT NULL REFERENCES reservation_appointments(id),
      action varchar(40) NOT NULL,
      actor_id varchar(100) REFERENCES users(id) ON DELETE SET NULL,
      previous_status varchar(20),
      new_status varchar(20),
      reason text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS reservation_appointment_events_record ON reservation_appointment_events(appointment_id,created_at);`);
  }

  async down(): Promise<void> {
    throw new Error('Preserve customer appointment and audit history during rollback.');
  }
}
