import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { DatasetPayload } from '../types/michelin';
import {
  importIntoDataset,
  SAMPLE_RESTAURANTS_CSV,
  SAMPLE_REVIEWS_CSV,
} from '../utils/importParser';
import { formatUkDate } from '../utils/ranking';

interface ImportModalProps {
  open: boolean;
  dataset: DatasetPayload;
  isCustomDataset: boolean;
  onApplyDataset: (next: DatasetPayload) => void;
  onResetSeed: () => void;
  onClose: () => void;
}

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  dataset,
  isCustomDataset,
  onApplyDataset,
  onResetSeed,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<{
    type: 'success' | 'error';
    message: string;
    warnings?: string[];
  } | null>(null);

  if (!open) return null;

  const processFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let working = dataset;
    let totalRestaurants = 0;
    let totalStats = 0;
    const allWarnings: string[] = [];

    try {
      for (const file of Array.from(files)) {
        const text = await file.text();
        const result = importIntoDataset(working, file.name, text);
        working = result.merged;
        totalRestaurants += result.restaurantsUpserted;
        totalStats += result.reviewStatsUpserted;
        allWarnings.push(...result.warnings);
      }

      onApplyDataset(working);
      setStatus({
        type: 'success',
        message: `Imported ${totalRestaurants} restaurant(s) and ${totalStats} platform review record(s). Dataset now holds ${working.restaurants.length} UK restaurants.`,
        warnings: allWarnings.slice(0, 6),
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to parse uploaded file.',
      });
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="badge badge-neutral">
              <Database size={12} />
              <span>Admin Data Pipeline</span>
            </span>
            <h2 id="import-modal-title" className="modal-title">
              Import &amp; Refresh UK Michelin Data
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
              Currently loaded: <strong>{dataset.restaurants.length}</strong> of ~
              {dataset.meta.total_uk_guide_count} UK Michelin venues ·{' '}
              <strong>{dataset.review_stats.length}</strong> platform records · Last synced{' '}
              {formatUkDate(dataset.meta.last_synced)}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close import modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Upload Dropzone */}
        <div className="modal-section">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void processFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={26} style={{ marginBottom: 8, opacity: 0.7 }} />
            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
              Drop CSV or JSON files here, or click to browse
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Supports <code>restaurants.csv</code>, <code>review_stats.csv</code>, or combined{' '}
              <code>seed-data.json</code> bundles. Existing rows are upserted cleanly.
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                void processFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {status && (
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background:
                  status.type === 'success'
                    ? 'var(--michelin-green-soft)'
                    : 'var(--michelin-3-soft)',
                color: status.type === 'success' ? 'var(--michelin-green)' : 'var(--michelin-3)',
                fontSize: '0.8rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                {status.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{status.message}</span>
              </div>
              {status.warnings && status.warnings.length > 0 && (
                <ul style={{ margin: '6px 0 0 20px', padding: 0 }}>
                  {status.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Templates & Export Actions */}
        <div className="modal-section">
          <h3 className="modal-section-title">Templates &amp; Dataset Controls</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn"
              onClick={() => downloadTextFile('restaurants-template.csv', SAMPLE_RESTAURANTS_CSV)}
            >
              <Download size={14} />
              <span>Restaurants CSV Template</span>
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => downloadTextFile('review-stats-template.csv', SAMPLE_REVIEWS_CSV)}
            >
              <Download size={14} />
              <span>Review Stats CSV Template</span>
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                downloadTextFile(
                  'uk-michelin-dataset.json',
                  JSON.stringify(dataset, null, 2),
                  'application/json'
                )
              }
            >
              <Download size={14} />
              <span>Export Current JSON</span>
            </button>
            {isCustomDataset && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  onResetSeed();
                  setStatus({
                    type: 'success',
                    message: 'Restored complete 205-venue 2026 UK Michelin dataset.',
                  });
                }}
              >
                <RotateCcw size={14} />
                <span>Restore Seed Data</span>
              </button>
            )}
          </div>
        </div>

        {/* Batch Sync CLI Documentation */}
        <div className="modal-section">
          <h3 className="modal-section-title">
            Scheduled CLI Ingestion (Apify, Outscraper &amp; DataForSEO)
          </h3>
          <p style={{ margin: '0 0 8px', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
            Official Google Places and TripAdvisor APIs do not return full 1–5 star histograms. Run
            the included CLI script on a weekly or monthly schedule to batch-sync all ~205 UK
            venues straight into <code>src/data/seed-data.json</code> without editing frontend code:
          </p>
          <pre className="code-block">
{`# Import full CSV tables (restaurants + 1–5 star histograms)
npm run import:data -- --restaurants data/uk-205.csv --reviews data/histograms.csv

# Adapt batch exports from Outscraper, Apify, or DataForSEO
npm run import:data -- --provider outscraper --platform google --input data/google-export.json
npm run import:data -- --provider apify --platform tripadvisor --input data/tripadvisor-export.json`}
          </pre>
        </div>
      </div>
    </div>
  );
};
