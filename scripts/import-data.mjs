#!/usr/bin/env node
/**
 * Admin Data Ingestion Pipeline — UK Michelin Stars
 *
 * Populate or refresh the full ~205 UK Michelin-starred restaurants and their
 * 1–5 star review histograms from CSV/JSON exports or batch aggregator APIs
 * (Apify, Outscraper, DataForSEO) without modifying any frontend code.
 *
 * Examples:
 *   node scripts/import-data.mjs --restaurants data/templates/restaurants-template.csv --reviews data/templates/review-stats-template.csv
 *   node scripts/import-data.mjs --bundle data/full-uk-205.json
 *   node scripts/import-data.mjs --provider outscraper --platform google --input data/outscraper-google.json
 *   node scripts/import-data.mjs --provider apify --platform tripadvisor --input data/apify-ta.json
 *   node scripts/import-data.mjs --provider dataforseo --platform google --input data/dataforseo-google.json
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_TARGET = resolve(__dirname, '../src/data/seed-data.json');
const DEFAULT_HISTORY = resolve(__dirname, '../src/data/review-history.json');
const VALID_PLATFORMS = new Set(['google', 'tripadvisor', 'opentable', 'yelp']);

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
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
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.slice(1).map((cells) => {
    const rec = {};
    headers.forEach((h, idx) => {
      rec[h] = (cells[idx] ?? '').trim();
    });
    return rec;
  });
}

function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toInt(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

function toNullableGbp(val, fallback = null) {
  if (val === undefined) return fallback;
  if (val === null) return null;
  const cleaned = String(val).replace(/£|,/g, '').trim();
  if (!cleaned || /^(null|n\/a|na|-|—)$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
}

function toNullableHttpUrl(val, fallback = null) {
  if (val === undefined) return fallback;
  if (val === null) return null;
  const cleaned = String(val).trim();
  if (!cleaned || /^(null|n\/a|na|-|—)$/i.test(cleaned)) return null;
  return /^https?:\/\//i.test(cleaned) ? cleaned : null;
}

function todayUkDate() {
  const iso = new Date().toISOString().slice(0, 10);
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function buildReviewStat(restaurantId, platform, counts, lastUpdated) {
  const five = toInt(counts.five);
  const four = toInt(counts.four);
  const three = toInt(counts.three);
  const two = toInt(counts.two);
  const one = toInt(counts.one);
  const total = five + four + three + two + one;
  const avg =
    total === 0
      ? 0
      : Number(((five * 5 + four * 4 + three * 3 + two * 2 + one * 1) / total).toFixed(2));

  return {
    restaurant_id: restaurantId,
    platform,
    five_star_count: five,
    four_star_count: four,
    three_star_count: three,
    two_star_count: two,
    one_star_count: one,
    total_reviews: total,
    average_rating: avg,
    last_updated: lastUpdated || new Date().toISOString().slice(0, 10),
  };
}

/**
 * Normalises third-party aggregator exports (Outscraper, Apify, DataForSEO) into review_stats rows.
 */
