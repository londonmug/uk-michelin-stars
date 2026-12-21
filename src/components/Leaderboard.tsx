import React from 'react';
import { BarChart3, Heart, MapPin, RotateCcw } from 'lucide-react';
import type { PlatformFilter, RankedRestaurant, SortOption } from '../types/michelin';
import { formatNumber, PLATFORM_LABELS } from '../utils/ranking';
import { formatGbp } from '../utils/pricing';
import { MichelinBadge, MiniStackedBar } from './StarVisuals';
import { TrendBadge } from './TrendChart';

interface LeaderboardProps {
  items: RankedRestaurant[];
  totalDatasetCount: number;
  selectedId: string | null;
  sortBy: SortOption;
  platform: PlatformFilter;
  globalMean: number;
  bayesianPriorWeight: number;
  favourites: Set<string>;
  onSelect: (id: string) => void;
  onOpenDetail: (item: RankedRestaurant) => void;
  onToggleFavourite: (id: string) => void;
  onResetFilters: () => void;
}

function getHeadlineMetric(
  item: RankedRestaurant,
  sortBy: SortOption
): { value: string; caption: string } {
  switch (sortBy) {
    case 'bayesian_score':
      return { value: item.bayesianScore.toFixed(2), caption: 'Weighted Score' };
    case 'five_star_count':
      return { value: formatNumber(item.histogram.five), caption: '5★ Reviews' };
    case 'five_star_pct':
      return { value: `${item.histogram.fivePct.toFixed(1)}%`, caption: '5★ Share' };
    case 'lowest_one_star_pct':
      return { value: `${item.histogram.onePct.toFixed(2)}%`, caption: '1★ Share' };
    case 'total_reviews':
      return { value: formatNumber(item.histogram.total), caption: 'Total Reviews' };
    case 'biggest_risers':
    case 'biggest_dippers': {
      const sign = item.trend.momentumDelta >= 0 ? '+' : '';
      return {
        value: `${sign}${item.trend.momentumDelta.toFixed(2)}`,
        caption: `${item.trend.window === '180d' ? '6m' : item.trend.window} Momentum`,
      };
    }
    case 'value_index':
      return {
        value: item.valueIndex !== null ? item.valueIndex.toFixed(1) : '—',
        caption: 'Value Index',
      };
    case 'cheapest_lunch':
      return { value: formatGbp(item.restaurant.avg_lunch_gbp), caption: 'Avg Lunch' };
    case 'cheapest_dinner':
      return { value: formatGbp(item.restaurant.avg_dinner_gbp), caption: 'Avg Dinner' };
    case 'cheapest_wine':
      return {
        value: formatGbp(item.restaurant.cheapest_wine_750ml_gbp),
        caption: 'Cheapest Wine',
      };
  }
}

