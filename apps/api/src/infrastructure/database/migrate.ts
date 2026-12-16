import { Kysely, Migration, MigrationProvider, Migrator, PostgresDialect } from 'kysely';

import { Pool } from 'pg';
import { env } from '../../config/env';
import { up as initUp } from './migrations/001-init';
import { up as bookingUp } from './migrations/002-booking';
import { up as shortlistUp } from './migrations/003-shortlist';
import { up as creatorpulseUp } from './migrations/004-creatorpulse';

const migrations: Record<string, Migration> = {
  '001-init': { up: initUp },
  '002-booking': { up: bookingUp },
  '003-shortlist': { up: shortlistUp },
  '004-creatorpulse': { up: creatorpulseUp },
};

const provider: MigrationProvider = {
  async getMigrations() {
    return migrations;
  },
};

async function main() {
  const db = new Kysely<unknown>({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString: env.DATABASE_URL }) }),
  });

  try {
    const migrator = new Migrator({ db, provider });
    const { error, results } = await migrator.migrateToLatest();
    for (const result of results ?? []) {
      console.log(
        `${result.status === 'Success' ? 'OK' : 'FAIL'} ${result.migrationName} (${result.direction})`,
      );
    }
    if (error) {
      console.error('Migration failed', error);
      process.exitCode = 1;
    }
  } finally {
    await db.destroy();
  }
}

void main();
