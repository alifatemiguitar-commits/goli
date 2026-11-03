import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import {
  CloseDayDto,
  DailyAccountingQueryDto,
  RangeQueryDto,
  TopProductsQueryDto,
} from './dto/reports.dto';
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

@Controller('reports')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('daily-accounting')
  @RequireFeature('accounting.enabled')
  @RequirePermissions('accounting.view')
  dailyAccounting(@CurrentUser() ctx: RequestContextUser, @Query() q: DailyAccountingQueryDto) {
    return this.reports.dailyAccounting(ctx.tenantId, q.date);
  }

  @Post('daily-accounting/close')
  @RequireFeature('accounting.enabled')
  @RequirePermissions('accounting.print')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('صندوق روز بسته شد')
  closeDay(@CurrentUser() ctx: RequestContextUser, @Body() dto: CloseDayDto) {
    return this.reports.closeDay(ctx.tenantId, ctx.userId, dto.date);
  }

  @Get('sales-summary')
  @RequireFeature('reports.basic')
  @RequirePermissions('report.view')
  salesSummary(@CurrentUser() ctx: RequestContextUser, @Query() q: RangeQueryDto) {
    return this.reports.salesSummary(ctx.tenantId, q.from, q.to);
  }

  @Get('top-products')
  @RequireFeature('reports.basic')
  @RequirePermissions('report.view')
  topProducts(@CurrentUser() ctx: RequestContextUser, @Query() q: TopProductsQueryDto) {
    return this.reports.topProducts(ctx.tenantId, q.from, q.to, q.limit ?? 10);
  }

  @Get('sellers')
  @RequireFeature('reports.advanced')
  @RequirePermissions('report.sellers')
  salesBySeller(@CurrentUser() ctx: RequestContextUser, @Query() q: RangeQueryDto) {
    return this.reports.salesBySeller(ctx.tenantId, q.from, q.to);
  }
}
