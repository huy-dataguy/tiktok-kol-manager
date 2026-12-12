import { Controller, Get, Inject } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { Public } from '../../common/auth';
import { APP_DB } from '../../infrastructure/database/database.module';
import { AppDatabase } from '../../infrastructure/database/schema';
import { DtkReadRepository } from '../../application/ports/dtk-read-repository';
import { DtkAdminClient } from '../../application/ports/dtk-admin-client';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(APP_DB) private readonly db: Kysely<AppDatabase>,
    private readonly dtkRead: DtkReadRepository,
    private readonly dtkAdmin: DtkAdminClient,
  ) {}

  @Public()
  @Get()
  async health() {
    let dbStatus = 'ok';
    try {
      await sql`select 1`.execute(this.db);
    } catch {
      dbStatus = 'down';
    }

    const [dtkDb, dtkApi] = await Promise.all([this.dtkRead.ping(), this.dtkAdmin.health()]);

    return {
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      db: dbStatus,
      dtkDatabase: dtkDb ? 'ok' : 'down',
      dtkApi: dtkApi ? 'ok' : 'down',
      version: '0.1.0',
    };
  }
}
