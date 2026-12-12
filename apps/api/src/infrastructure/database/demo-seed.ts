import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { env } from '../../config/env';
import { AppDatabase } from './schema';

const DEMO_KOLS = [
  {
    secUid: 'MS4wLjABDEMO000000000000000000000000000000000000000000000001',
    uid: '7000000000000000001',
    handle: 'bepnham eo',
    nickname: 'Bếp Nhà Mèo',
    niche: 'food',
    tier: 'micro' as const,
    followers: 48200,
    er: 0.092,
    views: 38000,
    growth: 0.034,
  },
  {
    secUid: 'MS4wLjABDEMO000000000000000000000000000000000000000000000002',
    uid: '7000000000000000002',
    handle: 'linhbeauty',
    nickname: 'Linh Beauty',
    niche: 'beauty',
    tier: 'mid' as const,
    followers: 186000,
    er: 0.061,
    views: 92000,
    growth: 0.018,
  },
  {
    secUid: 'MS4wLjABDEMO000000000000000000000000000000000000000000000003',
    uid: '7000000000000000003',
    handle: 'mebimsua',
    nickname: 'Mẹ Bỉm Sữa',
    niche: 'mom-baby',
    tier: 'micro' as const,
    followers: 72400,
    er: 0.105,
    views: 51000,
    growth: 0.052,
  },
  {
    secUid: 'MS4wLjABDEMO000000000000000000000000000000000000000000000004',
    uid: '7000000000000000004',
    handle: 'gymminh',
    nickname: 'Gym Minh',
    niche: 'fitness',
    tier: 'nano' as const,
    followers: 9800,
    er: 0.127,
    views: 8600,
    growth: 0.081,
  },
  {
    secUid: 'MS4wLjABDEMO000000000000000000000000000000000000000000000005',
    uid: '7000000000000000005',
    handle: 'reviewhanoi',
    nickname: 'Review Hà Nội',
    niche: 'food',
    tier: 'mid' as const,
    followers: 245000,
    er: 0.043,
    views: 133000,
    growth: -0.012,
  },
];

function dayString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

