import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Columns2,
  Heart,
  Leaf,
  ListOrdered,
  Map as MapIcon,
  Moon,
  PoundSterling,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import seedDataRaw from './data/seed-data.json';
import reviewHistoryRaw from './data/review-history.json';
import type {
  DatasetPayload,
  FilterState,
  HistoryPayload,
  MapBoundsBox,
  MichelinStarLevel,
  PlatformFilter,
  RankedRestaurant,
  SortOption,
  TrendFilter,
  TrendWindow,
  ViewMode,
} from './types/michelin';
import { buildRankedRestaurants, formatNumber, formatUkDate } from './utils/ranking';
import { computeStarTierBenchmarks, formatGbp } from './utils/pricing';
import { UkMap } from './components/UkMap';
import { Leaderboard } from './components/Leaderboard';
import { RestaurantModal } from './components/RestaurantModal';
import { ValuePricingView } from './components/ValuePricingView';

const DATASET = seedDataRaw as DatasetPayload;
const HISTORY = reviewHistoryRaw as unknown as HistoryPayload;

const STORAGE_KEYS = {
  theme: 'uk-michelin-theme',
  favourites: 'uk-michelin-favourites',
};

const DEFAULT_FILTERS: FilterState = {
  search: '',
  stars: 'all',
  greenStarOnly: false,
  region: 'all',
  cuisine: 'all',
  platform: 'all',
  sortBy: 'bayesian_score',
  trendFilter: 'all',
  trendWindow: '90d',
  maxLunchGbp: null,
  maxDinnerGbp: null,
  maxWineGbp: null,
  favouritesOnly: false,
  syncToMapBounds: false,
  bayesianPriorWeight: 250,
};

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage failures
  }
  return 'light';
}

