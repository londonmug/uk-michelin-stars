import type {
  DatasetPayload,
  MichelinStarLevel,
  PriceTier,
  Restaurant,
  ReviewPlatform,
  ReviewStat,
  UKNation,
  UKRegion,
} from '../types/michelin';

const VALID_PLATFORMS = new Set<ReviewPlatform>(['google', 'tripadvisor', 'opentable', 'yelp']);
const VALID_NATIONS = new Set<UKNation>(['England', 'Scotland', 'Wales', 'Northern Ireland']);
const VALID_PRICES = new Set<PriceTier>(['££', '£££', '££££']);

export interface ImportSummary {
  restaurantsUpserted: number;
  reviewStatsUpserted: number;
  warnings: string[];
  merged: DatasetPayload;
}

/**
 * RFC-4180 aware CSV parser (handles quoted commas and escaped double quotes).
 */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalised = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalised.length; i++) {
    const ch = normalised[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalised[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = (cells[idx] ?? '').trim();
    });
    return record;
  });
}

function toInt(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normaliseReviewStat(raw: Record<string, unknown>, warnings: string[]): ReviewStat | null {
  const restaurant_id = String(raw.restaurant_id ?? raw.id ?? '').trim();
  const platformRaw = String(raw.platform ?? '').trim().toLowerCase() as ReviewPlatform;

  if (!restaurant_id) {
    warnings.push('Skipped a review_stats row missing restaurant_id.');
    return null;
  }
  if (!VALID_PLATFORMS.has(platformRaw)) {
    warnings.push(`Skipped row for "${restaurant_id}" with unsupported platform "${platformRaw}".`);
    return null;
  }

  const five = toInt(raw.five_star_count ?? raw['5_star'] ?? raw.stars_5);
  const four = toInt(raw.four_star_count ?? raw['4_star'] ?? raw.stars_4);
  const three = toInt(raw.three_star_count ?? raw['3_star'] ?? raw.stars_3);
  const two = toInt(raw.two_star_count ?? raw['2_star'] ?? raw.stars_2);
  const one = toInt(raw.one_star_count ?? raw['1_star'] ?? raw.stars_1);
  const total = five + four + three + two + one;
  const average =
    total === 0
      ? 0
      : Number(((five * 5 + four * 4 + three * 3 + two * 2 + one * 1) / total).toFixed(2));

  const last_updated = String(raw.last_updated ?? '').trim() || todayIso();

  return {
    restaurant_id,
    platform: platformRaw,
    five_star_count: five,
    four_star_count: four,
    three_star_count: three,
    two_star_count: two,
    one_star_count: one,
    total_reviews: total,
    average_rating: average,
    last_updated,
  };
}

export function normaliseRestaurant(raw: Record<string, unknown>, warnings: string[]): Restaurant | null {
  const name = String(raw.name ?? '').trim();
  if (!name) {
    warnings.push('Skipped a restaurant row missing name.');
    return null;
  }

  const id = String(raw.id ?? '').trim() || slugify(name);
  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    warnings.push(`Skipped restaurant "${name}" due to invalid lat/lng coordinates.`);
    return null;
  }

  const starsNum = Number(raw.michelin_stars ?? raw.stars ?? 1);
  const michelin_stars: MichelinStarLevel =
    starsNum === 3 ? 3 : starsNum === 2 ? 2 : 1;

  const nationRaw = String(raw.nation ?? 'England').trim() as UKNation;
  const nation: UKNation = VALID_NATIONS.has(nationRaw) ? nationRaw : 'England';

  const region = (String(raw.region ?? nation).trim() || nation) as UKRegion;
  const priceRaw = String(raw.price_tier ?? '£££').trim() as PriceTier;
  const price_tier: PriceTier = VALID_PRICES.has(priceRaw) ? priceRaw : '£££';

  const greenRaw = String(raw.green_star ?? 'false').trim().toLowerCase();
  const green_star = greenRaw === 'true' || greenRaw === '1' || greenRaw === 'yes';

  const city = String(raw.city ?? region).trim();
  const encodedQuery = encodeURIComponent(`${name} ${city}`);

  return {
    id,
    name,
    address: String(raw.address ?? '').trim() || city,
    postcode: String(raw.postcode ?? '').trim(),
    city,
    region,
    nation,
    lat,
    lng,
    michelin_stars,
    green_star,
    cuisine: String(raw.cuisine ?? 'Modern British').trim(),
    price_tier,
    website_url: String(raw.website_url ?? '').trim() || `https://www.google.com/search?q=${encodedQuery}`,
    michelin_url:
      String(raw.michelin_url ?? '').trim() ||
      `https://guide.michelin.com/gb/en/restaurants?q=${encodedQuery}`,
    google_maps_url:
      String(raw.google_maps_url ?? '').trim() ||
      `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`,
    tripadvisor_url:
      String(raw.tripadvisor_url ?? '').trim() ||
      `https://www.tripadvisor.co.uk/Search?q=${encodedQuery}`,
    summary: String(raw.summary ?? '').trim(),
  };
}

