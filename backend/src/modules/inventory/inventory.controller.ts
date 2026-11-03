import {
  Controller,
  DefaultValuePipe,
  Get,
  Header,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import {
  CurrentUser,
  RequestContextUser,
  RequireFeature,
  RequirePermissions,
} from '../../shared/decorators/auth.decorators';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { TenantStatusGuard } from '../../shared/guards/tenant-status.guard';
import { SubscriptionGuard } from '../../shared/guards/subscription.guard';
import { FeatureGuard } from '../../shared/guards/feature.guard';
import { PermissionGuard } from '../../shared/guards/permission.guard';
import { DataScopeGuard } from '../../shared/guards/data-scope.guard';

@Controller('inventory')
@UseGuards(JwtAuthGuard, TenantStatusGuard, SubscriptionGuard, FeatureGuard, PermissionGuard, DataScopeGuard)
@RequireFeature('inventory.enabled')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @RequirePermissions('inventory.view')
  list(
    @CurrentUser() ctx: RequestContextUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(50), ParseIntPipe) pageSize: number,
    @Query('q') q?: string,
    @Query('greenhouseId') greenhouseId?: string,
    @Query('onlyPositive') onlyPositive?: string,
  ) {
    return this.inventory.list(ctx.tenantId, { page, pageSize, q, greenhouseId, onlyPositive });
  }

  @Get('summary')
  @RequirePermissions('inventory.view')
  summary(@CurrentUser() ctx: RequestContextUser) {
    return this.inventory.summary(ctx.tenantId);
  }

  @Get('export')
  @RequireFeature('excel_export.enabled')
  @RequirePermissions('inventory.export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="inventory.csv"')
  exportCsv(@CurrentUser() ctx: RequestContextUser) {
    return this.inventory.exportCsv(ctx.tenantId);
  }
}
