import React, { useMemo, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  HistoryPayload,
  PlatformFilter,
  TrendSummary,
  TrendWindow,
} from '../types/michelin';
import {
  buildHistorySeries,
  computeTrendSummary,
  TREND_WINDOW_LABELS,
} from '../utils/history';
import { formatNumber, formatUkDate, PLATFORM_LABELS, PLATFORMS } from '../utils/ranking';

export const TrendBadge: React.FC<{
  trend: TrendSummary;
  showWindow?: boolean;
}> = ({ trend, showWindow = false }) => {
  const sign = trend.momentumDelta >= 0 ? '+' : '';
  const windowShort =
    trend.window === '30d' ? '30d' : trend.window === '90d' ? '90d' : '6m';

  const tooltip =
    trend.newReviews > 0
      ? `Last ${TREND_WINDOW_LABELS[trend.window]}: ${trend.periodRating.toFixed(
          2
        )}★ across +${formatNumber(trend.newReviews)} new reviews (${sign}${trend.momentumDelta.toFixed(
          2
        )} vs ${trend.lifetimeRating.toFixed(2)}★ lifetime)`
      : `No new reviews recorded in the last ${TREND_WINDOW_LABELS[trend.window]}`;

  if (trend.direction === 'improving') {
    return (
      <span className="trend-pill trend-improving" title={tooltip}>
        <TrendingUp size={11} />
        <span>
          {sign}
          {trend.momentumDelta.toFixed(2)}
          {showWindow ? ` (${windowShort})` : ''}
        </span>
      </span>
    );
  }

  if (trend.direction === 'dipping') {
    return (
      <span className="trend-pill trend-dipping" title={tooltip}>
        <TrendingDown size={11} />
        <span>
          {trend.momentumDelta.toFixed(2)}
          {showWindow ? ` (${windowShort})` : ''}
        </span>
      </span>
    );
  }

  return (
    <span className="trend-pill trend-steady" title={tooltip}>
      <Minus size={11} />
      <span>Steady{showWindow ? ` (${windowShort})` : ''}</span>
    </span>
  );
};

interface HistoricalTrendPanelProps {
  history: HistoryPayload;
  restaurantId: string;
  initialPlatform: PlatformFilter;
  initialWindow: TrendWindow;
}

