import { bookingConflict, lockReservationRooms, reservationRoomIds } from './booking-capacity.js';
import { calculateReservationPrice } from './reservation-pricing.js';
import { InquiryManagementService } from '../../crm/inquiries/inquiry-management.service.js';
import { canViewReservations } from './cancellation-recipients.js';
import { publicReservationBranch } from './public-booking-availability.js';
import type { RoleName } from '../../foundation/roles/role.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuthUserContext } from '../../foundation/auth/auth.context.js';
import {
  includesBranch,
  selectedBranchScope,
} from '../../foundation/auth/branch-scope.js';
import type {
  CreateReservationDto,
  ReservationPaymentDto,
  ReservationQueryDto,
  ReservationQuoteDto,
  ReservationSalesReportQueryDto,
  ReservationSettingsDto,
  ReservationSpaceDto,
  SpaceBlockDto,
} from './reservation.dto.js';
import type {
  PublicReservationAppointmentDto,
  ReservationAppointmentDto,
  ReservationAppointmentQueryDto,
} from './reservation-appointment.dto.js';

type Row = Record<string, unknown>;
const nullableText = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;
type ReservationSummary = {
  today: number;
  upcoming: number;
  pending: number;
  awaitingPaymentVerification: number;
  checkedIn: number;
  completed: number;
  availableSpaces: number;
};
type ReservationSalesReportResult = {
  period: ReservationSalesReportQueryDto['period'];
  summary: {
    grossSales: number;
    refunds: number;
    netSales: number;
    transactionCount: number;
    paymentCount: number;
    refundCount: number;
    reservationCount: number;
  };
  dailyBreakdown: { date: string; grossSales: number; refunds: number; netSales: number; transactionCount: number }[];
  records: {
    id: string;
    transactionType: 'PAYMENT' | 'REFUND';
    reservationId: string;
    reference: string | null;
    transactionAt: string;
    branchName: string;
    spaceName: string | null;
    customerName: string | null;
    method: string;
    transactionReference: string | null;
    amount: number;
    reservationAmount: number;
    paymentStatus: string;
  }[];
  totalRecords: number;
  page: number;
  pageSize: number;
};
const active = ['PENDING', 'CONFIRMED', 'CHECKED_IN'];
const transitions: Record<string, Record<string, string>> = {
  approve: { PENDING: 'CONFIRMED' },
  reject: { PENDING: 'REJECTED' },
  cancel: { PENDING: 'CANCELLED', CONFIRMED: 'CANCELLED' },
  'check-in': { CONFIRMED: 'CHECKED_IN' },
  'check-out': { CHECKED_IN: 'COMPLETED' },
  'no-show': { CONFIRMED: 'NO_SHOW' },
};

@Injectable()
export class ReservationManagementService {
  constructor(private readonly db: DataSource) {}

