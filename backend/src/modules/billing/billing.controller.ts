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
import { IsString } from 'class-validator';
import { BillingService } from './billing.service';
import {
  AllowSubscriptionStatuses,
  AllowTenantStatuses,
  CurrentUser,
  Public,
  RequestContextUser,
} from '../../shared/decorators/auth.decorators';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { TenantStatusGuard } from '../../shared/guards/tenant-status.guard';
import { SubscriptionGuard } from '../../shared/guards/subscription.guard';

class CheckoutDto {
  @IsString()
  planCode!: string;
}

@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  // ---- عمومی: لیست پلن‌ها ----
  @Public()
  @Get('plans')
  plans() {
    return this.billing.listPlans();
  }

  // ---- نیاز به login + tenant فعال/تعلیق‌نشده + هر وضعیت اشتراک ----
  @Get('subscriptions/current')
  @UseGuards(JwtAuthGuard, TenantStatusGuard)
  current(@CurrentUser() ctx: RequestContextUser) {
    return this.billing.currentSubscription(ctx.tenantId);
  }

  @Post('subscriptions/checkout')
  @UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard)
  @AllowTenantStatuses('trialing', 'active', 'past_due')
  @AllowSubscriptionStatuses('trialing', 'active', 'past_due', 'expired')
  checkout(@CurrentUser() ctx: RequestContextUser, @Body() dto: CheckoutDto) {
    return this.billing.checkout(ctx.tenantId, dto.planCode);
  }

  // ---- callback زرین‌پال (عمومی) ----
  @Public()
  @Get('payments/zarinpal/verify')
  verify(
    @Query('Authority') authority: string,
    @Query('Status') status: string,
  ) {
    return this.billing.verifyPayment(authority, status);
  }

  // ---- صورتحساب‌های tenant ----
  @Get('billing/invoices')
  @UseGuards(JwtAuthGuard, TenantStatusGuard)
  invoices(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    return this.billing.listInvoices(ctx.tenantId, page, pageSize);
  }
}
