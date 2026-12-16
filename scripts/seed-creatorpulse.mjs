#!/usr/bin/env node
/**
 * Seed CreatorPulse data on top of the 144 beauty KOC demo set:
 *  - enriches the 144 beauty KOCs (source/manual_import metadata)
 *  - imports the 24 CreatorPulse commerce/audience/product/store fixtures
 *  - merges real crawled dtk data exported from local dtk Postgres
 *  - maps fixture shortlists/campaigns and existing bookings into new tables
 *
 * Run AFTER migrations and seed-beauty:
 *   DB=... node scripts/seed-creatorpulse.mjs
 * package.json `seed:beauty` runs seed-beauty first, then this script.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
const DB_URL = env.DATABASE_URL;
if (!DB_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const FIXTURE_PATH = path.join(ROOT, 'data/creatorpulse-fixture.json');
const REAL_PATH = path.join(ROOT, 'data/dtk-real-export.json');
const CSV_PATH = path.join(ROOT, 'data/beauty-200-kol-koc-vn-2026.csv');

const FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
const REAL = fs.existsSync(REAL_PATH) ? JSON.parse(fs.readFileSync(REAL_PATH, 'utf8')) : null;

/* ---------- csv parsing ---------- */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

const csvTable = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
const csvHeader = csvTable[0].map((cell) => cell.replace(/^\uFEFF/, '').trim().toLowerCase());
const col = (name) => csvHeader.indexOf(name);
const cellOf = (cells, name) => {
  const idx = col(name);
  return idx >= 0 && idx < cells.length ? cells[idx].trim() : '';
};
const beautyRows = csvTable
  .slice(1)
  .filter((cells) => cellOf(cells, 'segment') === 'beauty')
  .map((cells) => ({
    handle: cellOf(cells, 'handle').replace(/^@/, '').trim().toLowerCase(),
    niche: cellOf(cells, 'niche') || 'beauty',
    tier: cellOf(cells, 'tier').toLowerCase() || 'micro',
  }))
  .filter((row) => row.handle);

/* ---------- helpers ---------- */
const PALETTE = ['#1E3A5F', '#0F2942', '#1B4332', '#4A3728', '#2D2A5E', '#334155', '#3F3F46', '#1F3A4D'];
function toneFor(value) {
  let hash = 0;
  for (const ch of String(value)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

function classifyTier(followers) {
  if (followers >= 1_000_000) return 'mega';
  if (followers >= 500_000) return 'macro';
  if (followers >= 200_000) return 'mid';
  if (followers >= 50_000) return 'micro';
  return 'nano';
}

const CATEGORY_KEYWORDS = [
  ['Beauty & Skincare', /(beauty|makeup|make up|skincare|skin care|mỹ phẩm|son môi|serum|dưỡng da|trang điểm|kem chống nắng|tẩy da chết|chăm sóc da|review đồ makeup)/i],
  ['Food & Kitchen', /(ẩm thực|nấu ăn|món ăn|đồ ăn|bếp|food|recipe|ăn vặt|nướng|mukbang|quán ăn|cà phê|trà sữa)/i],
  ['Fashion & Style', /(thời trang|outfit|fashion|phối đồ|mix match|quần áo|túi xách|giày dép)/i],
  ['Fitness & Wellness', /(fitness|gym|thể hình|tập luyện|yoga|sức khỏe|pilates|giảm cân|chạy bộ)/i],
  ['Tech & Gadgets', /(công nghệ|tech|iphone|android|laptop|điện thoại|tai nghe|máy tính|phụ kiện công nghệ)/i],
  ['Home & Living', /(nhà cửa|nội thất|decor|trang trí|home|dọn nhà|bếp núc|chậu cây|góc nhỏ)/i],
];

function inferCategory(author, contents) {
  const text = [
    author.signature ?? '',
    author.nickname ?? '',
    ...contents.slice(0, 12).flatMap((content) => [content.description ?? '', ...(content.tags ?? [])]),
  ].join(' ');
  for (const [category, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(text)) return category;
  }
  return 'Lifestyle';
}

function extractEmail(text) {
  if (!text) return null;
  const match = String(text).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0].toLowerCase() : null;
}

function dayOf(iso) {
  return new Date(iso).toISOString().slice(0, 10);
}

async function insertRows(client, table, columns, rows, conflict = '') {
  if (rows.length === 0) return;
  const chunkSize = Math.max(1, Math.floor(2000 / columns.length));
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const placeholders = chunk
      .map(
        (_, rowIndex) =>
          `(${columns.map((__, colIndex) => `$${rowIndex * columns.length + colIndex + 1}`).join(',')})`,
      )
      .join(',');
    await client.query(
      `INSERT INTO ${table} (${columns.join(',')}) VALUES ${placeholders} ${conflict}`,
      chunk.flat(),
    );
  }
}