  private authorize(user: AuthUserContext, branchId?: string, manage = false) {
    const roles = manage
      ? ['SUPER_ADMIN', 'HR_ADMIN', 'BRANCH_MANAGER']
      : ['SUPER_ADMIN', 'HR_ADMIN', 'BRANCH_MANAGER', 'STAFF'];
    const moduleGrant = user.moduleAccessKey?.startsWith('operations.reservations') &&
      (manage ? user.moduleAccessMode === 'EDIT' : user.moduleAccessMode === 'VIEW' || user.moduleAccessMode === 'EDIT');
    if (
      (!roles.includes(user.role) && !moduleGrant) ||
      (branchId && !includesBranch(user, branchId))
    )
      throw new ForbiddenException('Reservation access denied.');
  }
  private scope(user: AuthUserContext, branchId?: string) {
    this.authorize(user, branchId);
    return branchId ? [branchId] : selectedBranchScope(user);
  }
  private range(from: string, to: string, maxDays = 366): [Date, Date] {
    const a = new Date(from),
      b = new Date(to);
    if (
      !Number.isFinite(a.getTime()) ||
      !Number.isFinite(b.getTime()) ||
      b <= a ||
      b.getTime() - a.getTime() > maxDays * 86400000
    )
      throw new BadRequestException(
        `Choose a valid range of at most ${maxDays} days.`,
      );
    return [a, b];
  }
  enforceBookingWindow(policy: Row | undefined, start: Date, end: Date) {
    const timeSetting = (value: unknown, fallback: string) =>
      typeof value === 'string' ? value.slice(0, 5) : fallback;
    const openTime = timeSetting(policy?.open_time, '07:00');
    const closeTime = timeSetting(policy?.close_time, '19:00');
    const allowedDays = (policy?.allowed_days as number[] | undefined) ?? [1, 2, 3, 4, 5, 6];
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = (value: Date): Record<string, string> =>
      Object.fromEntries(
        formatter
          .formatToParts(value)
          .map(({ type, value: part }) => [type, part]),
      ) as Record<string, string>;
    const startParts = parts(start);
    const endParts = parts(end);
    const weekday = ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[startParts.weekday] ?? 0;
    const startTime = `${startParts.hour}:${startParts.minute}`;
    const endTime = `${endParts.hour}:${endParts.minute}`;
    if (!allowedDays.includes(weekday))
      throw new BadRequestException('Reservations are not allowed on this day.');
    if (
      startParts.year !== endParts.year ||
      startParts.month !== endParts.month ||
      startParts.day !== endParts.day ||
      startTime < openTime ||
      endTime > closeTime
    )
      throw new BadRequestException(
        `Reservations must be within ${openTime} and ${closeTime} Manila time.`,
      );
  }
  async branches(user: AuthUserContext) {
    const ids = this.scope(user);
    return this.db.query(
      `SELECT id,name FROM branches WHERE is_active AND ($1::varchar[] IS NULL OR id=ANY($1)) ORDER BY name`,
      [ids ?? null],
    );
  }
  async spaces(user: AuthUserContext, branchId?: string) {
    const ids = this.scope(user, branchId);
    return this.db.query(
      `SELECT r.id,r.branch_id AS "branchId",b.name AS "branchName",r.name,r.type,r.floor,
      r.capacity,r.description,r.amenities,r.status,r.image_data AS "imageData",r.hourly_rate::float AS "hourlyRate",
      r.pricing_model AS "pricingModel",r.package_price::float AS "packagePrice",
      r.included_duration_minutes AS "includedDurationMinutes",r.extension_interval_minutes AS "extensionIntervalMinutes",
      r.extension_price::float AS "extensionPrice",r.max_extension_minutes AS "maxExtensionMinutes",
      r.extensions_allowed AS "extensionsAllowed",ARRAY(SELECT member.physical_room_id FROM reservation_room_members member
        WHERE member.combination_room_id=r.id ORDER BY member.physical_room_id) AS "roomIds",
      0 AS "bufferMinutes",r.is_active AS "isActive",r.public_bookable AS "publicBookable"
      FROM rooms r JOIN branches b ON b.id=r.branch_id
      WHERE ($1::varchar[] IS NULL OR r.branch_id=ANY($1)) ORDER BY b.name,r.name`,
      [ids ?? null],
    );
  }
  async saveSpace(user: AuthUserContext, d: ReservationSpaceDto, id?: string) {
    this.authorize(user, d.branchId, true);
    const branches = await this.db.query<Array<{ is_active: boolean }>>(
      `SELECT is_active FROM branches WHERE id=$1`,
      [d.branchId],
    );
    if (!branches[0]?.is_active)
      throw new BadRequestException('Choose an active branch.');
    if (id) {
      const old = await this.db.query<Row[]>(
        `SELECT branch_id FROM rooms WHERE id=$1`,
        [id],
      );
      if (!old[0]) throw new NotFoundException('Space not found.');
      this.authorize(user, String(old[0].branch_id), true);
      if (old[0].branch_id !== d.branchId)
        throw new BadRequestException('A space cannot move branches.');
    }
    const key = id ?? randomUUID();
    await this.db.transaction(async (m) => {
      const roomIds = d.roomIds ?? [];
      if (d.type === 'COMBINED_MEETING_ROOM' && roomIds.length < 2)
        throw new BadRequestException('Choose at least two physical meeting rooms for a combined configuration.');
      if (d.type !== 'COMBINED_MEETING_ROOM' && roomIds.length)
        throw new BadRequestException('Physical room selections are only valid for a combined configuration.');
      await this.lockResources(m, [key, ...roomIds]);
      if (id) {
        const locked = await m.query<Row[]>(`SELECT * FROM rooms WHERE id=$1`, [id]);
        if (!locked[0]) throw new NotFoundException('Space not found.');
        if (['MEETING_ROOM','CONFERENCE_ROOM'].includes(String(locked[0].type)) &&
            !['MEETING_ROOM','CONFERENCE_ROOM'].includes(d.type)) {
          const usedAsMember = await m.query(
            'SELECT 1 FROM reservation_room_members WHERE physical_room_id=$1 LIMIT 1', [id],
          );
          if (usedAsMember.length)
            throw new ConflictException('A physical room included in a combined configuration cannot change its resource type.');
        }
        if (String(locked[0].type) !== d.type) {
          const [history] = await m.query<Array<{ total: number }>>(
            'SELECT count(*)::int AS total FROM reservations WHERE room_id=$1', [id],
          );
          if (Number(history?.total ?? 0) > 0)
            throw new ConflictException('A space with reservation history cannot change its resource type.');
          const [appointmentHistory] = await m.query<Array<{ total: number }>>(
            'SELECT count(*)::int AS total FROM reservation_appointments WHERE room_id=$1', [id],
          );
          if (Number(appointmentHistory?.total ?? 0) > 0)
            throw new ConflictException('A space assigned to an appointment cannot change its resource type.');
        }
      }
      if (roomIds.length) {
        if (roomIds.includes(key)) throw new BadRequestException('A combined configuration cannot include itself.');
        const selected = await m.query<Array<{ id: string; branch_id: string; type: string; is_active: boolean; status: string }>>(
          'SELECT id,branch_id,type,is_active,status FROM rooms WHERE id=ANY($1::varchar[])', [roomIds],
        );
        if (selected.length !== roomIds.length || selected.some((room) =>
          room.branch_id !== d.branchId || !['MEETING_ROOM','CONFERENCE_ROOM'].includes(String(room.type)) ||
          !room.is_active || ['MAINTENANCE','INACTIVE'].includes(String(room.status))))
          throw new BadRequestException('Choose active physical meeting rooms from the same branch.');
      }
      if (id) {
        const existingMembers = await m.query<Array<{ physical_room_id: string }>>(
          'SELECT physical_room_id FROM reservation_room_members WHERE combination_room_id=$1 ORDER BY physical_room_id', [id],
        );
        const previousIds = existingMembers.map((room) => String(room.physical_room_id));
        const nextIds = [...roomIds].sort();
        if (previousIds.length && JSON.stringify(previousIds) !== JSON.stringify(nextIds))
          throw new ConflictException('Create a new combined room to change its physical allocation.');
      }
      await m.query(
        `INSERT INTO rooms (id,branch_id,name,floor,capacity,status,amenities,type,description,hourly_rate,buffer_minutes,is_active,
          pricing_model,package_price,included_duration_minutes,extension_interval_minutes,extension_price,max_extension_minutes,extensions_allowed)
      VALUES ($1,$2,$3,$4,$5,'AVAILABLE','[]',$6,$7,$8,$9,$10,COALESCE($11,'HOURLY'),COALESCE($12,0),
        COALESCE($13,240),COALESCE($14,30),COALESCE($15,0),COALESCE($16,0),COALESCE($17,false))
      ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,floor=EXCLUDED.floor,capacity=EXCLUDED.capacity,
      type=EXCLUDED.type,description=EXCLUDED.description,hourly_rate=EXCLUDED.hourly_rate,
      buffer_minutes=EXCLUDED.buffer_minutes,is_active=EXCLUDED.is_active,
      pricing_model=COALESCE($11,rooms.pricing_model),package_price=COALESCE($12,rooms.package_price),
      included_duration_minutes=COALESCE($13,rooms.included_duration_minutes),
      extension_interval_minutes=COALESCE($14,rooms.extension_interval_minutes),
      extension_price=COALESCE($15,rooms.extension_price),max_extension_minutes=COALESCE($16,rooms.max_extension_minutes),
      extensions_allowed=COALESCE($17,rooms.extensions_allowed)`,
        [
          key,
          d.branchId,
          d.name.trim(),
          d.floor.trim(),
          d.capacity,
          d.type,
          d.description?.trim() ?? null,
          d.hourlyRate ?? 0,
          0,
          d.isActive ?? true,
          d.pricingModel ?? null,
          d.packagePrice ?? null,
          d.includedDurationMinutes ?? null,
          d.extensionIntervalMinutes ?? null,
          d.extensionPrice ?? null,
          d.maxExtensionMinutes ?? null,
          d.extensionsAllowed ?? null,
        ],
      );
      if (d.type === 'COMBINED_MEETING_ROOM') {
        const currentMembers = await m.query('SELECT 1 FROM reservation_room_members WHERE combination_room_id=$1 LIMIT 1', [key]);
        if (!currentMembers.length)
        for (const physicalRoomId of [...roomIds].sort())
          await m.query('INSERT INTO reservation_room_members(combination_room_id,physical_room_id) VALUES($1,$2)', [key, physicalRoomId]);
      } else if (id) {
        await m.query('DELETE FROM reservation_room_members WHERE combination_room_id=$1', [key]);
      }
      if (d.publicBookable !== undefined) await m.query('UPDATE rooms SET public_bookable=$2 WHERE id=$1', [key,d.publicBookable]);
      if (d.imageData !== undefined) await m.query('UPDATE rooms SET image_data=$2 WHERE id=$1', [key, d.imageData]);
    });
    return (await this.spaces(user, d.branchId)).find(
      (s: { id: string }) => s.id === key,
    );
  }
  private async lockRoom(m: EntityManager, id: string) {
    await lockReservationRooms(m, [id]);
    const rows = await m.query<Row[]>(
      `SELECT * FROM rooms WHERE id=$1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Space not found.');
    await this.assertRoomResourcesActive(m, id);
    return rows[0];
  }
  async conflict(m: EntityManager, roomId: string, a: Date, b: Date, excludeReservationId?: string, guests = 1, exclusive = false) {
    return bookingConflict(m, roomId, a, b, excludeReservationId, guests, exclusive);
  }
  async resourceIds(m: EntityManager, roomId: string) {
    return reservationRoomIds(m, roomId);
  }
  async assertRoomResourcesActive(m: EntityManager, roomId: string) {
    const resourceIds = (await reservationRoomIds(m, roomId)).slice(1);
    if (!resourceIds.length) return;
    const activeRooms = await m.query<Array<{ id: string; is_active: boolean; status: string }>>(
      'SELECT id,is_active,status FROM rooms WHERE id=ANY($1::varchar[])', [resourceIds],
    );
    if (activeRooms.length !== resourceIds.length || activeRooms.some((room) =>
      !room.is_active || ['MAINTENANCE','INACTIVE'].includes(String(room.status))))
      throw new BadRequestException('A physical room in this combined configuration is unavailable.');
  }
  async lockResources(m: EntityManager, roomIds: string[]) {
    return lockReservationRooms(m, roomIds);
  }
  async availability(
    user: AuthUserContext,
    roomId: string,
    from: string,
    to: string,
  ) {
    const [a, b] = this.range(from, to, 93);
    const rows = await this.db.query<Row[]>(
      `SELECT branch_id,status,is_active FROM rooms WHERE id=$1`,
      [roomId],
    );
    if (!rows[0]) throw new NotFoundException('Space not found.');
    this.authorize(user, String(rows[0].branch_id));
    await this.assertRoomResourcesActive(this.db.manager, roomId);
    return {
      available:
        Boolean(rows[0].is_active) &&
        !['MAINTENANCE', 'INACTIVE'].includes(String(rows[0].status)) &&
        !(await this.conflict(this.db.manager, roomId, a, b)),
    };
  }
  async create(user: AuthUserContext, d: CreateReservationDto) {
    this.authorize(user, d.branchId);
    const inquiries = new InquiryManagementService(this.db);
    if (d.inquiryId) { await inquiries.authorize(user,'convert',true);if(!d.inquiryRequestKey)throw new BadRequestException('An inquiry conversion request key is required.'); }
    const [a, b] = this.range(d.startAt, d.endAt, 1);
    if (a.getTime() < Date.now() - 60000)
      throw new BadRequestException('Past bookings are not allowed.');
    return this.db.transaction(async (m) => {
      if (d.inquiryId) {
        const inquiry = await inquiries.owned(m,user,d.inquiryId,true);
        const [sameCompany] = await m.query<Array<{ id: string }>>(`SELECT source.id FROM branches source
          JOIN branches destination ON destination.id=$2 AND destination.company_id=source.company_id
          WHERE source.id=$1 AND source.company_id IS NOT NULL`, [inquiry.branchId,d.branchId]);
        if (!sameCompany) throw new BadRequestException('The inquiry and reservation branch must belong to the same company.');
        const [linked] = await m.query<{id:string}[]>(`SELECT id FROM reservations WHERE inquiry_id=$1 AND inquiry_request_key=$2`,[d.inquiryId,d.inquiryRequestKey]);
        if (linked) return this.record(m,user,linked.id);
        if (inquiry.archivedAt || ['LOST','CLOSED','CONVERTED','NEEDS_REVIEW'].includes(inquiry.status)) throw new BadRequestException('Reopen and resolve this inquiry before converting.');
        const [eligible] = await m.query<Row[]>(`SELECT 1 FROM inquiry_services s JOIN inquiry_lookups l ON l.id=s.service_id WHERE s.inquiry_id=$1 AND l.reservable AND EXISTS(SELECT 1 FROM inquiry_preferred_branches p WHERE p.inquiry_id=$1 AND p.branch_id=$2) LIMIT 1`,[d.inquiryId,d.branchId]);
        if (!eligible) throw new BadRequestException('Choose an eligible service and preferred branch.');
      }
      const room = await this.lockRoom(m, d.roomId);
      if (String(room.branch_id) !== d.branchId)
        throw new BadRequestException('Choose a space in the selected branch.');
      if (!room.is_active || ['MAINTENANCE', 'INACTIVE'].includes(String(room.status)))
        throw new BadRequestException('The selected space is not available for reservations.');
      if (d.guestCount > Number(room.capacity))
        throw new BadRequestException('Guest count exceeds the space capacity.');
      if (b.getTime() - a.getTime() < Number(room.min_minutes) * 60000 ||
          b.getTime() - a.getTime() > Number(room.max_minutes) * 60000)
        throw new BadRequestException('Reservation duration is outside the selected space limits.');
      if (await this.conflict(m, d.roomId, a, b, undefined, d.guestCount))
        throw new ConflictException('Space is booked or blocked for this period.');
      const branch = await m.query<Array<{ is_active: boolean }>>(
        `SELECT is_active FROM branches WHERE id=$1`,
        [d.branchId],
      );
      if (!branch[0]?.is_active)
        throw new BadRequestException('Choose an active branch.');
      const settings = await m.query<Row[]>(
        `SELECT * FROM reservation_settings WHERE branch_id=$1`,
        [d.branchId],
      );
      const policy = settings[0];
      this.enforceBookingWindow(policy, a, b);
      if (
        policy &&
        a.getTime() < Date.now() + Number(policy.min_advance_minutes) * 60000
      )
        throw new BadRequestException('More advance notice is required.');
      if (
        policy &&
        a.getTime() > Date.now() + Number(policy.max_advance_days) * 86400000
      )
        throw new BadRequestException('Booking is too far in advance.');
      const id = randomUUID(),
        ref = `RSV-${Date.now().toString(36).toUpperCase()}-${id.slice(0, 4).toUpperCase()}`;
      const status = policy?.auto_confirm ? 'CONFIRMED' : 'PENDING';
      const amount = calculateReservationPrice(room, (b.getTime() - a.getTime()) / 60000).totalAmount;
      await m.query(
        `INSERT INTO reservations
        (id,reference,branch_id,room_id,employee_id,status,start_date_time,end_date_time,purpose,
         customer_name,customer_email,customer_phone,company_name,guest_count,special_requests,notes,
         amount,created_by,approved_by,approved_at)
        VALUES ($1,$2,$3,$4,NULL,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          id,
          ref,
          d.branchId,
          d.roomId,
          status,
          a,
          b,
          d.purpose?.trim() ?? '',
          d.customerName.trim(),
          d.customerEmail.trim(),
          d.customerPhone.trim(),
          d.companyName?.trim() ?? null,
          d.guestCount,
          d.specialRequests?.trim() ?? null,
          d.notes?.trim() ?? null,
          amount,
          user.userId,
          status === 'CONFIRMED' ? user.userId : null,
          status === 'CONFIRMED' ? new Date() : null,
        ],
      );
      await this.event(m, id, 'CREATED', user.userId, null, status);
      if (d.inquiryId) {
        await m.query(`UPDATE reservations SET inquiry_id=$2,inquiry_request_key=$3 WHERE id=$1`,[id,d.inquiryId,d.inquiryRequestKey]);
        await inquiries.event(m,d.inquiryId,user,'RESERVATION_CREATED','Reservation linked using the existing booking workflow');
      }
      if (status === 'PENDING')
        await this.notify(
          m,
          id,
          d.branchId,
          user.userId,
          'MANAGER',
          'Reservation pending approval',
          'PENDING',
        );
      return this.record(m, user, id);
    });
  }
  async quote(user: AuthUserContext, d: ReservationQuoteDto) {
    this.authorize(user, d.branchId);
    const [start, end] = this.range(d.startAt, d.endAt, 1);
    const [room] = await this.db.query<Row[]>(
      'SELECT * FROM rooms WHERE id=$1 AND branch_id=$2',
      [d.roomId, d.branchId],
    );
    if (!room) throw new NotFoundException('Space not found.');
    if (!room.is_active || ['MAINTENANCE', 'INACTIVE'].includes(String(room.status)))
      throw new BadRequestException('The selected space is not available for reservations.');
    await this.assertRoomResourcesActive(this.db.manager, d.roomId);
    if (d.guestCount > Number(room.capacity))
      throw new BadRequestException('Guest count exceeds the space capacity.');
    const durationMinutes = (end.getTime() - start.getTime()) / 60000;
    if (durationMinutes < Number(room.min_minutes) || durationMinutes > Number(room.max_minutes))
      throw new BadRequestException('Reservation duration is outside the selected space limits.');
    const price = calculateReservationPrice(room, durationMinutes);
    return { amount: price.totalAmount, ...price, currency: 'PHP' };
  }
  async update(user: AuthUserContext, id: string, d: CreateReservationDto) {
    this.authorize(user, d.branchId, true);
    const [a, b] = this.range(d.startAt, d.endAt, 1);
    if (a.getTime() < Date.now() - 60000)
      throw new BadRequestException('Past bookings are not allowed.');
    return this.db.transaction(async (m) => {
      const [context] = await m.query<Row[]>('SELECT room_id FROM reservations WHERE id=$1',[id]);
      if(!context)throw new NotFoundException('Reservation not found.');
      await this.lockResources(m, [String(context.room_id), d.roomId]);
      const rows = await m.query<Row[]>(
        `SELECT * FROM reservations WHERE id=$1 FOR UPDATE`,
        [id],
      );
      const previous = rows[0];
      if (!previous) throw new NotFoundException('Reservation not found.');
      this.authorize(user, String(previous.branch_id), true);
      if (!['PENDING', 'CONFIRMED'].includes(String(previous.status)))
        throw new ConflictException(
          'Only pending or confirmed bookings can be edited.',
        );
      if (previous.branch_id !== d.branchId)
        throw new BadRequestException('A booking cannot move branches.');
      const room = await this.lockRoom(m, d.roomId);
      if (String(room.branch_id) !== d.branchId)
        throw new BadRequestException('Choose a space in the selected branch.');
      if (!room.is_active || ['MAINTENANCE', 'INACTIVE'].includes(String(room.status)))
        throw new BadRequestException('The selected space is not available for reservations.');
      if (d.guestCount > Number(room.capacity))
        throw new BadRequestException('Guest count exceeds the space capacity.');
      if (b.getTime() - a.getTime() < Number(room.min_minutes) * 60000 ||
          b.getTime() - a.getTime() > Number(room.max_minutes) * 60000)
        throw new BadRequestException('Reservation duration is outside the selected space limits.');
      if (await this.conflict(m, d.roomId, a, b, id, d.guestCount))
        throw new ConflictException('Space is booked or blocked for this period.');
      const branch = await m.query<Array<{ is_active: boolean }>>(
        `SELECT is_active FROM branches WHERE id=$1`,
        [d.branchId],
      );
      if (!branch[0]?.is_active)
        throw new BadRequestException('The booking branch is inactive.');
      const settings = await m.query<Row[]>(
        `SELECT * FROM reservation_settings WHERE branch_id=$1`,
        [d.branchId],
      );
      const policy = settings[0];
      this.enforceBookingWindow(policy, a, b);
      if (
        policy &&
        a.getTime() < Date.now() + Number(policy.min_advance_minutes) * 60000
      )
        throw new BadRequestException('More advance notice is required.');
      if (
        policy &&
        a.getTime() > Date.now() + Number(policy.max_advance_days) * 86400000
      )
        throw new BadRequestException('Booking is too far in advance.');
      const amount = calculateReservationPrice(room, (b.getTime() - a.getTime()) / 60000).totalAmount;
      const paymentRows = await m.query<Array<{ total: number }>>(
        `SELECT COALESCE(sum(amount),0)::float AS total FROM reservation_payments WHERE reservation_id=$1`,
        [id],
      );
      const paid = Number(paymentRows[0]?.total ?? 0);
      if (paid > amount + 0.001)
        throw new ConflictException('The updated total would be less than payments already recorded.');
      let paymentStatus = paid === 0 ? (previous.manual_payment_required ? 'NOT_SUBMITTED' : 'UNPAID') : paid >= amount ? (previous.manual_payment_required ? 'VERIFIED' : 'PAID') : 'PARTIALLY_PAID';
      if(previous.manual_payment_required&&paid<amount){
        const pending=await m.query("SELECT id FROM reservation_payment_submissions WHERE reservation_id=$1 AND verification_status='AWAITING_VERIFICATION'",[id]);
        if(pending.length)paymentStatus='AWAITING_VERIFICATION';
      }
      await m.query(
        `UPDATE reservations SET room_id=$2,start_date_time=$3,end_date_time=$4,guest_count=$5,
        purpose=$6,customer_name=$7,customer_email=$8,customer_phone=$9,company_name=$10,
        special_requests=$11,notes=$12,amount=$13,payment_status=$14,
        status=CASE WHEN manual_payment_required AND $15::numeric*100<ceil($13::numeric*payment_deposit_percent) THEN 'PENDING' ELSE status END,
        payment_deadline=CASE WHEN manual_payment_required AND status='CONFIRMED' AND $15::numeric*100<ceil($13::numeric*payment_deposit_percent)
          THEN NULL ELSE payment_deadline END,
        payment_hold_until=CASE WHEN manual_payment_required AND status='CONFIRMED' AND $15::numeric*100<ceil($13::numeric*payment_deposit_percent)
          THEN NULL ELSE payment_hold_until END,
        payment_hold_expired_at=CASE WHEN manual_payment_required AND status='CONFIRMED' AND $15::numeric*100<ceil($13::numeric*payment_deposit_percent)
          THEN NULL ELSE payment_hold_expired_at END,updated_at=now() WHERE id=$1`,
        [
          id,
          d.roomId,
          a,
          b,
          d.guestCount,
          d.purpose?.trim() ?? '',
          d.customerName.trim(),
          d.customerEmail.trim(),
          d.customerPhone.trim(),
          d.companyName?.trim() ?? null,
          d.specialRequests?.trim() ?? null,
          d.notes?.trim() ?? null,
          amount,
          paymentStatus,
          paid,
        ],
      );
      if(previous.manual_payment_required && Number(previous.amount)!==amount){
        await m.query(`INSERT INTO reservation_payment_mail(reservation_id,event,event_key,message) VALUES($1,'AMOUNT_UPDATED',$2,'Your booking amount changed. Review the current amount and verified balance using your private payment link. Your pending reservation remains active until staff confirms or cancels it.') ON CONFLICT(event_key) DO NOTHING`,[id,`${id}:amount:${amount}:${a.toISOString()}:${b.toISOString()}`]);
      }
      await this.event(
        m,
        id,
        'UPDATED',
        user.userId,
        String(previous.status),
        String(previous.status),
      );
      await this.notify(
        m,
        id,
        d.branchId,
        user.userId,
        'CREATOR',
        'Reservation updated',
        'CONFIRMED',
      );
      return this.record(m, user, id);
    });
  }
  async list(user: AuthUserContext, q: ReservationQueryDto, calendar = false) {
    const ids = this.scope(user, q.branchId);
    const [a, b] = this.range(
      q.from ?? new Date(Date.now() - 86400000).toISOString(),
      q.to ?? new Date(Date.now() + 30 * 86400000).toISOString(),
      calendar ? 93 : 366,
    );
    const args = [
      ids ?? null,
      q.status ?? null,
      q.search?.trim() ?? null,
      a,
      b,
    ];
    const where = `r.start_date_time<$5 AND r.end_date_time>$4 AND ($1::varchar[] IS NULL OR r.branch_id=ANY($1))
      AND ($2::varchar IS NULL OR r.status=$2)
      AND ($3::varchar IS NULL OR r.customer_name ILIKE '%'||$3||'%' OR r.reference ILIKE '%'||$3||'%')`;
    const count = await this.db.query<Array<{ total: number }>>(
      `SELECT count(*)::int AS total FROM reservations r WHERE ${where}`,
      args,
    );
    const items = await this.db.query(
      `SELECT r.id,r.reference,r.branch_id AS "branchId",b.name AS "branchName",
      r.status,r.source,r.room_id AS "roomId",room.name AS "roomName",r.start_date_time AS "startAt",r.end_date_time AS "endAt",
      r.purpose,r.customer_name AS "customerName",r.guest_count AS "guestCount",r.amount::float AS amount,
      r.payment_status AS "paymentStatus" FROM reservations r JOIN branches b ON b.id=r.branch_id LEFT JOIN rooms room ON room.id=r.room_id
      WHERE ${where} ORDER BY r.start_date_time,r.id LIMIT $6 OFFSET $7`,
      [
        ...args,
        calendar ? 5000 : q.pageSize,
        calendar ? 0 : (q.page - 1) * q.pageSize,
      ],
    );
    return {
      items,
      total: count[0]?.total ?? 0,
      page: calendar ? 1 : q.page,
      pageSize: calendar ? 5000 : q.pageSize,
    };
  }
  private async record(m: EntityManager, user: AuthUserContext, id: string) {
    const rows = await m.query<Row[]>(
      `SELECT r.id,r.reference,r.branch_id,r.employee_id,r.status,
      r.source,r.manual_payment_required,r.payment_deadline,r.payment_hold_until,r.payment_hold_expired_at,r.payment_deposit_percent,
      r.start_date_time,r.end_date_time,r.purpose,r.customer_name,r.customer_email,
      r.customer_phone,r.company_name,r.guest_count,r.special_requests,r.notes,
      r.amount,r.payment_status,r.created_by,r.approved_by,r.approved_at,
      r.cancelled_at,r.cancellation_reason,r.checked_in_at,r.checked_out_at,
      r.created_at,r.updated_at,b.name AS "branchName",room.name AS "roomName"
      FROM reservations r JOIN branches b ON b.id=r.branch_id LEFT JOIN rooms room ON room.id=r.room_id WHERE r.id=$1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found.');
    this.authorize(user, String(rows[0].branch_id));
    return rows[0];
  }
  async detail(user: AuthUserContext, id: string) {
    const record = await this.record(this.db.manager, user, id);
    const events = await this.db.query(
      `SELECT action,reason,previous_status AS "previousStatus",new_status AS "newStatus",created_at AS "createdAt" FROM reservation_events WHERE reservation_id=$1 ORDER BY created_at`,
      [id],
    );
    const payments = await this.db.query(
      `SELECT amount::float AS amount,method,reference,note,created_at AS "createdAt" FROM reservation_payments WHERE reservation_id=$1 ORDER BY created_at`,
      [id],
    );
    const customerHistory = record.customer_email
      ? await this.db.query(
          `SELECT reference,status,start_date_time AS "startAt"
        FROM reservations WHERE lower(customer_email)=lower($1) AND id<>$2
        AND ($3::varchar[] IS NULL OR branch_id=ANY($3)) ORDER BY start_date_time DESC LIMIT 10`,
          [record.customer_email, id, selectedBranchScope(user) ?? null],
        )
      : [];
    return { record, events, payments, customerHistory };
  }
  async customerHistory(user: AuthUserContext, email: string) {
    const ids = this.scope(user);
    const normalizedEmail = email.trim();
    if (!normalizedEmail)
      throw new BadRequestException('A customer email is required.');
    return this.db.query(
      `SELECT r.id,r.reference,r.status,r.start_date_time AS "startAt",
      r.end_date_time AS "endAt",r.purpose,r.customer_name AS "customerName",
      r.guest_count AS "guestCount",r.amount::float AS amount,
      r.payment_status AS "paymentStatus",b.name AS "branchName"
      FROM reservations r
      JOIN branches b ON b.id=r.branch_id
      WHERE lower(r.customer_email)=lower($2)
        AND ($1::varchar[] IS NULL OR r.branch_id=ANY($1))
      ORDER BY r.start_date_time DESC,r.id DESC
      LIMIT 50`,
      [ids ?? null, normalizedEmail],
    );
  }
  private async event(
    m: EntityManager,
    id: string,
    action: string,
    actor: string,
    previous: string | null,
    next: string | null,
    reason?: string,
  ) {
    await m.query(
      `INSERT INTO reservation_events (reservation_id,action,actor_id,previous_status,new_status,reason) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, action, actor, previous, next, reason ?? null],
    );
  }
  async notifyCancellation(
    m: EntityManager,
    id: string,
    branchId: string,
    title: string,
    actorId: string | null = null,
    href = `/reservations/list?reservationId=${encodeURIComponent(id)}`,
  ) {
    const candidates = await m.query<Array<{ id: string; role: RoleName; overrides: Record<string, string> }>>(`
      SELECT u.id,u.role,COALESCE((SELECT jsonb_object_agg(p.permission_key,p.effect)
        FROM user_module_permissions p WHERE p.user_id=u.id),'{}'::jsonb) AS overrides
      FROM users u LEFT JOIN employee_branch_access a ON a.user_id=u.id
      WHERE u.status='ACTIVE' AND (
        u.role IN ('SUPER_ADMIN','IT_ADMIN')
        OR u.role IN ('HR_ADMIN','BRANCH_MANAGER') AND (
          a.mode='ALL' OR a.mode='SELECTED' AND $1::varchar=ANY(a.branch_ids::varchar[])
          OR COALESCE(a.mode,'ASSIGNED')='ASSIGNED' AND (
            u.branch_id=$1::varchar OR u.role='HR_ADMIN' AND u.branch_id IS NULL
            OR EXISTS(SELECT 1 FROM branches b WHERE b.id=$1::varchar AND b.manager_user_id=u.id)))
        OR u.role NOT IN ('SUPER_ADMIN','IT_ADMIN','HR_ADMIN','BRANCH_MANAGER') AND u.branch_id=$1::varchar
      )`, [branchId]);
    const recipients = candidates.filter(u => canViewReservations(u.role, u.overrides)).map(u => u.id);
    if (!recipients.length) return;
    await m.query(`INSERT INTO notifications(id,user_id,branch_id,title,message,type,read,created_at,href,sender_name)
      SELECT gen_random_uuid()::text,u.id,$2,$3,'Open Reservations to review the booking.','INFO',false,now(),
        $4,COALESCE((SELECT name FROM users WHERE id=$5),'System')
      FROM users u WHERE u.id=ANY($1::varchar[]) AND EXISTS(SELECT 1 FROM reservations WHERE id=$6)`,
      [recipients,branchId,title,href,actorId,id]);
  }
  async notify(
    m: EntityManager,
    id: string,
    branchId: string,
    actorId: string | null,
    recipient: 'MANAGER' | 'CREATOR',
    title: string,
    event: string,
    sendMail = true,
    href = `/reservations/list?reservationId=${encodeURIComponent(id)}`,
  ) {
    const notices = await m.query<Array<{ id: string; user_id: string }>>(
      `INSERT INTO notifications(id,user_id,branch_id,title,message,type,read,created_at,href,sender_name)
      SELECT gen_random_uuid()::text,u.id,$2,$5,'Open Reservations to review the booking.','INFO',false,now(),$7,COALESCE((SELECT name FROM users WHERE id=$3),'System')
      FROM reservations r JOIN branches b ON b.id=r.branch_id JOIN users u ON (u.id=CASE WHEN $4='MANAGER' THEN b.manager_user_id ELSE r.created_by END OR ($6 AND u.role='SUPER_ADMIN'))
      WHERE r.id=$1 AND u.status='ACTIVE' AND u.id IS DISTINCT FROM $3
      AND ($4<>'MANAGER' OR u.role IN ('SUPER_ADMIN','HR_ADMIN','BRANCH_MANAGER'))
      RETURNING id,user_id`,
      [id, branchId, actorId, recipient, title, !sendMail, href],
    );
    if (sendMail && notices.length)
      await m.query(
        `INSERT INTO reservation_mail_outbox(notification_id,reservation_id,user_id,audience,event)
      SELECT n.id,$1,n.user_id,$2,$3 FROM notifications n WHERE n.id=ANY($4::varchar[]) ON CONFLICT(notification_id) DO NOTHING`,
        [id, recipient, event, notices.map((n) => n.id)],
      );
  }
  async transition(
    user: AuthUserContext,
    id: string,
    action: string,
    reason?: string,
  ) {
    if (!transitions[action]) throw new BadRequestException('Unknown action.');
    return this.db.transaction(async (m) => {
      const rows = await m.query<Row[]>(
        `SELECT * FROM reservations WHERE id=$1 FOR UPDATE`,
        [id],
      );
      const r = rows[0];
      if (!r) throw new NotFoundException('Reservation not found.');
      this.authorize(
        user,
        String(r.branch_id),
        !['check-in', 'check-out'].includes(action),
      );
      if (r.manual_payment_required && ['approve','check-in'].includes(action)) {
        const [paid] = await m.query<Array<{ total: number }>>('SELECT COALESCE(sum(amount),0)::float AS total FROM reservation_payments WHERE reservation_id=$1',[id]);
        if (r.payment_hold_expired_at || Number(paid.total)*100<Math.ceil(Number(r.amount)*Number(r.payment_deposit_percent)))
          throw new ConflictException('Verified payment requirement is not met. Use Payment Verification.');
      }
      const next = transitions[action][String(r.status)];
      if (!next)
        throw new ConflictException('Action unavailable for this status.');
      if (['reject', 'cancel', 'no-show'].includes(action) && !reason?.trim())
        throw new BadRequestException('A reason is required.');
      if (r.source === 'PUBLIC_PORTAL') await m.query(
        'INSERT INTO reservation_customer_mail(reservation_id,event) VALUES($1,$2) ON CONFLICT DO NOTHING', [id,next]);
      const values: unknown[] = [id, next];
      let extra = '';
      if (action === 'approve') {
        extra = ',approved_by=$3,approved_at=now()';
        values.push(user.userId);
      }
      if (action === 'cancel') {
        extra = ',cancelled_at=now(),cancellation_reason=$3';
        values.push(reason?.trim());
      }
      if (action === 'check-in') extra = ',checked_in_at=now()';
      if (action === 'check-out') extra = ',checked_out_at=now()';
      await m.query(
        `UPDATE reservations SET status=$2,updated_at=now()${extra} WHERE id=$1`,
        values,
      );
      await this.event(
        m,
        id,
        action.toUpperCase(),
        user.userId,
        String(r.status),
        next,
        reason?.trim(),
      );
      if (action === 'cancel') await this.notifyCancellation(m,id,String(r.branch_id),`Booking cancelled: ${String(r.reference)}`,user.userId);
      else await this.notify(
        m,
        id,
        String(r.branch_id),
        user.userId,
        'CREATOR',
        `Reservation ${next.toLowerCase().replaceAll('_', ' ')}`,
        next,
      );
      return this.record(m, user, id);
    });
  }
  async payment(user: AuthUserContext, id: string, d: ReservationPaymentDto) {
    return this.db.transaction(async (m) => {
      const r = await m.query<Row[]>(
        `SELECT * FROM reservations WHERE id=$1 FOR UPDATE`,
        [id],
      );
      if (!r[0]) throw new NotFoundException('Reservation not found.');
      this.authorize(user, String(r[0].branch_id), true);
      if (r[0].manual_payment_required) throw new ConflictException('Use Payment Verification for this client booking.');
      if (['CANCELLED', 'REJECTED'].includes(String(r[0].status)))
        throw new ConflictException('Payment cannot be recorded.');
      const paid = await m.query<Array<{ total: number }>>(
        `SELECT COALESCE(sum(amount),0)::float AS total FROM reservation_payments WHERE reservation_id=$1`,
        [id],
      );
      const total = Number(paid[0].total) + d.amount;
      if (total > Number(r[0].amount) + 0.001)
        throw new BadRequestException('Payment exceeds booking total.');
      if(d.reference?.trim()&&['BANK_TRANSFER','GCASH'].includes(d.method.trim().toUpperCase())){
        const method=d.method.trim().toUpperCase(),reference=d.reference.trim();
        await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`${method}:${reference.replace(/[^a-zA-Z0-9]/g,'').toLowerCase()}`]);
        const allocated=await m.query(`SELECT id FROM reservation_payments WHERE method=$1 AND lower(regexp_replace(reference,'[^a-zA-Z0-9]','','g'))=lower(regexp_replace($2,'[^a-zA-Z0-9]','','g'))
          UNION ALL SELECT id FROM reservation_payment_submissions WHERE payment_method=$1 AND lower(regexp_replace(transaction_reference,'[^a-zA-Z0-9]','','g'))=lower(regexp_replace($2,'[^a-zA-Z0-9]','','g')) AND verification_status IN ('AWAITING_VERIFICATION','VERIFIED','REFUNDED')`,[method,reference]);
        if(allocated.length)throw new ConflictException('This external transaction is already allocated to a payment.');
      }
      await m.query(
        `INSERT INTO reservation_payments (reservation_id,amount,method,reference,note,recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          id,
          d.amount,
          d.method.trim(),
          d.reference?.trim() ?? null,
          d.note?.trim() ?? null,
          user.userId,
        ],
      );
      await m.query(
        `UPDATE reservations SET payment_status=$2,updated_at=now() WHERE id=$1`,
        [id, total >= Number(r[0].amount) ? 'PAID' : 'PARTIALLY_PAID'],
      );
      await this.event(
        m,
        id,
        'PAYMENT_RECORDED',
        user.userId,
        String(r[0].status),
        String(r[0].status),
      );
      return this.record(m, user, id);
    });
  }
  async block(user: AuthUserContext, roomId: string, d: SpaceBlockDto) {
    const [a, b] = this.range(d.startAt, d.endAt);
    return this.db.transaction(async (m) => {
      const room = await this.lockRoom(m, roomId);
      this.authorize(user, String(room.branch_id), true);
      if (await this.conflict(m, roomId, a, b, undefined, 1, true))
        throw new ConflictException(
          'An active booking or block overlaps this period.',
        );
      const rows = await m.query(
        `INSERT INTO reservation_space_blocks (room_id,start_at,end_at,reason,created_by)
        VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [roomId, a, b, d.reason.trim(), user.userId],
      );
      return rows[0];
    });
  }
  async settings(user: AuthUserContext, branchId: string) {
    this.authorize(user, branchId);
    const rows = await this.db.query<Row[]>(
      `SELECT auto_confirm AS "autoConfirm",min_advance_minutes AS "minAdvanceMinutes",
      max_advance_days AS "maxAdvanceDays",default_duration_minutes AS "defaultDurationMinutes",
      to_char(open_time,'HH24:MI') AS "openTime",to_char(close_time,'HH24:MI') AS "closeTime",
      allowed_days AS "allowedDays"
      FROM reservation_settings WHERE branch_id=$1`,
      [branchId],
    );
    return (
      rows[0] ?? {
        autoConfirm: false,
        minAdvanceMinutes: 0,
        maxAdvanceDays: 365,
        defaultDurationMinutes: 60,
        openTime: '07:00',
        closeTime: '19:00',
        allowedDays: [1, 2, 3, 4, 5, 6],
      }
    );
  }
  async saveSettings(
    user: AuthUserContext,
    branchId: string,
    d: ReservationSettingsDto,
  ) {
    this.authorize(user, branchId, true);
    await this.db.query(
      `INSERT INTO reservation_settings (branch_id,auto_confirm,min_advance_minutes,max_advance_days,default_duration_minutes,open_time,close_time,allowed_days,updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(branch_id) DO UPDATE SET auto_confirm=EXCLUDED.auto_confirm,
      min_advance_minutes=EXCLUDED.min_advance_minutes,max_advance_days=EXCLUDED.max_advance_days,
      default_duration_minutes=EXCLUDED.default_duration_minutes,open_time=EXCLUDED.open_time,
      close_time=EXCLUDED.close_time,allowed_days=EXCLUDED.allowed_days,
      updated_by=EXCLUDED.updated_by,updated_at=now()`,
      [
        branchId,
        d.autoConfirm,
        d.minAdvanceMinutes,
        d.maxAdvanceDays,
        d.defaultDurationMinutes,
        d.openTime,
        d.closeTime,
        d.allowedDays,
        user.userId,
      ],
    );
    return this.settings(user, branchId);
  }
  async summary(user: AuthUserContext, branchId?: string): Promise<ReservationSummary> {
    const ids = this.scope(user, branchId);
    const rows = await this.db.query<Row[]>(
      `SELECT
      count(*) FILTER (WHERE (start_date_time AT TIME ZONE 'Asia/Manila')::date=(now() AT TIME ZONE 'Asia/Manila')::date)::int AS today,
      count(*) FILTER (WHERE start_date_time>now() AND status IN ('PENDING','CONFIRMED'))::int AS upcoming,
      count(*) FILTER (WHERE status='PENDING')::int AS pending,
      (SELECT count(*)::int FROM reservation_payment_submissions payment_submission
        JOIN reservations payment_reservation ON payment_reservation.id=payment_submission.reservation_id
        WHERE payment_submission.verification_status='AWAITING_VERIFICATION'
          AND ($1::varchar[] IS NULL OR payment_reservation.branch_id=ANY($1))) AS "awaitingPaymentVerification",
      count(*) FILTER (WHERE status='CHECKED_IN')::int AS "checkedIn",
      count(*) FILTER (WHERE status='COMPLETED')::int AS completed
      FROM reservations WHERE ($1::varchar[] IS NULL OR branch_id=ANY($1))`,
      [ids ?? null],
    );
    const spaces = await this.db.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM rooms room
      WHERE room.is_active AND room.status NOT IN ('MAINTENANCE','INACTIVE')
        AND ($1::varchar[] IS NULL OR room.branch_id=ANY($1))
        AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.room_id=room.id
          AND r.status=ANY($2::varchar[]) AND r.start_date_time < now() AND r.end_date_time > now())
        AND NOT EXISTS (SELECT 1 FROM reservation_space_blocks b WHERE b.room_id=room.id
          AND b.start_at < now() AND b.end_at > now())`,
      [ids ?? null, active],
    );
    const summary = rows[0] ?? {};
    return {
      today: Number(summary.today ?? 0),
      upcoming: Number(summary.upcoming ?? 0),
      pending: Number(summary.pending ?? 0),
      awaitingPaymentVerification: Number(summary.awaitingPaymentVerification ?? 0),
      checkedIn: Number(summary.checkedIn ?? 0),
      completed: Number(summary.completed ?? 0),
      availableSpaces: Number(spaces[0]?.count ?? 0),
    };
  }
  async listAppointments(user: AuthUserContext, q: ReservationAppointmentQueryDto) {
    const ids = this.scope(user, q.branchId);
    const [from, to] = this.range(
      q.from ?? new Date(Date.now() - 86400000).toISOString(),
      q.to ?? new Date(Date.now() + 60 * 86400000).toISOString(),
      93,
    );
    return this.db.query<Row[]>(`SELECT a.id,a.reference,a.branch_id AS "branchId",b.name AS "branchName",
      a.appointment_type AS "appointmentType",a.status,a.start_at AS "startAt",a.end_at AS "endAt",
      a.customer_name AS "customerName",a.customer_email AS "customerEmail",a.customer_phone AS "customerPhone",
      a.visitor_count AS "visitorCount",a.room_id AS "roomId",room.name AS "roomName",
      a.assigned_staff_id AS "assignedStaffId",staff.name AS "assignedStaffName",a.notes,a.source
      FROM reservation_appointments a JOIN branches b ON b.id=a.branch_id
      LEFT JOIN rooms room ON room.id=a.room_id LEFT JOIN users staff ON staff.id=a.assigned_staff_id
      WHERE a.start_at<$5 AND a.end_at>$4 AND ($1::varchar[] IS NULL OR a.branch_id=ANY($1))
        AND ($2::varchar IS NULL OR a.status=$2) AND ($3::varchar IS NULL OR a.appointment_type=$3)
      ORDER BY a.start_at,a.id LIMIT 5000`, [ids ?? null, q.status ?? null, q.appointmentType ?? null, from, to]);
  }
  private async appointmentRecord(m: EntityManager, id: string, user?: AuthUserContext) {
    const [record] = await m.query<Row[]>(`SELECT a.id,a.reference,a.branch_id AS "branchId",b.name AS "branchName",
      a.appointment_type AS "appointmentType",a.status,a.start_at AS "startAt",a.end_at AS "endAt",
      a.customer_name AS "customerName",a.customer_email AS "customerEmail",a.customer_phone AS "customerPhone",
      a.visitor_count AS "visitorCount",a.room_id AS "roomId",room.name AS "roomName",
      a.assigned_staff_id AS "assignedStaffId",staff.name AS "assignedStaffName",a.notes,a.source,
      a.created_at AS "createdAt",a.updated_at AS "updatedAt"
      FROM reservation_appointments a JOIN branches b ON b.id=a.branch_id
      LEFT JOIN rooms room ON room.id=a.room_id LEFT JOIN users staff ON staff.id=a.assigned_staff_id WHERE a.id=$1`, [id]);
    if (!record) throw new NotFoundException('Appointment not found.');
    if (user) this.authorize(user, String(record.branchId));
    const events = await m.query<Row[]>(`SELECT action,previous_status AS "previousStatus",
      new_status AS "newStatus",reason,created_at AS "createdAt" FROM reservation_appointment_events
      WHERE appointment_id=$1 ORDER BY created_at,id`, [id]);
    return { record, events };
  }
  async appointmentDetail(user: AuthUserContext, id: string) {
    return this.appointmentRecord(this.db.manager, id, user);
  }
  private async saveAppointment(
    m: EntityManager,
    d: ReservationAppointmentDto | PublicReservationAppointmentDto,
    source: 'INTERNAL' | 'PUBLIC_PORTAL',
    actorId: string | null,
    idempotencyKey?: string,
    publicPayloadHash?: string,
  ) {
    const [start, end] = this.range(d.startAt, d.endAt, 1);
    if (start.getTime() < Date.now() - 60000) throw new BadRequestException('Past appointments are not allowed.');
    const publicCondition = source === 'PUBLIC_PORTAL' ? ` AND ${publicReservationBranch('b')}` : '';
    const [branch] = await m.query<Array<{ id: string }>>(
      `SELECT b.id FROM branches b WHERE b.id=$1 AND b.is_active${publicCondition}`, [d.branchId],
    );
    if (!branch) throw new BadRequestException('Choose an active branch that accepts appointments.');
    const [settings] = await m.query<Row[]>('SELECT * FROM reservation_settings WHERE branch_id=$1', [d.branchId]);
    this.enforceBookingWindow(settings, start, end);
    if (start.getTime() < Date.now() + Number(settings?.min_advance_minutes ?? 0) * 60000)
      throw new BadRequestException('More advance notice is required.');
    if (start.getTime() > Date.now() + Number(settings?.max_advance_days ?? 365) * 86400000)
      throw new BadRequestException('Appointment is too far in advance.');

    let roomId: string | null = null;
    const requestedRoomId = 'roomId' in d ? d.roomId : undefined;
    if (requestedRoomId) {
      const room = await this.lockRoom(m, requestedRoomId);
      if (String(room.branch_id) !== d.branchId || !room.is_active || ['MAINTENANCE','INACTIVE'].includes(String(room.status)))
        throw new BadRequestException('Choose an active room in the selected branch.');
      if (d.visitorCount > Number(room.capacity)) throw new BadRequestException('Visitor count exceeds the assigned room capacity.');
      if (+end - +start < Number(room.min_minutes) * 60000 || +end - +start > Number(room.max_minutes) * 60000)
        throw new BadRequestException('Appointment duration is outside the assigned room limits.');
      if (await this.conflict(m, requestedRoomId, start, end, undefined, d.visitorCount))
        throw new ConflictException('The assigned room is already reserved or blocked for this period.');
      roomId = requestedRoomId;
    }
    const staffId = 'assignedStaffId' in d ? d.assignedStaffId ?? null : null;
    if (staffId) {
      const [staff] = await m.query<Array<{ id: string }>>(
        `SELECT id FROM users WHERE id=$1 AND branch_id=$2 AND status='ACTIVE'`, [staffId, d.branchId],
      );
      if (!staff) throw new BadRequestException('Choose active staff assigned to this branch.');
    }
    const id = randomUUID();
    const reference = `APT-${Date.now().toString(36).toUpperCase()}-${id.slice(0,8).toUpperCase()}`;
    await m.query(`INSERT INTO reservation_appointments(id,reference,idempotency_key,public_payload_hash,branch_id,
      appointment_type,customer_name,customer_email,customer_phone,start_at,end_at,visitor_count,assigned_staff_id,
      room_id,notes,status,source,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'PENDING',$16,$17)`,
    [id,reference,idempotencyKey ?? null,publicPayloadHash ?? null,
      d.branchId,d.appointmentType,d.customerName,d.customerEmail,d.customerPhone,start,end,d.visitorCount,staffId,
      roomId,d.notes?.trim() || null,source,actorId]);
    await m.query(`INSERT INTO reservation_appointment_events(appointment_id,action,actor_id,new_status,reason)
      VALUES($1,'CREATED',$2,'PENDING',$3)`, [id,actorId,source === 'PUBLIC_PORTAL' ? 'Public appointment request' : null]);
    return id;
  }
  async createAppointment(user: AuthUserContext, d: ReservationAppointmentDto) {
    this.authorize(user,d.branchId,true);
    return this.db.transaction(async (m) => {
      const id = await this.saveAppointment(m,d,'INTERNAL',user.userId);
      return this.appointmentRecord(m,id,user);
    });
  }
  async createPublicAppointment(d: PublicReservationAppointmentDto) {
    const payloadHash = createHash('sha256').update(JSON.stringify({
      branchId:d.branchId,appointmentType:d.appointmentType,customerName:d.customerName,
      customerEmail:d.customerEmail,customerPhone:d.customerPhone,startAt:d.startAt,endAt:d.endAt,
      visitorCount:d.visitorCount,notes:d.notes ?? '',termsVersion:d.termsVersion,
    })).digest('hex');
    return this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[d.idempotencyKey]);
      const [existing] = await m.query<Array<{ id: string; public_payload_hash: string }>>(
        'SELECT id,public_payload_hash FROM reservation_appointments WHERE idempotency_key=$1',[d.idempotencyKey],
      );
      if (existing) {
        if (existing.public_payload_hash !== payloadHash)
          throw new ConflictException('This appointment submission key was already used for different details.');
        const { record } = await this.appointmentRecord(m,existing.id);
        return { reference:record.reference,status:record.status,appointmentType:record.appointmentType,startAt:record.startAt,endAt:record.endAt,branchName:record.branchName };
      }
      const id = await this.saveAppointment(m,d,'PUBLIC_PORTAL',null,d.idempotencyKey,payloadHash);
      const { record } = await this.appointmentRecord(m,id);
      return { reference:record.reference,status:record.status,appointmentType:record.appointmentType,startAt:record.startAt,endAt:record.endAt,branchName:record.branchName };
    });
  }
  async transitionAppointment(user: AuthUserContext,id: string,action: string,reason?: string) {
    const next: Record<string,Record<string,string>> = {
      confirm:{PENDING:'CONFIRMED'},cancel:{PENDING:'CANCELLED',CONFIRMED:'CANCELLED'},
      complete:{CONFIRMED:'COMPLETED'},'no-show':{CONFIRMED:'NO_SHOW'},
    };
    const result = await this.db.transaction(async (m) => {
      const [appointment] = await m.query<Row[]>('SELECT * FROM reservation_appointments WHERE id=$1 FOR UPDATE',[id]);
      if (!appointment) throw new NotFoundException('Appointment not found.');
      this.authorize(user,String(appointment.branch_id),true);
      const status=String(appointment.status),target=next[action]?.[status];
      if (!target) throw new ConflictException('Appointment action is unavailable for its current status.');
      if (action==='cancel' && !reason?.trim()) throw new BadRequestException('A cancellation reason is required.');
      await m.query('UPDATE reservation_appointments SET status=$2,updated_at=now() WHERE id=$1',[id,target]);
      await m.query(`INSERT INTO reservation_appointment_events(appointment_id,action,actor_id,previous_status,new_status,reason)
        VALUES($1,$2,$3,$4,$5,$6)`,[id,action.toUpperCase(),user.userId,status,target,reason?.trim()||null]);
      return this.appointmentRecord(m,id,user);
    });
    return result;
  }
  async report(
    user: AuthUserContext,
    from: string,
    to: string,
    branchId?: string,
  ) {
    const ids = this.scope(user, branchId),
      [a, b] = this.range(from, to);
    return this.db.query(
      `SELECT br.name AS branch,'Reservations' AS category,count(*)::int AS total,
      count(*) FILTER(WHERE r.status='CONFIRMED')::int AS confirmed,
      count(*) FILTER(WHERE r.status='CANCELLED')::int AS cancelled,
      count(*) FILTER(WHERE r.status='NO_SHOW')::int AS "noShow",
      COALESCE(sum(r.amount) FILTER(WHERE r.status NOT IN ('CANCELLED','REJECTED')),0)::float AS "bookedValue",
      (COALESCE(sum(p.paid),0)-COALESCE(sum(f.refunded),0))::float AS "recordedPayments",
      COALESCE(sum(f.refunded),0)::float AS "refundedPayments"
      FROM reservations r JOIN branches br ON br.id=r.branch_id
      LEFT JOIN (SELECT reservation_id,sum(amount) AS paid FROM reservation_payments GROUP BY reservation_id) p ON p.reservation_id=r.id
      LEFT JOIN (SELECT reservation_id,sum(amount) AS refunded FROM reservation_payment_refunds GROUP BY reservation_id) f ON f.reservation_id=r.id
      WHERE r.start_date_time >= $2 AND r.start_date_time < $3 AND ($1::varchar[] IS NULL OR r.branch_id=ANY($1))
      GROUP BY br.name ORDER BY total DESC,br.name`,
      [ids ?? null, a, b],
    );
  }
  async salesReport(
    user: AuthUserContext,
    query: ReservationSalesReportQueryDto,
  ): Promise<ReservationSalesReportResult> {
    const ids = this.scope(user, query.branchId);
    const maxDays = query.period === 'month' ? 31 : query.period === 'week' ? 7 : 1;
    const [from, to] = this.range(query.from, query.to, maxDays);
    const scopeParams = [ids ?? null, from, to];
    const ledgerCte = `WITH ledger_entries AS (
      SELECT p.id::text AS id,'PAYMENT'::text AS transaction_type,p.reservation_id,p.created_at AS transaction_at,
        p.amount,p.method,p.reference AS transaction_reference
      FROM reservation_payments p
      UNION ALL
      SELECT f.id::text AS id,'REFUND'::text AS transaction_type,f.reservation_id,f.created_at AS transaction_at,
        -f.amount AS amount,'REFUND'::text AS method,f.reference AS transaction_reference
      FROM reservation_payment_refunds f
    )`;
    const scopedLedger = `FROM ledger_entries t
      JOIN reservations r ON r.id=t.reservation_id
      JOIN branches b ON b.id=r.branch_id
      LEFT JOIN rooms room ON room.id=r.room_id
      WHERE t.transaction_at >= $2 AND t.transaction_at < $3
        AND ($1::varchar[] IS NULL OR r.branch_id=ANY($1))`;
    const [summaryRows, dailyRows, records] = await Promise.all([
      this.db.query<Row[]>(`${ledgerCte}
        SELECT COALESCE(sum(t.amount) FILTER(WHERE t.transaction_type='PAYMENT'),0)::float AS "grossSales",
          COALESCE(sum(-t.amount) FILTER(WHERE t.transaction_type='REFUND'),0)::float AS refunds,
          COALESCE(sum(t.amount),0)::float AS "netSales",
          count(*)::int AS "transactionCount",
          count(*) FILTER(WHERE t.transaction_type='PAYMENT')::int AS "paymentCount",
          count(*) FILTER(WHERE t.transaction_type='REFUND')::int AS "refundCount",
          count(DISTINCT r.id)::int AS "reservationCount"
        ${scopedLedger}`,
      scopeParams),
      this.db.query<Row[]>(`${ledgerCte}
        SELECT (t.transaction_at AT TIME ZONE 'Asia/Manila')::date::text AS date,
          COALESCE(sum(t.amount) FILTER(WHERE t.transaction_type='PAYMENT'),0)::float AS "grossSales",
          COALESCE(sum(-t.amount) FILTER(WHERE t.transaction_type='REFUND'),0)::float AS refunds,
          COALESCE(sum(t.amount),0)::float AS "netSales",
          count(*)::int AS "transactionCount"
        ${scopedLedger}
        GROUP BY (t.transaction_at AT TIME ZONE 'Asia/Manila')::date
        ORDER BY (t.transaction_at AT TIME ZONE 'Asia/Manila')::date`,
      scopeParams),
      this.db.query<Row[]>(`${ledgerCte}
        SELECT t.id,t.transaction_type AS "transactionType",r.id AS "reservationId",r.reference,
          t.transaction_at AS "transactionAt",b.name AS "branchName",room.name AS "spaceName",
          r.customer_name AS "customerName",t.method,t.transaction_reference AS "transactionReference",
          t.amount::float AS amount,r.amount::float AS "reservationAmount",r.payment_status AS "paymentStatus"
        ${scopedLedger}
        ORDER BY t.transaction_at DESC,t.id DESC LIMIT $4 OFFSET $5`,
      [...scopeParams, query.pageSize, (query.page - 1) * query.pageSize]),
    ]);
    const summary = summaryRows[0] ?? {};
    const number = (value: unknown) => Number(value ?? 0);
    return {
      period: query.period,
      summary: {
        grossSales: number(summary.grossSales),
        refunds: number(summary.refunds),
        netSales: number(summary.netSales),
        transactionCount: number(summary.transactionCount),
        paymentCount: number(summary.paymentCount),
        refundCount: number(summary.refundCount),
        reservationCount: number(summary.reservationCount),
      },
      dailyBreakdown: dailyRows.map((row) => ({
        date: String(row.date),
        grossSales: number(row.grossSales),
        refunds: number(row.refunds),
        netSales: number(row.netSales),
        transactionCount: number(row.transactionCount),
      })),
      records: records.map((row) => ({
        id: String(row.id),
        transactionType: row.transactionType === 'REFUND' ? 'REFUND' : 'PAYMENT',
        reservationId: String(row.reservationId),
        reference: nullableText(row.reference),
        transactionAt: row.transactionAt instanceof Date
          ? row.transactionAt.toISOString()
          : String(row.transactionAt),
        branchName: String(row.branchName),
        spaceName: nullableText(row.spaceName),
        customerName: nullableText(row.customerName),
        method: String(row.method),
        transactionReference: nullableText(row.transactionReference),
        amount: number(row.amount),
        reservationAmount: number(row.reservationAmount),
        paymentStatus: String(row.paymentStatus),
      })),
      totalRecords: number(summary.transactionCount),
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
