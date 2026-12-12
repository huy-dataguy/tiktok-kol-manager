import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { statements as core } from '../src/infrastructure/database/migrations/001-init';
import { statements as booking } from '../src/infrastructure/database/migrations/002-booking';
import { statements as shortlist } from '../src/infrastructure/database/migrations/003-shortlist';

describe('database migrations', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    for (const statement of [...core, ...booking, ...shortlist]) {
      if (statement.includes('CREATE EXTENSION')) continue;
      await db.exec(statement);
    }
  }, 60_000);

  afterAll(async () => {
    await db.close();
  });

  it('creates the core tables and accepts a KOL/video/booking flow', async () => {
    const kol = await db.query<{ id: string }>(
      `INSERT INTO kol (sec_uid, author_uid, unique_id, nickname, niche, tier)
       VALUES ('MS4wLjABTEST', '7001', 'testkol', 'Test KOL', 'food', 'micro')
       RETURNING id`,
    );
    const kolId = kol.rows[0].id;

    await db.query(
      `INSERT INTO kol_snapshot_daily (kol_id, day, followers, source_ts)
       VALUES ($1, '2026-12-01', 1000, now())`,
      [kolId],
    );

    const video = await db.query<{ id: string }>(
      `INSERT INTO video (kol_id, video_id, web_url, description)
       VALUES ($1, 'vid1', 'https://tiktok.com/vid1', 'hello')
       RETURNING id`,
      [kolId],
    );
    const videoId = video.rows[0].id;

    await db.query(
      `INSERT INTO video_snapshot_daily (video_id, day, views, likes, comments, shares, saves, source_ts)
       VALUES ($1, '2026-12-01', 10000, 1000, 100, 50, 40, now())`,
      [videoId],
    );

    await db.query(
      `INSERT INTO kol_metrics_daily (kol_id, day, followers, er_median_30, score)
       VALUES ($1, '2026-12-01', 1000, 0.115, 75)`,
      [kolId],
    );

    const campaign = await db.query<{ id: string }>(
      `INSERT INTO campaign (name, budget) VALUES ('Test', 1000000) RETURNING id`,
    );
    await db.query(
      `INSERT INTO booking (campaign_id, kol_id, status, quoted_price)
       VALUES ($1, $2, 'prospect', 500000)`,
      [campaign.rows[0].id, kolId],
    );
    await db.query(
      `INSERT INTO alert (type, severity, kol_id, message)
       VALUES ('follower_drop', 'warning', $1, 'test')`,
      [kolId],
    );

    const counts = await db.query<{ kols: string; videos: string; bookings: string }>(
      `SELECT
         (SELECT count(*) FROM kol) AS kols,
         (SELECT count(*) FROM video) AS videos,
         (SELECT count(*) FROM booking) AS bookings`,
    );

    expect(Number(counts.rows[0].kols)).toBe(1);
    expect(Number(counts.rows[0].videos)).toBe(1);
    expect(Number(counts.rows[0].bookings)).toBe(1);
  });
});
