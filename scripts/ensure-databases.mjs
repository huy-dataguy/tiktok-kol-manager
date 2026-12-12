import { Client } from 'pg';

const client = new Client({
  connectionString: 'postgres://postgres:postgres@127.0.0.1:55432/postgres',
});

await client.connect();
for (const database of ['kolapp', 'dtk']) {
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (exists.rowCount === 0) {
    await client.query(`CREATE DATABASE "${database}"`);
    console.log(`created database ${database}`);
  }
}
await client.end();
