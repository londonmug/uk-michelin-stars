import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_PATH = resolve(__dirname, '../src/data/seed-data.json');
const IMPORT_SCRIPT = resolve(__dirname, './import-data.mjs');

test('seed dataset covers all 205 UK 2026 Michelin venues across all four nations with valid histograms', () => {
  const data = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  assert.equal(data.restaurants.length, 205, `Expected 205 UK 2026 restaurants, got ${data.restaurants.length}`);

  const names = new Set(data.restaurants.map((r) => r.name.toLowerCase()));
  for (const spot of ['wilsons', 'chez bruce', 'trinity', "l'enclume", 'core by clare smyth', 'ox']) {
    assert.ok(names.has(spot), `Expected "${spot}" to be present in 2026 UK dataset`);
  }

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
