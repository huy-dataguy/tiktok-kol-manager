import bcrypt from 'bcryptjs';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { env } from '../../config/env';
import { AppDatabase } from './schema';

const DEFAULT_TAGS = ['food', 'beauty', 'mom-baby', 'fitness', 'travel', 'tech', 'fashion'];

const DEFAULT_SETTINGS: Array<{ key: string; value: unknown }> = [
  {
    key: 'scoring.weights',
    value: { er: 0.35, medianViews: 0.25, growth: 0.2, consistency: 0.1, cadence: 0.1 },
  },
  { key: 'scoring.minViewsForScore', value: 100 },
];

async function main() {
  const db = new Kysely<AppDatabase>({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString: env.DATABASE_URL }) }),
  });

  try {
    const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
    const inserted = await db
      .insertInto('app_user')
      .values({
        email: env.SEED_ADMIN_EMAIL,
        password_hash: passwordHash,
        display_name: 'Administrator',
        role: 'admin',
      })
      .onConflict((oc) => oc.column('email').doNothing())
      .returning('id')
      .executeTakeFirst();

    let adminId = inserted?.id;
    if (!adminId) {
      const existing = await db
        .selectFrom('app_user')
        .select('id')
        .where('email', '=', env.SEED_ADMIN_EMAIL)
        .executeTakeFirst();
      adminId = existing?.id;
      console.log(`Admin already exists: ${env.SEED_ADMIN_EMAIL}`);
    } else {
      console.log(`Admin created: ${env.SEED_ADMIN_EMAIL}`);
    }

    for (const name of DEFAULT_TAGS) {
      await db
        .insertInto('tag')
        .values({ name })
        .onConflict((oc) => oc.column('name').doNothing())
        .execute();
    }

    for (const setting of DEFAULT_SETTINGS) {
      await db
        .insertInto('setting')
        .values({
          key: setting.key,
          value: JSON.stringify(setting.value),
          updated_by: adminId ?? null,
        })
        .onConflict((oc) => oc.column('key').doNothing())
        .execute();
    }

    console.log('Seed completed');
  } finally {
    await db.destroy();
  }
}

void main();
