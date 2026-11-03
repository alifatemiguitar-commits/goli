import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { UsersService } from './users.service';
import {
  AllowTenantStatuses,
  CurrentUser,
  RequireFeature,
  RequirePermissions,
  RequestContextUser,
} from '../../shared/decorators/auth.decorators';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { TenantStatusGuard } from '../../shared/guards/tenant-status.guard';
import { SubscriptionGuard } from '../../shared/guards/subscription.guard';
import { FeatureGuard } from '../../shared/guards/feature.guard';
import { PermissionGuard } from '../../shared/guards/permission.guard';
import { DataScopeGuard } from '../../shared/guards/data-scope.guard';

class CreateUserDto {
  @IsString()
  @MinLength(3)
  displayName!: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString({ each: true })
  roleIds?: string[];

  @IsOptional()
  @IsString()
  greenhouseId?: string;
}

@Controller('users')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('settings.users')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('q') q?: string,
  ) {
    return this.users.list(ctx.tenantId, { page, pageSize, q });
  }

  @Post()
  @RequireFeature('user_management.enabled')
  @RequirePermissions('settings.users')
  @AllowTenantStatuses('trialing', 'active')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateUserDto) {
    return this.users.create(ctx.tenantId, dto);
  }
}
