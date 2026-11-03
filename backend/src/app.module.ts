import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { SharedModule } from './shared/shared.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module';
import { SmsModule } from './modules/sms/sms.module';
import { UsersModule } from './modules/users/users.module';
import { BillingModule } from './modules/billing/billing.module';
import { HealthModule } from './modules/health/health.module';
import { GreenhousesModule } from './modules/greenhouses/greenhouses.module';
import { ProductsModule } from './modules/products/products.module';
import { StockInsModule } from './modules/stock-ins/stock-ins.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CustomersModule } from './modules/customers/customers.module';
import { SalesModule } from './modules/sales/sales.module';
import { CreditPaymentsModule } from './modules/credit-payments/credit-payments.module';
import { ChecksModule } from './modules/checks/checks.module';
import { TransportCostsModule } from './modules/transport-costs/transport-costs.module';
import { PaymentDevicesModule } from './modules/payment-devices/payment-devices.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // Rate limiting سراسری (پیش‌فرض؛ endpointهای حساس override می‌شوند)
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 60_000, limit: 100 },
    ]),

    PrismaModule,
    SharedModule,
    AuthModule,
    TenantsModule,
    FeatureFlagsModule,
    SmsModule,
    UsersModule,
    BillingModule,
    HealthModule,
    GreenhousesModule,
    ProductsModule,
    StockInsModule,
    InventoryModule,
    CustomersModule,
    SalesModule,
    CreditPaymentsModule,
    ChecksModule,
    TransportCostsModule,
    PaymentDevicesModule,
    ReportsModule,
  ],
})
export class AppModule {}
