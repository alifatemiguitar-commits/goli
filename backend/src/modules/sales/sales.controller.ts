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
  Req,
  UseGuards,
} from '@nestjs/common';
import { SalesService } from './sales.service';
import { CreateSaleInvoiceDto } from './dto/create-sale-invoice.dto';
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

@Controller('sale-invoices')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('sales.enabled')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  @RequirePermissions('sale.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Req() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('customerId') customerId?: string,
  ) {
    const scope = req.dataScope ?? { salesOwnOnly: false, salesTodayOnly: false };
    return this.sales.list(ctx.tenantId, ctx.userId, scope, { page, pageSize, from, to, customerId });
  }

  @Get(':id')
  @RequirePermissions('sale.view')
  detail(@CurrentUser() ctx: RequestContextUser, @Req() req: any, @Param('id') id: string) {
    const scope = req.dataScope ?? { salesOwnOnly: false, salesTodayOnly: false };
    return this.sales.detail(ctx.tenantId, ctx.userId, scope, id);
  }

  @Post()
  @RequirePermissions('sale.create')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('فاکتور فروش با موفقیت ثبت شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateSaleInvoiceDto) {
    return this.sales.create(ctx.tenantId, ctx.userId, dto);
  }

  @Delete(':id')
  @RequirePermissions('sale.delete')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('فاکتور حذف شد و موجودی برگشت داده شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.sales.remove(ctx.tenantId, ctx.userId, id);
  }
}
