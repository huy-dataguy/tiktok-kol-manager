import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../config/env';
import { AppRepository } from '../ports/app-repository';

@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);

  constructor(private readonly repo: AppRepository) {}

  private async notify(message: string, payload: Record<string, unknown>): Promise<void> {
    if (!env.ALERT_WEBHOOK_URL) return;
    try {
      await fetch(env.ALERT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: message, ...payload }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.logger.warn(
        `Không gửi được alert webhook: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async createIfAbsent(input: {
    type: string;
    severity: 'info' | 'warning' | 'critical';
    kolId: string;
    message: string;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    const existing = await this.repo.findOpenAlert(input.type, input.kolId);
    if (existing) return;

    const alert = await this.repo.insertAlert({
      type: input.type,
      severity: input.severity,
      kolId: input.kolId,
      message: input.message,
      payload: input.payload,
    });

    await this.notify(input.message, {
      alertId: alert.id,
      type: input.type,
      kolId: input.kolId,
      severity: input.severity,
    });
  }

  async evaluate(day: string): Promise<{ created: number }> {
    await this.repo.updateSyncState('alerts', { status: 'running', lastRunAt: new Date() });
    let created = 0;

    try {
      const kols = await this.repo.listActiveKols();
      for (const kol of kols) {
        const [metrics, previous] = await Promise.all([
          this.repo.getLatestMetrics(kol.id),
          this.repo.getMetricsNear(kol.id, day, 30),
        ]);

        if (metrics?.growth7d !== null && metrics?.growth7d !== undefined && metrics.growth7d < -0.03) {
          await this.createIfAbsent({
            type: 'follower_drop',
            severity: 'warning',
            kolId: kol.id,
            message: `${kol.nickname} giảm ${(Math.abs(metrics.growth7d) * 100).toFixed(1)}% follower trong 7 ngày`,
            payload: { growth7d: metrics.growth7d, followers: metrics.followers },
          });
          created += 1;
        }

        if (metrics?.erMedian30 != null && previous?.er_median_30 != null) {
          const currentEr = Number(metrics.erMedian30);
          const previousEr = Number(previous.er_median_30);
          if (previousEr > 0 && (currentEr - previousEr) / previousEr < -0.3) {
            await this.createIfAbsent({
              type: 'er_drop',
              severity: 'warning',
              kolId: kol.id,
              message: `${kol.nickname} giảm ER hơn 30% so với 30 ngày trước`,
              payload: { currentEr, previousEr },
            });
            created += 1;
          }
        }

        const since = new Date(Date.now() - 14 * 86_400_000);
        const recentVideos = await this.repo.countNewVideosByKol(kol.id, since);
        if (recentVideos === 0 && (metrics?.followers ?? 0) > 0) {
          await this.createIfAbsent({
            type: 'no_post_14d',
            severity: 'info',
            kolId: kol.id,
            message: `${kol.nickname} không có bài mới trong 14 ngày`,
            payload: { followers: metrics?.followers ?? null },
          });
          created += 1;
        }
      }

      await this.repo.updateSyncState('alerts', {
        status: 'ok',
        lastOkAt: new Date(),
        error: null,
      });
      return { created };
    } catch (error) {
      await this.repo.updateSyncState('alerts', {
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async list(status?: string, severity?: string, limit?: number) {
    return this.repo.listAlerts(status, severity, limit);
  }

  async updateStatus(id: string, status: 'acknowledged' | 'resolved') {
    return this.repo.updateAlertStatus(id, status);
  }
}
