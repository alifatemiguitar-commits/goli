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
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { GreenhousesService } from './greenhouses.service';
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
import { CreateGreenhouseDto } from './dto/create-greenhouse.dto';

class UpdateGreenhouseDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramChatId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  baleChatId?: string;

  @IsOptional()
  @IsString()
  status?: 'active' | 'inactive';
}

@Controller('greenhouses')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('greenhouses.enabled')
export class GreenhousesController {
  constructor(private readonly greenhouses: GreenhousesService) {}

  @Get()
  @RequirePermissions('greenhouse.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('q') q?: string,
    @Query('status') status?: string,
  ) {
    return this.greenhouses.list(ctx.tenantId, { page, pageSize, q, status });
  }

  @Get(':id')
  @RequirePermissions('greenhouse.view')
  detail(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.greenhouses.detail(ctx.tenantId, id);
  }

  @Post()
  @RequirePermissions('greenhouse.create')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('گلخانه با موفقیت ایجاد شد')
  create(@CurrentUser() ctx: RequestContextUser, @Body() dto: CreateGreenhouseDto) {
    return this.greenhouses.create(ctx.tenantId, dto);
  }

  @Patch(':id')
  @RequirePermissions('greenhouse.edit')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('اطلاعات گلخانه به‌روزرسانی شد')
  update(
    @CurrentUser() ctx: RequestContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateGreenhouseDto,
  ) {
    return this.greenhouses.update(ctx.tenantId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('greenhouse.delete')
  @AllowTenantStatuses('trialing', 'active')
  @ResponseMessage('گلخانه حذف شد')
  remove(@CurrentUser() ctx: RequestContextUser, @Param('id') id: string) {
    return this.greenhouses.remove(ctx.tenantId, id);
  }
}
