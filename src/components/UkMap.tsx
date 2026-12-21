import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import {
  Crosshair,
  ExternalLink,
  Heart,
  MapPin,
  RotateCcw,
  X,
} from 'lucide-react';
import type { MapBoundsBox, PlatformFilter, RankedRestaurant } from '../types/michelin';
import { formatNumber, PLATFORM_LABELS } from '../utils/ranking';
import { formatGbp } from '../utils/pricing';
import { MichelinBadge, StarHistogramChart } from './StarVisuals';
import { TrendBadge } from './TrendChart';

interface UkMapProps {
  items: RankedRestaurant[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenDetail: (item: RankedRestaurant) => void;
  favourites: Set<string>;
  onToggleFavourite: (id: string) => void;
  theme: 'light' | 'dark';
  platform: PlatformFilter;
  syncToMapBounds: boolean;
  onToggleSyncToMapBounds: () => void;
  onBoundsChange: (bounds: MapBoundsBox) => void;
  layoutKey: string;
}

const UK_CENTRE: [number, number] = [54.25, -2.6];
const UK_ZOOM = 6;

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createMichelinIcon(stars: 1 | 2 | 3, greenStar: boolean, isSelected: boolean): L.DivIcon {
  const size = stars === 3 ? 34 : stars === 2 ? 30 : 26;
  const label = '★'.repeat(stars);
  const greenDot = greenStar ? '<span class="green-dot" title="Michelin Green Star"></span>' : '';

  return L.divIcon({
    className: 'michelin-pin-wrapper',
    html: `<div class="michelin-pin stars-${stars}${isSelected ? ' selected' : ''}" style="width:${size}px;height:${size}px;">${label}${greenDot}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export const UkMap: React.FC<UkMapProps> = ({
  items,
  selectedId,
  onSelect,
  onOpenDetail,
  favourites,
  onToggleFavourite,
  theme,
  platform,
  syncToMapBounds,
  onToggleSyncToMapBounds,
  onBoundsChange,
  layoutKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelect);
  const onBoundsChangeRef = useRef(onBoundsChange);

  onSelectRef.current = onSelect;
  onBoundsChangeRef.current = onBoundsChange;

  // Initialise Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: UK_CENTRE,
      zoom: UK_ZOOM,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: true,
    });

    const tile = L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    });
    tile.addTo(map);
    tileLayerRef.current = tile;

    const clusterGroup = L.markerClusterGroup({
      maxClusterRadius: 42,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        const size = count >= 15 ? 42 : count >= 5 ? 36 : 32;
        return L.divIcon({
          html: `<div class="michelin-cluster-inner">${count}</div>`,
          className: 'michelin-cluster',
          iconSize: L.point(size, size),
        });
      },
    });

    map.addLayer(clusterGroup);
    clusterGroupRef.current = clusterGroup;
    mapRef.current = map;

    const emitBounds = () => {
      const b = map.getBounds();
      onBoundsChangeRef.current({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      });
    };

    map.on('moveend', emitBounds);
    map.on('zoomend', emitBounds);
    map.on('click', () => {
      onSelectRef.current(null);
    });

    emitBounds();

    return () => {
      map.remove();
      mapRef.current = null;
      clusterGroupRef.current = null;
      tileLayerRef.current = null;
      markersByIdRef.current.clear();
    };
  }, []);

  // Keep tile layer crisp across light/dark mode (dark mode styled via CSS on .leaflet-tile-pane)
  useEffect(() => {
    mapRef.current?.invalidateSize();
  }, [theme]);

  // Recalculate size when switching view modes (split <-> map)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [layoutKey]);

  // Synchronise markers whenever filtered items or selection changes
  useEffect(() => {
    const clusterGroup = clusterGroupRef.current;
    if (!clusterGroup) return;

    clusterGroup.clearLayers();
    markersByIdRef.current.clear();

    const markers: L.Marker[] = [];

    for (const item of items) {
      const { restaurant } = item;
      const isSelected = restaurant.id === selectedId;
      const marker = L.marker([restaurant.lat, restaurant.lng], {
        icon: createMichelinIcon(restaurant.michelin_stars, restaurant.green_star, isSelected),
        title: `${restaurant.name} (${'★'.repeat(restaurant.michelin_stars)})`,
        zIndexOffset: isSelected ? 600 : restaurant.michelin_stars * 50,
      });

      marker.bindTooltip(
        `<strong>${escapeHtml(restaurant.name)}</strong><br/>${'★'.repeat(
          restaurant.michelin_stars
        )} · ${escapeHtml(restaurant.city)} · ${item.bayesianScore.toFixed(2)}`,
        { direction: 'top', offset: [0, -14] }
      );

      marker.on('click', (evt) => {
        L.DomEvent.stopPropagation(evt);
        onSelectRef.current(restaurant.id);
      });

      markersByIdRef.current.set(restaurant.id, marker);
      markers.push(marker);
    }

    clusterGroup.addLayers(markers);
  }, [items, selectedId]);

  // Pan smoothly to newly selected restaurant from leaderboard
  useEffect(() => {
    const map = mapRef.current;
    const clusterGroup = clusterGroupRef.current;
    if (!map || !clusterGroup || !selectedId) return;

    const marker = markersByIdRef.current.get(selectedId);
    if (!marker) return;

    const targetLatLng = marker.getLatLng();
    const targetZoom = Math.max(map.getZoom(), 11);
    map.flyTo(targetLatLng, targetZoom, { duration: 0.65 });
  }, [selectedId]);

  const handleResetView = () => {
    mapRef.current?.flyTo(UK_CENTRE, UK_ZOOM, { duration: 0.65 });
  };

  const selectedItem = selectedId
    ? items.find((i) => i.restaurant.id === selectedId) ?? null
    : null;

  return (
    <div className="map-pane" aria-label="Interactive UK Michelin Map">
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Top-right Map Utility Pills */}
      <div className="map-toolbar">
        <button
          type="button"
          className={`map-pill ${syncToMapBounds ? 'active' : ''}`}
          onClick={onToggleSyncToMapBounds}
          title="Filter the leaderboard to restaurants currently visible inside this map area"
        >
          <Crosshair size={14} />
          <span>{syncToMapBounds ? 'Filtered to Map Area' : 'Filter to Map Area'}</span>
        </button>
        <button
          type="button"
          className="map-pill"
          onClick={handleResetView}
          title="Reset map to full United Kingdom view"
        >
          <RotateCcw size={14} />
          <span>Reset UK View</span>
        </button>
      </div>

      {/* Interactive Pin Summary Drawer */}
      {selectedItem && (
        <aside className="pin-drawer" aria-label={`Summary for ${selectedItem.restaurant.name}`}>
          <div className="drawer-header">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                <span className="badge badge-neutral">Rank #{selectedItem.rank}</span>
                <MichelinBadge
                  stars={selectedItem.restaurant.michelin_stars}
                  greenStar={selectedItem.restaurant.green_star}
                />
                <TrendBadge trend={selectedItem.trend} showWindow />
              </div>
              <h2 className="drawer-title">{selectedItem.restaurant.name}</h2>
              <div className="drawer-meta">
                <MapPin size={13} />
                <span>
                  {selectedItem.restaurant.city === selectedItem.restaurant.region
                    ? selectedItem.restaurant.city
                    : `${selectedItem.restaurant.city}, ${selectedItem.restaurant.region}`}
                </span>
                <span>·</span>
                <span>{selectedItem.restaurant.cuisine}</span>
                <span>·</span>
                <strong>{selectedItem.restaurant.price_tier}</strong>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-icon"
              onClick={() => onSelect(null)}
              aria-label="Close summary drawer"
            >
              <X size={16} />
            </button>
          </div>

          {selectedItem.restaurant.summary && (
            <p className="drawer-summary">{selectedItem.restaurant.summary}</p>
          )}

          <div className="pricing-strip pricing-strip-drawer" aria-label="Indicative pricing">
            <span
              title={
                selectedItem.restaurant.avg_lunch_gbp === null
                  ? 'No lunch service (dinner only)'
                  : `Average lunch per person: ${formatGbp(selectedItem.restaurant.avg_lunch_gbp)}`
              }
            >
              Lunch: <strong>{formatGbp(selectedItem.restaurant.avg_lunch_gbp)}</strong>
            </span>
            <span className="pricing-sep">|</span>
            <span
              title={
                selectedItem.restaurant.avg_dinner_gbp === null
                  ? 'Dinner pricing unavailable'
                  : `Average dinner per person: ${formatGbp(selectedItem.restaurant.avg_dinner_gbp)}`
              }
            >
              Dinner: <strong>{formatGbp(selectedItem.restaurant.avg_dinner_gbp)}</strong>
            </span>
            <span className="pricing-sep">|</span>
            <span
              title={
                selectedItem.restaurant.cheapest_wine_750ml_gbp === null
                  ? 'Wine list price not published online'
                  : `Cheapest 750ml bottle: ${formatGbp(
                      selectedItem.restaurant.cheapest_wine_750ml_gbp
                    )}`
              }
            >
              Wine: <strong>{formatGbp(selectedItem.restaurant.cheapest_wine_750ml_gbp)}</strong>
            </span>
          </div>

          <div className="drawer-kpis">
            <div className="kpi-box">
              <span className="kpi-label">Weighted</span>
              <span className="kpi-value">{selectedItem.bayesianScore.toFixed(2)}</span>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Raw Avg</span>
              <span className="kpi-value">{selectedItem.averageRating.toFixed(2)}</span>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Reviews</span>
              <span className="kpi-value">{formatNumber(selectedItem.histogram.total)}</span>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.72rem',
                color: 'var(--ink-muted)',
                marginBottom: 6,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 600,
              }}
            >
              <span>1–5 Star Distribution</span>
              <span>{PLATFORM_LABELS[platform]}</span>
            </div>
            <StarHistogramChart histogram={selectedItem.histogram} />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => onOpenDetail(selectedItem)}
            >
              <ExternalLink size={14} />
              <span>Full Breakdown &amp; Links</span>
            </button>
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => onToggleFavourite(selectedItem.restaurant.id)}
              aria-label={
                favourites.has(selectedItem.restaurant.id)
                  ? 'Remove from favourites'
                  : 'Add to favourites'
              }
              title={
                favourites.has(selectedItem.restaurant.id)
                  ? 'Remove from favourites'
                  : 'Save to favourites'
              }
            >
              <Heart
                size={15}
                fill={favourites.has(selectedItem.restaurant.id) ? 'var(--michelin-3)' : 'none'}
                color={
                  favourites.has(selectedItem.restaurant.id)
                    ? 'var(--michelin-3)'
                    : 'currentColor'
                }
              />
            </button>
          </div>
        </aside>
      )}

      {/* Map Pin Legend */}
      <div className="map-legend" aria-label="Map legend">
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
          <span className="legend-swatch" style={{ background: '#2b3a4a' }} />1 Star
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: 'var(--michelin-green)' }} />
          Green Star
        </span>
      </div>
    </div>
  );
};
