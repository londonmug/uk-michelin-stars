import type {
  FilterState,
  HistoryPayload,
  MapBoundsBox,
  PlatformFilter,
  RankedRestaurant,
  Restaurant,
  ReviewPlatform,
  ReviewStat,
  SortOption,
  StarHistogram,
} from '../types/michelin';
import { computeTrendSummary } from './history';
import { computeValueIndex } from './pricing';

export const PLATFORMS: ReviewPlatform[] = ['google', 'tripadvisor', 'opentable', 'yelp'];

export const PLATFORM_LABELS: Record<PlatformFilter, string> = {
  all: 'All Combined',
  google: 'Google',
  tripadvisor: 'TripAdvisor',
  opentable: 'OpenTable',
  yelp: 'Yelp',
};

export const PLATFORM_COLOURS: Record<ReviewPlatform, string> = {
  google: '#4285F4',
  tripadvisor: '#00AA6C',
  opentable: '#DA3743',
  yelp: '#D32323',
};

/**
 * Formats an ISO date string (YYYY-MM-DD) into UK format (DD/MM/YYYY), e.g. 19/12/2026.
 */
export function formatUkDate(isoDate: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-GB').format(n);
}

export function computeHistogram(stats: ReviewStat[]): StarHistogram {
  let five = 0;
  let four = 0;
  let three = 0;
  let two = 0;
  let one = 0;

  for (const s of stats) {
    five += Math.max(0, Math.round(s.five_star_count || 0));
    four += Math.max(0, Math.round(s.four_star_count || 0));
    three += Math.max(0, Math.round(s.three_star_count || 0));
    two += Math.max(0, Math.round(s.two_star_count || 0));
    one += Math.max(0, Math.round(s.one_star_count || 0));
  }

  const total = five + four + three + two + one;
  const pct = (count: number) => (total === 0 ? 0 : (count / total) * 100);

  return {
    five,
    four,
    three,
    two,
    one,
    total,
    fivePct: pct(five),
    fourPct: pct(four),
    threePct: pct(three),
    twoPct: pct(two),
    onePct: pct(one),
  };
}

export function computeAverageFromHistogram(h: StarHistogram): number {
  if (h.total === 0) return 0;
  return (h.five * 5 + h.four * 4 + h.three * 3 + h.two * 2 + h.one * 1) / h.total;
}

/**
 * Weighted Bayesian Average:
 *   WR = (v / (v + m)) * R + (m / (v + m)) * C
 * where:
 *   v = total reviews for the restaurant (on selected platform(s))
 *   R = raw average rating for the restaurant
 *   m = prior weight (minimum review threshold smoothing parameter)
 *   C = global review-weighted mean rating across the UK dataset for the selected platform(s)
 */
export function computeBayesianScore(
  avgRating: number,
  totalReviews: number,
  globalMean: number,
  priorWeight: number
): number {
  if (totalReviews <= 0) return 0;
  const m = Math.max(0, priorWeight);
  if (m === 0) return avgRating;
  return (totalReviews / (totalReviews + m)) * avgRating + (m / (totalReviews + m)) * globalMean;
}

export function computeGlobalMean(
  reviewStats: ReviewStat[],
  platform: PlatformFilter
): number {
  const relevant =
    platform === 'all'
      ? reviewStats
      : reviewStats.filter((s) => s.platform === platform);

  let weightedSum = 0;
  let totalCount = 0;

  for (const s of relevant) {
    const t =
      s.five_star_count +
      s.four_star_count +
      s.three_star_count +
      s.two_star_count +
      s.one_star_count;
    weightedSum +=
      s.five_star_count * 5 +
      s.four_star_count * 4 +
      s.three_star_count * 3 +
      s.two_star_count * 2 +
      s.one_star_count * 1;
    totalCount += t;
  }

  return totalCount === 0 ? 4.5 : weightedSum / totalCount;
}

