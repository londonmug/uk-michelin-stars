import type {
  HistoryPayload,
  HistoryPoint,
  PlatformFilter,
  StarTuple,
  TrendDirection,
  TrendSummary,
  TrendWindow,
} from '../types/michelin';
import { formatUkDate, PLATFORMS } from './ranking';

export const TREND_WINDOW_LABELS: Record<TrendWindow, string> = {
  '30d': '30 days',
  '90d': '90 days',
  '180d': '6 months',
};

const TREND_WINDOW_STEPS: Record<TrendWindow, number> = {
  '30d': 1,
  '90d': 3,
  '180d': 5,
};

const IMPROVING_THRESHOLD = 0.06;
const DIPPING_THRESHOLD = -0.06;

function tupleStats(t: StarTuple): { total: number; avg: number; fivePct: number } {
  const [f5, f4, f3, f2, f1] = t;
  const total = f5 + f4 + f3 + f2 + f1;
  if (total <= 0) return { total: 0, avg: 0, fivePct: 0 };
  const avg = (f5 * 5 + f4 * 4 + f3 * 3 + f2 * 2 + f1 * 1) / total;
  return { total, avg, fivePct: (f5 / total) * 100 };
}

function getCombinedSeries(
  history: HistoryPayload,
  restaurantId: string,
  platform: PlatformFilter
): StarTuple[] {
  const restSeries = history.series[restaurantId];
  const len = history.snapshots.length;
  if (!restSeries || len === 0) return [];

  const platforms = platform === 'all' ? PLATFORMS : [platform];
  const combined: StarTuple[] = [];

  for (let i = 0; i < len; i++) {
    let f5 = 0;
    let f4 = 0;
    let f3 = 0;
    let f2 = 0;
    let f1 = 0;
    for (const p of platforms) {
      const frames = restSeries[p];
      const tuple = frames?.[i];
      if (!tuple) continue;
      f5 += tuple[0];
      f4 += tuple[1];
      f3 += tuple[2];
      f2 += tuple[3];
      f1 += tuple[4];
    }
    combined.push([f5, f4, f3, f2, f1]);
  }

  return combined;
}

/**
 * Computes momentum over the chosen time window by subtracting the past snapshot from the
 * latest snapshot to isolate ONLY the new reviews added during that period.
 */
export function computeTrendSummary(
  history: HistoryPayload,
  restaurantId: string,
  platform: PlatformFilter,
  window: TrendWindow
): TrendSummary {
  const dates = history.snapshots;
  const combined = getCombinedSeries(history, restaurantId, platform);

  if (dates.length < 2 || combined.length < 2) {
    return {
      window,
      direction: 'steady',
      periodRating: 0,
      lifetimeRating: 0,
      momentumDelta: 0,
      cumulativeDelta: 0,
      fiveStarPctDelta: 0,
      newReviews: 0,
      newFiveStar: 0,
      newOneStar: 0,
      fromDate: dates[0] ?? '',
      toDate: dates[dates.length - 1] ?? '',
    };
  }

  const endIdx = combined.length - 1;
  const stepBack = TREND_WINDOW_STEPS[window];
  const startIdx = Math.max(0, endIdx - stepBack);

  const latest = combined[endIdx];
  const past = combined[startIdx];

  const latestStats = tupleStats(latest);
  const pastStats = tupleStats(past);

  const deltaTuple: StarTuple = [
    Math.max(0, latest[0] - past[0]),
    Math.max(0, latest[1] - past[1]),
    Math.max(0, latest[2] - past[2]),
    Math.max(0, latest[3] - past[3]),
    Math.max(0, latest[4] - past[4]),
  ];
  const deltaStats = tupleStats(deltaTuple);

  const periodRating = deltaStats.total > 0 ? deltaStats.avg : latestStats.avg;
  const momentumDelta = deltaStats.total > 0 ? periodRating - latestStats.avg : 0;
  const cumulativeDelta = latestStats.avg - pastStats.avg;
  const fiveStarPctDelta =
    deltaStats.total > 0 ? deltaStats.fivePct - latestStats.fivePct : 0;

  let direction: TrendDirection = 'steady';
  if (deltaStats.total >= 5) {
    if (momentumDelta >= IMPROVING_THRESHOLD) direction = 'improving';
    else if (momentumDelta <= DIPPING_THRESHOLD) direction = 'dipping';
  }

  return {
    window,
    direction,
    periodRating,
    lifetimeRating: latestStats.avg,
    momentumDelta,
    cumulativeDelta,
    fiveStarPctDelta,
    newReviews: deltaStats.total,
    newFiveStar: deltaTuple[0],
    newOneStar: deltaTuple[4],
    fromDate: dates[startIdx],
    toDate: dates[endIdx],
  };
}

/**
 * Builds monthly time-series points for the Restaurant Detail Modal trend chart,
 * pairing cumulative lifetime rating with each month's newly-added review rating.
 */
export function buildHistorySeries(
  history: HistoryPayload,
  restaurantId: string,
  platform: PlatformFilter
): HistoryPoint[] {
  const dates = history.snapshots;
  const combined = getCombinedSeries(history, restaurantId, platform);
  if (dates.length === 0 || combined.length === 0) return [];

  return combined.map((tuple, idx) => {
    const cum = tupleStats(tuple);
    if (idx === 0) {
      return {
        date: dates[idx],
        ukDate: formatUkDate(dates[idx]),
        cumulativeAvg: cum.avg,
        cumulativeTotal: cum.total,
        cumulativeFivePct: cum.fivePct,
        periodAvg: null,
        newReviews: 0,
        periodFivePct: null,
      };
    }

    const prev = combined[idx - 1];
    const deltaTuple: StarTuple = [
      Math.max(0, tuple[0] - prev[0]),
      Math.max(0, tuple[1] - prev[1]),
      Math.max(0, tuple[2] - prev[2]),
      Math.max(0, tuple[3] - prev[3]),
      Math.max(0, tuple[4] - prev[4]),
    ];
    const delta = tupleStats(deltaTuple);

    return {
      date: dates[idx],
      ukDate: formatUkDate(dates[idx]),
      cumulativeAvg: cum.avg,
      cumulativeTotal: cum.total,
      cumulativeFivePct: cum.fivePct,
      periodAvg: delta.total > 0 ? delta.avg : null,
      newReviews: delta.total,
      periodFivePct: delta.total > 0 ? delta.fivePct : null,
    };
  });
}
