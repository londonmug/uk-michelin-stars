import React, { useEffect } from 'react';
import {
  Award,
  Calendar,
  ExternalLink,
  Globe,
  Heart,
  MapPin,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import type {
  HistoryPayload,
  MichelinStarLevel,
  PlatformFilter,
  RankedRestaurant,
  ReviewStat,
  StarTierBenchmarks,
  TrendWindow,
} from '../types/michelin';
import {
  computeAverageFromHistogram,
  computeHistogram,
  formatNumber,
  formatUkDate,
  PLATFORM_COLOURS,
  PLATFORM_LABELS,
  PLATFORMS,
} from '../utils/ranking';
import { formatGbp, getDinnerForTwoWithWine } from '../utils/pricing';
import { MichelinBadge, PlatformStackedChart, StarHistogramChart } from './StarVisuals';
import { HistoricalTrendPanel } from './TrendChart';

interface RestaurantModalProps {
  item: RankedRestaurant | null;
  history: HistoryPayload;
  benchmarks: Record<MichelinStarLevel, StarTierBenchmarks>;
  activePlatform: PlatformFilter;
  activeWindow: TrendWindow;
  isFavourite: boolean;
  onToggleFavourite: (id: string) => void;
  onClose: () => void;
}

function isValidHttpUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

export const RestaurantModal: React.FC<RestaurantModalProps> = ({
  item,
  history,
  benchmarks,
  activePlatform,
  activeWindow,
  isFavourite,
  onToggleFavourite,
  onClose,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const { restaurant, platformBreakdown } = item;
  const validSampleMenuUrl = isValidHttpUrl(restaurant.sample_menu_url)
    ? restaurant.sample_menu_url.trim()
    : null;
  const validWineListUrl = isValidHttpUrl(restaurant.wine_list_url)
    ? restaurant.wine_list_url.trim()
    : null;
  const allStats = Object.values(platformBreakdown).filter(Boolean) as ReviewStat[];
  const combinedHistogram = computeHistogram(allStats);
  const combinedAvg = computeAverageFromHistogram(combinedHistogram);
  const dinnerForTwo = getDinnerForTwoWithWine(restaurant);
  const tierBench = benchmarks[restaurant.michelin_stars];
  const tierLabel = `${restaurant.michelin_stars}-Star`;

  const dinnerDiffPct =
    restaurant.avg_dinner_gbp !== null && tierBench.avgDinner > 0
      ? Math.round(((restaurant.avg_dinner_gbp - tierBench.avgDinner) / tierBench.avgDinner) * 100)
      : null;
  const lunchDiffPct =
    restaurant.avg_lunch_gbp !== null && tierBench.avgLunch > 0
      ? Math.round(((restaurant.avg_lunch_gbp - tierBench.avgLunch) / tierBench.avgLunch) * 100)
      : null;
  const wineDiffPct =
    restaurant.cheapest_wine_750ml_gbp !== null && tierBench.avgWine > 0
      ? Math.round(
          ((restaurant.cheapest_wine_750ml_gbp - tierBench.avgWine) / tierBench.avgWine) * 100
        )
      : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restaurant-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span className="badge badge-neutral">Current Rank #{item.rank}</span>
              <MichelinBadge
                stars={restaurant.michelin_stars}
                greenStar={restaurant.green_star}
              />
              <span className="badge badge-neutral">{restaurant.price_tier}</span>
            </div>

            <h2 id="restaurant-modal-title" className="modal-title">
              {restaurant.name}
            </h2>

            <div className="drawer-meta" style={{ marginTop: 4 }}>
              <MapPin size={14} />
              <span>
                {restaurant.address.toLowerCase().includes(restaurant.city.toLowerCase())
                  ? `${restaurant.address}, ${restaurant.postcode}`
                  : `${restaurant.address}, ${restaurant.city}, ${restaurant.postcode}`}{' '}
                · {restaurant.region} ({restaurant.nation})
              </span>
            </div>

            <div className="drawer-meta" style={{ marginTop: 6 }}>
              <span>Cuisine: {restaurant.cuisine}</span>
              <span>·</span>
              <Calendar size={13} />
              <span>Last synced: {formatUkDate(item.lastUpdated)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn"
              onClick={() => onToggleFavourite(restaurant.id)}
            >
              <Heart
                size={14}
                fill={isFavourite ? 'var(--michelin-3)' : 'none'}
                color={isFavourite ? 'var(--michelin-3)' : 'currentColor'}
              />
              <span>{isFavourite ? 'Saved' : 'Favourite'}</span>
            </button>
            <button
              type="button"
              className="btn btn-icon"
              onClick={onClose}
              aria-label="Close restaurant details"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {restaurant.summary && (
          <p style={{ margin: '14px 0 0', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            {restaurant.summary}
          </p>
        )}

        {/* Direct Links */}
        <div className="external-links">
          <a
            href={restaurant.website_url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-pill"
          >
            <Globe size={14} />
            <span>Official Website</span>
            <ExternalLink size={12} />
          </a>
          <a
            href={restaurant.michelin_url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-pill"
          >
            <Award size={14} />
            <span>Michelin Guide</span>
            <ExternalLink size={12} />
          </a>
          <a
            href={restaurant.google_maps_url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-pill"
          >
            <MapPin size={14} />
            <span>Google Maps</span>
            <ExternalLink size={12} />
          </a>
          <a
            href={restaurant.tripadvisor_url}
            target="_blank"
            rel="noopener noreferrer"
            className="link-pill"
          >
            <ExternalLink size={14} />
            <span>TripAdvisor</span>
          </a>
        </div>

        {/* Summary KPI Strip */}
        <div
          className="drawer-kpis"
          style={{ marginTop: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
        >
          <div className="kpi-box">
            <span className="kpi-label">Bayesian Weighted</span>
            <span className="kpi-value">{item.bayesianScore.toFixed(2)} / 5.00</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">Combined Mean</span>
            <span className="kpi-value">{combinedAvg.toFixed(2)} / 5.00</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">Combined Reviews</span>
            <span className="kpi-value">{formatNumber(combinedHistogram.total)}</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">5-Star / 1-Star Share</span>
            <span className="kpi-value">
              {combinedHistogram.fivePct.toFixed(1)}% / {combinedHistogram.onePct.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Pricing & Value Section */}
        <div className="modal-section">
          <div className="trend-panel">
            <div className="trend-panel-header" style={{ marginBottom: 10 }}>
              <h3 className="modal-section-title" style={{ margin: 0 }}>
                Pricing &amp; Value (GBP)
              </h3>
              {restaurant.pricing_last_updated && (
                <span className="badge badge-neutral">
                  Pricing updated: {formatUkDate(restaurant.pricing_last_updated)}
                </span>
              )}
            </div>

            <div
              className="drawer-kpis"
              style={{
                marginBottom: 10,
                gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              }}
            >
              <div
                className="kpi-box"
                title={
                  restaurant.avg_lunch_gbp === null
                    ? 'No lunch service (dinner only)'
                    : undefined
                }
              >
                <span className="kpi-label">Average Lunch</span>
                <span className="kpi-value">{formatGbp(restaurant.avg_lunch_gbp)}</span>
                {restaurant.avg_lunch_gbp === null && (
                  <span style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', display: 'block' }}>
                    No lunch service
                  </span>
                )}
              </div>
              <div className="kpi-box">
                <span className="kpi-label">Average Dinner</span>
                <span className="kpi-value">{formatGbp(restaurant.avg_dinner_gbp)}</span>
              </div>
              <div
                className="kpi-box"
                title={
                  restaurant.cheapest_wine_750ml_gbp === null
                    ? 'Wine list price not published online'
                    : undefined
                }
              >
                <span className="kpi-label">Cheapest 750ml Wine</span>
                <span className="kpi-value">
                  {formatGbp(restaurant.cheapest_wine_750ml_gbp)}
                </span>
                {restaurant.cheapest_wine_750ml_gbp === null && (
                  <span style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', display: 'block' }}>
                    Not published
                  </span>
                )}
              </div>
              <div className="kpi-box">
                <span className="kpi-label">Dinner for 2 + Wine</span>
                <span className="kpi-value">{formatGbp(dinnerForTwo)}</span>
              </div>
            </div>

            {dinnerDiffPct !== null && (
              <div
                className={`benchmark-callout ${
                  dinnerDiffPct <= -5 ? 'below' : dinnerDiffPct >= 10 ? 'above' : 'neutral'
                }`}
              >
                <strong>UK {tierLabel} Benchmark:</strong>{' '}
                {dinnerDiffPct === 0
                  ? `Dinner matches the UK ${tierLabel} average of ${formatGbp(tierBench.avgDinner)}`
                  : dinnerDiffPct < 0
                  ? `Dinner is ${Math.abs(dinnerDiffPct)}% below the UK ${tierLabel} average of ${formatGbp(
                      tierBench.avgDinner
                    )}`
                  : `Dinner is ${dinnerDiffPct}% above the UK ${tierLabel} average of ${formatGbp(
                      tierBench.avgDinner
                    )}`}
                {lunchDiffPct !== null && (
                  <>
                    {' '}
                    · Lunch is{' '}
                    {lunchDiffPct === 0
                      ? `in line with`
                      : lunchDiffPct < 0
                      ? `${Math.abs(lunchDiffPct)}% below`
                      : `${lunchDiffPct}% above`}{' '}
                    the {tierLabel} average ({formatGbp(tierBench.avgLunch)})
                  </>
                )}
                {wineDiffPct !== null && (
                  <>
                    {' '}
                    · Entry bottle is{' '}
                    {wineDiffPct === 0
                      ? `at`
                      : wineDiffPct < 0
                      ? `${Math.abs(wineDiffPct)}% below`
                      : `${wineDiffPct}% above`}{' '}
                    the {tierLabel} average ({formatGbp(tierBench.avgWine)})
                  </>
                )}
                .
              </div>
            )}

            {restaurant.pricing_notes && (
              <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: 'var(--ink-primary)' }}>
                <strong>Menu notes:</strong> {restaurant.pricing_notes}
              </p>
            )}

            {/* Sample Menu & Wine List Action Row */}
            <div className="menu-actions-row">
              {validSampleMenuUrl ? (
                <a
                  href={validSampleMenuUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-menu-secondary"
                >
                  <UtensilsCrossed size={14} />
                  <span>View Sample Menu</span>
                  <ExternalLink size={12} />
                </a>
              ) : (
                <span className="menu-unavailable-note">Menu not published online</span>
              )}

              {validWineListUrl && (
                <a
                  href={validWineListUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-menu-secondary"
                >
                  <Wine size={14} />
                  <span>View Wine List</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>

            <p style={{ margin: '8px 0 0', fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
              Indicative per-person menu prices excluding discretionary service charge unless
              stated. Wine reflects the cheapest full 750ml bottle (excluding half-bottles and
              carafes).
            </p>
          </div>
        </div>

        {/* Historical Review Trend & Momentum Chart */}
        <div className="modal-section">
          <HistoricalTrendPanel
            history={history}
            restaurantId={restaurant.id}
            initialPlatform={activePlatform}
            initialWindow={activeWindow}
          />
        </div>

        {/* Stacked Bar Chart per Platform */}
        <div className="modal-section">
          <h3 className="modal-section-title">Star Distribution by Review Platform (Stacked)</h3>
          <PlatformStackedChart breakdown={platformBreakdown} />
        </div>

        {/* Overall Histogram */}
        <div className="modal-section">
          <h3 className="modal-section-title">Combined All-Platform Star Histogram</h3>
          <StarHistogramChart histogram={combinedHistogram} />
        </div>

        {/* Platform Comparison Table */}
        <div className="modal-section">
          <h3 className="modal-section-title">Platform-by-Platform Comparison Table</h3>
          <div className="table-wrap">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>5★</th>
                  <th>4★</th>
                  <th>3★</th>
                  <th>2★</th>
                  <th>1★</th>
                  <th>% 5★</th>
                  <th>% 1★</th>
                  <th>Total</th>
                  <th>Avg</th>
                </tr>
              </thead>
              <tbody>
                {PLATFORMS.map((platform) => {
                  const s = platformBreakdown[platform];
                  const t = s?.total_reviews ?? 0;
                  const p5 = t > 0 ? ((s!.five_star_count / t) * 100).toFixed(1) : '—';
                  const p1 = t > 0 ? ((s!.one_star_count / t) * 100).toFixed(1) : '—';
                  return (
                    <tr key={platform}>
                      <td>
                        <span
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                        >
                          <span
                            className="platform-dot"
                            style={{ background: PLATFORM_COLOURS[platform] }}
                          />
                          {PLATFORM_LABELS[platform]}
                        </span>
                      </td>
                      <td>{s ? formatNumber(s.five_star_count) : '—'}</td>
                      <td>{s ? formatNumber(s.four_star_count) : '—'}</td>
                      <td>{s ? formatNumber(s.three_star_count) : '—'}</td>
                      <td>{s ? formatNumber(s.two_star_count) : '—'}</td>
                      <td>{s ? formatNumber(s.one_star_count) : '—'}</td>
                      <td>{t > 0 ? `${p5}%` : '—'}</td>
                      <td>{t > 0 ? `${p1}%` : '—'}</td>
                      <td>{s ? formatNumber(t) : '—'}</td>
                      <td>{s && t > 0 ? s.average_rating.toFixed(2) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>All Combined</td>
                  <td>{formatNumber(combinedHistogram.five)}</td>
                  <td>{formatNumber(combinedHistogram.four)}</td>
                  <td>{formatNumber(combinedHistogram.three)}</td>
                  <td>{formatNumber(combinedHistogram.two)}</td>
                  <td>{formatNumber(combinedHistogram.one)}</td>
                  <td>{combinedHistogram.fivePct.toFixed(1)}%</td>
                  <td>{combinedHistogram.onePct.toFixed(1)}%</td>
                  <td>{formatNumber(combinedHistogram.total)}</td>
                  <td>{combinedAvg.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
