import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { VideoService } from '../../application/services/video.service';

const rangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

type RangeQuery = z.infer<typeof rangeSchema>;

function defaultFrom(): string {
  return new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
}

function defaultTo(): string {
  return new Date().toISOString().slice(0, 10);
}

@Controller('videos')
export class VideosController {
  constructor(private readonly videos: VideoService) {}

  @Get(':id')
  get(@Param('id') id: string) {
    return this.videos.get(id);
  }

  @Get(':id/metrics')
  metrics(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(rangeSchema)) query: RangeQuery,
  ) {
    return this.videos.metrics(id, query.from ?? defaultFrom(), query.to ?? defaultTo());
  }
}
