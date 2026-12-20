import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_PATH = resolve(__dirname, '../src/data/seed-data.json');
const HISTORY_PATH = resolve(__dirname, '../src/data/review-history.json');

const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8'));

// 6 monthly snapshot dates ending on the current seed-data sync date (2026-12-19)
const SNAPSHOTS = [
  '2026-07-19',
  '2026-08-19',
  '2026-09-19',
  '2026-10-19',
  '2026-11-19',
  '2026-12-19',
];

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(str) {
  let s = hashSeed(str) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// Group latest stats by restaurant_id
const statsByRest = new Map();
for (const s of seed.review_stats) {
  const m = statsByRest.get(s.restaurant_id) || {};
  m[s.platform] = s;
  statsByRest.set(s.restaurant_id, m);
}

const series = {};

for (const r of seed.restaurants) {
  const rng = makeRng(`history::${r.id}`);
  const roll = rng();

  // Assign a realistic momentum archetype per venue so users can explore risers, dippers, and steady kitchens
  // ~28% clearly improving, ~22% dipping, ~50% steady
  let trajectory = 0; // positive = improving (recent months have higher 5* share), negative = dipping
  if (roll < 0.28) {
    trajectory = 0.08 + rng() * 0.14; // improving recent reviews
  } else if (roll < 0.50) {
    trajectory = -(0.09 + rng() * 0.16); // dipping recent reviews
  } else {
    trajectory = (rng() - 0.5) * 0.05; // steady
  }

  // Monthly organic review growth rate (~2.2% to 4.8% of total reviews per month)
  const monthlyRate = 0.022 + rng() * 0.026;
  const platStats = statsByRest.get(r.id) || {};
  const restSeries = {};

  for (const platform of ['google', 'tripadvisor', 'opentable', 'yelp']) {
    const latest = platStats[platform];
    if (!latest) continue;

    const latestTuple = [
      latest.five_star_count,
      latest.four_star_count,
      latest.three_star_count,
      latest.two_star_count,
      latest.one_star_count,
    ];
    const latestTotal = latest.total_reviews;
    const latestFivePct = latestTotal > 0 ? latest.five_star_count / latestTotal : 0.82;

    // Work backwards from latestTuple across the 5 intervals so the final snapshot matches seed-data.json EXACTLY
    const frames = new Array(SNAPSHOTS.length);
    frames[SNAPSHOTS.length - 1] = latestTuple;

    let cur = [...latestTuple];

    for (let step = SNAPSHOTS.length - 2; step >= 0; step--) {
      // Progress from 0 (oldest interval) to 1 (most recent interval)
      const recency = (step + 1) / (SNAPSHOTS.length - 1);
      const curTotal = cur[0] + cur[1] + cur[2] + cur[3] + cur[4];

      // New reviews added during interval (step -> step+1)
      const noise = 0.85 + rng() * 0.30;
      const maxRemovable = Math.max(0, curTotal - 5);
      const addedTotal = Math.min(
        maxRemovable,
        Math.max(1, Math.round(latestTotal * monthlyRate * noise))
      );

      // Recent interval 5-star share shifts according to trajectory & recency
      const platformNoise = (rng() - 0.5) * 0.03;
      const intervalFiveShare = Math.min(
        0.97,
        Math.max(0.52, latestFivePct + trajectory * (0.45 + 0.55 * recency) + platformNoise)
      );

      const remShare = 1 - intervalFiveShare;
      // Dipping restaurants see relatively more 1★–3★ reviews in recent months
      const oneWeight = trajectory < 0 ? 0.24 : 0.12;
      const twoWeight = trajectory < 0 ? 0.16 : 0.10;
      const threeWeight = trajectory < 0 ? 0.22 : 0.18;
      const fourWeight = 1 - oneWeight - twoWeight - threeWeight;

      let d5 = Math.min(cur[0], Math.round(addedTotal * intervalFiveShare));
      let d4 = Math.min(cur[1], Math.round(addedTotal * remShare * fourWeight));
      let d3 = Math.min(cur[2], Math.round(addedTotal * remShare * threeWeight));
      let d2 = Math.min(cur[3], Math.round(addedTotal * remShare * twoWeight));
      let d1 = Math.min(cur[4], Math.max(0, addedTotal - d5 - d4 - d3 - d2));

      // Keep every bucket strictly non-negative and monotonically non-decreasing over time
      cur = [
        Math.max(0, cur[0] - d5),
        Math.max(0, cur[1] - d4),
        Math.max(0, cur[2] - d3),
        Math.max(0, cur[3] - d2),
        Math.max(0, cur[4] - d1),
      ];
      frames[step] = cur;
    }

    restSeries[platform] = frames;
  }

  series[r.id] = restSeries;
}

const historyPayload = {
  meta: {
    format: 'compact-tuples-v1',
    tuple_order: ['five_star', 'four_star', 'three_star', 'two_star', 'one_star'],
    source: 'baseline-placeholder',
    note: '6 monthly baseline snapshots ending 19/12/2026 so momentum charts and risers/dippers rankings work immediately. Running `npm run import:data -- --append-history` or enabling `.github/workflows/sync-reviews.yml` appends real dated snapshots without overwriting prior dates.',
  },
  snapshots: SNAPSHOTS,
  series,
};

writeFileSync(HISTORY_PATH, JSON.stringify(historyPayload) + '\n', 'utf8');
console.log(
  `Generated ${SNAPSHOTS.length} monthly snapshots for ${Object.keys(series).length} UK restaurants -> ${HISTORY_PATH}`
);
