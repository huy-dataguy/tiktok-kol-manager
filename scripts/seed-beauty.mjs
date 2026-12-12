#!/usr/bin/env node
/**
 * Seed production/demo data for the beauty brand workspace.
 *
 *   DATABASE_URL=... node scripts/seed-beauty.mjs
 *
 * What it does (idempotent reset):
 *  - imports the 144 beauty KOC from data/beauty-200-kol-koc-vn-2026.csv
 *  - generates 180 days of follower snapshots + metrics per KOC
 *  - generates 12 videos per KOC with 30-day view snapshots
 *  - shortlists 10 mid-tier KOC for the demo brand
 *  - creates 3 beauty campaigns, ~30 bookings and brand-facing signals
 *
 * Deterministic (fixed seed) so redeploys look the same.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CSV_PATH = path.join(ROOT, 'data/beauty-200-kol-koc-vn-2026.csv');
const DAYS = 180;
const VIDEOS_PER_KOL = 12;
const SEED = 20261212;
const DB_URL = process.env.DATABASE_URL;

if (!DB_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

/* ---------- deterministic random ---------- */
let state = SEED >>> 0;
function rng() {
  state += 0x6d2b79f5;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (min, max) => min + rng() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (list) => list[Math.floor(rng() * list.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value, digits = 6) => Number(value.toFixed(digits));

/* ---------- csv ---------- */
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

const raw = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
const header = raw[0].map((cell) => cell.replace(/^\uFEFF/, '').trim().toLowerCase());
const col = (name) => header.indexOf(name);
const cellOf = (cells, name) => {
  const index = col(name);
  return index >= 0 && index < cells.length ? cells[index].trim() : '';
};

const TIER_MAP = { nano: 'nano', micro: 'micro', mid: 'mid', macro: 'macro', mega: 'mega' };
const TIER_FOLLOWERS = {
  nano: 4_000,
  micro: 45_000,
  mid: 250_000,
  macro: 1_200_000,
  mega: 5_000_000,
};
const VIEW_RATE = {
  nano: [0.28, 0.75],
  micro: [0.16, 0.46],
  mid: [0.1, 0.32],
  macro: [0.05, 0.2],
  mega: [0.02, 0.09],
};
const ER_RANGE = {
  nano: [0.03, 0.11],
  micro: [0.025, 0.1],
  mid: [0.018, 0.08],
  macro: [0.012, 0.055],
  mega: [0.008, 0.035],
};

const CAPTIONS = {
  makeup: [
    'Review son kem lì đáng mua nhất mùa này',
    'Makeup đi tiệc 10 phút cùng tông đào',
    'Test độ bền nền khi đi nắng cả ngày',
    'Livestream chốt đơn son cho khách quen',
    'Một lớp makeup tự nhiên đi làm',
  ],
  skincare: [
    'Routine skincare tối giản cho da dầu',
    'Review serum vitamin C sau 4 tuần',
    'Mặt nạ dưỡng ẩm 15 phút tại nhà',
    'Da mụn ẩn và cách mình phục hồi',
    'Sản phẩm nào đáng tiền dưới 300k?',
  ],
  hair: [
    'Chăm sóc tóc khô xơ tại nhà',
    'Gội đầu đúng cách để bớt gãy rụng',
    'Phục hồi tóc nhuộm chỉ với 2 bước',
  ],
  perfume: [
    'Review nước hoa mùi hoa cỏ thanh lịch',
    'Chọn mùi hương cho mùa thu',
    'Nước hoa lưu hương lâu dưới 500k',
  ],
  'beauty-review': [
    'Review mỹ phẩm dưới 200k',
    'Đập hộp haul beauty cuối tháng',
    'Mỹ phẩm nào thật sự đáng mua?',
  ],
  beauty: [
    'Mẹo làm đẹp mỗi ngày',
    'Review sản phẩm mình dùng 30 ngày',
    'Góc làm đẹp buổi sáng',
  ],
};
const TAGS = {
  makeup: ['makeup', 'son', 'beauty'],
  skincare: ['skincare', 'duongda', 'beauty'],
  hair: ['haircare', 'toc', 'beauty'],
  perfume: ['perfume', 'nuochoa', 'beauty'],
  'beauty-review': ['review', 'beauty', 'mypham'],
  beauty: ['beauty', 'lamdep', 'review'],
};

function dayString(offsetDays) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
const days = Array.from({ length: DAYS }, (_, i) => dayString(i - (DAYS - 1)));
const today = days[days.length - 1];

function estimatePrice(medianViews) {
  return Math.round((medianViews / 1000) * 200_000);
}

function groupLabel(tier) {
  if (tier === 'mega' || tier === 'macro') return 'Macro';
  if (tier === 'mid') return 'Mid';
  if (tier === 'micro') return 'Micro';
  return 'Nano';
}

/* ---------- koc list ---------- */
const seen = new Set();
const kocs = raw
  .slice(1)
  .filter((cells) => cellOf(cells, 'segment') === 'beauty')
  .map((cells, index) => {
    const handle = cellOf(cells, 'handle').replace(/^@/, '').trim().toLowerCase();
    if (!handle || seen.has(handle)) return null;
    seen.add(handle);
    const tier = TIER_MAP[cellOf(cells, 'tier').toLowerCase()] ?? 'micro';
    const followers = Number(cellOf(cells, 'followers_approx')) || TIER_FOLLOWERS[tier];
    const niche = cellOf(cells, 'niche') || 'beauty';
    return {
      no: index + 1,
      name: cellOf(cells, 'name') || handle,
      handle,
      url: cellOf(cells, 'tiktok_url') || `https://www.tiktok.com/@${handle}`,
      niche,
      tier,
      followers: Math.max(1_000, followers),
      liveFit: cellOf(cells, 'live_fit') || 'B',
      notes: cellOf(cells, 'notes'),
    };
  })
  .filter(Boolean);

console.log(`Beauty KOC parsed: ${kocs.length}`);

/* ---------- helpers ---------- */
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
  const client = new Client({ connectionString: DB_URL, ssl: DB_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined });
  await client.connect();
  const nameByKolId = new Map();
  try {
    console.log('Resetting workspace data…');
    for (const table of [
      'alert',
      'booking',
      'campaign',
      'video_snapshot_daily',
      'video',
      'kol_metrics_daily',
      'kol_snapshot_daily',
      'kol_tag',
      'kol',
    ]) {
      await client.query(`DELETE FROM ${table}`);
    }
    await client.query('DELETE FROM sync_state');
    await client.query("DELETE FROM setting WHERE key = 'mock6m.run'");

    const admin = await client.query("select id from app_user where role='admin' order by created_at limit 1");
    const adminId = admin.rows[0]?.id ?? null;

    /* tags */
    const tagNames = ['beauty', 'skincare', 'makeup', 'hair', 'perfume', 'beauty-review'];
    for (const name of tagNames) {
      await client.query(
        "insert into tag (name) values ($1) on conflict (name) do nothing",
        [name],
      );
    }
    const tagRows = await client.query('select id, name from tag');
    const tagIdByName = new Map(tagRows.rows.map((row) => [row.name, row.id]));

    /* koc rows */
    const snapshotRows = [];
    const metricRows = [];
    const videoPlans = [];
    const kolTags = [];
    const scores = [];
    const metricsByDayNiche = new Map();

    for (const [index, koc] of kocs.entries()) {
      const secUid = `beauty_${String(koc.no).padStart(3, '0')}_${koc.handle}`;
      const NICHE_BIO = {
        makeup: 'Makeup & son môi',
        skincare: 'Skincare & dưỡng da',
        hair: 'Chăm sóc tóc',
        perfume: 'Nước hoa & mùi hương',
        'beauty-review': 'Review mỹ phẩm',
        beauty: 'Làm đẹp & chăm sóc da',
      };
      const bio = `${NICHE_BIO[koc.niche] ?? 'Beauty'} · ${groupLabel(koc.tier)} creator · chia sẻ routine và review sản phẩm cùng cộng đồng.`;
      const inserted = await client.query(
        `INSERT INTO kol
           (platform, sec_uid, author_uid, unique_id, nickname, bio, avatar_url, web_url, verified,
            region, niche, tier, status, contact_name, contact_channel, contact_value,
            rate_quote, currency, watchlist_id, sync_enabled, first_seen_at, last_seen_at,
            shortlisted_at, notes, created_by)
         VALUES ('tiktok',$1,$2,$3,$4,$5,null,$6,$7,'VN',$8,$9,'active',null,null,null,
                 null,'VND',null,false,$10,now(),null,$11,$12)
         ON CONFLICT (platform, sec_uid) DO UPDATE SET
           unique_id=excluded.unique_id, nickname=excluded.nickname, bio=excluded.bio,
           web_url=excluded.web_url, niche=excluded.niche, tier=excluded.tier,
           last_seen_at=now(), updated_at=now()
         RETURNING id`,
        [
          secUid,
          String(7000000000000000000n + BigInt(koc.no)),
          koc.handle,
          koc.name,
          bio,
          koc.url,
          ['mega', 'macro'].includes(koc.tier) ? koc.liveFit === 'A' : false,
          koc.niche,
          koc.tier,
          new Date(`${days[0]}T00:00:00Z`),
          koc.notes.slice(0, 400) || null,
          adminId,
        ],
      );
      const kolId = inserted.rows[0].id;
      nameByKolId.set(kolId, koc.name);

      for (const tag of [koc.niche, 'beauty']) {
        const tagId = tagIdByName.get(tag);
        if (tagId) kolTags.push([kolId, tagId]);
      }

      /* growth series */
      const [erMin, erMax] = ER_RANGE[koc.tier];
      const [viewMin, viewMax] = VIEW_RATE[koc.tier];
      const baseEr = rand(erMin, erMax);
      const baseMedian = Math.max(200, Math.round(koc.followers * rand(viewMin, viewMax)));
      const growth =
        koc.tier === 'mega' || koc.tier === 'macro' ? rand(-0.03, 0.12) : rand(-0.06, 0.3);
      const startFollowers = Math.max(500, Math.round(koc.followers / (1 + growth)));
      const phase = rand(0, Math.PI * 2);
      const waveAmp = rand(0.002, 0.009);
      const spikeDay = randInt(15, DAYS - 15);
      const dropDay = randInt(30, DAYS - 5);
      const postingFreq = round(rand(2.2, 7.5), 2);
      const following = randInt(40, 900);
      const likesPerFollower = rand(4, 22);

      const series = [];
      for (let i = 0; i < DAYS; i += 1) {
        const trend = 1 + growth * (i / (DAYS - 1));
        const wave = Math.sin((i / 7) * Math.PI * 2 + phase) * waveAmp;
        const noise = (rng() - 0.5) * 0.006;
        let followers = startFollowers * trend * (1 + wave + noise);
        if (i === spikeDay) followers *= rand(1.04, 1.1);
        if (i === dropDay) followers *= rand(0.95, 0.98);
        series.push(Math.max(500, Math.round(followers)));
      }

      const current = series[series.length - 1];
      const estPrice = estimatePrice(baseMedian);
      const hasQuote = rng() < 0.45;
      if (hasQuote) {
        await client.query('update kol set rate_quote=$2 where id=$1', [
          kolId,
          Math.round(estPrice * rand(0.85, 1.2)),
        ]);
      }

      for (let i = 0; i < DAYS; i += 1) {
        const day = days[i];
        const followers = series[i];
        const prev7 = series[Math.max(0, i - 7)];
        const prev30 = series[Math.max(0, i - 30)];
        const growth7d = prev7 > 0 ? (followers - prev7) / prev7 : 0;
        const growth30d = prev30 > 0 ? (followers - prev30) / prev30 : 0;
        const ratio = current > 0 ? followers / current : 1;
        const medianViews = Math.max(50, Math.round(baseMedian * ratio * rand(0.9, 1.1)));
        const meanViews = Math.max(medianViews, Math.round(medianViews * rand(1.35, 2.1)));
        const er = clamp(baseEr * rand(0.85, 1.15), 0.002, 0.25);
        const commentRate = clamp(er * rand(0.04, 0.12), 0, 0.2);
        const saveRate = clamp(er * rand(0.1, 0.3), 0, 0.3);
        const consistency = clamp(rand(0.45, 0.92), 0, 1);
        const outlier = clamp(rand(0.04, 0.28), 0, 1);
        const score = clamp(
          Math.round(
            10 +
              er * 620 +
              Math.log10(medianViews + 1) * 8 +
              growth7d * 100 * 0.2 +
              consistency * 15 +
              postingFreq * 1.4,
          ),
          0,
          100,
        );

        snapshotRows.push([
          kolId,
          day,
          followers,
          following,
          Math.round(followers * likesPerFollower * Math.max(0.5, ratio)),
          Math.round((i / DAYS) * postingFreq * 52 + 20),
          new Date(`${day}T12:00:00Z`),
        ]);
        const metric = [
          kolId,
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
        ];
        metricRows.push(metric);
        const key = `${day}|${koc.niche}`;
        if (!metricsByDayNiche.has(key)) metricsByDayNiche.set(key, []);
        metricsByDayNiche.get(key).push(metric);

        if (i === DAYS - 1) {
          scores.push({
            kolId,
            score,
            followers,
            tier: koc.tier,
            price: estPrice,
            medianViews,
            er,
          });
        }
      }

      /* videos */
      const captions = CAPTIONS[koc.niche] ?? CAPTIONS.beauty;
      const tags = TAGS[koc.niche] ?? TAGS.beauty;
      for (let n = 0; n < VIDEOS_PER_KOL; n += 1) {
        const createdOffset = n === 0 ? -randInt(1, 6) : -randInt(7, DAYS - 4);
        const createdAt = new Date(
          `${dayString(createdOffset)}T${String(randInt(8, 23)).padStart(2, '0')}:${String(randInt(0, 59)).padStart(2, '0')}:00Z`,
        );
        const multiplier = rng() < 0.06 ? rand(6, 14) : rand(0.3, 4.2);
        const targetViews = Math.max(800, Math.round(baseMedian * multiplier));
        videoPlans.push({
          kolId,
          videoId: `beauty_${String(koc.no).padStart(3, '0')}_${n}`,
          description: captions[n % captions.length],
          createdAt,
          targetViews,
          hashtags: tags,
          handle: koc.handle,
        });
      }
    }

    /* score + rank per niche, matching the backend's percentile scoring */
    const rankOf = (values, value) => {
      if (values.length <= 1) return 0.5;
      const below = values.filter((item) => item <= value).length;
      return (below - 1) / (values.length - 1);
    };
    for (const rows of metricsByDayNiche.values()) {
      const pickValues = (index) =>
        rows.map((row) => row[index]).filter((value) => value !== null && Number.isFinite(value));
      const erValues = pickValues(7);
      const viewValues = pickValues(5);
      const growthValues = pickValues(4);
      const consistencyValues = pickValues(10);
      const cadenceValues = pickValues(12);
      for (const row of rows) {
        const score =
          100 *
          (0.35 * rankOf(erValues, row[7]) +
            0.25 * rankOf(viewValues, row[5]) +
            0.2 * rankOf(growthValues, row[4]) +
            0.1 * rankOf(consistencyValues, row[10]) +
            0.1 * rankOf(cadenceValues, row[12]));
        row[13] = Math.round(score * 100) / 100;
      }
      rows.sort((a, b) => b[13] - a[13]);
      rows.forEach((row, index) => {
        row[14] = index + 1;
      });
    }

    console.log('Writing snapshots + metrics…');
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

    console.log('Writing videos…');
    await insertRows(
      client,
      'video',
      [
        'kol_id', 'platform', 'video_id', 'description', 'created_at', 'duration_ms',
        'cover_url', 'web_url', 'music_title', 'hashtags', 'availability',
        'first_seen_at', 'last_seen_at',
      ],
      videoPlans.map((video) => [
        video.kolId,
        'tiktok',
        video.videoId,
        video.description,
        video.createdAt,
        randInt(8_000, 95_000),
        null,
        `https://www.tiktok.com/@${video.handle}/video/${video.videoId}`,
        pick(['Nhạc trend beauty', 'Sound gốc', 'Nhạc chill buổi sáng']),
        video.hashtags,
        'live',
        new Date(),
        new Date(),
      ]),
      `ON CONFLICT (platform, video_id) DO UPDATE SET
         description=excluded.description, created_at=excluded.created_at,
         hashtags=excluded.hashtags, last_seen_at=now()`,
    );

    const videoIdRows = await client.query(
      "select id, video_id from video where video_id like 'beauty\\_%'",
    );
    const videoIdByKey = new Map(videoIdRows.rows.map((row) => [row.video_id, row.id]));

    const videoSnapshotRows = [];
    for (const video of videoPlans) {
      const videoRowId = videoIdByKey.get(video.videoId);
      if (!videoRowId) continue;
      const startDay = video.createdAt;
      for (let d = 0; d < 30; d += 1) {
        const date = new Date(startDay);
        date.setUTCDate(date.getUTCDate() + d);
        const day = date.toISOString().slice(0, 10);
        if (day > today) break;
        const progress = 0.25 + 0.75 * (1 - Math.exp(-4 * (d / 30)));
        const views = Math.max(50, Math.round(video.targetViews * progress * rand(0.97, 1.03)));
        videoSnapshotRows.push([
          videoRowId,
          day,
          views,
          Math.round(views * rand(0.035, 0.07)),
          Math.round(views * rand(0.002, 0.008)),
          Math.round(views * rand(0.001, 0.004)),
          Math.round(views * rand(0.003, 0.014)),
          new Date(`${day}T12:00:00Z`),
        ]);
      }
    }
    await insertRows(
      client,
      'video_snapshot_daily',
      ['video_id', 'day', 'views', 'likes', 'comments', 'shares', 'saves', 'source_ts'],
      videoSnapshotRows,
      `ON CONFLICT (video_id, day) DO UPDATE SET
         views=excluded.views, likes=excluded.likes, comments=excluded.comments,
         shares=excluded.shares, saves=excluded.saves, source_ts=excluded.source_ts`,
    );

    await insertRows(
      client,
      'kol_tag',
      ['kol_id', 'tag_id'],
      kolTags,
      'ON CONFLICT DO NOTHING',
    );

    /* shortlist: top 10 mid-tier fit-A-ish KOC by score */
    const shortlist = [...scores]
      .filter((row) => ['mid', 'micro'].includes(row.tier))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    for (const row of shortlist) {
      await client.query(
        "update kol set shortlisted_at = $2, notes = coalesce(notes,'') where id = $1",
        [row.kolId, new Date(Date.now() - randInt(1, 20) * 86_400_000)],
      );
    }

    /* campaigns */
    const campaigns = [
      {
        name: 'Ra mắt Son Kem Lì Velvet Bloom',
        product: 'Son kem lì Velvet Bloom',
        objective: 'awareness + conversion',
        budget: 450_000_000,
        start: dayString(-20),
        end: dayString(25),
        status: 'active',
      },
      {
        name: 'Mặt nạ ngủ dưỡng ẩm Hydro Glow',
        product: 'Mặt nạ ngủ Hydro Glow',
        objective: 'conversion',
        budget: 250_000_000,
        start: dayString(-5),
        end: dayString(30),
        status: 'active',
      },
      {
        name: 'Sữa rửa mặt dịu nhẹ Gentle Reset',
        product: 'Sữa rửa mặt Gentle Reset',
        objective: 'awareness',
        budget: 180_000_000,
        start: dayString(-120),
        end: dayString(-30),
        status: 'completed',
      },
    ];
    const campaignIds = [];
    for (const campaign of campaigns) {
      const inserted = await client.query(
        `insert into campaign (name, product, objective, budget, start_date, end_date, status, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [
          campaign.name,
          campaign.product,
          campaign.objective,
          campaign.budget,
          campaign.start,
          campaign.end,
          campaign.status,
          adminId,
        ],
      );
      campaignIds.push(inserted.rows[0].id);
    }

    /* bookings */
    const statuses = ['prospect', 'contacted', 'negotiating', 'booked', 'completed', 'completed', 'cancelled'];
    const deliverables = ['1 video review 45s', '1 video + 1 story', '2 video + livestream 60 phút', '1 video TikTok + 1 post Facebook'];
    const picked = [...scores].sort((a, b) => b.score - a.score);
    const bookingRows = [];
    for (let i = 0; i < 30; i += 1) {
      const kol = picked[randInt(0, Math.min(60, picked.length - 1))];
      const campaignIndex = i < 14 ? 0 : i < 24 ? 1 : 2;
      const status =
        campaignIndex === 2
          ? pick(['completed', 'completed', 'cancelled'])
          : i < 8
            ? 'completed'
            : pick(statuses);
      const completed = status === 'completed';
      const deliveredViews = completed
        ? Math.round((kol.medianViews ?? 10_000) * rand(0.6, 2.6))
        : null;
      bookingRows.push([
        campaignIds[campaignIndex],
        kol.kolId,
        status,
        Math.round(kol.price * rand(0.8, 1.25)),
        'VND',
        pick(deliverables),
        dayString(-randInt(0, 40)),
        dayString(randInt(1, 30)),
        deliveredViews,
        deliveredViews ? Math.round(deliveredViews * (kol.er ?? 0.04) * rand(0.8, 1.2)) : null,
        completed ? 'Đã đối soát với brand team' : null,
        adminId,
      ]);
    }
    await insertRows(
      client,
      'booking',
      [
        'campaign_id', 'kol_id', 'status', 'quoted_price', 'currency', 'deliverables',
        'start_date', 'end_date', 'result_views', 'result_engagement', 'result_notes', 'created_by',
      ],
      bookingRows,
    );

    /* credibility signals (brand-facing, not crawler ops) */
    const signalTemplates = [
      { type: 'follower_drop', severity: 'warning', message: (name) => `${name} giảm 1.8% follower trong 7 ngày` },
      { type: 'er_drop', severity: 'critical', message: (name) => `${name} giảm 22% engagement so với tháng trước` },
      { type: 'no_new_video', severity: 'info', message: (name) => `${name} chưa đăng video mới trong 12 ngày` },
      { type: 'breakout', severity: 'info', message: (name) => `${name} có video đạt 4.1× median views` },
      { type: 'growth_up', severity: 'info', message: (name) => `${name} tăng 6.4% follower trong 30 ngày` },
    ];
    const signalRows = [];
    for (let i = 0; i < 18; i += 1) {
      const kol = picked[randInt(0, Math.min(80, picked.length - 1))];
      const template = pick(signalTemplates);
      const status = i < 7 ? 'open' : i < 12 ? 'acknowledged' : 'resolved';
      signalRows.push([
        template.type,
        template.severity,
        kol.kolId,
        template.message(nameByKolId.get(kol.kolId) ?? 'KOC'),
        status,
        new Date(`${dayString(-randInt(1, 25))}T${String(randInt(8, 20)).padStart(2, '0')}:00:00Z`),
      ]);
    }
    await insertRows(
      client,
      'alert',
      ['type', 'severity', 'kol_id', 'message', 'status', 'created_at'],
      signalRows,
    );

    /* brand profile default (only if not configured yet) */
    await client.query(
      `insert into setting (key, value) values ('brand.profile', $1::jsonb)
       on conflict (key) do nothing`,
      [
        JSON.stringify({
          name: 'Colorkey Việt Nam',
          category: 'Beauty',
          website: 'https://colorkey.vn',
          cpm: 200000,
          monthlyBudget: 800000000,
          currency: 'VND',
        }),
      ],
    );

    console.log(
      `Done. KOC=${kocs.length} snapshots=${snapshotRows.length} metrics=${metricRows.length} ` +
        `videos=${videoPlans.length} videoSnapshots=${videoSnapshotRows.length} ` +
        `bookings=${bookingRows.length} signals=${signalRows.length} shortlist=${shortlist.length}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
