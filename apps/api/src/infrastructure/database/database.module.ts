import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { env } from '../../config/env';
import { AppDatabase } from './schema';
import { DtkDatabase } from './dtk-schema';

export const APP_DB = Symbol('APP_DB');
export const DTK_DB = Symbol('DTK_DB');

function createKysely<T>(connectionString: string, max: number): Kysely<T> {
  return new Kysely<T>({
    dialect: new PostgresDialect({
      pool: new Pool({ connectionString, max }),
    }),
  });
}

@Injectable()
export class DatabaseLifecycle implements OnApplicationShutdown {
  constructor(
    @Inject(APP_DB) private readonly appDb: Kysely<AppDatabase>,
    @Inject(DTK_DB) private readonly dtkDb: Kysely<DtkDatabase>,
  ) {}

  async onApplicationShutdown() {
    await Promise.allSettled([this.appDb.destroy(), this.dtkDb.destroy()]);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: APP_DB,
      useFactory: () => createKysely<AppDatabase>(env.DATABASE_URL, env.DB_POOL_MAX),
    },
    {
      provide: DTK_DB,
      useFactory: () =>
        createKysely<DtkDatabase>(env.DTK_DATABASE_URL ?? env.DATABASE_URL, Math.min(env.DB_POOL_MAX, 5)),
    },
    DatabaseLifecycle,
  ],
  exports: [APP_DB, DTK_DB],
})
export class DatabaseModule {}