function adaptProviderRecords(provider, platform, rawJson) {
  const items = Array.isArray(rawJson) ? rawJson : rawJson.data || rawJson.items || rawJson.results || [];
  const today = new Date().toISOString().slice(0, 10);
  const stats = [];

  for (const item of items) {
    const restaurantId = item.restaurant_id || slugify(item.name || item.title || item.query);
    if (!restaurantId) continue;

    if (provider === 'outscraper') {
      // Outscraper Google Maps format: reviews_per_score: { "1": ..., "5": ... }
      const scores = item.reviews_per_score || {};
      stats.push(
        buildReviewStat(
          restaurantId,
          platform,
          {
            five: scores['5'] ?? scores[5],
            four: scores['4'] ?? scores[4],
            three: scores['3'] ?? scores[3],
            two: scores['2'] ?? scores[2],
            one: scores['1'] ?? scores[1],
          },
          item.last_updated || today
        )
      );
    } else if (provider === 'apify') {
      // Apify Google Maps / TripAdvisor scraper format: reviewsDistribution: { fiveStar, fourStar, ... }
      const dist = item.reviewsDistribution || item.ratingHistogram || {};
      stats.push(
        buildReviewStat(
          restaurantId,
          platform,
          {
            five: dist.fiveStar ?? dist['5'] ?? dist.excellent,
            four: dist.fourStar ?? dist['4'] ?? dist.veryGood,
            three: dist.threeStar ?? dist['3'] ?? dist.average,
            two: dist.twoStar ?? dist['2'] ?? dist.poor,
            one: dist.oneStar ?? dist['1'] ?? dist.terrible,
          },
          item.last_updated || today
        )
      );
    } else if (provider === 'dataforseo') {
      // DataForSEO Business Data API format: rating_distribution: { "1": ..., "5": ... }
      const dist = item.rating_distribution || {};
      stats.push(
        buildReviewStat(
          restaurantId,
          platform,
          {
            five: dist['5'],
            four: dist['4'],
            three: dist['3'],
            two: dist['2'],
            one: dist['1'],
          },
          item.last_updated || today
        )
      );
    }
  }

  return stats;
}

