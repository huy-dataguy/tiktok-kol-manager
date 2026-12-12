import { Module } from '@nestjs/common';
import { AlertService } from '../../application/services/alert.service';
import { AlertsController } from '../http/sync.controller';

@Module({
  providers: [AlertService],
  controllers: [AlertsController],
  exports: [AlertService],
})
export class AlertModule {}
