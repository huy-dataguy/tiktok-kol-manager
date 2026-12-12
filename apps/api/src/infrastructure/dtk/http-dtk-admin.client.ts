import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../config/env';
import { AppError, dtkResolveFailed, dtkUnavailable, notFound } from '../../common/errors';
import {
  DtkAdminClient,
  DtkAuthorProfile,
  DtkAuthorSearchItem,
  DtkAuthorSearchResult,
  DtkWatchlistEntry,
} from '../../application/ports/dtk-admin-client';

interface DtkEnvelope<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string; details?: unknown } | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function stringOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

@Injectable()
export class HttpDtkAdminClient implements DtkAdminClient {
  private readonly logger = new Logger(HttpDtkAdminClient.name);
  private readonly baseUrl = env.DTK_BASE_URL.replace(/\/+$/, '');

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (env.DTK_API_KEY) headers.Authorization = `Bearer ${env.DTK_API_KEY}`;
    return headers;
  }

  private async requestOnce<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: { ...this.headers(), ...(init?.headers ?? {}) },
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      throw dtkUnavailable('Không kết nối được data engine (dtk)', {
        path,
        reason: error instanceof Error ? error.message : String(error),
      });
    }

    const text = await response.text();
    let body: DtkEnvelope<T> | null = null;
    try {
      body = text ? (JSON.parse(text) as DtkEnvelope<T>) : null;
    } catch {
      throw dtkUnavailable('Data engine trả về dữ liệu không phải JSON', {
        path,
        status: response.status,
        body: text.slice(0, 300),
      });
    }

    if (!response.ok || !body?.success) {
      const error = body?.error;
      const status = error?.code === 'NOT_FOUND' ? 404 : response.status;
      if (status === 404) {
        throw notFound('Không tìm thấy profile TikTok', { dtkCode: error?.code });
      }
      throw dtkUnavailable(error?.message ?? `Data engine lỗi (${response.status})`, {
        path,
        status: response.status,
        code: error?.code,
        details: error?.details,
      });
    }

    return body.data;
  }

  /**
   * Retry only reads and only for transport errors, 429 and 5xx. POSTs are not
   * retried: a duplicate watchlist entry or backfill task is worse than a
   * failure the caller can see and repeat.
   */
  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const method = (init?.method ?? 'GET').toUpperCase();
    const attempts = method === 'GET' ? 3 : 1;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        return await this.requestOnce<T>(path, init);
      } catch (error) {
        const appError = error instanceof AppError ? error : null;
        const retryable =
          appError !== null &&
          attempt < attempts &&
          (appError.status === 429 || appError.status >= 500);
        if (!retryable) throw error;

        const delayMs = 500 * attempt;
        this.logger.warn(
          `dtk ${method} ${path} lỗi ${appError.status}; thử lại sau ${delayMs}ms (${attempt}/${attempts - 1})`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    // Unreachable: the loop either returns or throws.
    throw dtkUnavailable('Data engine không phản hồi', { path });
  }

  async resolveProfile(input: string): Promise<DtkAuthorProfile> {
    const trimmed = input.trim();
    const params = new URLSearchParams();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      params.set('url', trimmed);
    } else if (trimmed.startsWith('MS4wLjAB')) {
      params.set('sec_user_id', trimmed);
    } else {
      const handle = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
      params.set('url', `https://www.tiktok.com/${handle}`);
    }
    params.set('wait', '15');

    let data: unknown;
    try {
      data = await this.request<unknown>(`/api/v1/tiktok/user?${params.toString()}`);
    } catch (error) {
      if (error instanceof Error && 'status' in error && (error as { status: number }).status === 404) {
        throw dtkResolveFailed('Không tìm thấy profile TikTok', { input: trimmed });
      }
      throw error;
    }

    const author = asRecord(data);
    const stats = asRecord(author.stats);
    const avatar = asRecord(author.avatar);
    const uid = stringOrNull(author.uid);
    const secUid = stringOrNull(author.sec_uid ?? author.secUid);

    if (!uid || !secUid) {
      throw dtkResolveFailed('Profile không có uid/secUid hợp lệ', { input: trimmed });
    }

    return {
      uid,
      secUid,
      uniqueId: stringOrNull(author.unique_id ?? author.uniqueId),
      nickname: stringOrNull(author.nickname) ?? 'Unknown',
      signature: stringOrNull(author.signature),
      avatarUrl: stringOrNull(avatar.url ?? author.avatar_url),
      webUrl: stringOrNull(author.web_url ?? author.webUrl),
      verified: Boolean(author.verified),
      followerCount: numberOrNull(stats.follower_count ?? author.follower_count),
      followingCount: numberOrNull(stats.following_count ?? author.following_count),
      contentCount: numberOrNull(stats.content_count ?? author.content_count),
      totalDigg: numberOrNull(stats.total_digg ?? author.total_digg),
    };
  }

  private mapAuthorSearchItem(value: unknown): DtkAuthorSearchItem | null {
    const item = asRecord(value);
    const stats = asRecord(item.stats);
    const avatar = asRecord(item.avatar);
    const uid = stringOrNull(item.uid);
    const secUid = stringOrNull(item.sec_uid ?? item.secUid);
    if (!uid || !secUid) return null;

    return {
      uid,
      secUid,
      uniqueId: stringOrNull(item.unique_id ?? item.uniqueId),
      nickname: stringOrNull(item.nickname) ?? 'Unknown',
      signature: stringOrNull(item.signature),
      avatarUrl: stringOrNull(avatar.url ?? item.avatar_url),
      webUrl: stringOrNull(item.web_url ?? item.webUrl),
      verified: Boolean(item.verified),
      followerCount: numberOrNull(stats.follower_count ?? item.follower_count),
      totalDigg: numberOrNull(stats.total_digg ?? item.total_digg),
    };
  }

  async searchAuthors(keyword: string): Promise<DtkAuthorSearchResult> {
    const params = new URLSearchParams({
      keyword,
      count: '10',
      wait: '15',
    });
    const data = await this.request<unknown>(
      `/api/v1/tiktok/search/users?${params.toString()}`,
    );
    const record = asRecord(data);
    const rawItems = Array.isArray(record.items) ? record.items : [];

    return {
      items: rawItems
        .map((item) => this.mapAuthorSearchItem(item))
        .filter((item): item is DtkAuthorSearchItem => item !== null),
      cursor: stringOrNull(record.cursor),
      hasMore: Boolean(record.has_more ?? record.hasMore),
    };
  }

  private mapWatchlist(data: unknown): DtkWatchlistEntry {
    const entry = asRecord(data);
    return {
      id: String(entry.id ?? ''),
      targetId: String(entry.target_id ?? entry.targetId ?? ''),
      label: stringOrNull(entry.label),
      intervalSeconds: Number(entry.interval_seconds ?? entry.intervalSeconds ?? 86400),
      enabled: Boolean(entry.enabled ?? true),
      lastError: stringOrNull(entry.last_error ?? entry.lastError),
      consecutiveFailures: Number(entry.consecutive_failures ?? entry.consecutiveFailures ?? 0),
    };
  }

  async addWatchlist(input: {
    secUid: string;
    label?: string;
    intervalSeconds?: number;
  }): Promise<DtkWatchlistEntry> {
    const data = await this.request<unknown>('/api/v1/admin/watchlist', {
      method: 'POST',
      body: JSON.stringify({
        platform: 'tiktok',
        kind: 'author',
        target_id: input.secUid,
        label: input.label,
        interval_seconds: input.intervalSeconds ?? 86_400,
      }),
    });
    return this.mapWatchlist(data);
  }

  async updateWatchlist(
    id: string,
    patch: { enabled?: boolean; intervalSeconds?: number },
  ): Promise<DtkWatchlistEntry> {
    const data = await this.request<unknown>(`/api/v1/admin/watchlist/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        enabled: patch.enabled,
        interval_seconds: patch.intervalSeconds,
      }),
    });
    return this.mapWatchlist(data);
  }

  async removeWatchlist(id: string): Promise<void> {
    await this.request<unknown>(`/api/v1/admin/watchlist/${id}`, { method: 'DELETE' });
  }

  async backfill(secUid: string, pages: number): Promise<{ taskId: string | null }> {
    const data = await this.request<unknown>('/api/v1/archive/backfill', {
      method: 'POST',
      body: JSON.stringify({ platform: 'tiktok', author_id: secUid, pages }),
    });
    const record = asRecord(data);
    return { taskId: stringOrNull(record.task_id ?? record.taskId) };
  }

  async refreshAuthorPosts(secUid: string): Promise<{ taskId: string | null }> {
    const params = new URLSearchParams({
      sec_user_id: secUid,
      count: '20',
    });
    const data = await this.request<unknown>(`/api/v1/tiktok/user/posts?${params.toString()}`);
    const record = asRecord(data);
    return { taskId: stringOrNull(record.task_id ?? record.taskId) };
  }

  async health(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/healthz`, {
        signal: AbortSignal.timeout(5_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
