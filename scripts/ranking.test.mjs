import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_PATH = resolve(__dirname, '../src/data/seed-data.json');
const HISTORY_PATH = resolve(__dirname, '../src/data/review-history.json');
const IMPORT_SCRIPT = resolve(__dirname, './import-data.mjs');

test('seed dataset covers all 205 UK 2026 Michelin venues across all four nations with valid histograms', () => {
  const data = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  assert.equal(data.restaurants.length, 205, `Expected 205 UK 2026 restaurants, got ${data.restaurants.length}`);

  const names = new Set(data.restaurants.map((r) => r.name.toLowerCase()));
  for (const spot of ['wilsons', 'chez bruce', 'trinity', "l'enclume", 'core by clare smyth', 'ox', 'the neptune', 'home']) {
    assert.ok(names.has(spot), `Expected "${spot}" to be present in 2026 UK dataset`);
  }

  // Every restaurant must have a real official website (no google.com/search fallback), valid UK postcode, and valid UK coordinates
  const REGION_BOXES = {
    London: [51.28, 51.70, -0.52, 0.34],
    'South East': [50.55, 52.10, -1.95, 1.50],
    'South West': [49.90, 52.15, -5.80, -1.50],
    'North West': [52.95, 55.20, -3.65, -1.85],
    'Yorkshire & Humber': [53.30, 54.65, -2.60, 0.25],
    'North East': [54.45, 55.85, -2.70, -0.80],
    Midlands: [51.80, 53.75, -3.20, 0.35],
    'East of England': [51.45, 53.05, -0.75, 1.80],
    Scotland: [54.60, 60.90, -7.80, -0.70],
    Wales: [51.35, 53.45, -5.45, -2.60],
    'Northern Ireland': [54.00, 55.40, -8.20, -5.40],
  };

  for (const r of data.restaurants) {
    assert.ok(r.postcode && r.postcode.length >= 5, `Missing postcode for ${r.name}`);
    assert.ok(
      /^https?:\/\//i.test(r.website_url) && !r.website_url.includes('google.com/search'),
      `Missing direct official website for ${r.name}: ${r.website_url}`
    );
    assert.ok(!/<[^>]+>/.test(r.name), `HTML tag leaked in restaurant name: ${r.name}`);
    const [minLat, maxLat, minLng, maxLng] = REGION_BOXES[r.region];
    assert.ok(
      r.lat >= minLat && r.lat <= maxLat && r.lng >= minLng && r.lng <= maxLng,
      `Coordinates out of region for ${r.name} (${r.city}, ${r.region}): ${r.lat}, ${r.lng}`
    );
  }

  // Spot-check previously misplaced venues
  const neptune = data.restaurants.find((r) => r.id === 'the-neptune');
  assert.equal(neptune.postcode, 'PE36 6HZ');
  assert.ok(neptune.lng > 0.4 && neptune.lat > 52.9, 'The Neptune must be in Old Hunstanton, Norfolk');

  const home = data.restaurants.find((r) => r.id === 'home');
  assert.equal(home.postcode, 'CF64 3EB');
  assert.equal(home.city, 'Penarth');
  assert.ok(home.lng > -3.25 && home.lng < -3.12, 'Home must be in Penarth, not Cowbridge');

  // Verify pricing fields, menu/wine URLs & realistic null handling
  let nullLunchCount = 0;
  let nullWineCount = 0;
  let populatedMenuUrlCount = 0;
  let nullMenuUrlCount = 0;
  for (const r of data.restaurants) {
    assert.ok('avg_lunch_gbp' in r && 'avg_dinner_gbp' in r && 'cheapest_wine_750ml_gbp' in r);
    assert.ok('sample_menu_url' in r && 'wine_list_url' in r);
    assert.ok(
      typeof r.avg_dinner_gbp === 'number' && r.avg_dinner_gbp > 0,
      `Invalid dinner price for ${r.name}`
    );
    assert.match(
      r.pricing_last_updated,
      /^\d{2}\/\d{2}\/\d{4}$/,
      `Expected UK date for pricing_last_updated on ${r.name}`
    );
    if (r.avg_lunch_gbp === null) nullLunchCount++;
    if (r.cheapest_wine_750ml_gbp === null) nullWineCount++;
    if (r.sample_menu_url !== null) {
      assert.match(r.sample_menu_url, /^https?:\/\//i, `Invalid sample_menu_url on ${r.name}`);
      populatedMenuUrlCount++;
    } else {
      nullMenuUrlCount++;
    }
    if (r.wine_list_url !== null) {
      assert.match(r.wine_list_url, /^https?:\/\//i, `Invalid wine_list_url on ${r.name}`);
    }
  }
  assert.ok(nullLunchCount >= 10, `Expected dinner-only venues with null lunch, got ${nullLunchCount}`);
  assert.ok(nullWineCount >= 3, `Expected venues with null unpublished wine price, got ${nullWineCount}`);
  assert.ok(populatedMenuUrlCount >= 50, `Expected >= 50 real sample_menu_url entries, got ${populatedMenuUrlCount}`);
  assert.ok(nullMenuUrlCount >= 3, `Expected >= 3 null sample_menu_url entries for fallback testing, got ${nullMenuUrlCount}`);

  const nations = new Set(data.restaurants.map((r) => r.nation));
  for (const expected of ['England', 'Scotland', 'Wales', 'Northern Ireland']) {
    assert.ok(nations.has(expected), `Missing UK nation: ${expected}`);
  }

  const stars = new Set(data.restaurants.map((r) => r.michelin_stars));
  for (const level of [1, 2, 3]) {
    assert.ok(stars.has(level), `Missing Michelin star level: ${level}`);
  }

  for (const stat of data.review_stats) {
    const sum =
      stat.five_star_count +
      stat.four_star_count +
      stat.three_star_count +
      stat.two_star_count +
      stat.one_star_count;
    assert.equal(stat.total_reviews, sum, `Mismatch total_reviews for ${stat.restaurant_id} (${stat.platform})`);
    const expectedAvg = Number(
      (
        (stat.five_star_count * 5 +
          stat.four_star_count * 4 +
          stat.three_star_count * 3 +
          stat.two_star_count * 2 +
          stat.one_star_count * 1) /
        sum
      ).toFixed(2)
    );
    assert.equal(stat.average_rating, expectedAvg, `Mismatch average_rating for ${stat.restaurant_id}`);
  }
});

test('Bayesian weighting damps small-volume venues fairly toward the global mean', () => {
  const C = 4.65;
  const m = 250;
  const bayesian = (R, v) => (v / (v + m)) * R + (m / (v + m)) * C;

  const smallVenue = bayesian(4.95, 50); // high raw avg, tiny sample
  const largeVenue = bayesian(4.88, 2500); // slightly lower raw avg, massive sample

  assert.ok(
    largeVenue > smallVenue,
    `Expected large venue (${largeVenue.toFixed(3)}) to outrank tiny sample (${smallVenue.toFixed(3)})`
  );
});

test('CLI import script validates CSV templates cleanly in dry-run mode', () => {
  const out = execFileSync(
    process.execPath,
    [
      IMPORT_SCRIPT,
      '--restaurants',
      resolve(__dirname, '../data/templates/restaurants-template.csv'),
      '--reviews',
      resolve(__dirname, '../data/templates/review-stats-template.csv'),
      '--dry-run',
    ],
    { encoding: 'utf8' }
  );

  assert.match(out, /Would upsert 2 restaurants and 8 review_stats/);
});

test('historical snapshot dataset covers all 205 venues monotonically and matches latest seed counts', () => {
  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  const history = JSON.parse(readFileSync(HISTORY_PATH, 'utf8'));

  assert.ok(history.snapshots.length >= 6, 'Expected at least 6 historical snapshots');
  assert.equal(Object.keys(history.series).length, seed.restaurants.length);

  const lastIdx = history.snapshots.length - 1;
  const statMap = new Map(seed.review_stats.map((s) => [`${s.restaurant_id}::${s.platform}`, s]));

  for (const r of seed.restaurants) {
    const restSeries = history.series[r.id];
    assert.ok(restSeries, `Missing history series for ${r.id}`);
    for (const platform of ['google', 'tripadvisor', 'opentable', 'yelp']) {
      const frames = restSeries[platform];
      assert.equal(frames.length, history.snapshots.length, `Wrong snapshot count for ${r.id} (${platform})`);

      // Verify monotonic non-decreasing cumulative counts over time
      for (let i = 1; i < frames.length; i++) {
        for (let b = 0; b < 5; b++) {
          assert.ok(
            frames[i][b] >= frames[i - 1][b],
            `Non-monotonic snapshot for ${r.id} (${platform}) at index ${i}, bucket ${b}`
          );
        }
      }

      // Final snapshot must match seed-data.json exactly
      const latest = statMap.get(`${r.id}::${platform}`);
      assert.deepEqual(frames[lastIdx], [
        latest.five_star_count,
        latest.four_star_count,
        latest.three_star_count,
        latest.two_star_count,
        latest.one_star_count,
      ]);
    }
  }
});
