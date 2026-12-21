-- UK Michelin Stars — Relational Database Schema (PostgreSQL / SQLite compatible)
-- Scope: United Kingdom (England, Scotland, Wales, Northern Ireland)

CREATE TABLE IF NOT EXISTS restaurants (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  address         TEXT NOT NULL,
  postcode        TEXT NOT NULL,
  city            TEXT NOT NULL,
  region          TEXT NOT NULL,
  nation          TEXT NOT NULL CHECK (nation IN ('England', 'Scotland', 'Wales', 'Northern Ireland')),
  lat             DOUBLE PRECISION NOT NULL,
  lng             DOUBLE PRECISION NOT NULL,
  michelin_stars  INTEGER NOT NULL CHECK (michelin_stars IN (1, 2, 3)),
  green_star      BOOLEAN NOT NULL DEFAULT FALSE,
  cuisine         TEXT NOT NULL,
  price_tier      TEXT NOT NULL CHECK (price_tier IN ('££', '£££', '££££')),
  website_url     TEXT NOT NULL,
  michelin_url    TEXT NOT NULL,
  google_maps_url         TEXT NOT NULL,
  tripadvisor_url         TEXT NOT NULL,
  summary                 TEXT DEFAULT '',
  avg_lunch_gbp           NUMERIC(7, 2),
  avg_dinner_gbp          NUMERIC(7, 2),
  cheapest_wine_750ml_gbp NUMERIC(7, 2),
  pricing_notes           TEXT DEFAULT '',
  pricing_last_updated    TEXT DEFAULT '',
  sample_menu_url         TEXT,
  wine_list_url           TEXT
);

CREATE TABLE IF NOT EXISTS review_stats (
  restaurant_id    TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  platform         TEXT NOT NULL CHECK (platform IN ('google', 'tripadvisor', 'opentable', 'yelp')),
  five_star_count  INTEGER NOT NULL DEFAULT 0 CHECK (five_star_count >= 0),
  four_star_count  INTEGER NOT NULL DEFAULT 0 CHECK (four_star_count >= 0),
  three_star_count INTEGER NOT NULL DEFAULT 0 CHECK (three_star_count >= 0),
  two_star_count   INTEGER NOT NULL DEFAULT 0 CHECK (two_star_count >= 0),
  one_star_count   INTEGER NOT NULL DEFAULT 0 CHECK (one_star_count >= 0),
  total_reviews    INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  average_rating   NUMERIC(3, 2) NOT NULL DEFAULT 0.00 CHECK (average_rating >= 0 AND average_rating <= 5),
  last_updated     DATE NOT NULL,
  PRIMARY KEY (restaurant_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_restaurants_nation_region ON restaurants (nation, region);
CREATE INDEX IF NOT EXISTS idx_restaurants_stars ON restaurants (michelin_stars, green_star);
CREATE INDEX IF NOT EXISTS idx_review_stats_platform ON review_stats (platform);

-- Append-only historical snapshots for momentum & trend tracking (never overwrite prior dates)
CREATE TABLE IF NOT EXISTS review_stats_history (
  restaurant_id    TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  platform         TEXT NOT NULL CHECK (platform IN ('google', 'tripadvisor', 'opentable', 'yelp')),
  snapshot_date    DATE NOT NULL,
  five_star_count  INTEGER NOT NULL DEFAULT 0 CHECK (five_star_count >= 0),
  four_star_count  INTEGER NOT NULL DEFAULT 0 CHECK (four_star_count >= 0),
  three_star_count INTEGER NOT NULL DEFAULT 0 CHECK (three_star_count >= 0),
  two_star_count   INTEGER NOT NULL DEFAULT 0 CHECK (two_star_count >= 0),
  one_star_count   INTEGER NOT NULL DEFAULT 0 CHECK (one_star_count >= 0),
  total_reviews    INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  average_rating   NUMERIC(3, 2) NOT NULL DEFAULT 0.00 CHECK (average_rating >= 0 AND average_rating <= 5),
  PRIMARY KEY (restaurant_id, platform, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_review_history_date ON review_stats_history (snapshot_date);
CREATE INDEX IF NOT EXISTS idx_review_history_rest_date ON review_stats_history (restaurant_id, snapshot_date);

-- Convenience view aggregating all platforms per restaurant
CREATE VIEW IF NOT EXISTS v_restaurant_review_totals AS
SELECT
  r.id,
  r.name,
  r.nation,
  r.region,
  r.michelin_stars,
  r.green_star,
  COALESCE(SUM(s.five_star_count), 0)  AS five_star_count,
  COALESCE(SUM(s.four_star_count), 0)  AS four_star_count,
  COALESCE(SUM(s.three_star_count), 0) AS three_star_count,
  COALESCE(SUM(s.two_star_count), 0)   AS two_star_count,
  COALESCE(SUM(s.one_star_count), 0)   AS one_star_count,
  COALESCE(SUM(s.total_reviews), 0)    AS total_reviews,
  CASE
    WHEN COALESCE(SUM(s.total_reviews), 0) = 0 THEN 0
    ELSE ROUND(
      (
        SUM(s.five_star_count) * 5.0 +
        SUM(s.four_star_count) * 4.0 +
        SUM(s.three_star_count) * 3.0 +
        SUM(s.two_star_count) * 2.0 +
        SUM(s.one_star_count) * 1.0
      ) / SUM(s.total_reviews),
      3
    )
  END AS average_rating,
  MAX(s.last_updated) AS last_updated
FROM restaurants r
LEFT JOIN review_stats s ON s.restaurant_id = r.id
GROUP BY r.id;