export const Leaderboard: React.FC<LeaderboardProps> = ({
  items,
  totalDatasetCount,
  selectedId,
  sortBy,
  platform,
  globalMean,
  bayesianPriorWeight,
  favourites,
  onSelect,
  onOpenDetail,
  onToggleFavourite,
  onResetFilters,
}) => {
  return (
    <section className="leaderboard-pane" aria-label="UK Michelin Leaderboard">
      <div className="leaderboard-header">
        <div className="leaderboard-stats">
          <span className="leaderboard-count">
            {items.length} {items.length === 1 ? 'Restaurant' : 'Restaurants'}
          </span>
          <span className="leaderboard-sub">
            {items.length < totalDatasetCount ? `filtered from ${totalDatasetCount} · ` : ''}
            {PLATFORM_LABELS[platform]} · Prior C = {globalMean.toFixed(2)}, m ={' '}
            {formatNumber(bayesianPriorWeight)}
          </span>
        </div>
      </div>

      <div className="leaderboard-list">
        {items.length === 0 ? (
          <div className="empty-state">
            <MapPin size={30} style={{ opacity: 0.4 }} />
            <h3>No matching restaurants</h3>
            <p style={{ fontSize: '0.84rem', margin: '0 0 16px' }}>
              Try broadening your search, changing the region or Michelin star filter, or turning
              off “Filter to Map Area”.
            </p>
            <button type="button" className="btn btn-primary" onClick={onResetFilters}>
              <RotateCcw size={14} />
              <span>Reset All Filters</span>
            </button>
          </div>
        ) : (
          items.map((item) => {
            const { restaurant, histogram } = item;
            const isSelected = selectedId === restaurant.id;
            const isFav = favourites.has(restaurant.id);
            const headline = getHeadlineMetric(item, sortBy);

            return (
              <article
                key={restaurant.id}
                className={`venue-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelect(restaurant.id)}
                onDoubleClick={() => onOpenDetail(item)}
              >
                <div className={`rank-badge ${item.rank <= 3 ? 'top-3' : ''}`}>#{item.rank}</div>

                <div className="venue-main">
                  <div className="venue-top-row">
                    <h3 className="venue-name">{restaurant.name}</h3>
                    <MichelinBadge
                      stars={restaurant.michelin_stars}
                      greenStar={restaurant.green_star}
                    />
                  </div>

                  <div className="venue-sub-row">
                    <span>
                      {restaurant.city === restaurant.region
                        ? restaurant.city
                        : `${restaurant.city}, ${restaurant.region}`}
                    </span>
                    <span className="venue-meta-pill">{restaurant.cuisine}</span>
                    <strong style={{ color: 'var(--ink-primary)' }}>{restaurant.price_tier}</strong>
                    <TrendBadge trend={item.trend} />
                  </div>

                  <div className="pricing-strip" aria-label="Indicative pricing">
                    <span
                      title={
                        restaurant.avg_lunch_gbp === null
                          ? 'No lunch service (dinner only)'
                          : `Average lunch per person: ${formatGbp(restaurant.avg_lunch_gbp)}`
                      }
                    >
                      Lunch: <strong>{formatGbp(restaurant.avg_lunch_gbp)}</strong>
                    </span>
                    <span className="pricing-sep">|</span>
                    <span
                      title={
                        restaurant.avg_dinner_gbp === null
                          ? 'Dinner pricing unavailable'
                          : `Average dinner per person: ${formatGbp(restaurant.avg_dinner_gbp)}`
                      }
                    >
                      Dinner: <strong>{formatGbp(restaurant.avg_dinner_gbp)}</strong>
                    </span>
                    <span className="pricing-sep">|</span>
                    <span
                      title={
                        restaurant.cheapest_wine_750ml_gbp === null
                          ? 'Wine list price not published online'
                          : `Cheapest 750ml bottle: ${formatGbp(restaurant.cheapest_wine_750ml_gbp)}`
                      }
                    >
                      Wine: <strong>{formatGbp(restaurant.cheapest_wine_750ml_gbp)}</strong>
                    </span>
                  </div>

                  <div className="venue-bar-row">
                    <MiniStackedBar histogram={histogram} />
                    <span className="mini-bar-meta">
                      {histogram.fivePct.toFixed(1)}% 5★ · {histogram.onePct.toFixed(1)}% 1★ ·{' '}
                      {formatNumber(histogram.total)} rev
                    </span>
                  </div>
                </div>

                <div className="venue-right">
                  <div style={{ textAlign: 'right' }}>
                    <div className="score-primary">{headline.value}</div>
                    <div className="score-caption">{headline.caption}</div>
                  </div>

                  <div className="venue-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenDetail(item)}
                      title="View full platform breakdown and links"
                    >
                      <BarChart3 size={13} />
                      <span>Breakdown</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      style={{ width: 28, height: 28 }}
                      onClick={() => onToggleFavourite(restaurant.id)}
                      aria-label={
                        isFav
                          ? `Remove ${restaurant.name} from favourites`
                          : `Add ${restaurant.name} to favourites`
                      }
                      title={isFav ? 'Remove from favourites' : 'Save to favourites'}
                    >
                      <Heart
                        size={13}
                        fill={isFav ? 'var(--michelin-3)' : 'none'}
                        color={isFav ? 'var(--michelin-3)' : 'currentColor'}
                      />
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
