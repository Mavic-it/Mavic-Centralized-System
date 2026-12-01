import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Query, Req, ValidationPipe } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import type { AuthenticatedRequest } from '../auth/auth.context.js';
import { CompanyService } from './company.service.js';

class AvailabilityDto { @IsBoolean() available!: boolean; }

@Controller('system/modules')
export class SystemModulesController {
  constructor(private readonly companies: CompanyService) {}

  private admin(request: AuthenticatedRequest) {
    if (request.user?.role !== 'SUPER_ADMIN') throw new ForbiddenException('System modules require Super Admin.');
    return request.user;
  }

  @Get()
  async list(@Req() request: AuthenticatedRequest, @Query('search') search = '', @Query('category') category = 'ALL', @Query('status') status = 'ALL') {
    this.admin(request);
    if (search.length > 100 || category.length > 80 || !['ALL','AVAILABLE','UNAVAILABLE'].includes(status))
      throw new BadRequestException('Invalid system module filter');
    return { success: true, data: await this.companies.systemModules(search.trim(),category,status) };
  }

  @Patch(':key/availability')
  async availability(@Req() request: AuthenticatedRequest, @Param('key') key: string,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })) input: AvailabilityDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.setSystemModuleAvailability(key,input.available,user.userId) };
  }
}
