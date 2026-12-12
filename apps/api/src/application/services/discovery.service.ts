import { Injectable } from '@nestjs/common';
import { AppRepository } from '../ports/app-repository';
import { DtkAdminClient } from '../ports/dtk-admin-client';
import { KolSummary } from '../dto/kol.dto';

export interface DiscoveryLocalItem extends KolSummary {
  source: 'local';
  tracked: true;
}

export interface DiscoveryExternalItem {
  source: 'tiktok';
  uid: string;
  secUid: string;
  handle: string | null;
  nickname: string;
  avatarUrl: string | null;
  bio: string | null;
  followers: number | null;
  totalLikes: number | null;
  verified: boolean;
  webUrl: string | null;
  tracked: boolean;
  kolId: string | null;
}

export interface DiscoveryResult {
  query: string;
  local: DiscoveryLocalItem[];
  tiktok: DiscoveryExternalItem[];
  warnings: string[];
}

/**
 * Search-first KOC discovery.
 *
 * The local half searches the KOLs already tracked (nickname, handle, bio and
 * video captions), so a brand can find people inside its own database without
 * spending a TikTok request. The external half uses dtk's guest author search
 * to find accounts that are not tracked yet; the operator then adds the ones
 * worth following. dtk only returns the first page (10 accounts) to a guest,
 * so this is a discovery aid, not a full TikTok search clone.
 */
@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: AppRepository,
    private readonly dtk: DtkAdminClient,
  ) {}

  async search(query: string, limit = 20): Promise<DiscoveryResult> {
    const kols = await this.repo.searchKolsByText(query, limit);
    const metrics = await this.repo.getLatestMetricsForKols(kols.map((kol) => kol.id));

    const local: DiscoveryLocalItem[] = kols.map((kol) => {
      const metric = metrics.get(kol.id);
      return {
        id: kol.id,
        handle: kol.unique_id,
        nickname: kol.nickname,
        avatarUrl: kol.avatar_url,
        niche: kol.niche,
        tier: kol.tier,
        status: kol.status,
        followers: metric?.followers ?? null,
        growth7d: metric?.growth7d ?? null,
        growth30d: metric?.growth30d ?? null,
        medianViews30: metric?.medianViews30 ?? null,
        erMedian30: metric?.erMedian30 ?? null,
        consistency30: metric?.consistency30 ?? null,
        postingFreq28: metric?.postingFreq28 ?? null,
        score: metric?.score ?? null,
        lastSeenAt: kol.last_seen_at,
        firstSeenAt: kol.first_seen_at,
        shortlisted: kol.shortlisted_at !== null,
        newVideos7d: 0,
        openAlerts: 0,
        source: 'local',
        tracked: true,
      };
    });

    const localSecUids = new Set(kols.map((kol) => kol.sec_uid));
    const warnings: string[] = [];
    const external: DiscoveryExternalItem[] = [];

    try {
      const result = await this.dtk.searchAuthors(query);
      for (const item of result.items) {
        if (localSecUids.has(item.secUid)) continue;
        const existing = await this.repo.getKolBySecUid(item.secUid);
        external.push({
          source: 'tiktok',
          uid: item.uid,
          secUid: item.secUid,
          handle: item.uniqueId,
          nickname: item.nickname,
          avatarUrl: item.avatarUrl,
          bio: item.signature,
          followers: item.followerCount,
          totalLikes: item.totalDigg,
          verified: item.verified,
          webUrl: item.webUrl,
          tracked: Boolean(existing),
          kolId: existing?.id ?? null,
        });
      }
    } catch (error) {
      warnings.push(
        `Không tìm được thêm KOL trên TikTok: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return { query, local, tiktok: external, warnings };
  }
}
