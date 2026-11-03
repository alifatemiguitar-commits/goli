import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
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

class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEnum(['cash', 'credit', 'mixed'])
  customerType?: 'cash' | 'credit' | 'mixed';

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

@Controller('customers')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('allcustomers.enabled')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions('customer.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('q') q?: string,
    @Query('customerType') customerType?: string,
    @Query('onlyDebtors') onlyDebtors?: string,
  ) {
    return this.customers.list(ctx.tenantId, { page, pageSize, q, customerType, onlyDebtors });
  }

  @Get(':id')
  @RequirePermissions('customer.view')
  detail(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.customers.detail(ctx.tenantId, id);
  }

  @Post()
  @RequirePermissions('customer.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('مشتری با موفقیت ایجاد شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateCustomerDto) {
    return this.customers.create(ctx.tenantId, dto);
  }

  @Patch(':id')
  @RequirePermissions('customer.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('اطلاعات مشتری به‌روزرسانی شد')
  update(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customers.update(ctx.tenantId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('customer.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('مشتری حذف شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.customers.remove(ctx.tenantId, id);
  }
}
