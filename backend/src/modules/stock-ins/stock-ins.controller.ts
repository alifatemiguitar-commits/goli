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
import { StockInsService } from './stock-ins.service';
import { CreateStockInDto } from './dto/create-stock-in.dto';
import { CreateWastageDto } from './dto/create-wastage.dto';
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

@Controller()
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
export class StockInsController {
  constructor(private readonly stockIns: StockInsService) {}

  // ---------- ورود گل ----------
  @Get('stock-ins')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('stockin.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('greenhouseId') greenhouseId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.stockIns.list(ctx.tenantId, { page, pageSize, greenhouseId, from, to });
  }

  @Get('stock-ins/:id')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('stockin.view')
  detail(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.stockIns.detail(ctx.tenantId, id);
  }

  @Post('stock-ins')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('stockin.create')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('ورود گل با موفقیت ثبت شد و موجودی به‌روزرسانی شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateStockInDto) {
    return this.stockIns.create(ctx.tenantId, ctx.userId, dto);
  }

  @Delete('stock-ins/:id')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('stockin.delete')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('رکورد ورود حذف شد و موجودی برگشت داده شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.stockIns.remove(ctx.tenantId, ctx.userId, id);
  }

  // ---------- خرابی ----------
  @Get('wastages')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('stockin.view')
  listWastages(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.stockIns.listWastages(ctx.tenantId, { page, pageSize, from, to });
  }

  @Post('wastages')
  @RequireFeature('stockin.enabled')
  @RequirePermissions('wastage.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('خرابی ثبت شد و از موجودی کم شد')
  createWastage(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateWastageDto) {
    return this.stockIns.createWastage(ctx.tenantId, ctx.userId, dto);
  }
}
