import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { env } from '../../config/env';
import { SyncService } from '../../application/services/sync.service';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(private readonly sync: SyncService) {}

  @Cron('0 */15 * * * *', { timeZone: env.REPORT_TIMEZONE })
  async syncEvery15Minutes(): Promise<void> {
    try {
      await this.sync.run('archive');
      await this.sync.run('snapshots');
    } catch (error) {
      this.logger.error(
        `Sync định kỳ lỗi: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  @Cron('20 4 * * *', { timeZone: env.REPORT_TIMEZONE })
  async computeDailyMetrics(): Promise<void> {
    try {
      await this.sync.run('metrics');
    } catch (error) {
      this.logger.error(
        `Tính metrics lỗi: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
