import { Injectable } from '@nestjs/common';
import { AppRepository } from '../ports/app-repository';
import { DEFAULT_WEIGHTS, ScoringWeights } from '../../domain/metrics/metrics';

@Injectable()
export class CatalogService {
  constructor(private readonly repo: AppRepository) {}

  listTags() {
    return this.repo.listTags();
  }

  createTag(name: string, color?: string | null) {
    return this.repo.createTag(name, color);
  }

  deleteTag(id: string) {
    return this.repo.deleteTag(id);
  }

  async getScoring(): Promise<{ weights: ScoringWeights; minViewsForScore: number }> {
    const weights =
      (await this.repo.getSetting<ScoringWeights>('scoring.weights')) ?? DEFAULT_WEIGHTS;
    const minViews = (await this.repo.getSetting<number>('scoring.minViewsForScore')) ?? 100;
    return { weights, minViewsForScore: Number(minViews) };
  }

  async updateScoring(
    weights: ScoringWeights,
    minViewsForScore: number,
    userId: string,
  ): Promise<{ weights: ScoringWeights; minViewsForScore: number }> {
    await this.repo.setSetting('scoring.weights', weights, userId);
    await this.repo.setSetting('scoring.minViewsForScore', minViewsForScore, userId);
    return { weights, minViewsForScore };
  }
}