export function sortRankedRestaurants(
  items: RankedRestaurant[],
  sortBy: SortOption
): RankedRestaurant[] {
  const sorted = [...items].sort((a, b) => {
    switch (sortBy) {
      case 'bayesian_score':
        if (b.bayesianScore !== a.bayesianScore) return b.bayesianScore - a.bayesianScore;
        return b.histogram.total - a.histogram.total;
      case 'five_star_count':
        if (b.histogram.five !== a.histogram.five) return b.histogram.five - a.histogram.five;
        return b.bayesianScore - a.bayesianScore;
      case 'five_star_pct':
        if (b.histogram.fivePct !== a.histogram.fivePct)
          return b.histogram.fivePct - a.histogram.fivePct;
        return b.histogram.total - a.histogram.total;
      case 'lowest_one_star_pct':
        if (a.histogram.onePct !== b.histogram.onePct)
          return a.histogram.onePct - b.histogram.onePct;
        return b.histogram.total - a.histogram.total;
      case 'total_reviews':
        if (b.histogram.total !== a.histogram.total) return b.histogram.total - a.histogram.total;
        return b.bayesianScore - a.bayesianScore;
      case 'biggest_risers':
        if (b.trend.momentumDelta !== a.trend.momentumDelta)
          return b.trend.momentumDelta - a.trend.momentumDelta;
        return b.trend.newReviews - a.trend.newReviews;
      case 'biggest_dippers':
        if (a.trend.momentumDelta !== b.trend.momentumDelta)
          return a.trend.momentumDelta - b.trend.momentumDelta;
        return b.trend.newReviews - a.trend.newReviews;
      case 'value_index': {
        const av = a.valueIndex ?? -Infinity;
        const bv = b.valueIndex ?? -Infinity;
        if (bv !== av) return bv - av;
        return b.bayesianScore - a.bayesianScore;
      }
      case 'cheapest_lunch': {
        const al = a.restaurant.avg_lunch_gbp ?? Infinity;
        const bl = b.restaurant.avg_lunch_gbp ?? Infinity;
        if (al !== bl) return al - bl;
        return b.bayesianScore - a.bayesianScore;
      }
      case 'cheapest_dinner': {
        const ad = a.restaurant.avg_dinner_gbp ?? Infinity;
        const bd = b.restaurant.avg_dinner_gbp ?? Infinity;
        if (ad !== bd) return ad - bd;
        return b.bayesianScore - a.bayesianScore;
      }
      case 'cheapest_wine': {
        const aw = a.restaurant.cheapest_wine_750ml_gbp ?? Infinity;
        const bw = b.restaurant.cheapest_wine_750ml_gbp ?? Infinity;
        if (aw !== bw) return aw - bw;
        return b.bayesianScore - a.bayesianScore;
      }
      default:
        return b.bayesianScore - a.bayesianScore;
    }
  });

  return sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function buildRankedRestaurants(
  restaurants: Restaurant[],
  reviewStats: ReviewStat[],
  history: HistoryPayload,
  filters: FilterState,
  favourites: Set<string>,
  mapBounds: MapBoundsBox | null
): {
  ranked: RankedRestaurant[];
  globalMean: number;
  allMatchedBeforeBounds: RankedRestaurant[];
} {
  const statsByRestaurant = new Map<string, ReviewStat[]>();
  for (const stat of reviewStats) {
    const list = statsByRestaurant.get(stat.restaurant_id);
    if (list) list.push(stat);
    else statsByRestaurant.set(stat.restaurant_id, [stat]);
  }

  const globalMean = computeGlobalMean(reviewStats, filters.platform);
  const query = filters.search.trim().toLowerCase();

  const matched: RankedRestaurant[] = [];

  for (const restaurant of restaurants) {
    if (filters.stars !== 'all' && restaurant.michelin_stars !== filters.stars) continue;
    if (filters.greenStarOnly && !restaurant.green_star) continue;
    if (
      filters.region !== 'all' &&
      restaurant.region !== filters.region &&
      restaurant.nation !== filters.region
    ) {
      continue;
    }
    if (filters.cuisine !== 'all' && restaurant.cuisine !== filters.cuisine) continue;
    if (filters.favouritesOnly && !favourites.has(restaurant.id)) continue;

    // Optional max-price caps (exclude null values when user explicitly caps that metric)
    if (
      filters.maxLunchGbp !== null &&
      (restaurant.avg_lunch_gbp === null || restaurant.avg_lunch_gbp > filters.maxLunchGbp)
    ) {
      continue;
    }
    if (
      filters.maxDinnerGbp !== null &&
      (restaurant.avg_dinner_gbp === null || restaurant.avg_dinner_gbp > filters.maxDinnerGbp)
    ) {
      continue;
    }
    if (
      filters.maxWineGbp !== null &&
      (restaurant.cheapest_wine_750ml_gbp === null ||
        restaurant.cheapest_wine_750ml_gbp > filters.maxWineGbp)
    ) {
      continue;
    }

    if (query) {
      const haystack = [
        restaurant.name,
        restaurant.city,
        restaurant.region,
        restaurant.nation,
        restaurant.postcode,
        restaurant.cuisine,
        restaurant.address,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) continue;
    }

    const allStats = statsByRestaurant.get(restaurant.id) ?? [];
    const platformBreakdown: Partial<Record<ReviewPlatform, ReviewStat>> = {};
    let latestDate = '';

    for (const s of allStats) {
      platformBreakdown[s.platform] = s;
      if (!latestDate || s.last_updated > latestDate) latestDate = s.last_updated;
    }

    const activeStats =
      filters.platform === 'all'
        ? allStats
        : allStats.filter((s) => s.platform === filters.platform);

    const histogram = computeHistogram(activeStats);
    const averageRating = computeAverageFromHistogram(histogram);
    const bayesianScore = computeBayesianScore(
      averageRating,
      histogram.total,
      globalMean,
      filters.bayesianPriorWeight
    );
    const valueIndex = computeValueIndex(bayesianScore, restaurant);
    const trend = computeTrendSummary(
      history,
      restaurant.id,
      filters.platform,
      filters.trendWindow
    );

    if (filters.trendFilter !== 'all' && trend.direction !== filters.trendFilter) continue;

    matched.push({
      restaurant,
      rank: 0,
      histogram,
      averageRating,
      bayesianScore,
      valueIndex,
      lastUpdated: latestDate || '2026-12-19',
      platformBreakdown,
      trend,
    });
  }

  const allMatchedBeforeBounds = sortRankedRestaurants(matched, filters.sortBy);

  if (filters.syncToMapBounds && mapBounds) {
    const withinBounds = allMatchedBeforeBounds.filter(
      ({ restaurant }) =>
        restaurant.lat <= mapBounds.north &&
        restaurant.lat >= mapBounds.south &&
        restaurant.lng <= mapBounds.east &&
        restaurant.lng >= mapBounds.west
    );
    return {
      ranked: sortRankedRestaurants(withinBounds, filters.sortBy),
      globalMean,
      allMatchedBeforeBounds,
    };
  }

  return {
    ranked: allMatchedBeforeBounds,
    globalMean,
    allMatchedBeforeBounds,
  };
}
