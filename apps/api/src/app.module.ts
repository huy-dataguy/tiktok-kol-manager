import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { env } from './config/env';
import { JwtAuthGuard } from './common/jwt-auth.guard';
import { RolesGuard } from './common/roles.guard';
import { DatabaseModule } from './infrastructure/database/database.module';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { AuthModule } from './interface/modules/auth.module';
import { KolModule } from './interface/modules/kol.module';
import { DashboardModule } from './interface/modules/dashboard.module';
import { BookingModule } from './interface/modules/booking.module';
import { AlertModule } from './interface/modules/alert.module';
import { SyncModule } from './interface/modules/sync.module';
import { CatalogModule } from './interface/modules/catalog.module';
import { HealthModule } from './interface/modules/health.module';
import { CreatorPulseModule } from './interface/modules/creatorpulse.module';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: env.JWT_SECRET,
    }),
    ...(env.ENABLE_SCHEDULER === 'true' ? [ScheduleModule.forRoot()] : []),
    DatabaseModule,
    InfrastructureModule,
    AuthModule,
    KolModule,
    DashboardModule,
    BookingModule,
    AlertModule,
    SyncModule,
    CatalogModule,
    HealthModule,
    CreatorPulseModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
