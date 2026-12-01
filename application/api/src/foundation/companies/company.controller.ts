import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, ValidationPipe } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.context.js';
import { selectedBranchScope } from '../auth/branch-scope.js';
import { AssignCompanyDto, BranchModuleDto, CompanyModuleDto, CreateCompanyDto, UpdateCompanyDto } from './company.dto.js';
import { CompanyService } from './company.service.js';
import { AuthService } from '../auth/auth.service.js';
import { CompanyAccessDto } from './company.dto.js';

const validated = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

@Controller('companies')
export class CompanyController {
  constructor(private readonly companies: CompanyService, private readonly auth: AuthService) {}

  private user(request: AuthenticatedRequest) {
    if (!request.user) throw new ForbiddenException('Authentication required');
    return request.user;
  }

  private admin(request: AuthenticatedRequest) {
    const user = this.user(request);
    if (user.role !== 'SUPER_ADMIN') throw new ForbiddenException('Company administration requires Super Admin.');
    return user;
  }

  private async accessibleIds(request: AuthenticatedRequest) {
    const user = this.user(request);
    if (user.role === 'SUPER_ADMIN') return undefined;
    const selected = selectedBranchScope(user);
    if (selected === undefined || !selected.length) return [];
    // Company membership alone does not grant all branches. Existing selected
    // branch access remains the upper bound for company visibility.
    const rows = await this.companies.accessibleFromBranches(selected);
    return rows;
  }

  private async assertView(request: AuthenticatedRequest, companyId: string) {
    const allowed = await this.accessibleIds(request);
    if (allowed && !allowed.includes(companyId)) throw new ForbiddenException('Company access denied');
  }

  @Get()
  async list(@Req() request: AuthenticatedRequest, @Query('search') search = '', @Query('status') status = 'ALL', @Query('page') rawPage = '1', @Query('pageSize') rawPageSize = '20') {
    if (!['ALL','ACTIVE','INACTIVE'].includes(status)) throw new BadRequestException('Invalid status filter');
    const page = Number(rawPage);
    if (!Number.isInteger(page) || page < 1) throw new BadRequestException('Invalid page');
    const pageSize = Number(rawPageSize);
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('Invalid page size');
    if (search.length > 200) throw new BadRequestException('Search is too long');
    return { success: true, data: await this.companies.list(search, status, page, pageSize, await this.accessibleIds(request)) };
  }

  @Get('unmapped-branches')
  async unmapped(@Req() request: AuthenticatedRequest) {
    this.admin(request);
    return { success: true, data: await this.companies.unmappedBranches() };
  }

  @Get(':id')
  async get(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    await this.assertView(request, id);
    return { success: true, data: await this.companies.get(id) };
  }

  @Get(':id/modules')
  async modules(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Query('branchId') branchId?: string) {
    await this.assertView(request, id);
    await this.companies.get(id);
    return { success: true, data: await this.companies.modules(id, branchId) };
  }

  @Get(':id/access')
  async userAccess(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Query('search') search = '') {
    this.admin(request);
    if (search.length > 100) throw new BadRequestException('Search is too long');
    return { success: true, data: await this.companies.userAccess(id, search.trim()) };
  }

  @Patch(':id/access/:userId')
  async setUserAccess(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Param('userId') userId: string,
    @Body(validated) input: CompanyAccessDto) {
    const user = this.admin(request);
    const result = await this.companies.setUserAccess(id,userId,input.allowed,user.userId);
    await this.auth.revokeSessionsForUser(userId);
    return { success: true, data: result };
  }

  @Get(':id/modules/:moduleKey/impact')
  async moduleImpact(@Req() request: AuthenticatedRequest, @Param('id') id: string,
    @Param('moduleKey') moduleKey: string, @Query('branchId') branchId?: string) {
    this.admin(request);
    return { success: true, data: await this.companies.moduleImpact(id,moduleKey,branchId) };
  }

  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body(validated) input: CreateCompanyDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.create(input, user.userId) };
  }

  @Patch(':id')
  async update(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body(validated) input: UpdateCompanyDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.update(id, input, user.userId) };
  }

  @Patch(':id/modules/:moduleKey')
  async companyModule(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Param('moduleKey') moduleKey: string, @Body(validated) input: CompanyModuleDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.setCompanyModule(id,moduleKey,input.state,input.expectedVersion,user.userId) };
  }

  @Patch('branches/:branchId/company')
  async assignBranch(@Req() request: AuthenticatedRequest, @Param('branchId') branchId: string, @Body(validated) input: AssignCompanyDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.assignUnmappedBranch(branchId,input.companyId,user.userId) };
  }

  @Patch('branches/:branchId/modules/:moduleKey')
  async branchModule(@Req() request: AuthenticatedRequest, @Param('branchId') branchId: string, @Param('moduleKey') moduleKey: string, @Body(validated) input: BranchModuleDto) {
    const user = this.admin(request);
    return { success: true, data: await this.companies.setBranchModule(branchId,moduleKey,input.state,input.expectedVersion,user.userId) };
  }
}
