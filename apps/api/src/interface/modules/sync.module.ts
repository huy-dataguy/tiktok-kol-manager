import { Module } from '@nestjs/common';
import { SyncService } from '../../application/services/sync.service';
import { SchedulerService } from '../../application/services/scheduler.service';
import { SyncController } from '../http/sync.controller';
import { AlertModule } from './alert.module';

@Module({
  imports: [AlertModule],
  providers: [SyncService, SchedulerService],
  controllers: [SyncController],
  exports: [SyncService],
})
export class SyncModule {}
