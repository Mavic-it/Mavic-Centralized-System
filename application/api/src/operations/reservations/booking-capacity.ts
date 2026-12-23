import type { EntityManager } from 'typeorm';

export type Occupancy = { start: Date; end: Date; guests: number };
export type BookingSchedule = { type: string; capacity: number; buffer: number; bookings: Occupancy[]; blocks: { start: Date; end: Date }[] };

export function scheduleConflict(schedule: BookingSchedule, start: Date, end: Date, guests = 1, exclusive = false): boolean {
  const a = start, b = end;
  if (schedule.blocks.some(r => r.start < b && r.end > a)) return true;
  if (exclusive || schedule.type !== 'COWORKING_DESK') return schedule.bookings.some(r => r.start < b && r.end > a);
  return peakOccupancy(schedule.bookings, start, end) + guests > schedule.capacity;
}

/** Half-open intervals: departures free seats before arrivals at the same instant. */
export function peakOccupancy(items: Occupancy[], start: Date, end: Date): number {
  const events = items.flatMap((item) => item.start < end && item.end > start
    ? [{ time: Math.max(+item.start, +start), delta: item.guests },
       { time: Math.min(+item.end, +end), delta: -item.guests }]
    : []);
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);
  let current = 0, peak = 0;
  for (const event of events) { current += event.delta; peak = Math.max(peak, current); }
  return peak;
}

/** Resource identifiers include the selected listing and every physical member. */
export async function reservationRoomIds(m: EntityManager, roomId: string): Promise<string[]> {
  const members = await m.query<Array<{ physical_room_id: string }>>(
    'SELECT physical_room_id FROM reservation_room_members WHERE combination_room_id=$1 ORDER BY physical_room_id',
    [roomId],
  );
  return [roomId, ...members.map((member) => String(member.physical_room_id))];
}

/** Lock all resources for one or more selections in stable order before allocating. */
export async function lockReservationRooms(m: EntityManager, roomIds: string[]): Promise<void> {
  const uniqueRoomIds = [...new Set(roomIds)];
  // Lock selected configuration rows before reading membership. A concurrently
  // added member must be visible after waiting for the configuration lock.
  const selectedIds = [...uniqueRoomIds].sort();
  await m.query(
    'SELECT id FROM rooms WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',
    [selectedIds],
  );
  const members = await m.query<Array<{ physical_room_id: string }>>(
    'SELECT physical_room_id FROM reservation_room_members WHERE combination_room_id=ANY($1::varchar[])',
    [selectedIds],
  );
  const resources = [...new Set([
    ...selectedIds,
    ...members.map((member) => String(member.physical_room_id)),
  ])].sort();
  await m.query(
    'SELECT id FROM rooms WHERE id=ANY($1::varchar[]) ORDER BY id FOR UPDATE',
    [resources],
  );
}

export async function loadRoomSchedule(
  m: EntityManager,
  roomId: string,
  from: Date,
  to: Date,
  defaultGuests?: number,
  exclude?: string,
): Promise<BookingSchedule | null> {
  const rooms = await m.query<Array<{ type: string; capacity: number; buffer_minutes: number }>>(
    'SELECT type,capacity,buffer_minutes FROM rooms WHERE id=$1', [roomId],
  );
  const room = rooms[0];
  if (!room) return null;
  const resources = await reservationRoomIds(m, roomId);
  const bookings = await m.query<Occupancy[]>(`WITH target_resources AS (
      SELECT unnest($1::varchar[]) AS id
      UNION
      SELECT physical_room_id FROM reservation_room_members WHERE combination_room_id=ANY($1::varchar[])
    )
    SELECT active_bookings.start,active_bookings.end,active_bookings.guests FROM (
      SELECT r.start_date_time AS start,r.end_date_time AS end,COALESCE(r.guest_count,$4)::int AS guests,r.room_id
      FROM reservations r
      WHERE r.id<>COALESCE($5::varchar,'') AND r.status IN ('PENDING','CONFIRMED','CHECKED_IN')
      UNION ALL
      SELECT a.start_at AS start,a.end_at AS end,a.visitor_count AS guests,a.room_id
      FROM reservation_appointments a WHERE a.status IN ('PENDING','CONFIRMED') AND a.room_id IS NOT NULL
    ) active_bookings
    WHERE active_bookings.start<$3 AND active_bookings.end>$2
      AND EXISTS (SELECT 1 FROM target_resources t WHERE t.id=active_bookings.room_id OR EXISTS (
        SELECT 1 FROM reservation_room_members existing_member
        WHERE existing_member.combination_room_id=active_bookings.room_id AND existing_member.physical_room_id=t.id
      ))`, [resources, from, to, defaultGuests ?? room.capacity, exclude ?? null]);
  const blocks = await m.query<Array<{ start: Date; end: Date }>>(
    'SELECT start_at AS start,end_at AS end FROM reservation_space_blocks WHERE room_id=ANY($1::varchar[]) AND start_at<$3 AND end_at>$2',
    [resources, from, to],
  );
  return { type: String(room.type), capacity: Number(room.capacity), buffer: Number(room.buffer_minutes), bookings, blocks };
}

export async function bookingConflict(m: EntityManager, roomId: string, start: Date,
  end: Date, exclude?: string, guests = 1, exclusive = false): Promise<boolean> {
  const schedule = await loadRoomSchedule(m, roomId, start, end, undefined, exclude);
  if (!schedule) return true;
  return scheduleConflict(schedule, start, end, guests, exclusive);
}
