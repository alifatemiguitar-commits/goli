import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TransportCostsService } from './transport-costs.service';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';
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

@Controller('transport-costs')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('transport.enabled')
export class TransportCostsController {
  constructor(private readonly transportCosts: TransportCostsService) {}

  @Get()
  @RequirePermissions('transport.manage')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.transportCosts.list(ctx.tenantId, { page, pageSize, from, to });
  }

  @Post()
  @RequirePermissions('transport.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('کرایه حمل ثبت شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateTransportCostDto) {
    return this.transportCosts.create(ctx.tenantId, ctx.userId, dto);
  }

  @Delete(':id')
  @RequirePermissions('transport.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('رکورد کرایه حذف شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.transportCosts.remove(ctx.tenantId, ctx.userId, id);
  }
}
