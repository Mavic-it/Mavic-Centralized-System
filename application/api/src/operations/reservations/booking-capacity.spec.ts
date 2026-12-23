import { describe, expect, it, vi } from 'vitest';
import type { EntityManager } from 'typeorm';
import { loadRoomSchedule, lockReservationRooms } from './booking-capacity.js';

describe('reservation capacity', () => {
  it('keeps pending client reservations occupied without timed expiry', async () => {
    let occupancyQuery = '';
    const query = vi.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.includes('SELECT type,capacity,buffer_minutes FROM rooms'))
        return [{ type: 'MEETING_ROOM', capacity: 4, buffer_minutes: 0 }];
      if (sql.startsWith('SELECT physical_room_id FROM reservation_room_members'))
        return [];
      if (sql.includes('WITH target_resources AS')) {
        occupancyQuery = sql;
        return [];
      }
      return [];
    });

    await loadRoomSchedule(
      { query } as unknown as EntityManager,
      'room-1',
      new Date('2026-12-22T09:00:00+08:00'),
      new Date('2026-12-22T10:00:00+08:00'),
    );

    expect(occupancyQuery).toContain("r.status IN ('PENDING','CONFIRMED','CHECKED_IN')");
    expect(occupancyQuery).not.toContain('payment_hold_until<=now()');
  });
});

describe('reservation resource locking', () => {
  it('locks configuration rows before reading members, then locks every physical room in stable order', async () => {
    const query = vi.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.includes('FROM reservation_room_members'))
        return [{ physical_room_id: 'room-b' }, { physical_room_id: 'room-a' }];
      return [];
    });
    await lockReservationRooms({ query } as unknown as EntityManager, ['combo']);

    expect(query.mock.calls[0]?.[0]).toContain('ORDER BY id FOR UPDATE');
    expect(query.mock.calls[1]?.[0]).toContain('FROM reservation_room_members');
    expect(query.mock.calls[2]?.[0]).toContain('ORDER BY id FOR UPDATE');
    expect(query.mock.calls[2]?.[1]).toEqual([['combo', 'room-a', 'room-b']]);
  });
});
