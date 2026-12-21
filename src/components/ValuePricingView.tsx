import React, { useMemo, useState } from 'react';
import { Award, ExternalLink, PoundSterling, Sparkles } from 'lucide-react';
import type {
  MichelinStarLevel,
  PlatformFilter,
  PricingAxisMetric,
  RankedRestaurant,
  StarTierBenchmarks,
} from '../types/michelin';
import {
  computeMedian,
  formatGbp,
  getPriceMetricValue,
  PRICING_AXIS_LABELS,
} from '../utils/pricing';
import { formatNumber, PLATFORM_LABELS } from '../utils/ranking';
import { MichelinBadge } from './StarVisuals';

interface ValuePricingViewProps {
  items: RankedRestaurant[];
  benchmarks: Record<MichelinStarLevel, StarTierBenchmarks>;
  platform: PlatformFilter;
  onOpenDetail: (item: RankedRestaurant) => void;
}

type RatingAxis = 'bayesian' | 'raw';

interface PlottedPoint {
  item: RankedRestaurant;
  price: number;
  rating: number;
}

const STAR_FILL: Record<MichelinStarLevel, string> = {
  3: 'var(--michelin-3)',
  2: 'var(--michelin-2)',
  1: 'var(--michelin-1)',
};

export const ValuePricingView: React.FC<ValuePricingViewProps> = ({
  items,
  benchmarks,
  platform,
  onOpenDetail,
}) => {
  const [xMetric, setXMetric] = useState<PricingAxisMetric>('avg_dinner_gbp');
  const [yMetric, setYMetric] = useState<RatingAxis>('bayesian');
  const [activeId, setActiveId] = useState<string | null>(null);

  const { points, omittedCount, medianPrice, medianRating } = useMemo(() => {
    const plotted: PlottedPoint[] = [];
    for (const item of items) {
      const price = getPriceMetricValue(item.restaurant, xMetric);
      const rating = yMetric === 'bayesian' ? item.bayesianScore : item.averageRating;
      if (price !== null && rating > 0) {
        plotted.push({ item, price, rating });
      }
    }
    const medP = computeMedian(plotted.map((p) => p.price));
    const medR = computeMedian(plotted.map((p) => p.rating));
    return {
      points: plotted,
      omittedCount: items.length - plotted.length,
      medianPrice: medP,
      medianRating: medR,
    };
  }, [items, xMetric, yMetric]);

  const topValueItems = useMemo(() => {
    return [...items]
      .filter((i) => i.valueIndex !== null)
      .sort((a, b) => (b.valueIndex ?? 0) - (a.valueIndex ?? 0))
      .slice(0, 5);
  }, [items]);

  // SVG coordinate geometry
  const W = 880;
  const H = 430;
  const padL = 58;
  const padR = 28;
  const padT = 26;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    if (points.length === 0) {
      return { xMin: 0, xMax: 300, yMin: 4.3, yMax: 5.0 };
    }
    const prices = points.map((p) => p.price);
    const ratings = points.map((p) => p.rating);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const pPad = Math.max(10, (maxP - minP) * 0.08);
    const niceXMin = Math.max(0, Math.floor((minP - pPad) / 10) * 10);
    const niceXMax = Math.ceil((maxP + pPad) / 10) * 10;

    const minR = Math.min(...ratings);
    const maxR = Math.max(...ratings);
    const niceYMin = Math.max(1, Math.floor((minR - 0.04) * 20) / 20);
    const niceYMax = Math.min(5.0, Math.ceil((maxR + 0.03) * 20) / 20);

    return {
      xMin: niceXMin,
      xMax: Math.max(niceXMin + 20, niceXMax),
      yMin: niceYMin,
      yMax: Math.max(niceYMin + 0.15, niceYMax),
    };
  }, [points]);

  const xOf = (price: number) => padL + ((price - xMin) / (xMax - xMin)) * plotW;
  const yOf = (rating: number) => padT + ((yMax - rating) / (yMax - yMin)) * plotH;

  const xTicks = useMemo(() => {
    const count = 5;
    const step = (xMax - xMin) / count;
    return Array.from({ length: count + 1 }, (_, i) => Math.round(xMin + i * step));
  }, [xMin, xMax]);

  const yTicks = useMemo(() => {
    const count = 4;
    const step = (yMax - yMin) / count;
    return Array.from({ length: count + 1 }, (_, i) => yMin + i * step);
  }, [yMin, yMax]);

  const medX = points.length > 0 ? xOf(medianPrice) : padL + plotW / 2;
  const medY = points.length > 0 ? yOf(medianRating) : padT + plotH / 2;

  const activePoint = activeId ? points.find((p) => p.item.restaurant.id === activeId) ?? null : null;

  // Draw 1-star points first, then 2-star, then 3-star on top so rare 3-star gems stay easy to hover
  const orderedPoints = useMemo(() => {
    return [...points].sort(
      (a, b) => a.item.restaurant.michelin_stars - b.item.restaurant.michelin_stars
    );
  }, [points]);

  const omittedNote =
    omittedCount > 0
      ? xMetric === 'avg_lunch_gbp'
        ? `${omittedCount} dinner-only venue${omittedCount === 1 ? '' : 's'} omitted`
        : `${omittedCount} venue${omittedCount === 1 ? '' : 's'} without published pricing omitted`
      : null;

  return (
    <section className="pricing-view" aria-label="Value and Pricing Comparison">
      <div className="pricing-view-inner">
        {/* Scatter Plot Card */}
        <div className="scatter-card">
          <div className="scatter-header">
            <div>
              <h2 className="scatter-title">Price vs. Rating — Value Explorer</h2>
              <p className="scatter-sub">
                Plotting <strong>{points.length}</strong> UK Michelin restaurants (
                {PLATFORM_LABELS[platform]}){omittedNote ? ` · ${omittedNote}` : ''}
              </p>
            </div>

            <div className="scatter-controls">
              <div className="segmented" role="group" aria-label="Select Y-axis rating metric">
                <button
                  type="button"
                  className={`segmented-btn ${yMetric === 'bayesian' ? 'active' : ''}`}
                  onClick={() => setYMetric('bayesian')}
                >
                  Weighted Score
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${yMetric === 'raw' ? 'active' : ''}`}
                  onClick={() => setYMetric('raw')}
                >
                  Raw Average
                </button>
              </div>
            </div>
          </div>

          {/* X-Axis Metric Selector */}
          <div className="axis-pills" role="group" aria-label="Select X-axis price metric">
            {(Object.keys(PRICING_AXIS_LABELS) as PricingAxisMetric[]).map((metric) => (
              <button
                key={metric}
                type="button"
                className={`chip ${xMetric === metric ? 'active' : ''}`}
                onClick={() => {
                  setXMetric(metric);
                  setActiveId(null);
                }}
              >
                <PoundSterling size={12} />
                <span>{PRICING_AXIS_LABELS[metric].replace(' (£)', '')}</span>
              </button>
            ))}
          </div>

          {/* Legend */}
          <div className="scatter-legend">
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{ background: 'var(--michelin-3)', border: '1.5px solid #f6d58b' }}
              />
              3 Stars
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--michelin-2)' }} />2 Stars
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--michelin-1)' }} />1 Star
            </span>
            <span className="legend-item" style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
              Median: {formatGbp(medianPrice)} · {medianRating.toFixed(2)}★
            </span>
          </div>

          {points.length === 0 ? (
            <div className="empty-state">
              <h3>No restaurants with pricing data match your current filters</h3>
              <p style={{ fontSize: '0.84rem' }}>
                Try relaxing a max-price cap or switching the X-axis metric above.
              </p>
            </div>
          ) : (
            <div className="scatter-svg-container">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="scatter-svg"
                role="img"
                aria-label={`Scatter plot comparing ${PRICING_AXIS_LABELS[xMetric]} against ${
                  yMetric === 'bayesian' ? 'Bayesian Weighted Score' : 'Raw Average Rating'
                }`}
              >
                {/* Best Value Top-Left Quadrant Shading */}
                <rect
                  x={padL}
                  y={padT}
                  width={Math.max(0, medX - padL)}
                  height={Math.max(0, medY - padT)}
                  fill="var(--michelin-green-soft)"
                  opacity="0.55"
                />
                {medX - padL > 110 && medY - padT > 26 && (
                  <text
                    x={padL + 10}
                    y={padT + 18}
                    fontSize="11.5"
                    fontWeight="600"
                    fill="var(--michelin-green)"
                    fontFamily="var(--font-sans)"
                  >
                    Best Value (High Rating, Lower Cost)
                  </text>
                )}

                {/* Gridlines & Ticks */}
                {yTicks.map((t, i) => (
                  <g key={`y-${i}`}>
                    <line
                      x1={padL}
                      x2={W - padR}
                      y1={yOf(t)}
                      y2={yOf(t)}
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 9}
                      y={yOf(t) + 4}
                      textAnchor="end"
                      fontSize="10.5"
                      fill="var(--ink-muted)"
                      fontFamily="var(--font-mono)"
                    >
                      {t.toFixed(2)}
                    </text>
                  </g>
                ))}

                {xTicks.map((t, i) => (
                  <g key={`x-${i}`}>
                    <line
                      x1={xOf(t)}
                      x2={xOf(t)}
                      y1={padT}
                      y2={H - padB}
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <text
                      x={xOf(t)}
                      y={H - padB + 18}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--ink-muted)"
                      fontFamily="var(--font-mono)"
                    >
                      £{t}
                    </text>
                  </g>
                ))}

                {/* Median Dashed Reference Lines */}
                <line
                  x1={medX}
                  x2={medX}
                  y1={padT}
                  y2={H - padB}
                  stroke="var(--ink-secondary)"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                  opacity="0.7"
                />
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={medY}
                  y2={medY}
                  stroke="var(--ink-secondary)"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                  opacity="0.7"
                />

                {/* Axis Titles */}
                <text
                  x={padL + plotW / 2}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="var(--ink-secondary)"
                  fontFamily="var(--font-sans)"
                >
                  {PRICING_AXIS_LABELS[xMetric]}
                </text>
                <text
                  x={15}
                  y={padT + plotH / 2}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="var(--ink-secondary)"
                  fontFamily="var(--font-sans)"
                  transform={`rotate(-90 15 ${padT + plotH / 2})`}
                >
                  {yMetric === 'bayesian' ? 'Weighted Score (Bayesian)' : 'Raw Average Rating'}
                </text>

                {/* Data Points */}
                {orderedPoints.map(({ item, price, rating }) => {
                  const r = item.restaurant;
                  const cx = xOf(price);
                  const cy = yOf(rating);
                  const isActive = activeId === r.id;
                  const baseRadius = r.michelin_stars === 3 ? 7.2 : r.michelin_stars === 2 ? 6.0 : 4.8;

                  return (
                    <g
                      key={r.id}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setActiveId(r.id)}
                      onFocus={() => setActiveId(r.id)}
                      onClick={() => onOpenDetail(item)}
                      tabIndex={0}
                      role="button"
                      aria-label={`${r.name}: ${rating.toFixed(2)} rating, ${formatGbp(price)}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenDetail(item);
                        }
                      }}
                    >
                      {isActive && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={baseRadius + 5}
                          fill="none"
                          stroke={STAR_FILL[r.michelin_stars]}
                          strokeWidth="2"
                          opacity="0.45"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isActive ? baseRadius + 2 : baseRadius}
                        fill={STAR_FILL[r.michelin_stars]}
                        fillOpacity={isActive ? 1 : 0.84}
                        stroke={r.michelin_stars === 3 ? '#f6d58b' : 'var(--bg-surface)'}
                        strokeWidth={isActive ? 2.2 : 1.4}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Touch-Friendly Active Restaurant Inspector Bar (always legible on desktop & mobile) */}
              <div className="scatter-inspector" aria-live="polite">
                {activePoint ? (
                  <>
                    <div className="scatter-inspector-main">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem' }}>
                          {activePoint.item.restaurant.name}
                        </strong>
                        <MichelinBadge
                          stars={activePoint.item.restaurant.michelin_stars}
                          greenStar={activePoint.item.restaurant.green_star}
                        />
                        <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                          {activePoint.item.restaurant.city} · {activePoint.item.restaurant.cuisine}
                        </span>
                      </div>
                      <div className="scatter-inspector-metrics">
                        <span>
                          <strong>{PRICING_AXIS_LABELS[xMetric].replace(' (£)', '')}:</strong>{' '}
                          {formatGbp(activePoint.price)}
                        </span>
                        <span>·</span>
                        <span>
                          <strong>{yMetric === 'bayesian' ? 'Weighted' : 'Raw Avg'}:</strong>{' '}
                          {activePoint.rating.toFixed(2)}★ (
                          {formatNumber(activePoint.item.histogram.total)} rev)
                        </span>
                        {activePoint.item.valueIndex !== null && (
                          <>
                            <span>·</span>
                            <span>
                              <strong>Value Index:</strong> {activePoint.item.valueIndex.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenDetail(activePoint.item)}
                    >
                      <ExternalLink size={13} />
                      <span>Open Details</span>
                    </button>
                  </>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    Hover or tap any point to inspect pricing and rating · Click any point to open
                    its full breakdown modal.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Benchmarks & Top Value Grid */}
        <div className="pricing-bottom-grid">
          {/* UK Star-Tier Averages */}
          <div className="scatter-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
              <Award size={16} color="var(--michelin-3)" />
              <h3 className="modal-section-title" style={{ margin: 0 }}>
                UK Michelin Star-Tier Averages (GBP)
              </h3>
            </div>
            <div className="table-wrap">
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th>Tier</th>
                    <th>Avg Lunch</th>
                    <th>Avg Dinner</th>
                    <th>Avg Cheapest Wine</th>
                  </tr>
                </thead>
                <tbody>
                  {([1, 2, 3] as MichelinStarLevel[]).map((tier) => {
                    const b = benchmarks[tier];
                    return (
                      <tr key={tier}>
                        <td>
                          {'★'.repeat(tier)} {tier} {tier === 1 ? 'Star' : 'Stars'}
                        </td>
                        <td>{formatGbp(b.avgLunch)}</td>
                        <td>{formatGbp(b.avgDinner)}</td>
                        <td>{formatGbp(b.avgWine)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', margin: '10px 0 0' }}>
              Indicative per-person averages excluding discretionary service charge. Dinner-only
              venues and unpublished wine lists are excluded from respective column means.
            </p>
          </div>

          {/* Top 5 Best Value Leaders */}
          <div className="scatter-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
              <Sparkles size={16} color="var(--michelin-green)" />
              <h3 className="modal-section-title" style={{ margin: 0 }}>
                Top 5 Best Value (Filtered View)
              </h3>
            </div>
            <div className="best-value-list">
              {topValueItems.map((item, idx) => (
                <button
                  key={item.restaurant.id}
                  type="button"
                  className="best-value-row"
                  onClick={() => onOpenDetail(item)}
                >
                  <span className="best-value-rank">#{idx + 1}</span>
                  <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                      {item.restaurant.name}{' '}
                      <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>
                        · {item.restaurant.city}
                      </span>
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.71rem',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      Lunch {formatGbp(item.restaurant.avg_lunch_gbp)} · Dinner{' '}
                      {formatGbp(item.restaurant.avg_dinner_gbp)} · Wine{' '}
                      {formatGbp(item.restaurant.cheapest_wine_750ml_gbp)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--michelin-green)' }}>
                      {item.valueIndex?.toFixed(1)}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                      {item.bayesianScore.toFixed(2)}★
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
