#!/usr/bin/env node
/**
 * Generate 6 months of deterministic mock data for 50 KOLs.
 *
 *   node --env-file=.env scripts/mock-6m.mjs
 *   node --env-file=.env scripts/mock-6m.mjs --cleanup
 *
 * What it writes:
 *  - kol_snapshot_daily: followers/following/total_likes/video_count/day
 *  - kol_metrics_daily: growth, median views, ER, score, rank_niche
 *  - video + video_snapshot_daily: `[MOCK]` videos for KOLs with few videos
 *  - campaign/booking/alert: mock booking pipeline for UI testing
 *
 * Mock daily rows are upserted by (kol_id, day). A marker in `setting`
 * (`mock6m.run`) lets --cleanup remove exactly the generated KOL/date range.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DAYS = Math.max(1, Number(process.env.MOCK_DAYS ?? 180));
const LIMIT = Math.max(1, Number(process.env.MOCK_KOLS ?? 50));
const SEED = Number(process.env.MOCK_SEED ?? 20261212);
const cleanup = process.argv.includes('--cleanup');
const DB_URL = process.env.DATABASE_URL;

if (!DB_URL) {
  console.error('DATABASE_URL is required; run with: node --env-file=.env scripts/mock-6m.mjs');
  process.exit(1);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED);
const rand = (min, max) => min + rng() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (array) => array[Math.floor(rng() * array.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value, digits = 6) => Number(value.toFixed(digits));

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
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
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

const top50 = (() => {
  const file = path.join(ROOT, 'data/top50-kol-koc-vn-2026.csv');
  if (!fs.existsSync(file)) return [];
  const raw = parseCsv(fs.readFileSync(file, 'utf8'));
  const header = raw[0].map((cell) => cell.replace(/^\uFEFF/, '').trim().toLowerCase());
  const idx = (name) => header.indexOf(name);
  return raw.slice(1).map((cells) => {
    const cell = (i) => (i >= 0 && i < cells.length ? cells[i].trim() : '');
    return {
      handle: cell(idx('handle')).replace(/^@/, '').toLowerCase(),
      followers: Number(cell(idx('followers_approx'))) || null,
      niche: cell(idx('niche')),
    };
  }).filter((row) => row.handle);
})();
const top50ByHandle = new Map(top50.map((row) => [row.handle, row]));

const THEMES = {
  beauty: ['Review son kem', 'Skincare routine', 'Mặt nạ buổi tối', 'Livestream bán son', 'Makeup đi tiệc'],
  fashion: ['Mix đồ đi làm', 'Outfit cuối tuần', 'Try-on haul', 'Phối phụ kiện'],
  food: ['Món ăn gia đình', 'Food tour', 'Nấu ăn nhanh', 'Review quán'],
  fitness: ['Workout tại nhà', 'Chạy bộ buổi sáng', 'Healthy meal'],
  travel: ['Travel vlog', 'Review homestay', 'Food tour địa phương'],
  entertainment: ['Tình huống hài', 'Behind the scenes', 'Trend TikTok'],
  education: ['Mẹo học nhanh', 'Giải thích 60 giây'],
  tech: ['Review thiết bị', 'Mẹo dùng điện thoại'],
  family: ['Một ngày của mẹ', 'Món ăn cho bé'],
  lifestyle: ['Vlog một ngày', 'Sắp xếp nhà cửa'],
  other: ['Video mới', 'Chia sẻ hằng ngày'],
};
const TAGS = {
  beauty: ['beauty', 'makeup', 'skincare', 'colorkey', 'lipstick'],
  fashion: ['fashion', 'outfit', 'style'],
  food: ['food', 'review', 'nauan'],
  fitness: ['fitness', 'workout', 'health'],
  travel: ['travel', 'review'],
  entertainment: ['entertainment', 'funny', 'trend'],
  education: ['education', 'tips'],
  tech: ['tech', 'review'],
  family: ['family', 'baby'],
  lifestyle: ['lifestyle', 'vlog'],
  other: ['tiktok'],
};

function dayString(offsetDays) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
const days = Array.from({ length: DAYS }, (_, i) => dayString(i - (DAYS - 1)));
const today = days[days.length - 1];

async function insertRows(client, table, columns, rows, conflict) {
  if (rows.length === 0) return;
  const chunkSize = Math.max(1, Math.floor(2000 / columns.length));
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const placeholders = chunk
      .map((_, rowIndex) => `(${columns.map((__, colIndex) => `$${rowIndex * columns.length + colIndex + 1}`).join(',')})`)
      .join(',');
    const values = chunk.flat();
    await client.query(
      `INSERT INTO ${table} (${columns.join(',')}) VALUES ${placeholders} ${conflict ?? ''}`,
      values,
    );
  }
}

async function cleanupMock(client) {
  const marker = await client.query("select value from setting where key='mock6m.run'");
  if (marker.rowCount === 0) {
    console.log('No mock6m marker; deleting [MOCK] videos/campaigns/alerts only.');
  } else {
    const value = marker.rows[0].value;
    const kolIds = value.kolIds ?? [];
    const from = value.from;
    const to = value.to;
    if (kolIds.length > 0 && from && to) {
      await client.query(
        `DELETE FROM kol_metrics_daily WHERE kol_id = ANY($1) AND day BETWEEN $2 AND $3`,
        [kolIds, from, to],
      );
      await client.query(
        `DELETE FROM kol_snapshot_daily WHERE kol_id = ANY($1) AND day BETWEEN $2 AND $3`,
        [kolIds, from, to],
      );
    }
    for (const [kolId, iso] of Object.entries(value.firstSeenAt ?? {})) {
      await client.query('update kol set first_seen_at=coalesce($2, now()) where id=$1', [
        kolId,
        iso ? new Date(iso) : null,
      ]);
    }
  }
  await client.query("delete from alert where message like '[MOCK]%'");
  await client.query(
    `delete from booking where campaign_id in (select id from campaign where name like '[MOCK]%')`,
  );
  await client.query("delete from campaign where name like '[MOCK]%'");
  await client.query("delete from video where video_id like 'mock6m_%'");
  await client.query("delete from setting where key='mock6m.run'");
  console.log('Mock data removed.');
}

async function main() {
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    if (cleanup) {
      await cleanupMock(client);
      return;
    }

    const handles = top50.map((row) => row.handle);
    const kols = (
      await client.query(
        `select k.id, k.unique_id, k.nickname, k.niche, k.tier, k.first_seen_at,
                m.followers as metric_followers, m.median_views_30, m.er_median_30,
                s.followers as snapshot_followers,
                (select count(*) from video v where v.kol_id=k.id) as video_count
         from kol k
         left join lateral (
           select followers, median_views_30, er_median_30
           from kol_metrics_daily where kol_id=k.id order by day desc limit 1
         ) m on true
         left join lateral (
           select followers from kol_snapshot_daily where kol_id=k.id order by day desc limit 1
         ) s on true
         where k.status='active'
         order by (case when lower(k.unique_id) = any($1::text[]) then 0 else 1 end),
                  coalesce(m.followers, s.followers, 0) desc
         limit $2`,
        [handles, LIMIT],
      )
    ).rows;

    if (kols.length === 0) {
      console.error('No KOLs found.');
      return;
    }
    const originalFirstSeen = new Map(
      kols.map((kol) => [kol.id, kol.first_seen_at ? new Date(kol.first_seen_at).toISOString() : null]),
    );

    console.log(`Generating ${DAYS} days for ${kols.length} KOLs (${days[0]} → ${today})`);

    const snapshotRows = [];
    const metricRows = [];
    const metricsByDayNiche = new Map();
    const mockVideos = [];

    for (const kol of kols) {
      const csv = top50ByHandle.get(String(kol.unique_id).toLowerCase());
      const currentFollowers =
        Number(kol.metric_followers ?? kol.snapshot_followers ?? csv?.followers ?? 0) ||
        randInt(50_000, 2_000_000);
      const baseMedian =
        Number(kol.median_views_30) || Math.max(100, Math.round(currentFollowers * rand(0.02, 0.15)));
      const baseEr = Number(kol.er_median_30) || rand(0.01, 0.08);
      const growthRoll = rng();
      const growth =
        growthRoll < 0.55 ? rand(0.2, 1.2) : growthRoll < 0.8 ? rand(-0.05, 0.1) : rand(-0.3, -0.05);
      const startFollowers = Math.max(1000, Math.round(currentFollowers / (1 + growth)));
      const phase = rand(0, Math.PI * 2);
      const dropDay = randInt(40, DAYS - 10);
      const spikeDay = randInt(20, DAYS - 20);
      const likesPerFollower = rand(3, 28);
      const videoBase = Number(kol.video_count) || 0;
      const following = randInt(50, 1200);

      const series = [];
      for (let i = 0; i < DAYS; i += 1) {
        const trend = 1 + growth * (i / Math.max(1, DAYS - 1));
        const wave = Math.sin((i / 7) * Math.PI * 2 + phase) * 0.006;
        const noise = (rng() - 0.5) * 0.004;
        let followers = startFollowers * trend * (1 + wave + noise);
        if (i === dropDay) followers *= 0.94;
        if (i === spikeDay) followers *= 1.05;
        followers = Math.max(1000, Math.round(followers));
        series.push(followers);
      }

      const current = series[series.length - 1];
      for (let i = 0; i < DAYS; i += 1) {
        const day = days[i];
        const followers = series[i];
        const prev7 = series[Math.max(0, i - 7)];
        const prev30 = series[Math.max(0, i - 30)];
        const growth7d = prev7 > 0 ? (followers - prev7) / prev7 : 0;
        const growth30d = prev30 > 0 ? (followers - prev30) / prev30 : 0;
        const ratio = current > 0 ? followers / current : 1;
        const medianViews = Math.max(10, Math.round(baseMedian * ratio * rand(0.85, 1.15)));
        const meanViews = Math.max(medianViews, Math.round(medianViews * rand(1.3, 2.2)));
        const er = clamp(baseEr * rand(0.8, 1.2), 0.001, 0.3);
        const commentRate = clamp(er * rand(0.03, 0.12), 0, 0.2);
        const saveRate = clamp(er * rand(0.08, 0.3), 0, 0.3);
        const consistency = clamp(rand(0.4, 0.9), 0, 1);
        const outlier = clamp(rand(0.03, 0.33), 0, 1);
        const postingFreq = round(rand(1, 10), 2);
        const score = clamp(
          round(
            10 +
              er * 600 +
              Math.log10(medianViews + 1) * 8 +
              growth7d * 100 * 0.2 +
              consistency * 15 +
              postingFreq * 1.5,
            2,
          ),
          0,
          100,
        );
        const totalLikes = Math.round(
          followers * likesPerFollower * rand(0.9, 1.1) * Math.max(0.5, ratio),
        );
        const videoCount = Math.max(0, videoBase + Math.round((i / DAYS) * rand(2, 12)));

        snapshotRows.push([
          kol.id,
          day,
          followers,
          following,
          totalLikes,
          videoCount,
          new Date(`${day}T12:00:00Z`),
        ]);
        metricRows.push([
          kol.id,
          day,
          followers,
          round(growth7d),
          round(growth30d),
          medianViews,
          meanViews,
          round(er),
          round(commentRate),
          round(saveRate),
          round(consistency),
          round(outlier),
          postingFreq,
          score,
          null,
        ]);
        const niche = kol.niche || 'other';
        const key = `${day}|${niche}`;
        if (!metricsByDayNiche.has(key)) metricsByDayNiche.set(key, []);
        metricsByDayNiche.get(key).push(metricRows[metricRows.length - 1]);
      }

      const existingMock = Math.min(Number(kol.video_count) || 0, 12);
      // Always leave at least 6 mock videos per KOL so view-durability
      // analytics has a sample, even when the KOL already has real videos.
      const needed = Math.max(6, 12 - existingMock);
      const themes = THEMES[kol.niche] || THEMES.other;
      const tags = TAGS[kol.niche] || TAGS.other;
      for (let n = 0; n < needed; n += 1) {
        const createdOffset = randInt(-DAYS + 5, -5);
        const createdAt = new Date(`${dayString(createdOffset)}T${String(randInt(8, 23)).padStart(2, '0')}:00:00Z`);
        const videoId = `mock6m_${String(kol.id).slice(0, 8)}_${n}`;
        mockVideos.push({
          kolId: kol.id,
          videoId,
          description: `[MOCK] ${pick(themes)}`,
          createdAt,
          hashtags: [tags[0], tags[1], 'mock6m'],
          webUrl: `https://www.tiktok.com/@${kol.unique_id}/video/${videoId}`,
          targetViews: Math.round(baseMedian * rand(0.5, 3)),
        });
      }
    }

    // rank_niche per day, score descending
    for (const rows of metricsByDayNiche.values()) {
      rows.sort((a, b) => Number(b[13]) - Number(a[13]));
      rows.forEach((row, index) => {
        row[14] = index + 1;
      });
    }

    await insertRows(
      client,
      'kol_snapshot_daily',
      ['kol_id', 'day', 'followers', 'following', 'total_likes', 'video_count', 'source_ts'],
      snapshotRows,
      `ON CONFLICT (kol_id, day) DO UPDATE SET
         followers=excluded.followers, following=excluded.following,
         total_likes=excluded.total_likes, video_count=excluded.video_count,
         source_ts=excluded.source_ts`,
    );
    await insertRows(
      client,
      'kol_metrics_daily',
      [
        'kol_id', 'day', 'followers', 'growth_7d', 'growth_30d', 'median_views_30',
        'mean_views_30', 'er_median_30', 'comment_rate_30', 'save_rate_30',
        'consistency_30', 'outlier_ratio_30', 'posting_freq_28', 'score', 'rank_niche',
      ],
      metricRows,
      `ON CONFLICT (kol_id, day) DO UPDATE SET
         followers=excluded.followers, growth_7d=excluded.growth_7d,
         growth_30d=excluded.growth_30d, median_views_30=excluded.median_views_30,
         mean_views_30=excluded.mean_views_30, er_median_30=excluded.er_median_30,
         comment_rate_30=excluded.comment_rate_30, save_rate_30=excluded.save_rate_30,
         consistency_30=excluded.consistency_30, outlier_ratio_30=excluded.outlier_ratio_30,
         posting_freq_28=excluded.posting_freq_28, score=excluded.score,
         rank_niche=excluded.rank_niche`,
    );

    for (const video of mockVideos) {
      const inserted = await client.query(
        `INSERT INTO video
           (kol_id, platform, video_id, description, created_at, duration_ms, cover_url,
            web_url, music_title, hashtags, availability, first_seen_at, last_seen_at)
         VALUES ($1,'tiktok',$2,$3,$4,$5,null,$6,$7,$8,'live',now(),now())
         ON CONFLICT (platform, video_id) DO UPDATE SET
           description=excluded.description, created_at=excluded.created_at,
           hashtags=excluded.hashtags, last_seen_at=now()
         RETURNING id`,
        [
          video.kolId,
          video.videoId,
          video.description,
          video.createdAt,
          randInt(8000, 90000),
          video.webUrl,
          '[MOCK] background music',
          video.hashtags,
        ],
      );
      const videoRowId = inserted.rows[0].id;
      const startDay = new Date(video.createdAt);
      const snapshots = [];
      for (let d = 0; d < 30; d += 1) {
        const date = new Date(startDay);
        date.setUTCDate(date.getUTCDate() + d);
        const day = date.toISOString().slice(0, 10);
        if (day > today) break;
        const progress = 0.2 + 0.8 * (1 - Math.exp(-3 * (d / 30)));
        const views = Math.max(10, Math.round(video.targetViews * progress * rand(0.95, 1.05)));
        snapshots.push([
          videoRowId,
          day,
          views,
          Math.round(views * rand(0.03, 0.08)),
          Math.round(views * rand(0.001, 0.01)),
          Math.round(views * rand(0.0005, 0.005)),
          Math.round(views * rand(0.002, 0.015)),
          new Date(`${day}T12:00:00Z`),
        ]);
      }
      await insertRows(
        client,
        'video_snapshot_daily',
        ['video_id', 'day', 'views', 'likes', 'comments', 'shares', 'saves', 'source_ts'],
        snapshots,
        `ON CONFLICT (video_id, day) DO UPDATE SET
           views=excluded.views, likes=excluded.likes, comments=excluded.comments,
           shares=excluded.shares, saves=excluded.saves, source_ts=excluded.source_ts`,
      );
    }

    // mock campaigns, bookings, alerts
    const campaignNames = [
      '[MOCK] Colorkey Son',
      '[MOCK] Colorkey Mặt nạ',
      '[MOCK] Colorkey Sữa rửa mặt',
    ];
    const campaignIds = [];
    for (const name of campaignNames) {
      const existing = await client.query('select id from campaign where name=$1 limit 1', [name]);
      if (existing.rowCount > 0) {
        campaignIds.push(existing.rows[0].id);
      } else {
        const inserted = await client.query(
          `insert into campaign (name, product, objective, budget, start_date, end_date, status)
           values ($1,$2,'awareness',$3,$4,$5,'active') returning id`,
          [
            name,
            name.replace('[MOCK] ', ''),
            randInt(50, 300) * 1_000_000,
            dayString(-30),
            dayString(30),
          ],
        );
        campaignIds.push(inserted.rows[0].id);
      }
    }

    await client.query(
      `delete from booking where campaign_id = any($1::uuid[])`,
      [campaignIds],
    );
    const statuses = ['prospect', 'contacted', 'negotiating', 'booked', 'completed', 'cancelled'];
    const bookingRows = [];
    for (let i = 0; i < 30; i += 1) {
      const kol = kols[randInt(0, kols.length - 1)];
      const status = pick(statuses);
      const completed = status === 'completed';
      bookingRows.push([
        pick(campaignIds),
        kol.id,
        status,
        randInt(1, 30) * 1_000_000,
        'VND',
        '1 video + 1 story',
        dayString(-randInt(0, 40)),
        dayString(randInt(1, 30)),
        completed ? randInt(20_000, 500_000) : null,
        completed ? randInt(500, 20_000) : null,
        completed ? '[MOCK] completed booking' : null,
      ]);
    }
    await insertRows(
      client,
      'booking',
      [
        'campaign_id', 'kol_id', 'status', 'quoted_price', 'currency', 'deliverables',
        'start_date', 'end_date', 'result_views', 'result_engagement', 'result_notes',
      ],
      bookingRows,
    );

    await client.query("delete from alert where message like '[MOCK]%'");
    const alertRows = [];
    for (let i = 0; i < 20; i += 1) {
      const kol = kols[randInt(0, kols.length - 1)];
      const type = pick(['follower_drop', 'er_drop', 'no_new_video']);
      alertRows.push([
        type,
        pick(['info', 'warning', 'critical']),
        kol.id,
        `[MOCK] ${type} · ${kol.nickname}`,
        pick(['open', 'acknowledged', 'resolved']),
        new Date(`${dayString(-randInt(1, 20))}T12:00:00Z`),
      ]);
    }
    await insertRows(
      client,
      'alert',
      ['type', 'severity', 'kol_id', 'message', 'status', 'created_at'],
      alertRows,
    );

    // Make the UI show the mock 6-month history as "tracked since" so the
    // data-maturity label is consistent with the charts. Originals are kept
    // in the marker and restored by --cleanup.
    for (const kol of kols) {
      await client.query('update kol set first_seen_at=$2 where id=$1', [
        kol.id,
        new Date(`${days[0]}T00:00:00Z`),
      ]);
    }

    const marker = {
      at: new Date().toISOString(),
      seed: SEED,
      days: DAYS,
      from: days[0],
      to: today,
      kolIds: kols.map((kol) => kol.id),
      kols: kols.map((kol) => kol.unique_id),
      firstSeenAt: Object.fromEntries(originalFirstSeen),
    };
    await client.query(
      `insert into setting (key, value) values ('mock6m.run', $1::jsonb)
       on conflict (key) do update set value=excluded.value`,
      [JSON.stringify(marker)],
    );

    console.log(
      `OK snapshots=${snapshotRows.length} metrics=${metricRows.length} ` +
        `mockVideos=${mockVideos.length} bookings=30 alerts=20`,
    );
    console.log(`Mock KOLs: ${kols.map((kol) => kol.unique_id).join(', ')}`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