export const HistoricalTrendPanel: React.FC<HistoricalTrendPanelProps> = ({
  history,
  restaurantId,
  initialPlatform,
  initialWindow,
}) => {
  const [platform, setPlatform] = useState<PlatformFilter>(initialPlatform);
  const [windowVal, setWindowVal] = useState<TrendWindow>(initialWindow);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = useMemo(
    () => buildHistorySeries(history, restaurantId, platform),
    [history, restaurantId, platform]
  );

  const summary = useMemo(
    () => computeTrendSummary(history, restaurantId, platform, windowVal),
    [history, restaurantId, platform, windowVal]
  );

  if (points.length < 2) return null;

  // Compute clean Y-axis scale dynamically around the restaurant's data range
  const allRatings = points
    .flatMap((p) => [p.cumulativeAvg, p.periodAvg])
    .filter((v): v is number => v !== null && v > 0);
  const rawMin = Math.min(...allRatings, 4.3);
  const rawMax = Math.max(...allRatings, 4.95);
  const yMin = Math.max(1.0, Math.floor((rawMin - 0.12) * 10) / 10);
  const yMax = Math.min(5.0, Math.ceil((rawMax + 0.08) * 10) / 10);
  const ySpan = Math.max(0.2, yMax - yMin);

  const W = 680;
  const H = 200;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (idx: number) =>
    padL + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
  const yOf = (val: number) => padT + ((yMax - val) / ySpan) * plotH;

  const cumPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.cumulativeAvg).toFixed(1)}`)
    .join(' ');

  const periodPoints = points
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.periodAvg !== null);

  const periodPath = periodPoints
    .map(
      ({ p, idx }, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p.periodAvg!).toFixed(1)}`
    )
    .join(' ');

  const accentColour =
    summary.direction === 'improving'
      ? 'var(--michelin-green)'
      : summary.direction === 'dipping'
      ? 'var(--michelin-3)'
      : 'var(--michelin-2)';

  const yTicks = [yMin, yMin + ySpan / 2, yMax];
  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];
  const sign = summary.momentumDelta >= 0 ? '+' : '';
  const pctSign = summary.fiveStarPctDelta >= 0 ? '+' : '';

  return (
    <div className="trend-panel">
      <div className="trend-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h3 className="modal-section-title" style={{ margin: 0 }}>
            Historical Review Momentum
          </h3>
          <TrendBadge trend={summary} showWindow />
          {history.meta.source === 'baseline-placeholder' && (
            <span
              className="badge badge-neutral"
              title="Seeded 6-month baseline snapshots; run the scheduled CLI or GitHub Action to append live synced snapshots."
            >
              6m Baseline Snapshots
            </span>
          )}
        </div>

        <div className="trend-controls">
          <div className="segmented" role="group" aria-label="Trend time window">
            {(['30d', '90d', '180d'] as TrendWindow[]).map((w) => (
              <button
                key={w}
                type="button"
                className={`segmented-btn ${windowVal === w ? 'active' : ''}`}
                style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                onClick={() => setWindowVal(w)}
              >
                {w === '180d' ? '6m' : w}
              </button>
            ))}
          </div>

          <select
            className="filter-select"
            style={{ padding: '4px 10px', fontSize: '0.74rem' }}
            aria-label="Trend chart review platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as PlatformFilter)}
          >
            <option value="all">All Combined</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Momentum KPI Row */}
      <div
        className="drawer-kpis"
        style={{
          marginTop: 10,
          marginBottom: 12,
          gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
        }}
      >
        <div className="kpi-box">
          <span className="kpi-label">Recent ({TREND_WINDOW_LABELS[windowVal]})</span>
          <span className="kpi-value">{summary.periodRating.toFixed(2)}★</span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">vs. Lifetime</span>
          <span
            className="kpi-value"
            style={{
              color:
                summary.direction === 'improving'
                  ? 'var(--michelin-green)'
                  : summary.direction === 'dipping'
                  ? 'var(--michelin-3)'
                  : 'var(--ink-primary)',
            }}
          >
            {sign}
            {summary.momentumDelta.toFixed(2)}
          </span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">New Reviews</span>
          <span className="kpi-value">+{formatNumber(summary.newReviews)}</span>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">5★ Share Shift</span>
          <span className="kpi-value">
            {pctSign}
            {summary.fiveStarPctDelta.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Dual-Line SVG Trend Chart */}
      <div className="trend-chart-wrap">
        <div className="trend-chart-legend">
          <span className="legend-item">
            <span
              style={{
                width: 14,
                height: 3,
                borderRadius: 2,
                background: accentColour,
                display: 'inline-block',
              }}
            />
            Monthly New-Review Rating
          </span>
          <span className="legend-item">
            <span
              style={{
                width: 14,
                height: 0,
                borderTop: '2px dashed var(--ink-muted)',
                display: 'inline-block',
              }}
            />
            Cumulative Lifetime Average
          </span>
          <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
            {activePoint.ukDate}:{' '}
            {activePoint.periodAvg !== null ? (
              <>
                <strong>{activePoint.periodAvg.toFixed(2)}★</strong> (+
                {formatNumber(activePoint.newReviews)} rev) · Lifetime{' '}
                {activePoint.cumulativeAvg.toFixed(2)}★
              </>
            ) : (
              <>Baseline · Lifetime {activePoint.cumulativeAvg.toFixed(2)}★</>
            )}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="trend-svg"
          role="img"
          aria-label={`Historical review rating chart from ${formatUkDate(
            summary.fromDate
          )} to ${formatUkDate(summary.toDate)}`}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                x2={W - padR}
                y1={yOf(t)}
                y2={yOf(t)}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={yOf(t) + 4}
                textAnchor="end"
                fontSize="10.5"
                fill="var(--ink-muted)"
                fontFamily="var(--font-mono)"
              >
                {t.toFixed(1)}
              </text>
            </g>
          ))}

          {/* Cumulative baseline (dashed) */}
          <path
            d={cumPath}
            fill="none"
            stroke="var(--ink-muted)"
            strokeWidth="1.75"
            strokeDasharray="4 4"
          />

          {/* Monthly new-review rating (solid) */}
          {periodPath && (
            <path
              d={periodPath}
              fill="none"
              stroke={accentColour}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data points & X-axis labels */}
          {points.map((p, idx) => {
            const cx = xOf(idx);
            const isHovered = hoverIdx === idx;
            return (
              <g
                key={p.date}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ cursor: 'pointer' }}
              >
                {/* Invisible wider hit column */}
                <rect
                  x={cx - plotW / (points.length * 2)}
                  y={padT}
                  width={plotW / points.length}
                  height={plotH}
                  fill="transparent"
                />

                {isHovered && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={padT}
                    y2={H - padB}
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}

                <circle
                  cx={cx}
                  cy={yOf(p.cumulativeAvg)}
                  r={isHovered ? 4 : 2.5}
                  fill="var(--ink-muted)"
                />

                {p.periodAvg !== null && (
                  <circle
                    cx={cx}
                    cy={yOf(p.periodAvg)}
                    r={isHovered ? 5.5 : 3.8}
                    fill={accentColour}
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                )}

                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill={isHovered ? 'var(--ink-primary)' : 'var(--ink-muted)'}
                  fontWeight={isHovered ? 600 : 400}
                  fontFamily="var(--font-mono)"
                >
                  {p.ukDate.slice(0, 5)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
