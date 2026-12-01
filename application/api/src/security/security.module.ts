import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from '../foundation/auth/auth.guard.js';
import { AuthorizationController } from './authorization/authorization.controller.js';
import { AuthorizationService } from './authorization/authorization.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { getDataSourceToken } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { EffectiveModuleService } from '../foundation/permissions/effective-module.service.js';

@Module({
  imports: [TypeOrmModule],
  controllers: [AuthorizationController],
  providers: [
    AuthorizationService,
    { provide: EffectiveModuleService, useFactory: (db: DataSource) => new EffectiveModuleService(db), inject: [getDataSourceToken()] },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AuthorizationService, EffectiveModuleService],
})
export class SecurityModule {}
