import React, { useEffect } from 'react';
import {
  Award,
  Calendar,
  ExternalLink,
  Globe,
  Heart,
  MapPin,
  X,
} from 'lucide-react';
import type {
  HistoryPayload,
  PlatformFilter,
  RankedRestaurant,
  ReviewStat,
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
import { MichelinBadge, PlatformStackedChart, StarHistogramChart } from './StarVisuals';
import { HistoricalTrendPanel } from './TrendChart';

interface RestaurantModalProps {
  item: RankedRestaurant | null;
  history: HistoryPayload;
  activePlatform: PlatformFilter;
  activeWindow: TrendWindow;
  isFavourite: boolean;
  onToggleFavourite: (id: string) => void;
  onClose: () => void;
}

export const RestaurantModal: React.FC<RestaurantModalProps> = ({
  item,
  history,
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
  const allStats = Object.values(platformBreakdown).filter(Boolean) as ReviewStat[];
  const combinedHistogram = computeHistogram(allStats);
  const combinedAvg = computeAverageFromHistogram(combinedHistogram);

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
