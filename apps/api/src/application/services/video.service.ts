import { Injectable } from '@nestjs/common';
import { notFound } from '../../common/errors';
import { AppRepository } from '../ports/app-repository';
import { VideoDto, VideoSeriesPoint } from '../dto/kol.dto';

function er(row: { views: number | null; likes: number | null; comments: number | null; shares: number | null }) {
  if (!row.views || row.views <= 0) return null;
  return ((row.likes ?? 0) + (row.comments ?? 0) + (row.shares ?? 0)) / row.views;
}

@Injectable()
export class VideoService {
  constructor(private readonly repo: AppRepository) {}

  async get(id: string): Promise<VideoDto> {
    const video = await this.repo.getVideoById(id);
    if (!video) throw notFound('Không tìm thấy video', { id });
    const snapshot = await this.repo.getLatestVideoDaily(id);
    return {
      id: video.id,
      videoId: video.video_id,
      description: video.description,
      createdAt: video.created_at,
      durationMs: video.duration_ms,
      coverUrl: video.cover_url,
      webUrl: video.web_url,
      musicTitle: video.music_title,
      hashtags: video.hashtags,
      availability: video.availability,
      views: snapshot?.views ?? null,
      likes: snapshot?.likes ?? null,
      comments: snapshot?.comments ?? null,
      shares: snapshot?.shares ?? null,
      saves: snapshot?.saves ?? null,
      er: snapshot ? er(snapshot) : null,
      day: snapshot?.day ?? null,
    };
  }

  async metrics(id: string, from: string, to: string): Promise<VideoSeriesPoint[]> {
    const video = await this.repo.getVideoById(id);
    if (!video) throw notFound('Không tìm thấy video', { id });
    const rows = await this.repo.getVideoSeries(id, from, to);
    return rows.map((row) => ({
      day: row.day,
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      shares: row.shares,
      saves: row.saves,
    }));
  }
}
