#!/usr/bin/env node
/**
 * Export the local dtk crawl read model (profiles, videos, snapshots) into a
 * portable JSON fixture so the Vercel/Neon deployment can seed real crawled
 * data alongside the deterministic mock fixtures.
 *
 *   node scripts/export-dtk-real.mjs
 *   # output: data/dtk-real-export.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function readEnv(file) {
  const result = {};
  if (!fs.existsSync(file)) return result;
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const index = line.indexOf('=');
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const env = { ...readEnv(path.join(ROOT, '.env')), ...process.env };
const connectionString = env.DTK_DATABASE_URL;
if (!connectionString) {
  console.error('DTK_DATABASE_URL is required');
  process.exit(1);
}

function numberOrNull(value) {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function isoOrNull(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function main() {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const [authors, userSnapshots, contents, videoSnapshots] = await Promise.all([
      client.query(`
        SELECT uid, unique_id, nickname, signature, avatar_url, web_url, verified,
               follower_count, following_count, content_count, total_digg,
               first_seen_at, last_seen_at
        FROM archived_authors
        WHERE platform = 'tiktok'
        ORDER BY follower_count DESC NULLS LAST
      `),
      client.query(`
        SELECT ts, content_id, follower_count, digg_count
        FROM content_snapshots
        WHERE platform = 'tiktok' AND content_type = 'user'
        ORDER BY ts ASC
      `),
      client.query(`
        SELECT content_id, kind, web_url, title, description, platform_created_at,
               duration_ms, author_uid, music_title, tags, cover_url, availability,
               first_seen_at, last_seen_at
        FROM archived_contents
        WHERE platform = 'tiktok' AND kind = 'video'
        ORDER BY platform_created_at DESC NULLS LAST
      `),
      client.query(`
        SELECT ts, content_id, play_count, digg_count, comment_count, share_count, collect_count
        FROM content_snapshots
        WHERE platform = 'tiktok' AND content_type = 'video'
        ORDER BY ts ASC
      `),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'dtk local Postgres (archived_authors, archived_contents, content_snapshots)',
      counts: {
        authors: authors.rows.length,
        userSnapshots: userSnapshots.rows.length,
        contents: contents.rows.length,
        videoSnapshots: videoSnapshots.rows.length,
      },
      authors: authors.rows.map((row) => ({
        uid: String(row.uid),
        uniqueId: row.unique_id,
        nickname: row.nickname,
        signature: row.signature,
        avatarUrl: row.avatar_url,
        webUrl: row.web_url,
        verified: Boolean(row.verified),
        followerCount: numberOrNull(row.follower_count),
        followingCount: numberOrNull(row.following_count),
        contentCount: numberOrNull(row.content_count),
        totalDigg: numberOrNull(row.total_digg),
        firstSeenAt: isoOrNull(row.first_seen_at),
        lastSeenAt: isoOrNull(row.last_seen_at),
      })),
      userSnapshots: userSnapshots.rows.map((row) => ({
        ts: isoOrNull(row.ts),
        uid: String(row.content_id),
        followerCount: numberOrNull(row.follower_count),
        totalDigg: numberOrNull(row.digg_count),
      })),
      contents: contents.rows.map((row) => ({
        contentId: String(row.content_id),
        kind: row.kind,
        webUrl: row.web_url,
        title: row.title,
        description: row.description,
        createdAt: isoOrNull(row.platform_created_at),
        durationMs: numberOrNull(row.duration_ms),
        authorUid: String(row.author_uid),
        musicTitle: row.music_title,
        tags: Array.isArray(row.tags) ? row.tags : [],
        coverUrl: row.cover_url,
        availability: row.availability ?? 'live',
        firstSeenAt: isoOrNull(row.first_seen_at),
        lastSeenAt: isoOrNull(row.last_seen_at),
      })),
      videoSnapshots: videoSnapshots.rows.map((row) => ({
        ts: isoOrNull(row.ts),
        contentId: String(row.content_id),
        views: numberOrNull(row.play_count),
        likes: numberOrNull(row.digg_count),
        comments: numberOrNull(row.comment_count),
        shares: numberOrNull(row.share_count),
        saves: numberOrNull(row.collect_count),
      })),
    };

    const outPath = path.join(ROOT, 'data/dtk-real-export.json');
    fs.writeFileSync(outPath, `${JSON.stringify(payload)}\n`, 'utf8');
    console.log(
      `Exported ${payload.counts.authors} authors, ${payload.counts.contents} videos, ` +
        `${payload.counts.userSnapshots} user snapshots, ${payload.counts.videoSnapshots} video snapshots → ${outPath} (${(
          fs.statSync(outPath).size / 1024
        ).toFixed(0)} KB)`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
