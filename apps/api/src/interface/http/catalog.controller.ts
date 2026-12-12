import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../../common/auth';
import { CurrentUser } from '../../common/current-user.decorator';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { CatalogService } from '../../application/services/catalog.service';

const tagSchema = z.object({
  name: z.string().min(1).max(64),
  color: z.string().max(32).nullable().optional(),
});

const scoringSchema = z.object({
  weights: z.object({
    er: z.coerce.number().min(0).max(1),
    medianViews: z.coerce.number().min(0).max(1),
    growth: z.coerce.number().min(0).max(1),
    consistency: z.coerce.number().min(0).max(1),
    cadence: z.coerce.number().min(0).max(1),
  }),
  minViewsForScore: z.coerce.number().int().min(0).default(100),
});

type TagBody = z.infer<typeof tagSchema>;
type ScoringBody = z.infer<typeof scoringSchema>;

@Controller('tags')
export class TagsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list() {
    return this.catalog.listTags();
  }

  @Roles('admin', 'analyst')
  @Post()
  create(@Body(new ZodValidationPipe(tagSchema)) body: TagBody) {
    return this.catalog.createTag(body.name, body.color);
  }

  @Roles('admin')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.catalog.deleteTag(id);
    return { ok: true };
  }
}

@Controller('settings')
export class SettingsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('scoring')
  getScoring() {
    return this.catalog.getScoring();
  }

  @Roles('admin')
  @Put('scoring')
  updateScoring(
    @Body(new ZodValidationPipe(scoringSchema)) body: ScoringBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.catalog.updateScoring(body.weights, body.minViewsForScore, user.id);
  }
}