async function main() {
  const db = new Kysely<AppDatabase>({
    dialect: new PostgresDialect({ pool: new Pool({ connectionString: env.DATABASE_URL }) }),
  });

  try {
    const existing = await db
      .selectFrom('kol')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    if (Number(existing?.count ?? 0) > 0) {
      console.log('Database already has KOLs; demo seed skipped.');
      return;
    }

    const now = new Date();

    for (const item of DEMO_KOLS) {
      const kol = await db
        .insertInto('kol')
        .values({
          sec_uid: item.secUid,
          author_uid: item.uid,
          unique_id: item.handle.replace(/\s/g, ''),
          nickname: item.nickname,
          bio: `Demo KOL ${item.nickname}`,
          niche: item.niche,
          tier: item.tier,
          verified: item.followers > 100_000,
          status: 'active',
          last_seen_at: now,
          notes: 'Demo data',
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      for (let dayOffset = 59; dayOffset >= 0; dayOffset -= 1) {
        const day = addDays(now, -dayOffset);
        const progress = (59 - dayOffset) / 59;
        await db
          .insertInto('kol_snapshot_daily')
          .values({
            kol_id: kol.id,
            day: dayString(day),
            followers: Math.round(item.followers * (1 - item.growth * (1 - progress))),
            following: 320,
            total_likes: Math.round(item.followers * 12 * (0.9 + progress * 0.1)),
            video_count: 180 + Math.round(progress * 20),
            source_ts: day,
          })
          .onConflict((oc) => oc.columns(['kol_id', 'day']).doNothing())
          .execute();
      }

      for (let videoIndex = 0; videoIndex < 8; videoIndex += 1) {
        const createdAt = addDays(now, -videoIndex * 4 - 1);
        const video = await db
          .insertInto('video')
          .values({
            kol_id: kol.id,
            video_id: `${item.uid}${String(videoIndex).padStart(3, '0')}`,
            description: `Demo video ${videoIndex + 1} của ${item.nickname}`,
            created_at: createdAt,
            duration_ms: 35_000 + videoIndex * 3_000,
            web_url: `https://www.tiktok.com/@${item.handle.replace(/\s/g, '')}/video/${item.uid}${videoIndex}`,
            hashtags: ['demo', item.niche],
            last_seen_at: now,
          })
          .returning('id')
          .executeTakeFirstOrThrow();

        const baseViews = item.views * (0.6 + ((videoIndex * 13) % 70) / 100);
        for (let dayOffset = 20; dayOffset >= 0; dayOffset -= 1) {
          const day = addDays(now, -dayOffset);
          const multiplier = 1 - dayOffset / 28;
          await db
            .insertInto('video_snapshot_daily')
            .values({
              video_id: video.id,
              day: dayString(day),
              views: Math.round(baseViews * multiplier),
              likes: Math.round(baseViews * multiplier * item.er * 0.8),
              comments: Math.round(baseViews * multiplier * item.er * 0.12),
              shares: Math.round(baseViews * multiplier * item.er * 0.06),
              saves: Math.round(baseViews * multiplier * item.er * 0.04),
              source_ts: day,
            })
            .onConflict((oc) => oc.columns(['video_id', 'day']).doNothing())
            .execute();
        }
      }

      for (let dayOffset = 29; dayOffset >= 0; dayOffset -= 1) {
        const day = addDays(now, -dayOffset);
        const progress = (29 - dayOffset) / 29;
        await db
          .insertInto('kol_metrics_daily')
          .values({
            kol_id: kol.id,
            day: dayString(day),
            followers: Math.round(item.followers * (1 - item.growth * (1 - progress))),
            growth_7d: item.growth,
            growth_30d: item.growth * 1.4,
            median_views_30: Math.round(item.views * (0.9 + progress * 0.1)),
            mean_views_30: Math.round(item.views * (1.05 + progress * 0.1)),
            er_median_30: item.er,
            comment_rate_30: item.er * 0.12,
            save_rate_30: item.er * 0.04,
            consistency_30: 0.7,
            outlier_ratio_30: 2.4,
            posting_freq_28: 4.2,
            score: 50 + progress * 20,
            rank_niche: 1,
          })
          .onConflict((oc) => oc.columns(['kol_id', 'day']).doNothing())
          .execute();
      }
    }

    const campaign = await db
      .insertInto('campaign')
      .values({
        name: 'Demo Tết 2027',
        product: 'Bánh kẹo',
        objective: 'awareness',
        budget: 100_000_000,
        start_date: dayString(addDays(now, 10)),
        end_date: dayString(addDays(now, 40)),
        status: 'active',
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const kols = await db.selectFrom('kol').select(['id']).execute();
    for (let index = 0; index < kols.length; index += 1) {
      await db
        .insertInto('booking')
        .values({
          campaign_id: campaign.id,
          kol_id: kols[index].id,
          status: index === 0 ? 'booked' : index === 1 ? 'negotiating' : 'prospect',
          quoted_price: 5_000_000 + index * 2_000_000,
          deliverables: '1 video review 60s',
          start_date: dayString(addDays(now, 12 + index)),
          end_date: dayString(addDays(now, 16 + index)),
        })
        .execute();
    }

    await db
      .insertInto('alert')
      .values([
        {
          type: 'follower_drop',
          severity: 'warning',
          kol_id: kols[4].id,
          message: 'Review Hà Nội giảm 1.2% follower trong 7 ngày',
          payload: JSON.stringify({ growth7d: -0.012 }),
        },
        {
          type: 'no_post_14d',
          severity: 'info',
          kol_id: kols[3].id,
          message: 'Gym Minh không có bài mới trong 14 ngày',
          payload: JSON.stringify({}),
        },
      ])
      .execute();

    console.log('Demo seed completed: 5 KOLs, videos, snapshots, metrics, campaign, bookings, alerts.');
  } finally {
    await db.destroy();
  }
}

void main();
