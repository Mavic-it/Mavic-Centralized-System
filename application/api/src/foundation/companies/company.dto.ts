import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const nullable = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() || null : value;

export class CreateCompanyDto {
  @Transform(trim) @IsString() @Length(1, 200) name!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toUpperCase() : value)
  @IsString() @Length(2, 50) @Matches(/^[A-Z0-9][A-Z0-9_-]*$/) code!: string;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(120) businessType?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @Transform(nullable) @IsEmail() @MaxLength(320) email?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(1000) address?: string | null;
}

export class UpdateCompanyDto {
  @IsOptional() @Transform(trim) @IsString() @Length(1, 200) name?: string;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(120) businessType?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @Transform(nullable) @IsEmail() @MaxLength(320) email?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @Transform(nullable) @IsString() @MaxLength(1000) address?: string | null;
  @IsOptional() @IsIn(['ACTIVE','INACTIVE']) status?: 'ACTIVE' | 'INACTIVE';
}

export class CompanyModuleDto {
  @IsIn(['ENABLED','READ_ONLY','WIND_DOWN','DISABLED']) state!: 'ENABLED' | 'READ_ONLY' | 'WIND_DOWN' | 'DISABLED';
  @IsInt() @Min(0) expectedVersion!: number;
}

export class BranchModuleDto {
  @IsIn(['INHERIT','ENABLED','READ_ONLY','WIND_DOWN','DISABLED']) state!: 'INHERIT' | 'ENABLED' | 'READ_ONLY' | 'WIND_DOWN' | 'DISABLED';
  @IsInt() @Min(0) expectedVersion!: number;
}

export class AssignCompanyDto {
  @IsString() @Length(1, 100) companyId!: string;
}

export class CompanyAccessDto {
  @IsBoolean() allowed!: boolean;
}
