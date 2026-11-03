import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [TenantsController, AdminAuthController],
  providers: [TenantsService, AdminAuthService],
})
export class TenantsModule {}
