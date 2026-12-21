export type MichelinStarLevel = 1 | 2 | 3;

export type UKNation = 'England' | 'Scotland' | 'Wales' | 'Northern Ireland';

export type UKRegion =
  | 'London'
  | 'South East'
  | 'South West'
  | 'North West'
  | 'Yorkshire & Humber'
  | 'North East'
  | 'Midlands'
  | 'East of England'
  | 'Scotland'
  | 'Wales'
  | 'Northern Ireland';

export type PriceTier = '££' | '£££' | '££££';

export type ReviewPlatform = 'google' | 'tripadvisor' | 'opentable' | 'yelp';

export type PlatformFilter = 'all' | ReviewPlatform;

export interface Restaurant {
  id: string;
  name: string;
  address: string;
  postcode: string;
  city: string;
  region: UKRegion;
  nation: UKNation;
  lat: number;
  lng: number;
  michelin_stars: MichelinStarLevel;
  green_star: boolean;
  cuisine: string;
  price_tier: PriceTier;
  website_url: string;
  michelin_url: string;
  google_maps_url: string;
  tripadvisor_url: string;
  summary: string;
  avg_lunch_gbp: number | null;
  avg_dinner_gbp: number | null;
  cheapest_wine_750ml_gbp: number | null;
  pricing_notes: string;
  pricing_last_updated: string; // UK format DD/MM/YYYY e.g. 21/12/2026
  sample_menu_url: string | null;
  wine_list_url: string | null;
}

export interface ReviewStat {
  restaurant_id: string;
  platform: ReviewPlatform;
  five_star_count: number;
  four_star_count: number;
  three_star_count: number;
  two_star_count: number;
  one_star_count: number;
  total_reviews: number;
  average_rating: number;
  last_updated: string; // ISO YYYY-MM-DD
}

export interface StarHistogram {
  five: number;
  four: number;
  three: number;
  two: number;
  one: number;
  total: number;
  fivePct: number;
  fourPct: number;
  threePct: number;
  twoPct: number;
  onePct: number;
}

export type TrendDirection = 'improving' | 'dipping' | 'steady';

export type TrendWindow = '30d' | '90d' | '180d';

export type TrendFilter = 'all' | TrendDirection;

export type StarTuple = [number, number, number, number, number];

export interface HistoryPayload {
  meta: {
    format: string;
    tuple_order: string[];
    source: string;
    note: string;
  };
  snapshots: string[]; // ISO dates sorted ascending
  series: Record<string, Partial<Record<ReviewPlatform, StarTuple[]>>>;
}

export interface HistoryPoint {
  date: string;
  ukDate: string;
  cumulativeAvg: number;
  cumulativeTotal: number;
  cumulativeFivePct: number;
  periodAvg: number | null;
  newReviews: number;
  periodFivePct: number | null;
}

export interface TrendSummary {
  window: TrendWindow;
  direction: TrendDirection;
  periodRating: number;
  lifetimeRating: number;
  momentumDelta: number; // periodRating - lifetimeRating
  cumulativeDelta: number; // latestAvg - pastAvg
  fiveStarPctDelta: number; // periodFivePct - lifetimeFivePct
  newReviews: number;
  newFiveStar: number;
  newOneStar: number;
  fromDate: string;
  toDate: string;
}

export interface RankedRestaurant {
  restaurant: Restaurant;
  rank: number;
  histogram: StarHistogram;
  averageRating: number;
  bayesianScore: number;
  valueIndex: number | null;
  lastUpdated: string;
  platformBreakdown: Partial<Record<ReviewPlatform, ReviewStat>>;
  trend: TrendSummary;
}

export type SortOption =
  | 'bayesian_score'
  | 'five_star_count'
  | 'five_star_pct'
  | 'lowest_one_star_pct'
  | 'total_reviews'
  | 'biggest_risers'
  | 'biggest_dippers'
  | 'value_index'
  | 'cheapest_lunch'
  | 'cheapest_dinner'
  | 'cheapest_wine';

export type ViewMode = 'split' | 'map' | 'leaderboard' | 'pricing';

export type PricingAxisMetric =
  | 'avg_lunch_gbp'
  | 'avg_dinner_gbp'
  | 'cheapest_wine_750ml_gbp'
  | 'dinner_two_plus_wine_gbp';

export interface StarTierBenchmarks {
  stars: MichelinStarLevel;
  avgLunch: number;
  avgDinner: number;
  avgWine: number;
  lunchCount: number;
  dinnerCount: number;
  wineCount: number;
}

export interface MapBoundsBox {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface FilterState {
  search: string;
  stars: 'all' | MichelinStarLevel;
  greenStarOnly: boolean;
  region: 'all' | UKRegion | UKNation;
  cuisine: 'all' | string;
  platform: PlatformFilter;
  sortBy: SortOption;
  trendFilter: TrendFilter;
  trendWindow: TrendWindow;
  maxLunchGbp: number | null;
  maxDinnerGbp: number | null;
  maxWineGbp: number | null;
  favouritesOnly: boolean;
  syncToMapBounds: boolean;
  bayesianPriorWeight: number;
}

export interface DatasetPayload {
  meta: {
    guide_edition: string;
    scope: string;
    last_synced: string;
    total_uk_guide_count: number;
    note: string;
  };
  restaurants: Restaurant[];
  review_stats: ReviewStat[];
}
