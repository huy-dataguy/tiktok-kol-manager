import { Module } from '@nestjs/common';
import { DashboardService } from '../../application/services/dashboard.service';
import { DashboardController } from '../http/dashboard.controller';

@Module({
  providers: [DashboardService],
  controllers: [DashboardController],
})
export class DashboardModule {}
