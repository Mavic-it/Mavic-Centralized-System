import { Transform, Type } from 'class-transformer';
import { Equals, IsEmail, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const appointmentTypes = ['INQUIRY','OCULAR','OFFICE_VISIT','FACILITY_TOUR','CLIENT_CONSULTATION','OTHER'] as const;
const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class ReservationAppointmentQueryDto {
  @IsOptional() @IsString() @MaxLength(100) branchId?: string;
  @IsOptional() @IsIn(['PENDING','CONFIRMED','CANCELLED','COMPLETED','NO_SHOW']) status?: string;
  @IsOptional() @IsIn(appointmentTypes) appointmentType?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}

export class ReservationAppointmentDto {
  @IsString() @MinLength(1) @MaxLength(100) branchId!: string;
  @IsIn(appointmentTypes) appointmentType!: string;
  @IsString() @MinLength(2) @MaxLength(200) @Transform(trim) customerName!: string;
  @IsEmail() @MaxLength(320) @Transform(({value}) => typeof value === 'string' ? value.trim().toLowerCase() : value) customerEmail!: string;
  @IsString() @MinLength(8) @MaxLength(50) @Transform(trim) customerPhone!: string;
  @IsISO8601() startAt!: string;
  @IsISO8601() endAt!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) visitorCount!: number;
  @IsOptional() @IsString() @MaxLength(100) assignedStaffId?: string;
  @IsOptional() @IsString() @MaxLength(100) roomId?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class PublicReservationAppointmentDto {
  @IsString() @MinLength(1) @MaxLength(100) branchId!: string;
  @IsIn(appointmentTypes) appointmentType!: string;
  @IsString() @MinLength(2) @MaxLength(200) @Transform(trim) customerName!: string;
  @IsEmail() @MaxLength(320) @Transform(({value}) => typeof value === 'string' ? value.trim().toLowerCase() : value) customerEmail!: string;
  @IsString() @MinLength(8) @MaxLength(50) @Transform(trim) customerPhone!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/) startAt!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/) endAt!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) visitorCount!: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @Equals('2026-11-v1') termsVersion!: string;
  @Equals(true) acceptedTerms!: boolean;
  @IsUUID('4') idempotencyKey!: string;
  @IsOptional() @Equals('') website?: string;
}

export class ReservationAppointmentTransitionDto {
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
