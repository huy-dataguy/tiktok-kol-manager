import { describe, expect, it } from 'vitest';
import {
  computeKolMetrics,
  computeVideoMetrics,
  DEFAULT_WEIGHTS,
  median,
  scoreKols,
} from '../src/domain/metrics/metrics';

function video(index: number, views: number, likes = 100, comments = 10, shares = 5, saves = 3) {
  return {
    id: `v${index}`,
    createdAt: new Date(Date.now() - index * 86_400_000),
    views,
    likes,
    comments,
    shares,
    saves,
  };
}

describe('median', () => {
  it('handles odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('computeVideoMetrics', () => {
  it('computes engagement rate', () => {
    const metrics = computeVideoMetrics(video(0, 1000, 100, 20, 10, 5));
    expect(metrics.er).toBeCloseTo(0.13);
    expect(metrics.commentRate).toBeCloseTo(0.02);
    expect(metrics.saveRate).toBeCloseTo(0.005);
  });

  it('returns null when views are zero', () => {
    const metrics = computeVideoMetrics(video(0, 0, 100, 20, 10, 5));
    expect(metrics.er).toBeNull();
  });
});

describe('computeKolMetrics', () => {
  it('computes median views and consistency', () => {
    const videos = Array.from({ length: 20 }, (_, index) =>
      video(index, index < 10 ? 10_000 : 1_000),
    );
    const followers = [
      { day: '2026-11-01', followers: 100_000 },
      { day: '2026-12-01', followers: 110_000 },
    ];
    const metrics = computeKolMetrics(videos, followers, new Date('2026-12-10T00:00:00Z'));
    expect(metrics.medianViews30).toBe(5_500);
    expect(metrics.consistency30).toBe(0.5);
    expect(metrics.sampleSize).toBe(20);
    expect(metrics.lowSample).toBe(false);
    expect(metrics.growth30d).toBeCloseTo(0.1);
  });

  it('flags low sample', () => {
    const metrics = computeKolMetrics([video(0, 1000)], [], new Date());
    expect(metrics.lowSample).toBe(true);
    expect(metrics.growth7d).toBeNull();
  });
});

describe('scoreKols', () => {
  it('ranks within niche and returns a score', () => {
    const base = computeKolMetrics([video(0, 10_000)], [], new Date());
    const items = [
      { id: 'a', niche: 'food', metrics: { ...base, erMedian30: 0.1, medianViews30: 10_000 } },
      { id: 'b', niche: 'food', metrics: { ...base, erMedian30: 0.05, medianViews30: 5_000 } },
      { id: 'c', niche: 'beauty', metrics: { ...base, erMedian30: 0.2, medianViews30: 20_000 } },
    ];
    const result = scoreKols(items, DEFAULT_WEIGHTS);
    expect(result.get('a')!.rank).toBe(1);
    expect(result.get('b')!.rank).toBe(2);
    expect(result.get('c')!.rank).toBe(1);
    expect(result.get('a')!.score).toBeGreaterThan(result.get('b')!.score);
  });
});
