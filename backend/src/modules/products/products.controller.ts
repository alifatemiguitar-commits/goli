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
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ProductsService } from './products.service';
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
import { CreateProductDto } from './dto/create-product.dto';

class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller('products')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('products.enabled')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions('product.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('q') q?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.products.list(ctx.tenantId, { page, pageSize, q, isActive });
  }

  @Get(':id')
  @RequirePermissions('product.view')
  detail(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.products.detail(ctx.tenantId, id);
  }

  @Post()
  @RequirePermissions('product.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('محصول با موفقیت ایجاد شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateProductDto) {
    return this.products.create(ctx.tenantId, dto);
  }

  @Patch(':id')
  @RequirePermissions('product.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('اطلاعات محصول به‌روزرسانی شد')
  update(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(ctx.tenantId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('product.manage')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('محصول حذف شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.products.remove(ctx.tenantId, id);
  }
}
