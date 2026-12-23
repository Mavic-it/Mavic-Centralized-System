import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Additive room-combination membership; existing reservations remain unchanged. */
export class ReservationRoomCombinations1796342401000 implements MigrationInterface {
  name = 'ReservationRoomCombinations1796342401000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS reservation_room_members (
      combination_room_id varchar(100) NOT NULL REFERENCES rooms(id),
      physical_room_id varchar(100) NOT NULL REFERENCES rooms(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (combination_room_id,physical_room_id),
      CHECK (combination_room_id<>physical_room_id)
    );
    CREATE INDEX IF NOT EXISTS reservation_room_members_physical
      ON reservation_room_members(physical_room_id,combination_room_id);`);
  }

  async down(): Promise<void> {
    throw new Error('Keep room-combination allocations during rollback.');
  }
}