function loadInitialFavourites(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.favourites);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // ignore
  }
  return new Set();
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [favourites, setFavourites] = useState<Set<string>>(loadInitialFavourites);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [bayesianPopoverOpen, setBayesianPopoverOpen] = useState(false);
  const [priceCapPopoverOpen, setPriceCapPopoverOpen] = useState(false);
  const [mapBounds, setMapBounds] = useState<MapBoundsBox | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favourites, JSON.stringify(Array.from(favourites)));
    } catch {
      // ignore
    }
  }, [favourites]);

  const cuisines = useMemo(() => {
    const set = new Set(DATASET.restaurants.map((r) => r.cuisine));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'en-GB'));
  }, []);

  const starBenchmarks = useMemo(
    () => computeStarTierBenchmarks(DATASET.restaurants),
    []
  );

  const { ranked, globalMean, allMatchedBeforeBounds } = useMemo(
    () =>
      buildRankedRestaurants(
        DATASET.restaurants,
        DATASET.review_stats,
        HISTORY,
        filters,
        favourites,
        mapBounds
      ),
    [filters, favourites, mapBounds]
  );

  // Keep map pins showing all filter-matched restaurants even while map-bounds sync filters the leaderboard
  const mapItems = filters.syncToMapBounds ? allMatchedBeforeBounds : ranked;

  const detailItem: RankedRestaurant | null = useMemo(() => {
    if (!detailId) return null;
    return (
      ranked.find((i) => i.restaurant.id === detailId) ??
      allMatchedBeforeBounds.find((i) => i.restaurant.id === detailId) ??
      null
    );
  }, [detailId, ranked, allMatchedBeforeBounds]);

  const handleToggleFavourite = (id: string) => {
    setFavourites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectFromLeaderboard = (id: string) => {
    setSelectedId(id);
    if (viewMode === 'leaderboard') {
      setDetailId(id);
    }
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSelectedId(null);
  };

  const activePriceCapCount =
    (filters.maxLunchGbp !== null ? 1 : 0) +
    (filters.maxDinnerGbp !== null ? 1 : 0) +
    (filters.maxWineGbp !== null ? 1 : 0);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.stars !== 'all' ||
    filters.greenStarOnly ||
    filters.region !== 'all' ||
    filters.cuisine !== 'all' ||
    filters.platform !== 'all' ||
    filters.trendFilter !== 'all' ||
    activePriceCapCount > 0 ||
    filters.favouritesOnly ||
    filters.syncToMapBounds;

  return (
    <div className="app-shell">
      {/* Editorial Masthead */}
      <header className="masthead">
        <div className="masthead-brand">
          <div className="brand-mark" aria-hidden="true">
            <Award size={20} />
          </div>
          <div className="brand-title-group">
            <h1 className="brand-title">
              <span>UK Michelin Stars</span>
              <span className="brand-edition">
                2026 Guide · {DATASET.restaurants.length}/{DATASET.meta.total_uk_guide_count} UK
              </span>
            </h1>
            <p className="brand-subtitle">
              UK 1–5★ review rankings · Synced {formatUkDate(DATASET.meta.last_synced)}
            </p>
          </div>
        </div>

        <div className="masthead-controls">
          <div className="segmented" role="tablist" aria-label="Layout view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'split'}
              className={`segmented-btn ${viewMode === 'split' ? 'active' : ''}`}
              onClick={() => setViewMode('split')}
            >
              <Columns2 size={14} />
              <span>Split</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'map'}
              className={`segmented-btn ${viewMode === 'map' ? 'active' : ''}`}
              onClick={() => setViewMode('map')}
            >
              <MapIcon size={14} />
              <span>Map</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'leaderboard'}
              className={`segmented-btn ${viewMode === 'leaderboard' ? 'active' : ''}`}
              onClick={() => setViewMode('leaderboard')}
            >
              <ListOrdered size={14} />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'pricing'}
              className={`segmented-btn ${viewMode === 'pricing' ? 'active' : ''}`}
              onClick={() => setViewMode('pricing')}
            >
              <PoundSterling size={14} />
              <span>Value &amp; Pricing</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-icon"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </header>

      {/* Synchronised Filter & Ranking Ribbon */}
      <div className="filter-ribbon" role="region" aria-label="Filter and ranking controls">
        <div className="search-box">
          <Search size={14} />
          <input
            type="search"
            className="search-input"
            placeholder="Search name, city, postcode…"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            aria-label="Search Michelin restaurants"
          />
          {filters.search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setFilters((f) => ({ ...f, search: '' }))}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Michelin Star Level Chips */}
        <div className="chip-group" role="group" aria-label="Filter by Michelin star level">
          <button
            type="button"
            className={`chip ${filters.stars === 'all' ? 'active' : ''}`}
            onClick={() => setFilters((f) => ({ ...f, stars: 'all' }))}
          >
            All
          </button>
          {([3, 2, 1] as MichelinStarLevel[]).map((star) => (
            <button
              key={star}
              type="button"
              className={`chip chip-star-${star} ${filters.stars === star ? 'active' : ''}`}
              onClick={() =>
                setFilters((f) => ({ ...f, stars: f.stars === star ? 'all' : star }))
              }
              title={`Filter by ${star} Michelin ${star === 1 ? 'Star' : 'Stars'}`}
            >
              {'★'.repeat(star)}
            </button>
          ))}
          <button
            type="button"
            className={`chip chip-green ${filters.greenStarOnly ? 'active' : ''}`}
            onClick={() => setFilters((f) => ({ ...f, greenStarOnly: !f.greenStarOnly }))}
            title="Show only Michelin Green Star restaurants"
          >
            <Leaf size={12} />
            <span>Green Star</span>
          </button>
        </div>

        {/* Region / Nation Filter */}
        <select
          className="filter-select"
          aria-label="Filter by UK nation or region"
          value={filters.region}
          onChange={(e) =>
            setFilters((f) => ({ ...f, region: e.target.value as FilterState['region'] }))
          }
        >
          <option value="all">All UK Nations &amp; Regions</option>
          <optgroup label="UK Nations">
            <option value="England">England (All Regions)</option>
            <option value="Scotland">Scotland</option>
            <option value="Wales">Wales</option>
            <option value="Northern Ireland">Northern Ireland</option>
          </optgroup>
          <optgroup label="English Regions">
            <option value="London">London</option>
            <option value="South East">South East</option>
            <option value="South West">South West</option>
            <option value="North West">North West</option>
            <option value="Yorkshire & Humber">Yorkshire &amp; Humber</option>
            <option value="North East">North East</option>
            <option value="Midlands">Midlands</option>
            <option value="East of England">East of England</option>
          </optgroup>
        </select>

        {/* Cuisine Filter */}
        <select
          className="filter-select"
          aria-label="Filter by cuisine type"
          value={filters.cuisine}
          onChange={(e) => setFilters((f) => ({ ...f, cuisine: e.target.value }))}
        >
          <option value="all">All Cuisines</option>
          {cuisines.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {/* Platform Filter */}
        <select
          className="filter-select"
          aria-label="Filter by review platform"
          value={filters.platform}
          onChange={(e) =>
            setFilters((f) => ({ ...f, platform: e.target.value as PlatformFilter }))
          }
        >
          <option value="all">Platform: All Combined</option>
          <option value="google">Google Only</option>
          <option value="tripadvisor">TripAdvisor Only</option>
          <option value="opentable">OpenTable Only</option>
          <option value="yelp">Yelp Only</option>
        </select>

        {/* Sort Selector */}
        <select
          className="filter-select"
          aria-label="Sort restaurants"
          value={filters.sortBy}
          onChange={(e) => setFilters((f) => ({ ...f, sortBy: e.target.value as SortOption }))}
        >
          <option value="bayesian_score">Sort: Weighted Score (Bayesian)</option>
          <option value="value_index">Sort: Best Value Index</option>
          <option value="cheapest_lunch">Sort: Cheapest Lunch (£)</option>
          <option value="cheapest_dinner">Sort: Cheapest Dinner (£)</option>
          <option value="cheapest_wine">Sort: Cheapest Bottle of Wine (£)</option>
          <option value="biggest_risers">Sort: Biggest Risers (Improving)</option>
          <option value="biggest_dippers">Sort: Biggest Dippers (Declining)</option>
          <option value="five_star_count">Sort: Most 5-Star Reviews</option>
          <option value="five_star_pct">Sort: Highest % 5-Star</option>
          <option value="lowest_one_star_pct">Sort: Lowest % 1-Star</option>
          <option value="total_reviews">Sort: Total Review Volume</option>
        </select>

        {/* Trend Momentum Filter */}
        <select
          className="filter-select"
          aria-label="Filter by review momentum trend"
          value={filters.trendFilter}
          onChange={(e) =>
            setFilters((f) => ({ ...f, trendFilter: e.target.value as TrendFilter }))
          }
        >
          <option value="all">Trend: All</option>
          <option value="improving">Trend: Improving ▲</option>
          <option value="dipping">Trend: Dipping ▼</option>
          <option value="steady">Trend: Steady •</option>
        </select>

        {/* Trend Window Selector */}
        <select
          className="filter-select"
          aria-label="Historical trend window"
          value={filters.trendWindow}
          onChange={(e) =>
            setFilters((f) => ({ ...f, trendWindow: e.target.value as TrendWindow }))
          }
        >
          <option value="30d">Window: 30d</option>
          <option value="90d">Window: 90d</option>
          <option value="180d">Window: 6m</option>
        </select>

        {/* Favourites Chip */}
        <button
          type="button"
          className={`chip chip-fav ${filters.favouritesOnly ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, favouritesOnly: !f.favouritesOnly }))}
          title="Filter to your saved favourites"
        >
          <Heart size={12} fill={filters.favouritesOnly ? 'currentColor' : 'none'} />
          <span>Favourites{favourites.size > 0 ? ` (${favourites.size})` : ''}</span>
        </button>

        {/* Optional Max-Price Cap Sliders Popover */}
        <div className="popover-anchor">
          <button
            type="button"
            className={`btn btn-sm ${activePriceCapCount > 0 ? 'btn-primary' : ''}`}
            onClick={() => {
              setPriceCapPopoverOpen((o) => !o);
              setBayesianPopoverOpen(false);
            }}
            aria-expanded={priceCapPopoverOpen}
            title="Filter by maximum lunch, dinner, or wine cost"
          >
            <PoundSterling size={13} />
            <span>Price Cap{activePriceCapCount > 0 ? ` (${activePriceCapCount})` : ''}</span>
          </button>

          {priceCapPopoverOpen && (
            <div className="bayesian-popover" role="dialog" aria-label="Maximum price filters">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <h4 style={{ margin: 0 }}>Maximum Price Filters (GBP)</h4>
                <button
                  type="button"
                  className="search-clear"
                  style={{ position: 'static' }}
                  onClick={() => setPriceCapPopoverOpen(false)}
                  aria-label="Close price cap filters"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="price-slider-group">
                <label htmlFor="max-lunch-slider" className="price-slider-label">
                  <span>Max Lunch</span>
                  <strong>{filters.maxLunchGbp !== null ? formatGbp(filters.maxLunchGbp) : 'Any'}</strong>
                </label>
                <input
                  id="max-lunch-slider"
                  type="range"
                  min={35}
                  max={350}
                  step={5}
                  value={filters.maxLunchGbp ?? 350}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setFilters((f) => ({ ...f, maxLunchGbp: v >= 350 ? null : v }));
                  }}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="price-slider-group">
                <label htmlFor="max-dinner-slider" className="price-slider-label">
                  <span>Max Dinner</span>
                  <strong>
                    {filters.maxDinnerGbp !== null ? formatGbp(filters.maxDinnerGbp) : 'Any'}
                  </strong>
                </label>
                <input
                  id="max-dinner-slider"
                  type="range"
                  min={60}
                  max={425}
                  step={5}
                  value={filters.maxDinnerGbp ?? 425}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setFilters((f) => ({ ...f, maxDinnerGbp: v >= 425 ? null : v }));
                  }}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="price-slider-group">
                <label htmlFor="max-wine-slider" className="price-slider-label">
                  <span>Max Cheapest 750ml Wine</span>
                  <strong>{filters.maxWineGbp !== null ? formatGbp(filters.maxWineGbp) : 'Any'}</strong>
                </label>
                <input
                  id="max-wine-slider"
                  type="range"
                  min={30}
                  max={150}
                  step={2}
                  value={filters.maxWineGbp ?? 150}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setFilters((f) => ({ ...f, maxWineGbp: v >= 150 ? null : v }));
                  }}
                  style={{ width: '100%' }}
                />
              </div>

              {activePriceCapCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: '100%', marginTop: 6 }}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      maxLunchGbp: null,
                      maxDinnerGbp: null,
                      maxWineGbp: null,
                    }))
                  }
                >
                  Reset Price Caps
                </button>
              )}
            </div>
          )}
        </div>

        {/* Configurable Bayesian Weight Popover */}
        <div className="popover-anchor">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setBayesianPopoverOpen((o) => !o);
              setPriceCapPopoverOpen(false);
            }}
            aria-expanded={bayesianPopoverOpen}
            title="Configure Bayesian prior weighting"
          >
            <SlidersHorizontal size={13} />
            <span>m = {formatNumber(filters.bayesianPriorWeight)}</span>
          </button>

          {bayesianPopoverOpen && (
            <div className="bayesian-popover" role="dialog" aria-label="Bayesian ranking settings">
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <h4>Bayesian Weighting Formula</h4>
                <button
                  type="button"
                  className="search-clear"
                  style={{ position: 'static' }}
                  onClick={() => setBayesianPopoverOpen(false)}
                  aria-label="Close formula settings"
                >
                  <X size={14} />
                </button>
              </div>
              <p style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', margin: '2px 0 0' }}>
                Balances high-volume dining rooms against smaller venues by pulling low-volume
                averages towards the UK guide mean <strong>C = {globalMean.toFixed(2)}</strong>.
              </p>
              <div className="bayesian-formula">
                Score = (v / (v + m)) × R + (m / (v + m)) × C
              </div>
              <label
                htmlFor="bayesian-m-slider"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                <span>Minimum Review Weight (m)</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>
                  {formatNumber(filters.bayesianPriorWeight)}
                </span>
              </label>
              <input
                id="bayesian-m-slider"
                type="range"
                min={0}
                max={1000}
                step={25}
                value={filters.bayesianPriorWeight}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, bayesianPriorWeight: Number(e.target.value) }))
                }
                style={{ width: '100%' }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.68rem',
                  color: 'var(--ink-muted)',
                  marginTop: 2,
                }}
              >
                <span>0 (Raw Avg)</span>
                <span>250 (Default)</span>
                <span>1,000 (Strict)</span>
              </div>
            </div>
          )}
        </div>

        {hasActiveFilters && (
          <button type="button" className="btn btn-sm" onClick={handleResetFilters}>
            <X size={13} />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Synchronised Map, Leaderboard & Value/Pricing Workspace */}
      <main className={`workspace mode-${viewMode}`}>
        {viewMode === 'pricing' ? (
          <ValuePricingView
            items={ranked}
            benchmarks={starBenchmarks}
            platform={filters.platform}
            onOpenDetail={(item) => setDetailId(item.restaurant.id)}
          />
        ) : (
          <>
            {viewMode !== 'leaderboard' && (
              <UkMap
                items={mapItems}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onOpenDetail={(item) => setDetailId(item.restaurant.id)}
                favourites={favourites}
                onToggleFavourite={handleToggleFavourite}
                theme={theme}
                platform={filters.platform}
                syncToMapBounds={filters.syncToMapBounds}
                onToggleSyncToMapBounds={() =>
                  setFilters((f) => ({ ...f, syncToMapBounds: !f.syncToMapBounds }))
                }
                onBoundsChange={setMapBounds}
                layoutKey={viewMode}
              />
            )}

            {viewMode !== 'map' && (
              <Leaderboard
                items={ranked}
                totalDatasetCount={DATASET.restaurants.length}
                selectedId={selectedId}
                sortBy={filters.sortBy}
                platform={filters.platform}
                globalMean={globalMean}
                bayesianPriorWeight={filters.bayesianPriorWeight}
                favourites={favourites}
                onSelect={handleSelectFromLeaderboard}
                onOpenDetail={(item) => setDetailId(item.restaurant.id)}
                onToggleFavourite={handleToggleFavourite}
                onResetFilters={handleResetFilters}
              />
            )}
          </>
        )}
      </main>

      {/* Full Restaurant Detail Modal */}
      <RestaurantModal
        item={detailItem}
        history={HISTORY}
        benchmarks={starBenchmarks}
        activePlatform={filters.platform}
        activeWindow={filters.trendWindow}
        isFavourite={detailItem ? favourites.has(detailItem.restaurant.id) : false}
        onToggleFavourite={handleToggleFavourite}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
};

export default App;
