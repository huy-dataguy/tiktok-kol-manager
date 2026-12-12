import { Kysely, sql } from 'kysely';

export const statements = [
  `ALTER TABLE kol ADD COLUMN IF NOT EXISTS shortlisted_at timestamptz`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}
