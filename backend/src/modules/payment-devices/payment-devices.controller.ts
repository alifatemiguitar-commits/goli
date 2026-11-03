import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PaymentDevicesService } from './payment-devices.service';
import {
  CreateBankCardDto,
  CreateCardReaderDto,
  ToggleActiveDto,
} from './dto/payment-devices.dto';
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
@RequireFeature('cardreaders.enabled')
export class PaymentDevicesController {
  constructor(private readonly devices: PaymentDevicesService) {}

  // ---------- کارتخوان‌ها ----------
  @Get('card-readers')
  @RequirePermissions('cardreader.manage')
  listCardReaders(@CurrentUser() ctx: RequestContextUser) {
    return this.devices.listCardReaders(ctx.tenantId);
  }

  @Post('card-readers')
  @RequirePermissions('cardreader.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('کارتخوان ثبت شد')
  createCardReader(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateCardReaderDto) {
    return this.devices.createCardReader(ctx.tenantId, dto);
  }

  @Patch('card-readers/:id')
  @RequirePermissions('cardreader.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('وضعیت کارتخوان تغییر کرد')
  toggleCardReader(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: ToggleActiveDto,
  ) {
    return this.devices.toggleCardReader(ctx.tenantId, id, dto.isActive);
  }

  // ---------- کارت‌های بانکی ----------
  @Get('bank-cards')
  @RequirePermissions('cardreader.manage')
  listBankCards(@CurrentUser() ctx: RequestContextUser) {
    return this.devices.listBankCards(ctx.tenantId);
  }

  @Post('bank-cards')
  @RequirePermissions('cardreader.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('کارت بانکی ثبت شد')
  createBankCard(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateBankCardDto) {
    return this.devices.createBankCard(ctx.tenantId, dto);
  }

  @Patch('bank-cards/:id')
  @RequirePermissions('cardreader.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('وضعیت کارت بانکی تغییر کرد')
  toggleBankCard(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: ToggleActiveDto,
  ) {
    return this.devices.toggleBankCard(ctx.tenantId, id, dto.isActive);
  }
}
