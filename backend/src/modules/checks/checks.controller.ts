import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ChecksService } from './checks.service';
import { CreateCheckDto, UpdateCheckStatusDto } from './dto/checks.dto';
import {
  AllowTenantStatuses,
  CurrentUser,
  RequestContextUser,
  RequireFeature,
  RequirePermissions,
  ResponseMessage,
} from '../../shared/decorators/auth.decorators';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { TenantStatusGuard } from '../../shared/guards/tenant-status.guard';
import { SubscriptionGuard } from '../../shared/guards/subscription.guard';
import { FeatureGuard } from '../../shared/guards/feature.guard';
import { PermissionGuard } from '../../shared/guards/permission.guard';
import { DataScopeGuard } from '../../shared/guards/data-scope.guard';

@Controller('checks')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('checks.enabled')
export class ChecksController {
  constructor(private readonly checks: ChecksService) {}

  @Get()
  @RequirePermissions('check.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('status') status?: string,
    @Query('customerId') customerId?: string,
    @Query('dueSoonDays', new DefaultValuePipe(0), ParseIntPipe) dueSoonDays?: number,
  ) {
    return this.checks.list(ctx.tenantId, { page, pageSize, status, customerId, dueSoonDays });
  }

  @Post()
  @RequirePermissions('check.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('چک با موفقیت ثبت شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateCheckDto) {
    return this.checks.create(ctx.tenantId, ctx.userId, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('check.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('وضعیت چک به‌روزرسانی شد')
  updateStatus(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateCheckStatusDto,
  ) {
    return this.checks.updateStatus(ctx.tenantId, ctx.userId, id, dto);
  }
}