function loadRecords(filePath) {
  const raw = readFileSync(resolve(filePath), 'utf8').trim();
  if (filePath.toLowerCase().endsWith('.json') || raw.startsWith('{') || raw.startsWith('[')) {
    return JSON.parse(raw);
  }
  return parseCsv(raw);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || Object.keys(args).length === 0) {
    console.log(`
UK Michelin Stars — Admin Data Ingestion Pipeline

Usage:
  npm run import:data -- --restaurants <file.csv|json> --reviews <file.csv|json> [--out <path>] [--dry-run]
  npm run import:data -- --bundle <full-dataset.json> [--out <path>] [--dry-run]
  npm run import:data -- --provider <apify|outscraper|dataforseo> --platform <google|tripadvisor|opentable|yelp> --input <export.json> [--out <path>] [--dry-run]

Options:
  --restaurants  Path to restaurants CSV/JSON file
  --reviews      Path to review_stats CSV/JSON file
  --bundle       Path to combined JSON bundle ({ restaurants, review_stats })
  --provider     Third-party batch aggregator format (apify | outscraper | dataforseo)
  --platform     Target review platform for --provider exports
  --input        Export file path for --provider mode
  --out            Output JSON path (defaults to src/data/seed-data.json)
  --append-history Append a dated snapshot to src/data/review-history.json without overwriting prior dates
  --snapshot-date  Snapshot ISO date (YYYY-MM-DD, defaults to today) for --append-history
  --dry-run        Validate and report changes without writing to disk
`);
    process.exit(0);
  }

  const targetPath = args.out ? resolve(args.out) : DEFAULT_TARGET;
  const current = existsSync(targetPath)
    ? JSON.parse(readFileSync(targetPath, 'utf8'))
    : {
        meta: {
          guide_edition: 'Michelin Guide Great Britain & Ireland 2026 (UK Subset)',
          scope: 'United Kingdom (England, Scotland, Wales, Northern Ireland)',
          last_synced: new Date().toISOString().slice(0, 10),
          total_uk_guide_count: 205,
          note: '',
        },
        restaurants: [],
        review_stats: [],
      };

  const restaurantMap = new Map(current.restaurants.map((r) => [r.id, r]));
  const statMap = new Map(current.review_stats.map((s) => [`${s.restaurant_id}::${s.platform}`, s]));

  let restaurantsAdded = 0;
  let statsAdded = 0;

  const upsertRestaurant = (raw) => {
    if (!raw.name) return;
    const id = raw.id || slugify(raw.name);
    const lat = Number(raw.lat ?? raw.latitude);
    const lng = Number(raw.lng ?? raw.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      console.warn(`⚠ Skipped "${raw.name}" — invalid coordinates.`);
      return;
    }
    const stars = Number(raw.michelin_stars ?? raw.stars ?? 1);
    const green = String(raw.green_star ?? 'false').toLowerCase();
    const encoded = encodeURIComponent(`${raw.name} ${raw.city || raw.region || ''}`);

    const existing = restaurantMap.get(id);
    const hasPricingInput =
      'avg_lunch_gbp' in raw ||
      'avg_dinner_gbp' in raw ||
      'cheapest_wine_750ml_gbp' in raw ||
      'pricing_notes' in raw;

    restaurantMap.set(id, {
      id,
      name: String(raw.name).trim(),
      address: String(raw.address || raw.city || '').trim(),
      postcode: String(raw.postcode || '').trim(),
      city: String(raw.city || raw.region || '').trim(),
      region: String(raw.region || raw.nation || 'London').trim(),
      nation: String(raw.nation || 'England').trim(),
      lat,
      lng,
      michelin_stars: stars === 3 ? 3 : stars === 2 ? 2 : 1,
      green_star: green === 'true' || green === '1' || green === 'yes',
      cuisine: String(raw.cuisine || 'Modern British').trim(),
      price_tier: ['££', '£££', '££££'].includes(raw.price_tier) ? raw.price_tier : '£££',
      website_url: raw.website_url || `https://www.google.com/search?q=${encoded}`,
      michelin_url: raw.michelin_url || `https://guide.michelin.com/gb/en/restaurants?q=${encoded}`,
      google_maps_url:
        raw.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${encoded}`,
      tripadvisor_url:
        raw.tripadvisor_url || `https://www.tripadvisor.co.uk/Search?q=${encoded}`,
      summary: String(raw.summary || existing?.summary || '').trim(),
      avg_lunch_gbp: toNullableGbp(raw.avg_lunch_gbp, existing?.avg_lunch_gbp ?? null),
      avg_dinner_gbp: toNullableGbp(raw.avg_dinner_gbp, existing?.avg_dinner_gbp ?? null),
      cheapest_wine_750ml_gbp: toNullableGbp(
        raw.cheapest_wine_750ml_gbp,
        existing?.cheapest_wine_750ml_gbp ?? null
      ),
      pricing_notes:
        raw.pricing_notes !== undefined
          ? String(raw.pricing_notes).trim()
          : existing?.pricing_notes || '',
      pricing_last_updated:
        raw.pricing_last_updated !== undefined && String(raw.pricing_last_updated).trim()
          ? String(raw.pricing_last_updated).trim()
          : hasPricingInput
          ? todayUkDate()
          : existing?.pricing_last_updated || '',
      sample_menu_url: toNullableHttpUrl(raw.sample_menu_url, existing?.sample_menu_url ?? null),
      wine_list_url: toNullableHttpUrl(raw.wine_list_url, existing?.wine_list_url ?? null),
    });
    restaurantsAdded++;
  };

  const upsertStat = (raw) => {
    const platform = String(raw.platform || '').toLowerCase();
    if (!raw.restaurant_id || !VALID_PLATFORMS.has(platform)) return;
    const stat = buildReviewStat(
      raw.restaurant_id,
      platform,
      {
        five: raw.five_star_count ?? raw['5_star'],
        four: raw.four_star_count ?? raw['4_star'],
        three: raw.three_star_count ?? raw['3_star'],
        two: raw.two_star_count ?? raw['2_star'],
        one: raw.one_star_count ?? raw['1_star'],
      },
      raw.last_updated
    );
    statMap.set(`${stat.restaurant_id}::${stat.platform}`, stat);
    statsAdded++;
  };

  if (args.bundle) {
    const bundle = loadRecords(args.bundle);
    (bundle.restaurants || []).forEach(upsertRestaurant);
    (bundle.review_stats || []).forEach(upsertStat);
  }

  if (args.restaurants) {
    const recs = loadRecords(args.restaurants);
    (Array.isArray(recs) ? recs : recs.restaurants || []).forEach(upsertRestaurant);
  }

  if (args.reviews) {
    const recs = loadRecords(args.reviews);
    (Array.isArray(recs) ? recs : recs.review_stats || []).forEach(upsertStat);
  }

  if (args.provider && args.input) {
    const platform = String(args.platform || 'google').toLowerCase();
    if (!VALID_PLATFORMS.has(platform)) {
      console.error(`Invalid --platform "${platform}". Expected google, tripadvisor, opentable, or yelp.`);
      process.exit(1);
    }
    const raw = JSON.parse(readFileSync(resolve(args.input), 'utf8'));
    const adapted = adaptProviderRecords(String(args.provider).toLowerCase(), platform, raw);
    for (const s of adapted) {
      statMap.set(`${s.restaurant_id}::${s.platform}`, s);
      statsAdded++;
    }
  }

  const nextPayload = {
    meta: {
      ...current.meta,
      last_synced: new Date().toISOString().slice(0, 10),
    },
    restaurants: Array.from(restaurantMap.values()),
    review_stats: Array.from(statMap.values()),
  };

  if (args['dry-run']) {
    console.log(
      `[DRY RUN] Would upsert ${restaurantsAdded} restaurants and ${statsAdded} review_stats -> Total: ${nextPayload.restaurants.length} venues, ${nextPayload.review_stats.length} platform records.`
    );
    if (args['append-history']) {
      console.log(
        `[DRY RUN] Would append snapshot ${args['snapshot-date'] || new Date().toISOString().slice(0, 10)} to ${DEFAULT_HISTORY}.`
      );
    }
  } else {
    writeFileSync(targetPath, JSON.stringify(nextPayload, null, 2) + '\n', 'utf8');
    console.log(
      `✓ Upserted ${restaurantsAdded} restaurants and ${statsAdded} review_stats into ${targetPath}`
    );
    console.log(
      `  Dataset totals: ${nextPayload.restaurants.length} UK restaurants, ${nextPayload.review_stats.length} review platform records.`
    );

    if (args['append-history']) {
      const snapDate = String(args['snapshot-date'] || new Date().toISOString().slice(0, 10));
      const historyPath = args['history-out'] ? resolve(args['history-out']) : DEFAULT_HISTORY;
      const history = existsSync(historyPath)
        ? JSON.parse(readFileSync(historyPath, 'utf8'))
        : {
            meta: {
              format: 'compact-tuples-v1',
              tuple_order: ['five_star', 'four_star', 'three_star', 'two_star', 'one_star'],
              source: 'live-synced',
              note: 'Append-only historical snapshots synced via scripts/import-data.mjs',
            },
            snapshots: [],
            series: {},
          };

      let dateIdx = history.snapshots.indexOf(snapDate);
      const isNewDate = dateIdx === -1;
      if (isNewDate) {
        history.snapshots.push(snapDate);
        dateIdx = history.snapshots.length - 1;
      }

      for (const r of nextPayload.restaurants) {
        if (!history.series[r.id]) history.series[r.id] = {};
        for (const platform of VALID_PLATFORMS) {
          const stat = statMap.get(`${r.id}::${platform}`);
          if (!stat) continue;
          const tuple = [
            stat.five_star_count,
            stat.four_star_count,
            stat.three_star_count,
            stat.two_star_count,
            stat.one_star_count,
          ];
          const arr = history.series[r.id][platform] || new Array(dateIdx).fill(tuple);
          if (isNewDate) {
            while (arr.length < dateIdx) arr.push(arr[arr.length - 1] || tuple);
            arr.push(tuple);
          } else {
            arr[dateIdx] = tuple;
          }
          history.series[r.id][platform] = arr;
        }
      }

      history.meta.source = 'live-synced';
      writeFileSync(historyPath, JSON.stringify(history) + '\n', 'utf8');
      console.log(
        `✓ Appended snapshot ${snapDate} (${history.snapshots.length} total snapshots) -> ${historyPath}`
      );
    }
  }
}

main();
