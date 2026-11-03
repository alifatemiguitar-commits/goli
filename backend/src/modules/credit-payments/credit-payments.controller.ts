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
import { CreditPaymentsService } from './credit-payments.service';
import { CreateCreditPaymentDto } from './dto/create-credit-payment.dto';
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

@Controller('credit-payments')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('credit.enabled')
export class CreditPaymentsController {
  constructor(private readonly creditPayments: CreditPaymentsService) {}

  @Get()
  @RequirePermissions('customer.viewDebt')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('customerId') customerId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.creditPayments.list(ctx.tenantId, { page, pageSize, customerId, from, to });
  }

  @Post()
  @RequirePermissions('creditpayment.create')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('دریافت نسیه ثبت شد و از بدهی مشتری کم شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateCreditPaymentDto) {
    return this.creditPayments.create(ctx.tenantId, ctx.userId, dto);
  }

  @Delete(':id')
  @RequirePermissions('creditpayment.delete')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('رکورد دریافت نسیه حذف شد و بدهی برگشت داده شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.creditPayments.remove(ctx.tenantId, ctx.userId, id);
  }
}