/**
 * Merges incoming JSON or CSV text (either full bundle, restaurants table, or review_stats table)
 * into the active dataset cleanly without duplicates.
 */
export function importIntoDataset(
  current: DatasetPayload,
  fileName: string,
  fileContent: string
): ImportSummary {
  const warnings: string[] = [];
  const incomingRestaurants: Restaurant[] = [];
  const incomingStats: ReviewStat[] = [];

  const trimmed = fileContent.trim();
  const isJson = fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');

  if (isJson) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      for (const row of parsed) {
        if (row && typeof row === 'object') {
          if ('platform' in row && ('five_star_count' in row || '5_star' in row)) {
            const stat = normaliseReviewStat(row, warnings);
            if (stat) incomingStats.push(stat);
          } else if ('name' in row && ('lat' in row || 'latitude' in row)) {
            const r = normaliseRestaurant(row, warnings);
            if (r) incomingRestaurants.push(r);
          }
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.restaurants)) {
        for (const row of parsed.restaurants) {
          const r = normaliseRestaurant(row, warnings);
          if (r) incomingRestaurants.push(r);
        }
      }
      if (Array.isArray(parsed.review_stats)) {
        for (const row of parsed.review_stats) {
          const s = normaliseReviewStat(row, warnings);
          if (s) incomingStats.push(s);
        }
      }
    }
  } else {
    const records = parseCsv(trimmed);
    if (records.length === 0) {
      throw new Error('No data rows detected in CSV file.');
    }
    const first = records[0];
    const isReviewCsv = 'platform' in first && ('five_star_count' in first || '5_star' in first);

    if (isReviewCsv) {
      for (const row of records) {
        const s = normaliseReviewStat(row, warnings);
        if (s) incomingStats.push(s);
      }
    } else {
      for (const row of records) {
        const r = normaliseRestaurant(row, warnings);
        if (r) incomingRestaurants.push(r);
      }
    }
  }

  const restaurantMap = new Map<string, Restaurant>(
    current.restaurants.map((r) => [r.id, r])
  );
  for (const r of incomingRestaurants) {
    restaurantMap.set(r.id, r);
  }

  const statMap = new Map<string, ReviewStat>(
    current.review_stats.map((s) => [`${s.restaurant_id}::${s.platform}`, s])
  );
  for (const s of incomingStats) {
    statMap.set(`${s.restaurant_id}::${s.platform}`, s);
  }

  const merged: DatasetPayload = {
    meta: {
      ...current.meta,
      last_synced: todayIso(),
    },
    restaurants: Array.from(restaurantMap.values()),
    review_stats: Array.from(statMap.values()),
  };

  return {
    restaurantsUpserted: incomingRestaurants.length,
    reviewStatsUpserted: incomingStats.length,
    warnings,
    merged,
  };
}

export const SAMPLE_RESTAURANTS_CSV = `id,name,address,postcode,city,region,nation,lat,lng,michelin_stars,green_star,cuisine,price_tier,website_url,summary
home-by-james-sommerin,Home by James Sommerin,1 Royal Buildings Stanwell Road,CF64 3EB,Penarth,Wales,Wales,51.4347,-3.1714,1,false,Modern British,£££,https://www.homeatpenarth.co.uk,"Intimate family-run surprise tasting menu restaurant in Penarth."
`;

export const SAMPLE_REVIEWS_CSV = `restaurant_id,platform,five_star_count,four_star_count,three_star_count,two_star_count,one_star_count,last_updated
home-by-james-sommerin,google,412,24,6,3,4,2026-12-19
home-by-james-sommerin,tripadvisor,285,19,5,2,3,2026-12-19
home-by-james-sommerin,opentable,128,8,2,1,1,2026-12-19
home-by-james-sommerin,yelp,15,2,0,0,0,2026-12-19
`;
