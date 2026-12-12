export interface DtkAuthorProfile {
  uid: string;
  secUid: string | null;
  uniqueId: string | null;
  nickname: string;
  signature: string | null;
  avatarUrl: string | null;
  webUrl: string | null;
  verified: boolean;
  followerCount: number | null;
  followingCount: number | null;
  contentCount: number | null;
  totalDigg: number | null;
}

export interface DtkAuthorSearchItem {
  uid: string;
  secUid: string;
  uniqueId: string | null;
  nickname: string;
  signature: string | null;
  avatarUrl: string | null;
  webUrl: string | null;
  verified: boolean;
  followerCount: number | null;
  totalDigg: number | null;
}

export interface DtkAuthorSearchResult {
  items: DtkAuthorSearchItem[];
  cursor: string | null;
  hasMore: boolean;
}

export interface DtkWatchlistEntry {
  id: string;
  targetId: string;
  label: string | null;
  intervalSeconds: number;
  enabled: boolean;
  lastError: string | null;
  consecutiveFailures: number;
}

export abstract class DtkAdminClient {
  abstract resolveProfile(input: string): Promise<DtkAuthorProfile>;
  abstract searchAuthors(keyword: string): Promise<DtkAuthorSearchResult>;
  abstract addWatchlist(input: {
    secUid: string;
    label?: string;
    intervalSeconds?: number;
  }): Promise<DtkWatchlistEntry>;
  abstract updateWatchlist(
    id: string,
    patch: { enabled?: boolean; intervalSeconds?: number },
  ): Promise<DtkWatchlistEntry>;
  abstract removeWatchlist(id: string): Promise<void>;
  abstract backfill(secUid: string, pages: number): Promise<{ taskId: string | null }>;
  abstract refreshAuthorPosts(secUid: string): Promise<{ taskId: string | null }>;
  abstract health(): Promise<boolean>;
}
