import type {
  MichelinStarLevel,
  PricingAxisMetric,
  Restaurant,
  StarTierBenchmarks,
} from '../types/michelin';

export const PRICING_AXIS_LABELS: Record<PricingAxisMetric, string> = {
  avg_lunch_gbp: 'Average Lunch (£)',
  avg_dinner_gbp: 'Average Dinner (£)',
  cheapest_wine_750ml_gbp: 'Cheapest 750ml Wine (£)',
  dinner_two_plus_wine_gbp: 'Dinner for Two + Cheapest Bottle (£)',
};

export function formatGbp(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `£${Math.round(value).toLocaleString('en-GB')}`;
}

export function getDinnerForTwoWithWine(r: Restaurant): number | null {
  if (r.avg_dinner_gbp === null || r.cheapest_wine_750ml_gbp === null) return null;
  return r.avg_dinner_gbp * 2 + r.cheapest_wine_750ml_gbp;
}

export function getPriceMetricValue(r: Restaurant, metric: PricingAxisMetric): number | null {
  switch (metric) {
    case 'avg_lunch_gbp':
      return r.avg_lunch_gbp;
    case 'avg_dinner_gbp':
      return r.avg_dinner_gbp;
    case 'cheapest_wine_750ml_gbp':
      return r.cheapest_wine_750ml_gbp;
    case 'dinner_two_plus_wine_gbp':
      return getDinnerForTwoWithWine(r);
  }
}

/**
 * Composite Value Index rewarding higher Bayesian ratings at lower meal cost.
 * Blends dinner (65%) and lunch (35%) where both exist, or uses whichever is available.
 * Formula: ((bayesianScore - 4.0) / (effectiveMealCostGbp / 100)) * 10
 */
export function computeValueIndex(bayesianScore: number, r: Restaurant): number | null {
  let effectiveCost: number | null = null;
  if (r.avg_dinner_gbp !== null && r.avg_lunch_gbp !== null) {
    effectiveCost = r.avg_dinner_gbp * 0.65 + r.avg_lunch_gbp * 0.35;
  } else if (r.avg_dinner_gbp !== null) {
    effectiveCost = r.avg_dinner_gbp;
  } else if (r.avg_lunch_gbp !== null) {
    effectiveCost = r.avg_lunch_gbp;
  }

  if (!effectiveCost || effectiveCost <= 0 || bayesianScore <= 0) return null;
  const ratingQuality = Math.max(0.05, bayesianScore - 4.0);
  return Number(((ratingQuality / (effectiveCost / 100)) * 10).toFixed(1));
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function computeStarTierBenchmarks(
  restaurants: Restaurant[]
): Record<MichelinStarLevel, StarTierBenchmarks> {
  const tiers: MichelinStarLevel[] = [1, 2, 3];
  const result = {} as Record<MichelinStarLevel, StarTierBenchmarks>;

  for (const stars of tiers) {
    const group = restaurants.filter((r) => r.michelin_stars === stars);
    const lunches = group.map((r) => r.avg_lunch_gbp).filter((v): v is number => v !== null);
    const dinners = group.map((r) => r.avg_dinner_gbp).filter((v): v is number => v !== null);
    const wines = group
      .map((r) => r.cheapest_wine_750ml_gbp)
      .filter((v): v is number => v !== null);

    const mean = (arr: number[]) =>
      arr.length === 0 ? 0 : arr.reduce((acc, v) => acc + v, 0) / arr.length;

    result[stars] = {
      stars,
      avgLunch: Math.round(mean(lunches)),
      avgDinner: Math.round(mean(dinners)),
      avgWine: Math.round(mean(wines)),
      lunchCount: lunches.length,
      dinnerCount: dinners.length,
      wineCount: wines.length,
    };
  }

  return result;
}
