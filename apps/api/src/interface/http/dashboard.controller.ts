import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { DashboardService } from '../../application/services/dashboard.service';

const topMoversSchema = z.object({
  metric: z.enum(['followers', 'er', 'medianViews']).default('followers'),
  window: z.enum(['7d', '30d']).default('7d'),
  limit: z.coerce.number().int().min(1).max(50).default(5),
});

const newVideosSchema = z.object({
  hours: z.coerce.number().int().min(1).max(720).default(24),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const alertsSchema = z.object({
  status: z.string().optional(),
  severity: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

type TopMoversQuery = z.infer<typeof topMoversSchema>;
type NewVideosQuery = z.infer<typeof newVideosSchema>;
type AlertsQuery = z.infer<typeof alertsSchema>;

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  summary() {
    return this.dashboard.summary();
  }

  @Get('top-movers')
  topMovers(@Query(new ZodValidationPipe(topMoversSchema)) query: TopMoversQuery) {
    return this.dashboard.topMovers(query.metric, query.window, query.limit);
  }

  @Get('new-videos')
  newVideos(@Query(new ZodValidationPipe(newVideosSchema)) query: NewVideosQuery) {
    return this.dashboard.newVideos(query.hours, query.limit);
  }

  @Get('alerts')
  alerts(@Query(new ZodValidationPipe(alertsSchema)) query: AlertsQuery) {
    return this.dashboard.alerts(query.status, query.severity, query.limit);
  }
}
