import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { DTK_DB } from '../../infrastructure/database/database.module';
import { DtkDatabase } from '../../infrastructure/database/dtk-schema';
import {
  DtkArchivedAuthorRow,
  DtkArchivedContentRow,
  DtkSnapshotRow,
  DtkWatchlistRow,
} from '../../infrastructure/database/dtk-schema';
import { DtkReadRepository } from '../../application/ports/dtk-read-repository';

const EPOCH = new Date(0);

@Injectable()
export class KyselyDtkReadRepository implements DtkReadRepository {
  constructor(@Inject(DTK_DB) private readonly db: Kysely<DtkDatabase>) {}

  async readSnapshotsAfter(watermark: Date | null, limit: number): Promise<DtkSnapshotRow[]> {
    return this.db
      .selectFrom('content_snapshots')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('ts', '>', watermark ?? EPOCH)
      .orderBy('ts', 'asc')
      .limit(limit)
      .execute();
  }

  async readArchiveContentsAfter(
    watermark: Date | null,
    limit: number,
  ): Promise<DtkArchivedContentRow[]> {
    return this.db
      .selectFrom('archived_contents')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('last_seen_at', '>', watermark ?? EPOCH)
      .orderBy('last_seen_at', 'asc')
      .limit(limit)
      .execute();
  }

  async readArchivedAuthorsAfter(
    watermark: Date | null,
    limit: number,
  ): Promise<DtkArchivedAuthorRow[]> {
    return this.db
      .selectFrom('archived_authors')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('last_seen_at', '>', watermark ?? EPOCH)
      .orderBy('last_seen_at', 'asc')
      .limit(limit)
      .execute();
  }

  async getAuthorByUid(uid: string): Promise<DtkArchivedAuthorRow | null> {
    const row = await this.db
      .selectFrom('archived_authors')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('uid', '=', uid)
      .executeTakeFirst();
    return row ?? null;
  }

  async getContentById(contentId: string): Promise<DtkArchivedContentRow | null> {
    const row = await this.db
      .selectFrom('archived_contents')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('content_id', '=', contentId)
      .executeTakeFirst();
    return row ?? null;
  }

  async listWatchlist(): Promise<DtkWatchlistRow[]> {
    return this.db
      .selectFrom('watchlist')
      .selectAll()
      .where('platform', '=', 'tiktok')
      .where('kind', '=', 'author')
      .orderBy('next_run_at', 'asc')
      .execute();
  }

  async ping(): Promise<boolean> {
    try {
      await sql`select 1`.execute(this.db);
      return true;
    } catch {
      return false;
    }
  }
}
