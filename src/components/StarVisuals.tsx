import React from 'react';
import { Leaf } from 'lucide-react';
import type { MichelinStarLevel, ReviewPlatform, ReviewStat, StarHistogram } from '../types/michelin';
import { formatNumber, PLATFORM_COLOURS, PLATFORM_LABELS, PLATFORMS } from '../utils/ranking';

export const MichelinBadge: React.FC<{
  stars: MichelinStarLevel;
  greenStar?: boolean;
}> = ({ stars, greenStar }) => {
  const starSymbols = '★'.repeat(stars);
  const label = stars === 1 ? '1 Star' : `${stars} Stars`;

  return (
    <>
      <span
        className={`badge badge-star-${stars}`}
        title={`${label} Michelin Distinction`}
        aria-label={`${label} Michelin`}
      >
        <span>{starSymbols}</span>
        <span>{label}</span>
      </span>
      {greenStar && (
        <span
          className="badge badge-green"
          title="Michelin Green Star — Gastronomy & Sustainability"
        >
          <Leaf size={11} />
          <span>Green Star</span>
        </span>
      )}
    </>
  );
};

export const MiniStackedBar: React.FC<{ histogram: StarHistogram }> = ({ histogram }) => {
  if (histogram.total === 0) {
    return <div className="mini-stacked-bar" aria-label="No review data" />;
  }

  return (
    <div
      className="mini-stacked-bar"
      role="img"
      aria-label={`5-star ${histogram.fivePct.toFixed(1)}%, 4-star ${histogram.fourPct.toFixed(
        1
      )}%, 3-star ${histogram.threePct.toFixed(1)}%, 2-star ${histogram.twoPct.toFixed(
        1
      )}%, 1-star ${histogram.onePct.toFixed(1)}%`}
    >
      <div style={{ width: `${histogram.fivePct}%`, background: 'var(--star-5)' }} />
      <div style={{ width: `${histogram.fourPct}%`, background: 'var(--star-4)' }} />
      <div style={{ width: `${histogram.threePct}%`, background: 'var(--star-3)' }} />
      <div style={{ width: `${histogram.twoPct}%`, background: 'var(--star-2)' }} />
      <div style={{ width: `${histogram.onePct}%`, background: 'var(--star-1)' }} />
    </div>
  );
};

export const StarHistogramChart: React.FC<{ histogram: StarHistogram }> = ({ histogram }) => {
  const rows = [
    { label: '5★', count: histogram.five, pct: histogram.fivePct, colour: 'var(--star-5)' },
    { label: '4★', count: histogram.four, pct: histogram.fourPct, colour: 'var(--star-4)' },
    { label: '3★', count: histogram.three, pct: histogram.threePct, colour: 'var(--star-3)' },
    { label: '2★', count: histogram.two, pct: histogram.twoPct, colour: 'var(--star-2)' },
    { label: '1★', count: histogram.one, pct: histogram.onePct, colour: 'var(--star-1)' },
  ];

  return (
    <div className="histogram-rows">
      {rows.map((r) => (
        <div className="histogram-row" key={r.label}>
          <span className="histogram-star-label">{r.label}</span>
          <div className="histogram-track">
            <div
              className="histogram-fill"
              style={{ width: `${Math.max(r.pct, r.count > 0 ? 1.5 : 0)}%`, background: r.colour }}
            />
          </div>
          <span className="histogram-numbers">
            {formatNumber(r.count)} ({r.pct.toFixed(1)}%)
          </span>
        </div>
      ))}
    </div>
  );
};

export const PlatformStackedChart: React.FC<{
  breakdown: Partial<Record<ReviewPlatform, ReviewStat>>;
}> = ({ breakdown }) => {
  return (
    <div>
      <div className="stacked-legend">
        {[
          { label: '5 Stars', colour: 'var(--star-5)' },
          { label: '4 Stars', colour: 'var(--star-4)' },
          { label: '3 Stars', colour: 'var(--star-3)' },
          { label: '2 Stars', colour: 'var(--star-2)' },
          { label: '1 Star', colour: 'var(--star-1)' },
        ].map((item) => (
          <span className="legend-item" key={item.label}>
            <span className="legend-swatch" style={{ background: item.colour }} />
            {item.label}
          </span>
        ))}
      </div>

      <div className="stacked-platform-list">
        {PLATFORMS.map((platform) => {
          const stat = breakdown[platform];
          const total = stat?.total_reviews ?? 0;
          const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

          const p5 = pct(stat?.five_star_count ?? 0);
          const p4 = pct(stat?.four_star_count ?? 0);
          const p3 = pct(stat?.three_star_count ?? 0);
          const p2 = pct(stat?.two_star_count ?? 0);
          const p1 = pct(stat?.one_star_count ?? 0);

          return (
            <div className="stacked-platform-row" key={platform}>
              <div className="stacked-platform-name">
                <span
                  className="platform-dot"
                  style={{ background: PLATFORM_COLOURS[platform] }}
                />
                <span>{PLATFORM_LABELS[platform]}</span>
              </div>

              <div className="stacked-bar-track">
                {total > 0 ? (
                  <>
                    <div
                      className="stacked-seg"
                      style={{ width: `${p5}%`, background: 'var(--star-5)' }}
                      title={`5★: ${formatNumber(stat!.five_star_count)} (${p5.toFixed(1)}%)`}
                    >
                      {p5 >= 14 ? `${p5.toFixed(0)}%` : ''}
                    </div>
                    <div
                      className="stacked-seg"
                      style={{ width: `${p4}%`, background: 'var(--star-4)' }}
                      title={`4★: ${formatNumber(stat!.four_star_count)} (${p4.toFixed(1)}%)`}
                    >
                      {p4 >= 9 ? `${p4.toFixed(0)}%` : ''}
                    </div>
                    <div
                      className="stacked-seg"
                      style={{ width: `${p3}%`, background: 'var(--star-3)' }}
                      title={`3★: ${formatNumber(stat!.three_star_count)} (${p3.toFixed(1)}%)`}
                    />
                    <div
                      className="stacked-seg"
                      style={{ width: `${p2}%`, background: 'var(--star-2)' }}
                      title={`2★: ${formatNumber(stat!.two_star_count)} (${p2.toFixed(1)}%)`}
                    />
                    <div
                      className="stacked-seg"
                      style={{ width: `${p1}%`, background: 'var(--star-1)' }}
                      title={`1★: ${formatNumber(stat!.one_star_count)} (${p1.toFixed(1)}%)`}
                    />
                  </>
                ) : (
                  <div
                    style={{
                      width: '100%',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '0.72rem',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    No synced data
                  </div>
                )}
              </div>

              <div className="histogram-numbers">
                {total > 0 ? (
                  <>
                    <strong>{stat!.average_rating.toFixed(2)}</strong> · {formatNumber(total)}
                  </>
                ) : (
                  '—'
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