async function main() {
  const client = new Client({
    connectionString: DB_URL,
    ssl: DB_URL.includes('sslmode=require') || DB_URL.includes('neon.tech')
      ? { rejectUnauthorized: false }
      : undefined,
  });
  await client.connect();

  try {
    const adminRow = await client.query(
      "select id from app_user where role='admin' order by created_at limit 1",
    );
    const adminId = adminRow.rows[0]?.id ?? null;

    console.log('Cleaning previous CreatorPulse seed rows…');
    for (const table of [
      'shortlist_entry',
      'shortlist',
      'campaign_creator',
      'product_video',
      'product_creator',
      'product',
      'store',
      'creator_commerce',
      'creator_audience',
    ]) {
      await client.query(`DELETE FROM ${table}`);
    }
    // Campaigns created from the CreatorPulse fixture are removed on re-seed.
    const fixtureCampaignNames = (FIXTURE.campaigns ?? []).map((campaign) => campaign.name);
    if (fixtureCampaignNames.length > 0) {
      await client.query('DELETE FROM campaign WHERE name = ANY($1::text[])', [fixtureCampaignNames]);
    }
    await client.query(
      "DELETE FROM kol WHERE sec_uid LIKE 'cp_fixture_%' OR sec_uid LIKE 'dtk_real_%'",
    );

    /* ------------------------------------------------------------------ */
    /* 1. Enrich 144 beauty KOCs from seed-beauty                          */
    /* ------------------------------------------------------------------ */
    const existingRows = await client.query(
      "select id, unique_id, sec_uid from kol where platform='tiktok'",
    );
    const byHandle = new Map();
    for (const row of existingRows.rows) {
      if (!row.unique_id) continue;
      const handle = row.unique_id.toLowerCase();
      if (!byHandle.has(handle) || String(row.sec_uid).startsWith('beauty_')) {
        byHandle.set(handle, row);
      }
    }

    let beautyUpdated = 0;
    for (const row of beautyRows) {
      const existing = byHandle.get(row.handle);
      if (!existing || !String(existing.sec_uid).startsWith('beauty_')) continue;
      const hashtags = Array.from(new Set([row.niche, 'beauty']));
      await client.query(
        `update kol set
           language = coalesce(language, 'vi'),
           hashtags = $2,
           secondary_categories = coalesce(secondary_categories, '{}'),
           source_platform = 'manual_import',
           source_id = coalesce(source_id, unique_id),
           data_status = 'available'
         where id = $1`,
        [existing.id, hashtags],
      );
      beautyUpdated += 1;
    }
    await client.query(
      `update video v set
         collected_at = coalesce(v.collected_at, v.last_seen_at, v.first_seen_at, now()),
         thumbnail_tone = CASE WHEN v.thumbnail_tone IS NULL OR v.thumbnail_tone = '#1E293B'
           THEN (ARRAY['#1E3A5F','#0F2942','#1B4332','#4A3728','#2D2A5E','#334155','#3F3F46','#1F3A4D'])[
             1 + (hashtext(v.video_id::text) & 7)
           ] ELSE v.thumbnail_tone END
       where v.video_id like 'beauty\\_%'`,
    );
    console.log(`Beauty KOCs enriched: ${beautyUpdated}`);

    /* ------------------------------------------------------------------ */
    /* 2. Import CreatorPulse fixture creators                             */
    /* ------------------------------------------------------------------ */
    console.log('Importing CreatorPulse fixture (24 creators, commerce/products)…');
    const fixtureCreatorMap = new Map();
    const fixtureVideoMap = new Map();
    const fixtureStoreMap = new Map();
    const fixtureProductMap = new Map();

    for (const creator of FIXTURE.creators) {
      const followers = Number(creator.followers) || 0;
      const inserted = await client.query(
        `INSERT INTO kol (
           platform, sec_uid, author_uid, unique_id, nickname, bio, avatar_url, web_url, verified,
           region, niche, tier, status, rate_quote, currency, sync_enabled, first_seen_at, last_seen_at,
           shortlisted_at, notes, created_by,
           language, mcn_agency, contact_email, hashtags, secondary_categories,
           source_platform, source_id, data_status
         ) VALUES (
           'tiktok', $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, 'active', null, 'VND', false, $12, $13,
           null, null, $14,
           $15, $16, $17, $18, $19,
           'manual_import', $20, $21
         ) RETURNING id`,
        [
          `cp_fixture_${creator.id}`,
          String(creator.tiktokCreatorId ?? ''),
          creator.username.toLowerCase(),
          creator.displayName,
          creator.bio ?? '',
          creator.avatarUrl ?? null,
          creator.profileUrl ?? `https://www.tiktok.com/@${creator.username}`,
          Boolean(creator.verified),
          creator.country ?? 'VN',
          creator.mainCategory,
          classifyTier(followers),
          creator.provenance?.collectedAt ?? new Date().toISOString(),
          creator.provenance?.lastUpdatedAt ?? new Date().toISOString(),
          adminId,
          creator.language ?? 'vi',
          creator.mcnAgency ?? null,
          creator.contactEmail ?? null,
          creator.hashtags ?? [],
          creator.secondaryCategories ?? [],
          creator.tiktokCreatorId ?? creator.id,
          creator.provenance?.status ?? 'available',
        ],
      );
      const kolId = inserted.rows[0].id;
      fixtureCreatorMap.set(creator.id, kolId);

      const creatorSnapshots = FIXTURE.snapshots
        .filter((snap) => snap.creatorId === creator.id)
        .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime());
      for (const snap of creatorSnapshots) {
        await client.query(
          `INSERT INTO kol_snapshot_daily
             (kol_id, day, followers, following, total_likes, video_count, source_ts)
           VALUES ($1, $2::date, $3, $4, $5, $6, $7)
           ON CONFLICT (kol_id, day) DO UPDATE SET
             followers = excluded.followers, following = excluded.following,
             total_likes = excluded.total_likes, video_count = excluded.video_count,
             source_ts = excluded.source_ts`,
          [
            kolId,
            dayOf(snap.capturedAt),
            snap.followers,
            snap.following ?? 0,
            snap.totalLikes,
            snap.videoCount,
            snap.capturedAt,
          ],
        );
      }
      // Latest metrics row helps growth / posting cadence calculations.
      const lastSnap = creatorSnapshots[creatorSnapshots.length - 1];
      const firstSnap = creatorSnapshots[0];
      if (lastSnap) {
        const growthRatio =
          firstSnap && firstSnap.followers > 0
            ? (lastSnap.followers - firstSnap.followers) / firstSnap.followers
            : null;
        const creatorVideos = FIXTURE.videos.filter((video) => video.creatorId === creator.id);
        const timestamps = creatorVideos
          .map((video) => new Date(video.publishedAt).getTime())
          .filter((value) => Number.isFinite(value))
          .sort((a, b) => a - b);
        let postingFreq = null;
        if (timestamps.length >= 2) {
          const spanDays = (timestamps[timestamps.length - 1] - timestamps[0]) / 86_400_000;
          if (spanDays > 0) postingFreq = Math.round((timestamps.length / Math.max(spanDays / 7, 1)) * 10) / 10;
        }
        await client.query(
          `INSERT INTO kol_metrics_daily
             (kol_id, day, followers, growth_30d, median_views_30, posting_freq_28)
           VALUES ($1, $2::date, $3, $4, $5, $6)
           ON CONFLICT (kol_id, day) DO UPDATE SET
             followers = excluded.followers, growth_30d = excluded.growth_30d,
             median_views_30 = excluded.median_views_30, posting_freq_28 = excluded.posting_freq_28`,
          [
            kolId,
            dayOf(lastSnap.capturedAt),
            lastSnap.followers,
            growthRatio,
            lastSnap.avgViews30d ?? null,
            postingFreq,
          ],
        );
      }

      // Commerce + audience fixtures
      const commerce = creator.commerce ?? {};
      const booking = commerce.referenceBookingRateUsd ?? null;
      await client.query(
        `INSERT INTO creator_commerce (
           kol_id, availability, gmv_30d_usd, items_sold_30d, overall_gpm_usd,
           video_gpm_usd, live_gpm_usd, primary_revenue_source, sales_channel_split,
           category_gmv_breakdown, booking_rate_usd, booking_rate_source,
           booking_rate_verified, collected_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14)`,
        [
          kolId,
          commerce.availability ?? 'not_collected',
          commerce.gmv30dUsd ?? null,
          commerce.itemsSold30d ?? null,
          commerce.overallGpmUsd ?? null,
          commerce.videoGpmUsd ?? null,
          commerce.liveGpmUsd ?? null,
          commerce.primaryRevenueSource ?? null,
          commerce.salesChannelSplit ? JSON.stringify(commerce.salesChannelSplit) : null,
          commerce.categoryGmvBreakdown ? JSON.stringify(commerce.categoryGmvBreakdown) : null,
          booking?.amount ?? null,
          booking?.source ?? null,
          Boolean(booking?.verified),
          creator.provenance?.lastUpdatedAt ?? null,
        ],
      );
      const audience = creator.audience ?? {};
      await client.query(
        `INSERT INTO creator_audience (
           kol_id, availability, collected_at, age_distribution, gender_distribution, geo_distribution
         ) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb)`,
        [
          kolId,
          audience.availability ?? 'not_collected',
          audience.collectedAt ?? null,
          audience.ageDistribution ? JSON.stringify(audience.ageDistribution) : null,
          audience.genderDistribution ? JSON.stringify(audience.genderDistribution) : null,
          audience.geoDistribution ? JSON.stringify(audience.geoDistribution) : null,
        ],
      );
    }

    // Fixture videos
    for (const video of FIXTURE.videos) {
      const kolId = fixtureCreatorMap.get(video.creatorId);
      if (!kolId) continue;
      const vi = FIXTURE.videos.indexOf(video);
      const platformVideoId = `cp_fixture_${video.id}`;
      const inserted = await client.query(
        `INSERT INTO video (
           kol_id, platform, video_id, description, created_at, duration_ms, cover_url, web_url,
           music_title, hashtags, availability, first_seen_at, last_seen_at,
           thumbnail_tone, is_shop_video, estimated_video_gmv_usd, collected_at
         ) VALUES (
           $1, 'tiktok', $2, $3, $4, $5, null, $6,
           $7, $8, 'live', $9, $9,
           $10, $11, $12, $9
         ) RETURNING id`,
        [
          kolId,
          platformVideoId,
          video.caption ?? '',
          video.publishedAt ?? new Date().toISOString(),
          Math.round((Number(video.durationSec) || 0) * 1000),
          `https://www.tiktok.com/@${FIXTURE.creators.find((c) => c.id === video.creatorId)?.username ?? 'creator'}/video/${video.id}`,
          video.musicTitle ?? null,
          video.hashtags ?? [],
          video.collectedAt ?? new Date().toISOString(),
          video.thumbnailTone ?? toneFor(video.id ?? vi),
          Boolean(video.isShopVideo),
          video.estimatedVideoGmvUsd ?? null,
        ],
      );
      const videoRowId = inserted.rows[0].id;
      fixtureVideoMap.set(video.id, videoRowId);
      await client.query(
        `INSERT INTO video_snapshot_daily
           (video_id, day, views, likes, comments, shares, saves, source_ts)
         VALUES ($1, $2::date, $3, $4, $5, $6, null, $7)
         ON CONFLICT (video_id, day) DO UPDATE SET
           views = excluded.views, likes = excluded.likes,
           comments = excluded.comments, shares = excluded.shares,
           source_ts = excluded.source_ts`,
        [
          videoRowId,
          dayOf(video.collectedAt ?? video.publishedAt ?? new Date().toISOString()),
          video.views ?? null,
          video.likes ?? null,
          video.comments ?? null,
          video.shares ?? null,
          video.collectedAt ?? video.publishedAt ?? new Date().toISOString(),
        ],
      );
    }

    /* Stores + products from fixture */
    for (const store of FIXTURE.stores) {
      const inserted = await client.query(
        `INSERT INTO store (store_name, brand_name, category, rating, country, logo_initials, collected_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          store.storeName,
          store.brandName,
          store.category,
          store.rating ?? null,
          store.country ?? 'VN',
          store.logoInitials ?? store.brandName.slice(0, 2).toUpperCase(),
          store.collectedAt ?? new Date().toISOString(),
        ],
      );
      fixtureStoreMap.set(store.id, inserted.rows[0].id);
    }

    for (const product of FIXTURE.products) {
      const storeId = fixtureStoreMap.get(product.storeId) ?? null;
      const inserted = await client.query(
        `INSERT INTO product (
           name, image_url, category, price_usd, sales_volume_30d, commission_rate_pct,
           store_id, brand_name, availability, collected_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          product.name,
          product.imageUrl ?? null,
          product.category,
          product.priceUsd ?? 0,
          product.salesVolume30d ?? null,
          product.commissionRatePct ?? null,
          storeId,
          product.brandName,
          product.availability ?? 'available',
          product.collectedAt ?? new Date().toISOString(),
        ],
      );
      const productId = inserted.rows[0].id;
      fixtureProductMap.set(product.id, productId);

      for (const fixtureCreatorId of product.associatedCreatorIds ?? []) {
        const kolId = fixtureCreatorMap.get(fixtureCreatorId);
        if (!kolId) continue;
        await client.query(
          `INSERT INTO product_creator (product_id, kol_id) VALUES ($1,$2)
           ON CONFLICT DO NOTHING`,
          [productId, kolId],
        );
      }
      for (const fixtureVideoId of product.associatedVideoIds ?? []) {
        const videoId = fixtureVideoMap.get(fixtureVideoId);
        if (!videoId) continue;
        await client.query(
          `INSERT INTO product_video (product_id, video_id) VALUES ($1,$2)
           ON CONFLICT DO NOTHING`,
          [productId, videoId],
        );
      }
    }

    /* ------------------------------------------------------------------ */
    /* 3. Import real dtk crawled data                                     */
    /* ------------------------------------------------------------------ */
    let realImported = 0;
    let realMerged = 0;
    if (REAL && Array.isArray(REAL.authors)) {
      console.log(
        `Importing real dtk export: ${REAL.counts?.authors ?? REAL.authors.length} authors, ` +
          `${REAL.counts?.contents ?? REAL.contents.length} videos…`,
      );
      const contentsByAuthor = new Map();
      for (const content of REAL.contents) {
        const authorUid = String(content.authorUid);
        const list = contentsByAuthor.get(authorUid) ?? [];
        list.push(content);
        contentsByAuthor.set(authorUid, list);
      }
      const userSnapsByUid = new Map();
      for (const snap of REAL.userSnapshots) {
        const uid = String(snap.uid);
        const list = userSnapsByUid.get(uid) ?? [];
        list.push(snap);
        userSnapsByUid.set(uid, list);
      }
      const videoSnapsByContent = new Map();
      for (const snap of REAL.videoSnapshots) {
        const contentId = String(snap.contentId);
        const list = videoSnapsByContent.get(contentId) ?? [];
        list.push(snap);
        videoSnapsByContent.set(contentId, list);
      }

      for (const author of REAL.authors) {
        const handle = (author.uniqueId ?? '').trim().toLowerCase();
        if (!handle) continue;
        const existing = byHandle.get(handle);
        const authorContents = contentsByAuthor.get(String(author.uid)) ?? [];

        if (existing) {
          // Overlap (e.g. a beauty KOC also crawled by dtk): enrich profile
          // fields only; keep the mock time series intact.
          await client.query(
            `update kol set
               author_uid = coalesce(author_uid, $2),
               bio = coalesce(nullif($3, ''), bio),
               avatar_url = coalesce($4, avatar_url),
               verified = coalesce($5, verified)
             where id = $1`,
            [
              existing.id,
              String(author.uid),
              author.signature ?? '',
              author.avatarUrl ?? null,
              Boolean(author.verified),
            ],
          );
          realMerged += 1;
          continue;
        }

        const category = inferCategory(author, authorContents);
        const tags = Array.from(
          new Set(
            authorContents
              .flatMap((content) => content.tags ?? [])
              .map((tag) => String(tag).replace(/^#/, '').toLowerCase())
              .filter(Boolean),
          ),
        ).slice(0, 8);
        const snaps = (userSnapsByUid.get(String(author.uid)) ?? [])
          .filter((snap) => snap.ts && snap.followerCount !== null)
          .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
        const latestSnap = snaps[snaps.length - 1];
        const followers = latestSnap?.followerCount ?? author.followerCount ?? 0;
        const inserted = await client.query(
          `INSERT INTO kol (
             platform, sec_uid, author_uid, unique_id, nickname, bio, avatar_url, web_url, verified,
             region, niche, tier, status, rate_quote, currency, sync_enabled, first_seen_at, last_seen_at,
             shortlisted_at, notes, created_by,
             language, mcn_agency, contact_email, hashtags, secondary_categories,
             source_platform, source_id, data_status
           ) VALUES (
             'tiktok', $1, $2, $3, $4, $5, $6, $7, $8,
             'VN', $9, $10, 'active', null, 'VND', false, $11, $12,
             null, null, $13,
             'vi', null, $14, $15, '{}',
             'tiktok', $2, $16
           ) RETURNING id`,
          [
            `dtk_real_${author.uid}`,
            String(author.uid),
            handle,
            author.nickname ?? handle,
            author.signature ?? '',
            author.avatarUrl ?? null,
            author.webUrl ?? `https://www.tiktok.com/@${handle}`,
            Boolean(author.verified),
            category,
            classifyTier(followers),
            author.firstSeenAt ?? new Date().toISOString(),
            author.lastSeenAt ?? new Date().toISOString(),
            adminId,
            extractEmail(author.signature),
            tags,
            authorContents.length > 0 && snaps.length > 0 ? 'available' : 'partial',
          ],
        );
        const kolId = inserted.rows[0].id;
        byHandle.set(handle, { id: kolId, unique_id: handle, sec_uid: `dtk_real_${author.uid}` });

        const snapshotByDay = new Map();
        for (const snap of snaps) {
          const day = dayOf(snap.ts);
          const existingSnap = snapshotByDay.get(day);
          if (existingSnap && new Date(existingSnap.ts).getTime() > new Date(snap.ts).getTime()) continue;
          snapshotByDay.set(day, {
            ts: snap.ts,
            followers: snap.followerCount ?? author.followerCount ?? 0,
            totalDigg: snap.totalDigg ?? author.totalDigg ?? 0,
          });
        }
        const snapshotRows = Array.from(snapshotByDay.entries()).map(([day, snap]) => [
          kolId,
          day,
          snap.followers,
          author.followingCount ?? 0,
          snap.totalDigg,
          author.contentCount ?? 0,
          snap.ts,
        ]);
        if (snapshotRows.length === 0) {
          snapshotRows.push([
            kolId,
            dayOf(author.lastSeenAt ?? new Date().toISOString()),
            followers,
            author.followingCount ?? 0,
            author.totalDigg ?? 0,
            author.contentCount ?? 0,
            author.lastSeenAt ?? new Date().toISOString(),
          ]);
        }
        await insertRows(
          client,
          'kol_snapshot_daily',
          ['kol_id', 'day', 'followers', 'following', 'total_likes', 'video_count', 'source_ts'],
          snapshotRows,
          `ON CONFLICT (kol_id, day) DO UPDATE SET
             followers = excluded.followers, following = excluded.following,
             total_likes = excluded.total_likes, video_count = excluded.video_count,
             source_ts = excluded.source_ts`,
        );

        // Videos for this real author
        const videoRows = [];
        for (const content of authorContents) {
          videoRows.push([
            kolId,
            content.contentId,
            content.description || content.title || '',
            content.createdAt,
            content.durationMs ?? null,
            content.coverUrl ?? null,
            content.webUrl ?? `https://www.tiktok.com/@${handle}/video/${content.contentId}`,
            content.musicTitle ?? null,
            content.tags ?? [],
            ['live', 'deleted', 'private', 'unknown'].includes(content.availability)
              ? content.availability
              : 'live',
            content.firstSeenAt ?? new Date().toISOString(),
            content.lastSeenAt ?? new Date().toISOString(),
            toneFor(content.contentId),
            content.lastSeenAt ?? content.firstSeenAt ?? new Date().toISOString(),
          ]);
        }
        await insertRows(
          client,
          'video',
          [
            'kol_id', 'platform', 'video_id', 'description', 'created_at', 'duration_ms',
            'cover_url', 'web_url', 'music_title', 'hashtags', 'availability',
            'first_seen_at', 'last_seen_at', 'thumbnail_tone', 'collected_at',
          ],
          videoRows.map((row) => [
            row[0], 'tiktok', row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8],
            row[9], row[10], row[11], row[12], row[13],
          ]),
          `ON CONFLICT (platform, video_id) DO NOTHING`,
        );

        // Video snapshots for this author's contents
        const videoIdRows = await client.query(
          'select id, video_id from video where kol_id = $1',
          [kolId],
        );
        const videoIdByPlatformId = new Map(
          videoIdRows.rows.map((row) => [String(row.video_id), row.id]),
        );
        const vsByKey = new Map();
        for (const content of authorContents) {
          const videoRowId = videoIdByPlatformId.get(String(content.contentId));
          if (!videoRowId) continue;
          const snapsForVideo = videoSnapsByContent.get(String(content.contentId)) ?? [];
          for (const snap of snapsForVideo) {
            if (!snap.ts) continue;
            const day = dayOf(snap.ts);
            const key = `${videoRowId}|${day}`;
            const prev = vsByKey.get(key);
            if (prev && new Date(prev[7]).getTime() > new Date(snap.ts).getTime()) continue;
            vsByKey.set(key, [
              videoRowId,
              day,
              snap.views,
              snap.likes,
              snap.comments,
              snap.shares,
              snap.saves,
              snap.ts,
            ]);
          }
        }
        const vsRows = Array.from(vsByKey.values());
        await insertRows(
          client,
          'video_snapshot_daily',
          ['video_id', 'day', 'views', 'likes', 'comments', 'shares', 'saves', 'source_ts'],
          vsRows,
          `ON CONFLICT (video_id, day) DO UPDATE SET
             views = excluded.views, likes = excluded.likes, comments = excluded.comments,
             shares = excluded.shares, saves = excluded.saves, source_ts = excluded.source_ts`,
        );
        realImported += 1;
      }
    }
    console.log(`Real dtk creators: imported=${realImported}, overlapped/enriched=${realMerged}`);

    /* ------------------------------------------------------------------ */
    /* 4. Shortlists from fixture + beauty shortlist                       */
    /* ------------------------------------------------------------------ */
    for (const list of FIXTURE.shortlists ?? []) {
      const inserted = await client.query(
        `INSERT INTO shortlist (name, description, niche, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [
          list.name,
          list.description ?? '',
          list.niche ?? 'General',
          adminId,
          list.createdAt ?? new Date().toISOString(),
          list.updatedAt ?? new Date().toISOString(),
        ],
      );
      const shortlistId = inserted.rows[0].id;
      for (const entry of list.entries ?? []) {
        const kolId = fixtureCreatorMap.get(entry.creatorId);
        if (!kolId) continue;
        await client.query(
          `INSERT INTO shortlist_entry (shortlist_id, kol_id, note, added_at)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (shortlist_id, kol_id) DO UPDATE SET note = excluded.note`,
          [shortlistId, kolId, entry.note ?? '', entry.addedAt ?? new Date().toISOString()],
        );
        await client.query(
          'UPDATE kol SET shortlisted_at = coalesce(shortlisted_at, $2) WHERE id = $1',
          [kolId, entry.addedAt ?? new Date().toISOString()],
        );
      }
    }

    const beautyShortlisted = await client.query(
      `SELECT id, shortlisted_at FROM kol
       WHERE sec_uid LIKE 'beauty\\_%' AND shortlisted_at IS NOT NULL
       ORDER BY shortlisted_at ASC LIMIT 10`,
    );
    if (beautyShortlisted.rows.length > 0) {
      const now = new Date().toISOString();
      const inserted = await client.query(
        `INSERT INTO shortlist (name, description, niche, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$5) RETURNING id`,
        [
          'Top KOC Beauty tiềm năng (bộ dữ liệu mẫu 6 tháng)',
          'Được chọn tự động theo điểm hiệu suất từ bộ dữ liệu mock 144 KOC beauty.',
          'Beauty & Skincare',
          adminId,
          now,
        ],
      );
      const shortlistId = inserted.rows[0].id;
      for (const [index, row] of beautyShortlisted.rows.entries()) {
        await client.query(
          `INSERT INTO shortlist_entry (shortlist_id, kol_id, note, added_at)
           VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [
            shortlistId,
            row.id,
            `Điểm hiệu suất nổi bật trong nhóm KOC beauty (top ${index + 1}).`,
            row.shortlisted_at ?? now,
          ],
        );
      }
    }

    /* ------------------------------------------------------------------ */
    /* 5. Campaigns from fixture + map legacy bookings                     */
    /* ------------------------------------------------------------------ */
    const statusMap = { planning: 'draft', active: 'active', completed: 'completed' };
    for (const cmp of FIXTURE.campaigns ?? []) {
      const inserted = await client.query(
        `INSERT INTO campaign (
           name, product, objective, budget, currency, status, created_by,
           created_at, updated_at, target_category
         ) VALUES ($1, null, $2, null, 'VND', $3, $4, $5, $6, $7) RETURNING id`,
        [
          cmp.name,
          cmp.objective ?? '',
          statusMap[cmp.status] ?? 'draft',
          adminId,
          cmp.createdAt ?? new Date().toISOString(),
          cmp.updatedAt ?? new Date().toISOString(),
          cmp.targetCategory ?? 'All Categories',
        ],
      );
      const campaignId = inserted.rows[0].id;
      for (const item of cmp.creators ?? []) {
        const kolId = fixtureCreatorMap.get(item.creatorId);
        if (!kolId) continue;
        await client.query(
          `INSERT INTO campaign_creator (
             campaign_id, kol_id, status, deliverable_type, notes, estimated_fee_usd, added_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (campaign_id, kol_id) DO UPDATE SET
             status = excluded.status, deliverable_type = excluded.deliverable_type,
             notes = excluded.notes, estimated_fee_usd = excluded.estimated_fee_usd`,
          [
            campaignId,
            kolId,
            item.status ?? 'shortlisted',
            item.deliverableType ?? null,
            item.notes ?? '',
            item.estimatedFeeUsd ?? null,
            item.addedAt ?? new Date().toISOString(),
          ],
        );
      }
    }

    // Map existing seed-beauty campaigns / bookings to campaign_creator rows.
    await client.query(
      `UPDATE campaign SET target_category = 'Beauty & Skincare'
       WHERE target_category IS NULL AND name NOT LIKE 'Chiến dịch%'`,
    );
    const bookingRows = await client.query(
      `SELECT b.campaign_id, b.kol_id, b.status, b.quoted_price, b.deliverables,
              b.result_notes, b.created_at
       FROM booking b
       WHERE b.campaign_id IS NOT NULL`,
    );
    const bookingStatusMap = {
      prospect: 'identified',
      contacted: 'contacted',
      negotiating: 'negotiating',
      booked: 'confirmed',
      completed: 'confirmed',
      cancelled: 'declined',
    };
    for (const row of bookingRows.rows) {
      const deliverables = String(row.deliverables ?? '');
      const deliverableType = /live|livestream/i.test(deliverables)
        ? 'live_commerce'
        : /video/i.test(deliverables)
          ? 'video_ads'
          : 'brand_awareness';
      const feeUsd =
        row.quoted_price !== null ? Math.round((Number(row.quoted_price) / 25_000) * 100) / 100 : null;
      await client.query(
        `INSERT INTO campaign_creator (
           campaign_id, kol_id, status, deliverable_type, notes, estimated_fee_usd, added_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (campaign_id, kol_id) DO NOTHING`,
        [
          row.campaign_id,
          row.kol_id,
          bookingStatusMap[row.status] ?? 'shortlisted',
          deliverableType,
          [deliverables, row.result_notes].filter(Boolean).join(' · ').slice(0, 500),
          feeUsd,
          row.created_at ?? new Date().toISOString(),
        ],
      );
    }

    const summary = await client.query(`
      SELECT
        (SELECT count(*)::int FROM kol) AS kols,
        (SELECT count(*)::int FROM video) AS videos,
        (SELECT count(*)::int FROM kol_snapshot_daily) AS snapshots,
        (SELECT count(*)::int FROM store) AS stores,
        (SELECT count(*)::int FROM product) AS products,
        (SELECT count(*)::int FROM shortlist) AS shortlists,
        (SELECT count(*)::int FROM campaign) AS campaigns,
        (SELECT count(*)::int FROM campaign_creator) AS campaign_creators,
        (SELECT count(*)::int FROM kol WHERE source_platform = 'tiktok') AS real_kols,
        (SELECT count(*)::int FROM creator_commerce WHERE availability = 'available') AS commerce_kols
    `);
    console.log('CreatorPulse seed complete:', summary.rows[0]);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
