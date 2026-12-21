# UK Michelin Stars — Interactive Map & Public Review Leaderboard

An editorial web application mapping Michelin-starred restaurants across the United Kingdom (**England, Scotland, Wales, and Northern Ireland**) and ranking them using aggregated 1-to-5-star public review histograms from **Google**, **TripAdvisor**, **OpenTable**, and **Yelp**.

## Key Features

- **Interactive UK Map (`Leaflet` + `leaflet.markercluster`)**
  - Colour-coded and icon-differentiated pins for **3 Stars**, **2 Stars**, **1 Star**, and **Green Star** venues, with automatic marker clustering for dense areas such as London.
  - Clicking any pin opens a summary drawer showing Michelin distinction, location, cuisine, price tier (`££`–`££££`), weighted score, raw average, and a visual 1–5 star distribution chart.
  - Automatic light/dark map tiles synchronised with the editorial light/dark theme toggle.
- **Synchronised Ranking & Leaderboard**
  - Toggle seamlessly between **Split**, **Map**, **Leaderboard**, and **Value & Pricing** views.
  - **Value & Pricing Scatter Plot:** Interactive Price vs. Rating chart comparing *Average Lunch (£)*, *Average Dinner (£)*, *Cheapest 750ml Wine (£)*, or *Dinner for Two + Cheapest Bottle (£)* against Bayesian or Raw ratings with live median lines and a **Best Value** quadrant.
  - **Configurable Bayesian Weighted Ranking:** $\text{Score} = \frac{v}{v + m} R + \frac{m}{v + m} C$, with live prior-weight (`m`) slider so high-volume dining rooms and intimate venues compare fairly.
  - Sort by **Weighted Score (Bayesian)**, **Best Value Index**, **Cheapest Lunch / Dinner / Wine (£)**, **Biggest Risers (Improving)**, **Biggest Dippers (Declining)**, **Most 5-Star Reviews**, **Highest % 5-Star**, **Lowest % 1-Star**, or **Total Review Volume**.
  - Filter by **Michelin Star Level**, **Green Star**, **UK Nation / Region**, **Cuisine**, **Review Platform** (*All Combined, Google, TripAdvisor, OpenTable, Yelp*), **Momentum Trend** (*Improving / Dipping / Steady* over `30d`, `90d`, or `6m`), **Max Price Caps** (Lunch, Dinner, Wine), **Favourites**, or **Visible Map Area**.
- **Restaurant Detail Modal**
  - **Pricing & Value Benchmarks:** Average Lunch, Average Dinner, Cheapest 750ml Wine, Dinner for Two + Wine, menu notes, percentage benchmark vs. the UK average for the same Michelin star tier, and direct **View Sample Menu** / **View Wine List** buttons (opening verified HTML menu landing pages, or noting *"Menu not published online"* when `null`).
  - **Historical Review Momentum Chart:** Interactive dual-line chart comparing monthly newly-added review ratings against the cumulative lifetime baseline across platforms (`30d` / `90d` / `6m`).
  - Full 5, 4, 3, 2, and 1-star breakdown per platform shown as a stacked horizontal bar chart and comparison table.
  - Direct links to the restaurant’s website, Michelin Guide listing, Google Maps, and TripAdvisor, with UK-formatted sync date stamps (e.g. `19/12/2026`).
- **Data Architecture & Admin Ingestion Pipeline**
  - Relational schema ([schema/schema.sql](schema/schema.sql)) and JSON datastore ([src/data/seed-data.json](src/data/seed-data.json)) with `restaurants` and `review_stats` tables.
  - Complete **205 real UK Michelin-starred restaurants** from the **2026 Michelin Guide Great Britain & Ireland** (181 England, 15 Scotland, 7 Wales, 2 Northern Ireland).
  - Public frontend is strictly **read-only** for safe sharing; data updates run exclusively via the offline/admin Node CLI ingestion pipeline ([scripts/import-data.mjs](scripts/import-data.mjs)) supporting CSV, JSON, and batch aggregator exports (**Outscraper**, **Apify**, **DataForSEO**) without editing frontend code.

## Quick Start

```bash
npm install
npm run dev
```

## Refreshing Data (CLI Ingestion)

Because official Google Places and TripAdvisor APIs do not return full 1–5 star histograms, run a weekly or monthly batch sync from an aggregator provider and ingest it with:

```bash
# Import standard CSV files (see data/templates/)
npm run import:data -- --restaurants data/uk-205.csv --reviews data/histograms.csv

# Adapt provider exports directly
npm run import:data -- --provider outscraper --platform google --input data/outscraper.json
npm run import:data -- --provider apify --platform tripadvisor --input data/apify.json
npm run import:data -- --provider dataforseo --platform google --input data/dataforseo.json
```

## Verification

```bash
npm run test:ranking
npm run build
```
