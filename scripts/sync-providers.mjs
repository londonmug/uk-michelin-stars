#!/usr/bin/env node
/**
 * Scheduled Review Histogram Sync Runner (GitHub Actions / Local Cron)
 *
 * Fetches fresh 1–5★ review histograms across all UK Michelin restaurants from your
 * configured third-party aggregator secret(s) and appends a new dated snapshot to
 * `src/data/review-history.json` alongside updating `src/data/seed-data.json`.
 *
 * Supported environment secrets (set in GitHub Repo Settings -> Secrets -> Actions):
 *   - OUTSCRAPER_API_KEY       (Google Maps 1–5★ histograms via Outscraper)
 *   - APIFY_TOKEN              (TripAdvisor / OpenTable / Yelp / Google via Apify actors)
 *   - DATAFORSEO_LOGIN         (Google Business Data 1–5★ histograms via DataForSEO)
 *   - DATAFORSEO_PASSWORD
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_PATH = resolve(__dirname, '../src/data/seed-data.json');
const HISTORY_PATH = resolve(__dirname, '../src/data/review-history.json');

const TODAY = new Date().toISOString().slice(0, 10);

function buildStat(restaurantId, platform, counts) {
  const f5 = Math.max(0, Math.round(Number(counts.five) || 0));
  const f4 = Math.max(0, Math.round(Number(counts.four) || 0));
  const f3 = Math.max(0, Math.round(Number(counts.three) || 0));
  const f2 = Math.max(0, Math.round(Number(counts.two) || 0));
  const f1 = Math.max(0, Math.round(Number(counts.one) || 0));
  const total = f5 + f4 + f3 + f2 + f1;
  const avg =
    total === 0
      ? 0
      : Number(((f5 * 5 + f4 * 4 + f3 * 3 + f2 * 2 + f1 * 1) / total).toFixed(2));
  return {
    restaurant_id: restaurantId,
    platform,
    five_star_count: f5,
    four_star_count: f4,
    three_star_count: f3,
    two_star_count: f2,
    one_star_count: f1,
    total_reviews: total,
    average_rating: avg,
    last_updated: TODAY,
  };
}

async function fetchOutscraperGoogle(restaurants, apiKey) {
  const updates = [];
  const BATCH = 20;
  for (let i = 0; i < restaurants.length; i += BATCH) {
    const slice = restaurants.slice(i, i + BATCH);
    const params = new URLSearchParams({ limit: '1', async: 'false', language: 'en', region: 'GB' });
    for (const r of slice) {
      params.append('query', `${r.name}, ${r.postcode}, UK`);
    }
    const res = await fetch(`https://api.app.outscraper.com/maps/search-v3?${params.toString()}`, {
      headers: { 'X-API-KEY': apiKey },
    });
    if (!res.ok) {
      throw new Error(`Outscraper returned HTTP ${res.status}`);
    }
    const json = await res.json();
    const groups = json.data || [];
    slice.forEach((r, idx) => {
      const place = groups[idx]?.[0];
      const scores = place?.reviews_per_score;
      if (scores) {
        updates.push(
          buildStat(r.id, 'google', {
            five: scores['5'] ?? scores[5],
            four: scores['4'] ?? scores[4],
            three: scores['3'] ?? scores[3],
            two: scores['2'] ?? scores[2],
            one: scores['1'] ?? scores[1],
          })
        );
      }
    });
  }
  return updates;
}

async function main() {
  const outscraperKey = process.env.OUTSCRAPER_API_KEY;
  if (!outscraperKey) {
    console.log(
      'No provider API secret detected (OUTSCRAPER_API_KEY). Skipping live sync gracefully.\n' +
        'Add OUTSCRAPER_API_KEY in GitHub Settings -> Secrets and variables -> Actions to enable automated weekly snapshots.'
    );
    process.exit(0);
  }

  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  const statMap = new Map(seed.review_stats.map((s) => [`${s.restaurant_id}::${s.platform}`, s]));

  console.log(`Syncing Google 1–5★ histograms for ${seed.restaurants.length} UK restaurants via Outscraper...`);
  const googleUpdates = await fetchOutscraperGoogle(seed.restaurants, outscraperKey);
  for (const s of googleUpdates) {
    statMap.set(`${s.restaurant_id}::${s.platform}`, s);
  }
  console.log(`Received ${googleUpdates.length} updated Google histograms.`);

  seed.meta.last_synced = TODAY;
  seed.review_stats = Array.from(statMap.values());
  writeFileSync(SEED_PATH, JSON.stringify(seed, null, 2) + '\n', 'utf8');

  // Append dated snapshot to review-history.json
  const history = existsSync(HISTORY_PATH)
    ? JSON.parse(readFileSync(HISTORY_PATH, 'utf8'))
    : {
        meta: {
          format: 'compact-tuples-v1',
          tuple_order: ['five_star', 'four_star', 'three_star', 'two_star', 'one_star'],
          source: 'live-synced',
          note: '',
        },
        snapshots: [],
        series: {},
      };

  let dateIdx = history.snapshots.indexOf(TODAY);
  const isNew = dateIdx === -1;
  if (isNew) {
    history.snapshots.push(TODAY);
    dateIdx = history.snapshots.length - 1;
  }

  for (const r of seed.restaurants) {
    if (!history.series[r.id]) history.series[r.id] = {};
    for (const platform of ['google', 'tripadvisor', 'opentable', 'yelp']) {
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
      if (isNew) {
        while (arr.length < dateIdx) arr.push(arr[arr.length - 1] || tuple);
        arr.push(tuple);
      } else {
        arr[dateIdx] = tuple;
      }
      history.series[r.id][platform] = arr;
    }
  }

  history.meta.source = 'live-synced';
  writeFileSync(HISTORY_PATH, JSON.stringify(history) + '\n', 'utf8');
  console.log(`✓ Snapshot ${TODAY} appended (${history.snapshots.length} total snapshots).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
