import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { DiscoveryService } from '../../application/services/discovery.service';

const searchSchema = z.object({
  q: z.string().trim().min(2).max(100),
  limit: z.coerce.number().int().min(1).max(20).default(20),
});

type SearchQuery = z.infer<typeof searchSchema>;

@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get('search')
  search(@Query(new ZodValidationPipe(searchSchema)) query: SearchQuery) {
    return this.discovery.search(query.q, query.limit);
  }
}
