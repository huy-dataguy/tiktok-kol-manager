import { Injectable } from '@nestjs/common';
import { AppRepository } from '../ports/app-repository';
import { VideoDto } from '../dto/kol.dto';

@Injectable()
export class DashboardService {
  constructor(private readonly repo: AppRepository) {}

  async summary() {
    return this.repo.getDashboardSummary();
  }

  async topMovers(
    metric: 'followers' | 'er' | 'medianViews',
    window: '7d' | '30d',
    limit: number,
  ) {
    return this.repo.getTopMovers(metric, window, limit);
  }

  async newVideos(hours: number, limit: number): Promise<VideoDto[]> {
    return this.repo.listNewVideos(hours, limit);
  }

  async alerts(status?: string, severity?: string, limit?: number) {
    return this.repo.listAlerts(status, severity, limit);
  }
}
