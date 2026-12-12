import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const databaseDir = process.env.PG_DATA_DIR ?? join(tmpdir(), 'kolapp-pgdata');

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'postgres',
  password: 'postgres',
  port: Number(process.env.PG_PORT ?? 55432),
  persistent: true,
  autoRehydrateSymlinks: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

if (!existsSync(`${databaseDir}/PG_VERSION`)) {
  await pg.initialise();
}
await pg.start();
for (const database of ['kolapp', 'dtk']) {
  try {
    await pg.createDatabase(database);
  } catch (error) {
    if (!String(error).includes('already exists')) throw error;
  }
}
console.log('POSTGRES_READY');
console.log(`DATABASE_URL=postgres://postgres:postgres@127.0.0.1:${process.env.PG_PORT ?? 55432}/kolapp`);

async function shutdown() {
  await pg.stop();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
setInterval(() => {}, 60_000);
