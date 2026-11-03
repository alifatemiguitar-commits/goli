import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { TenantStatusGuard } from './guards/tenant-status.guard';
import { SubscriptionGuard } from './guards/subscription.guard';
import { FeatureGuard } from './guards/feature.guard';
import { PermissionGuard } from './guards/permission.guard';
import { DataScopeGuard } from './guards/data-scope.guard';
import { AdminAuthGuard } from './guards/admin-auth.guard';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [
    JwtAuthGuard,
    TenantStatusGuard,
    SubscriptionGuard,
    FeatureGuard,
    PermissionGuard,
    DataScopeGuard,
    AdminAuthGuard,
  ],
  exports: [
    JwtModule,
    JwtAuthGuard,
    TenantStatusGuard,
    SubscriptionGuard,
    FeatureGuard,
    PermissionGuard,
    DataScopeGuard,
    AdminAuthGuard,
  ],
})
export class SharedModule {}
