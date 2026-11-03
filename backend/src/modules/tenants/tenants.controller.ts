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
import { IsOptional, IsString } from 'class-validator';
import { TenantsService } from './tenants.service';
import { AdminAuthGuard } from '../../shared/guards/admin-auth.guard';
import { ResponseMessage } from '../../shared/decorators/auth.decorators';

class SuspendTenantDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

class FeatureOverrideItemDto {
  @IsString()
  key!: string;
  isEnabled!: boolean;
  @IsOptional()
  @IsString()
  value?: string;
}

class UpdateFeaturesDto {
  features!: FeatureOverrideItemDto[];
}

@Controller('admin/tenants')
@UseGuards(AdminAuthGuard)
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  list(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.tenants.list({ page, pageSize, status, q });
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.tenants.detail(id);
  }

  @Post(':id/suspend')
  @ResponseMessage('فروشگاه تعلیق شد')
  suspend(@Param('id') id: string, @Body() dto: SuspendTenantDto) {
    return this.tenants.suspend(id, dto.reason);
  }

  @Post(':id/activate')
  @ResponseMessage('فروشگاه فعال شد')
  activate(@Param('id') id: string) {
    return this.tenants.activate(id);
  }

  @Get(':id/features')
  features(@Param('id') id: string) {
    return this.tenants.getFeatures(id);
  }

  @Post(':id/features')
  @ResponseMessage('دسترسی‌های فروشگاه ذخیره شد')
  setFeatures(@Param('id') id: string, @Body() dto: UpdateFeaturesDto) {
    return this.tenants.setFeatures(id, dto.features);
  }

  @Post(':id/impersonate')
  impersonate(@Param('id') id: string) {
    return this.tenants.impersonate(id);
  }
}
