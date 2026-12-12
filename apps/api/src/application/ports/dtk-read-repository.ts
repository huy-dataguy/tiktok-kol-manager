import {
  DtkArchivedAuthorRow,
  DtkArchivedContentRow,
  DtkSnapshotRow,
  DtkWatchlistRow,
} from '../../infrastructure/database/dtk-schema';

export abstract class DtkReadRepository {
  abstract readSnapshotsAfter(watermark: Date | null, limit: number): Promise<DtkSnapshotRow[]>;
  abstract readArchiveContentsAfter(watermark: Date | null, limit: number): Promise<DtkArchivedContentRow[]>;
  abstract readArchivedAuthorsAfter(watermark: Date | null, limit: number): Promise<DtkArchivedAuthorRow[]>;
  abstract getAuthorByUid(uid: string): Promise<DtkArchivedAuthorRow | null>;
  abstract getContentById(contentId: string): Promise<DtkArchivedContentRow | null>;
  abstract listWatchlist(): Promise<DtkWatchlistRow[]>;
  abstract ping(): Promise<boolean>;
}
