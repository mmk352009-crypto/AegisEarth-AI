'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Compass,
  Globe,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Mountain,
  Plus,
  Satellite,
  Search,
  Waves,
  X,
} from 'lucide-react';
import {
  INDIA_VIEWPORT,
  MAP_TILE_PROVIDERS,
  TAMIL_NADU_VIEWPORT,
  WORLD_VIEWPORT,
} from '@/lib/geo/mapProviders';
import { PlaceSuggestion, searchLocalPlaces } from '@/lib/geo/places';
import {
  CriticalFacility,
  DispatchRecommendation,
  FloodReportSummary,
  FloodZonePolygon,
  GeoreferencedDetection,
  MapBaseMode,
  RoadSegment,
  SensorLayerId,
  UavTelemetryFrame,
} from '@/types/aegis';

export interface MapLayerVisibility {
  baseMode: MapBaseMode;
  activeSensorLayer: SensorLayerId;
  showEoSensorOverlay: boolean;
  showFlightPath: boolean;
  showDetections: boolean;
  showFloodZones: boolean;
  showFloodReports: boolean;
  showBlockedRoads: boolean;
  showHospitals: boolean;
  showFireStations: boolean;
  showPoliceStations: boolean;
  showShelters: boolean;
  showSafeRoutes: boolean;
}

interface TacticalMapProps {
  center: [number, number];
  zoom?: number;
  frames: UavTelemetryFrame[];
  activeFrameId: number;
  detections: GeoreferencedDetection[];
  roads: RoadSegment[];
  facilities: CriticalFacility[];
  dispatches: DispatchRecommendation[];
  floodZones: FloodZonePolygon[];
  activeFloodReport: FloodReportSummary;
  confidenceThreshold: number;
  selectedDetectionId: string | null;
  layers: MapLayerVisibility;
  uploadedSatelliteUrl?: string | null;
  advancedMode?: boolean;
  pickLocationMode?: boolean;
  onBaseModeChange?: (mode: MapBaseMode) => void;
  onSelectDetection: (det: GeoreferencedDetection) => void;
  onFloodMarkerClick?: () => void;
  onOpenReportModal?: () => void;
  onLocationPicked?: (lat: number, lon: number) => void;
  onCancelPickLocation?: () => void;
  onViewportPreset?: (center: [number, number], zoom: number) => void;
}

const SVG_ICONS = {
  hospital: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  fire: `<svg width="15" height="15" viewBox="0 0 24 24" fill="#ea580c" stroke="#9a3412" stroke-width="1.5"><path d="M12 2c1 4-2 6-2 9a3 3 0 0 0 6 0c0-2-1-4-1-6 3 2 5 5 5 8a8 8 0 1 1-16 0c0-4 3-7 8-11z"/></svg>`,
  police: `<svg width="15" height="15" viewBox="0 0 24 24" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.8"><path d="M12 2l7 4v6c0 5-3.5 9.5-7 10-3.5-.5-7-5-7-10V6l7-4z"/></svg>`,
  shelter: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10z"/><path d="M9 21V13h6v8"/></svg>`,
  helipad: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 8v8M15 8v8M9 12h6"/></svg>`,
  depot: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"><path d="M3 17l2-7h14l2 7"/><path d="M2 20c2 1 4 1 6 0s4-1 6 0 4 1 6 0"/></svg>`,
  blocked: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>`,
  flood: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"><path d="M2 9c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2"/><path d="M2 15c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2"/></svg>`,
  danger: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.6L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>`,
  pin: `<svg width="16" height="16" viewBox="0 0 24 24" fill="#ffffff" stroke="#ffffff" stroke-width="2"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2" fill="#dc2626"/></svg>`,
  drone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"><path d="M12 2l5 18-5-4-5 4 5-18z"/></svg>`,
};

function makeSvgPin(
  svgHtml: string,
  bgColor: string,
  ringColor = '#ffffff',
  size = 32
): L.DivIcon {
  return L.divIcon({
    className: 'aegis-svg-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};border:2.5px solid ${ringColor};box-shadow:0 4px 12px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;">${svgHtml}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makeTextLabel(text: string, variant: 'state' | 'district'): L.DivIcon {
  const style =
    variant === 'state'
      ? 'font-size:10px;font-weight:700;color:#334155;background:rgba(255,255,255,0.78);padding:1px 5px;border-radius:4px;border:1px solid rgba(148,163,184,0.45);white-space:nowrap;'
      : 'font-size:10px;font-weight:700;color:#1e3a8a;background:rgba(239,246,255,0.88);padding:1px 6px;border-radius:999px;border:1px solid rgba(59,130,246,0.45);white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.12);';
  return L.divIcon({
    className: 'aegis-region-label',
    html: `<div style="transform:translate(-50%,-50%);display:inline-block;${style}">${text}</div>`,
    iconSize: [0, 0],
  });
}

function generateSyntheticSensorOverlayUrl(sensorLayer: SensorLayerId): string {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, 768, 512);
  if (sensorLayer === 'optical_pre') {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
    ctx.fillRect(0, 0, 768, 512);
  } else if (sensorLayer === 'optical_post') {
    ctx.fillStyle = 'rgba(217, 119, 6, 0.22)';
    ctx.fillRect(0, 0, 768, 512);
  } else if (sensorLayer === 'sar_flood') {
    const plumes: [number, number, number, number][] = [
      [210, 360, 145, 72],
      [370, 265, 175, 88],
      [510, 195, 130, 66],
    ];
    for (const [cx, cy, rx, ry] of plumes) {
      const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, rx);
      rg.addColorStop(0, 'rgba(2, 132, 199, 0.55)');
      rg.addColorStop(0.65, 'rgba(37, 99, 235, 0.30)');
      rg.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sensorLayer === 'hysis_hyperspectral') {
    const spots: [number, number, number, string][] = [
      [240, 340, 150, 'rgba(168, 85, 247, 0.42)'],
      [390, 265, 175, 'rgba(236, 72, 153, 0.36)'],
      [520, 200, 140, 'rgba(245, 158, 11, 0.34)'],
    ];
    for (const [cx, cy, r, col] of spots) {
      const rg = ctx.createRadialGradient(cx, cy, 12, cx, cy, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas.toDataURL('image/png');
}

interface BoundaryFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      name: string;
      centerLat: number;
      centerLon: number;
      level: 'state' | 'district';
    };
    geometry: GeoJSON.Geometry;
  }>;
}

export default function TacticalMap({
  center,
  zoom = INDIA_VIEWPORT.zoom,
  frames,
  activeFrameId,
  detections,
  roads,
  facilities,
  dispatches,
  floodZones,
  activeFloodReport,
  confidenceThreshold,
  selectedDetectionId,
  layers,
  uploadedSatelliteUrl,
  advancedMode = false,
  pickLocationMode = false,
  onBaseModeChange,
  onSelectDetection,
  onFloodMarkerClick,
  onOpenReportModal,
  onLocationPicked,
  onCancelPickLocation,
  onViewportPreset,
}: TacticalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const labelTileRef = useRef<L.TileLayer | null>(null);
  const sensorOverlayRef = useRef<L.ImageOverlay | null>(null);
  const boundaryGroupRef = useRef<L.LayerGroup | null>(null);
  const vectorGroupRef = useRef<L.LayerGroup | null>(null);
  const searchPinRef = useRef<L.Marker | null>(null);

  const statesGeoRef = useRef<BoundaryFeatureCollection | null>(null);
  const tnDistrictsGeoRef = useRef<BoundaryFeatureCollection | null>(null);

  const [currentZoom, setCurrentZoom] = useState<number>(zoom);
  const [mapBounds, setMapBounds] = useState<{
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  }>({ minLat: 6, maxLat: 37, minLon: 68, maxLon: 98 });

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<PlaceSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const syntheticUrls = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return {
      optical_pre: generateSyntheticSensorOverlayUrl('optical_pre'),
      optical_post: generateSyntheticSensorOverlayUrl('optical_post'),
      sar_flood: generateSyntheticSensorOverlayUrl('sar_flood'),
      hysis_hyperspectral: generateSyntheticSensorOverlayUrl('hysis_hyperspectral'),
    };
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      minZoom: 2,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: true,
      zoomAnimation: true,
      fadeAnimation: true,
    });

    const boundaries = L.layerGroup().addTo(map);
    const vectors = L.layerGroup().addTo(map);

    const syncViewport = () => {
      const z = map.getZoom();
      const b = map.getBounds();
      setCurrentZoom(z);
      setMapBounds({
        minLat: b.getSouth(),
        maxLat: b.getNorth(),
        minLon: b.getWest(),
        maxLon: b.getEast(),
      });
    };

    map.on('zoomend moveend', syncViewport);
    mapRef.current = map;
    boundaryGroupRef.current = boundaries;
    vectorGroupRef.current = vectors;
    syncViewport();

    return () => {
      map.off('zoomend moveend', syncViewport);
      map.remove();
      mapRef.current = null;
      baseTileRef.current = null;
      labelTileRef.current = null;
      sensorOverlayRef.current = null;
      boundaryGroupRef.current = null;
      vectorGroupRef.current = null;
      searchPinRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Smooth flyTo when external viewport preset / reported incident updates
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.flyTo(center, zoom, { duration: 1.05 });
    }
  }, [center, zoom]);

  // Handle click-to-pick flood location mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (!pickLocationMode || !onLocationPicked) return;
      onLocationPicked(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    };
    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickLocationMode, onLocationPicked]);

  // Switch provider-backed Map | Satellite | Terrain tile layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseTileRef.current) {
      map.removeLayer(baseTileRef.current);
      baseTileRef.current = null;
    }
    if (labelTileRef.current) {
      map.removeLayer(labelTileRef.current);
      labelTileRef.current = null;
    }

    const spec = MAP_TILE_PROVIDERS[layers.baseMode];
    const tileLayer = L.tileLayer(spec.url, {
      subdomains: spec.subdomains ?? 'abc',
      attribution: spec.attribution,
      maxZoom: spec.maxZoom,
    });

    if (spec.fallbackUrl) {
      let usedFallback = false;
      tileLayer.on('tileerror', () => {
        if (!usedFallback && mapRef.current) {
          usedFallback = true;
          tileLayer.setUrl(spec.fallbackUrl!);
        }
      });
    }

    baseTileRef.current = tileLayer.addTo(map);
    baseTileRef.current.bringToBack();

    if (spec.labelOverlayUrl) {
      labelTileRef.current = L.tileLayer(spec.labelOverlayUrl, {
        subdomains: spec.labelOverlaySubdomains ?? 'abcd',
        maxZoom: spec.maxZoom,
      }).addTo(map);
    }
  }, [layers.baseMode]);

  // Lazy-load & render zoom-dependent administrative boundaries (India States -> TN Districts)
  useEffect(() => {
    let active = true;
    const group = boundaryGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    const renderBoundaries = async () => {
      group.clearLayers();

      // Zoom 4-6: India States & UTs
      if (currentZoom >= 4 && currentZoom <= 6) {
        if (!statesGeoRef.current) {
          try {
            const res = await fetch('/api/boundaries?level=india_states');
            if (res.ok) {
              statesGeoRef.current = (await res.json()) as BoundaryFeatureCollection;
            }
          } catch {
            // Skip silently if unavailable
          }
        }
        if (!active || !statesGeoRef.current) return;

        L.geoJSON(statesGeoRef.current as GeoJSON.GeoJsonObject, {
          style: {
            color: layers.baseMode === 'satellite' ? '#cbd5e1' : '#64748b',
            weight: 1.2,
            opacity: 0.7,
            fillColor: '#3b82f6',
            fillOpacity: 0.03,
          },
          onEachFeature: (feat, layer) => {
            const name = feat.properties?.name as string;
            const cLat = feat.properties?.centerLat as number;
            const cLon = feat.properties?.centerLon as number;
            layer.on('click', () => {
              if (Number.isFinite(cLat) && Number.isFinite(cLon)) {
                map.flyTo([cLat, cLon], name === 'Tamil Nadu' ? 7 : 7, { duration: 0.9 });
              }
            });
            layer.bindTooltip(name, { sticky: true });
          },
        }).addTo(group);

        // Clean non-cluttered state labels at zoom >= 5
        if (currentZoom >= 5) {
          for (const feat of statesGeoRef.current.features) {
            const { name, centerLat, centerLon } = feat.properties;
            // Skip tiny UT label overlap unless zoomed
            if (
              ['Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Lakshadweep'].includes(
                name
              ) &&
              currentZoom < 6
            ) {
              continue;
            }
            L.marker([centerLat, centerLon], {
              icon: makeTextLabel(name, 'state'),
              interactive: false,
            }).addTo(group);
          }
        }
        return;
      }

      // Zoom 7-11 when viewport intersects Tamil Nadu: lazy-load all 38 current TN districts
      const tnBox = TAMIL_NADU_VIEWPORT.bounds;
      const intersectsTN =
        mapBounds.maxLat >= tnBox.minLat &&
        mapBounds.minLat <= tnBox.maxLat &&
        mapBounds.maxLon >= tnBox.minLon &&
        mapBounds.minLon <= tnBox.maxLon;

      if (currentZoom >= 7 && currentZoom <= 11 && intersectsTN) {
        if (!tnDistrictsGeoRef.current) {
          try {
            const res = await fetch('/api/boundaries?level=tn_districts');
            if (res.ok) {
              tnDistrictsGeoRef.current = (await res.json()) as BoundaryFeatureCollection;
            }
          } catch {
            // Skip silently
          }
        }
        if (!active || !tnDistrictsGeoRef.current) return;

        L.geoJSON(tnDistrictsGeoRef.current as GeoJSON.GeoJsonObject, {
          style: {
            color: layers.baseMode === 'satellite' ? '#93c5fd' : '#2563eb',
            weight: currentZoom >= 9 ? 1.8 : 1.3,
            opacity: 0.72,
            fillColor: '#3b82f6',
            fillOpacity: 0.04,
          },
          onEachFeature: (feat, layer) => {
            const name = feat.properties?.name as string;
            const cLat = feat.properties?.centerLat as number;
            const cLon = feat.properties?.centerLon as number;
            layer.on('click', () => {
              if (Number.isFinite(cLat) && Number.isFinite(cLon)) {
                map.flyTo([cLat, cLon], 12, { duration: 0.9 });
              }
            });
            layer.bindTooltip(`${name} District`, { sticky: true });
          },
        }).addTo(group);

        // Show district labels cleanly at zoom 8..11 (hide dense central labels at zoom 7)
        if (currentZoom >= 8) {
          for (const feat of tnDistrictsGeoRef.current.features) {
            const { name, centerLat, centerLon } = feat.properties;
            L.marker([centerLat, centerLon], {
              icon: makeTextLabel(name, 'district'),
              interactive: true,
            })
              .on('click', () => map.flyTo([centerLat, centerLon], 12, { duration: 0.9 }))
              .addTo(group);
          }
        }
      }
    };

    void renderBoundaries();
    return () => {
      active = false;
    };
  }, [currentZoom, mapBounds, layers.baseMode]);

  // Optional Advanced EO Satellite / Uploaded Tile Overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (sensorOverlayRef.current) {
      map.removeLayer(sensorOverlayRef.current);
      sensorOverlayRef.current = null;
    }

    if ((layers.showEoSensorOverlay || uploadedSatelliteUrl) && syntheticUrls) {
      const incidentLat = activeFloodReport.lat;
      const incidentLon = activeFloodReport.lon;
      const bounds: L.LatLngBoundsExpression = [
        [incidentLat - 0.024, incidentLon - 0.03],
        [incidentLat + 0.024, incidentLon + 0.03],
      ];
      const url = uploadedSatelliteUrl || syntheticUrls[layers.activeSensorLayer];
      if (url) {
        sensorOverlayRef.current = L.imageOverlay(url, bounds, {
          opacity: uploadedSatelliteUrl ? 0.72 : 0.75,
          interactive: false,
        }).addTo(map);
      }
    }
  }, [
    layers.showEoSensorOverlay,
    layers.activeSensorLayer,
    syntheticUrls,
    uploadedSatelliteUrl,
    activeFloodReport.lat,
    activeFloodReport.lon,
  ]);

  // Render Flood Zones, Roads, Facilities, Safe Routes, Flood Reports & Detections
  useEffect(() => {
    const group = vectorGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const showLocalDetail = currentZoom >= 10 || advancedMode;

    // 1. Translucent Blue Flood Zones (normal roads stay visible underneath)
    if (layers.showFloodZones) {
      for (const fz of floodZones) {
        const isDeep = fz.severity === 'critical' || fz.severity === 'severe';
        const color = isDeep ? '#1d4ed8' : '#0284c7';
        const fillColor =
          fz.severity === 'critical'
            ? '#1e40af'
            : fz.severity === 'severe'
            ? '#2563eb'
            : '#38bdf8';
        const circle = L.circle([fz.centerLat, fz.centerLon], {
          radius: fz.radiusM,
          color,
          weight: 1.5,
          opacity: 0.65,
          fillColor,
          fillOpacity: isDeep ? 0.32 : 0.2,
        });
        circle.bindPopup(
          `<div style="font-size:13px;line-height:1.4;">
            <strong>${fz.label}</strong><br/>
            Severity: <b style="text-transform:capitalize;">${fz.severity}</b>
          </div>`
        );
        circle.on('click', () => onFloodMarkerClick?.());
        circle.addTo(group);
      }
    }

    // 2. Road Accessibility Status
    if (layers.showBlockedRoads && showLocalDetail) {
      for (const road of roads) {
        const color =
          road.status === 'passable'
            ? '#16a34a'
            : road.status === 'degraded'
            ? '#d97706'
            : '#dc2626';
        const line = L.polyline(road.coordinates, {
          color,
          weight: road.status === 'blocked' ? 5 : 3.5,
          opacity: 0.85,
          dashArray: road.status === 'passable' ? undefined : '8 6',
        });
        line.bindPopup(
          `<div style="font-size:12px;">
            <strong style="color:${color}">${road.name}</strong><br/>
            Status: <b>${
              road.status === 'passable'
                ? 'Safe / Open'
                : road.status === 'degraded'
                ? 'Waterlogged (Caution)'
                : 'Blocked Road'
            }</b> • ${road.distanceKm} km<br/>
            Water Depth: ${road.floodDepthCm} cm
            ${road.obstructionReason ? `<br/>${road.obstructionReason}` : ''}
          </div>`
        );
        line.addTo(group);

        if (road.status === 'blocked' && road.coordinates.length >= 2) {
          const mid = road.coordinates[Math.floor(road.coordinates.length / 2)];
          L.marker(mid, {
            icon: makeSvgPin(SVG_ICONS.blocked, '#fee2e2', '#dc2626', 28),
          })
            .bindTooltip(`Blocked Road: ${road.name}`, { direction: 'top' })
            .bindPopup(
              `<div style="font-size:12px;">
                <strong>Blocked Road</strong><br/>
                ${road.name}<br/>
                ${road.obstructionReason ?? 'Flooded / impassable'}
              </div>`
            )
            .addTo(group);
        }
      }
    }

    // 3. Safe / Optimal Rescue Routes
    if (layers.showSafeRoutes && showLocalDetail) {
      for (const dsp of dispatches) {
        if (dsp.routeCoordinates.length < 2) continue;
        const routeColor =
          dsp.routeMode === 'helicopter_airlift'
            ? '#0284c7'
            : dsp.routeMode === 'amphibious_boat'
            ? '#7c3aed'
            : '#16a34a';
        const poly = L.polyline(dsp.routeCoordinates, {
          color: routeColor,
          weight: 4,
          opacity: 0.9,
          dashArray: dsp.routeMode === 'helicopter_airlift' ? '5 7' : '10 4',
        });
        poly.bindPopup(
          advancedMode
            ? `<div style="font-size:12px;">
                <strong>${dsp.id} • P${dsp.priorityRank} (${dsp.urgencyTier})</strong><br/>
                Target: ${dsp.targetZone}<br/>
                Unit: ${dsp.recommendedUnit}<br/>
                Distance: ${dsp.routeDistanceKm} km • ETA ${dsp.etaMinutes} min
              </div>`
            : `<div style="font-size:12px;">
                <strong>Safe Rescue Route to ${dsp.targetZone}</strong><br/>
                ${dsp.recommendedUnit}<br/>
                Distance: ${dsp.routeDistanceKm} km • Est. ${dsp.etaMinutes} min
              </div>`
        );
        poly.addTo(group);
      }
    }

    // 4. Primary Flood Report Pin (always visible even at India zoom!)
    if (layers.showFloodReports) {
      const reportPin = L.marker([activeFloodReport.lat, activeFloodReport.lon], {
        icon: makeSvgPin(
          SVG_ICONS.flood,
          activeFloodReport.severity === 'critical' || activeFloodReport.severity === 'severe'
            ? '#dc2626'
            : '#2563eb',
          '#ffffff',
          38
        ),
        zIndexOffset: 500,
      });
      reportPin.bindTooltip(
        `${activeFloodReport.title} (${activeFloodReport.locationName}) — Click to inspect`,
        { direction: 'top' }
      );
      reportPin.on('click', () => {
        if (currentZoom < 12 && mapRef.current) {
          mapRef.current.flyTo([activeFloodReport.lat, activeFloodReport.lon], 13, {
            duration: 1.0,
          });
        }
        onFloodMarkerClick?.();
      });
      reportPin.addTo(group);
    }

    // 5. Critical Emergency Facilities (granular toggles per category)
    if (showLocalDetail) {
      const facStyles: Record<
        CriticalFacility['type'],
        { svg: string; bg: string; label: string; enabled: boolean }
      > = {
        hospital: {
          svg: SVG_ICONS.hospital,
          bg: '#ffffff',
          label: 'Hospital',
          enabled: layers.showHospitals,
        },
        fire_station: {
          svg: SVG_ICONS.fire,
          bg: '#fff7ed',
          label: 'Fire Station',
          enabled: layers.showFireStations,
        },
        police: {
          svg: SVG_ICONS.police,
          bg: '#eff6ff',
          label: 'Police Station',
          enabled: layers.showPoliceStations,
        },
        shelter: {
          svg: SVG_ICONS.shelter,
          bg: '#ecfdf5',
          label: 'Relief / Safe Shelter',
          enabled: layers.showShelters,
        },
        helipad: {
          svg: SVG_ICONS.helipad,
          bg: '#f0f9ff',
          label: 'Helipad',
          enabled: layers.showShelters,
        },
        depot: {
          svg: SVG_ICONS.depot,
          bg: '#fefce8',
          label: 'Rescue Boat Depot',
          enabled: layers.showShelters,
        },
      };

      for (const fac of facilities) {
        const s = facStyles[fac.type];
        if (!s.enabled) continue;
        L.marker([fac.lat, fac.lon], {
          icon: makeSvgPin(s.svg, s.bg, '#334155', 32),
        })
          .bindTooltip(`${s.label}: ${fac.name}`, { direction: 'top' })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.4;">
              <strong>${fac.name}</strong><br/>
              Type: ${s.label}<br/>
              Status: <b style="color:#16a34a;">${fac.status.toUpperCase()}</b> • Available: ${fac.availableCapacity} / ${fac.capacity}
            </div>`
          )
          .addTo(group);
      }
    }

    // 6. Detections (zoom >= 12 or Advanced View)
    if (layers.showDetections && (currentZoom >= 12 || advancedMode)) {
      const visible = detections.filter(
        (d) => d.confidence >= confidenceThreshold
      );
      for (const det of visible) {
        const svg =
          det.object_class === 'flooded_zone'
            ? SVG_ICONS.flood
            : det.object_class === 'blocked_road'
            ? SVG_ICONS.blocked
            : SVG_ICONS.danger;
        const bg =
          det.damage_severity === 'destroyed'
            ? '#dc2626'
            : det.damage_severity === 'severe'
            ? '#ea580c'
            : det.damage_severity === 'moderate'
            ? '#d97706'
            : '#059669';

        const isSel = det.id === selectedDetectionId;
        const marker = L.marker([det.latitude, det.longitude], {
          icon: makeSvgPin(
            svg,
            det.object_class === 'blocked_road' ? '#fee2e2' : bg,
            isSel ? '#0f172a' : '#ffffff',
            isSel ? 34 : 26
          ),
        });
        marker.bindPopup(
          advancedMode
            ? `<div style="font-size:12px;min-width:190px;">
                <strong>${det.id} • ${det.object_class.toUpperCase()}</strong><br/>
                Sector: ${det.sector_name}<br/>
                Severity: <b>${det.damage_severity.toUpperCase()}</b> • Conf: ${(det.confidence * 100).toFixed(1)}%<br/>
                Lat/Lon: ${det.latitude.toFixed(6)}, ${det.longitude.toFixed(6)}<br/>
                ${det.positional_error_m !== undefined ? `Error vs GT: <b>${det.positional_error_m} m</b><br/>` : ''}
                ${det.population_at_risk ? `People at Risk: <b>${det.population_at_risk}</b>` : ''}
              </div>`
            : `<div style="font-size:12px;line-height:1.4;">
                <strong>${det.sector_name}</strong><br/>
                Condition: <b style="text-transform:capitalize;">${det.damage_severity}</b><br/>
                ${det.notes ? `${det.notes}<br/>` : ''}
                ${det.population_at_risk ? `People affected: <b>${det.population_at_risk}</b>` : ''}
              </div>`
        );
        marker.on('click', () => onSelectDetection(det));
        marker.addTo(group);
      }
    }

    // 7. UAV Flight Path (shown when toggled in Advanced View)
    if (layers.showFlightPath && frames.length > 0) {
      const pathCoords: [number, number][] = frames.map((f) => [
        f.gnss.lat,
        f.gnss.lon,
      ]);
      L.polyline(pathCoords, {
        color: '#0284c7',
        weight: 2.5,
        opacity: 0.8,
        dashArray: '5 5',
      })
        .bindTooltip('UAV Reconnaissance Track', { sticky: true })
        .addTo(group);

      const cur = frames.find((f) => f.frameId === activeFrameId) ?? frames[0];
      L.marker([cur.gnss.lat, cur.gnss.lon], {
        icon: makeSvgPin(SVG_ICONS.drone, '#0284c7', '#ffffff', 26),
      })
        .bindTooltip(`UAV Frame #${cur.frameId}`)
        .addTo(group);
    }
  }, [
    currentZoom,
    roads,
    facilities,
    frames,
    activeFrameId,
    detections,
    dispatches,
    floodZones,
    activeFloodReport,
    confidenceThreshold,
    selectedDetectionId,
    layers,
    advancedMode,
    onSelectDetection,
    onFloodMarkerClick,
  ]);

  // Search box autocomplete query
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    setSearchResults(searchLocalPlaces(trimmed));
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: PlaceSuggestion[] };
          if (data.results) setSearchResults(data.results);
        }
      } catch {
        // Keep local results
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectPlace = (place: PlaceSuggestion) => {
    setSearchQuery(place.displayName);
    setShowDropdown(false);
    const map = mapRef.current;
    if (!map) return;

    map.flyTo([place.lat, place.lon], place.zoom || 13, { duration: 1.1 });
    if (searchPinRef.current) {
      map.removeLayer(searchPinRef.current);
    }
    searchPinRef.current = L.marker([place.lat, place.lon], {
      icon: makeSvgPin(SVG_ICONS.pin, '#dc2626', '#ffffff', 34),
    })
      .bindPopup(
        `<div style="font-size:12px;">
          <strong>${place.displayName}</strong><br/>
          Coordinates: ${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}
        </div>`
      )
      .addTo(map)
      .openPopup();
  };

  const handleMyLocation = () => {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setGeoNotice('Location unavailable; showing India view.');
      mapRef.current?.flyTo(INDIA_VIEWPORT.center, INDIA_VIEWPORT.zoom);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        if (mapRef.current) {
          mapRef.current.flyTo([lat, lon], 14, { duration: 1.0 });
          if (searchPinRef.current) mapRef.current.removeLayer(searchPinRef.current);
          searchPinRef.current = L.marker([lat, lon], {
            icon: makeSvgPin(SVG_ICONS.pin, '#2563eb', '#ffffff', 32),
          })
            .bindPopup('<strong>Your Current Location</strong>')
            .addTo(mapRef.current)
            .openPopup();
        }
      },
      () => {
        setGeoNotice('Location permission denied; centered on active map view.');
      },
      { timeout: 4000 }
    );
  };

  const zoomHierarchyHint =
    currentZoom <= 6
      ? 'India • States & Union Territories (Click a state or zoom in)'
      : currentZoom <= 11
      ? 'Regional View • Tamil Nadu Districts (Zoom in for cities & streets)'
      : currentZoom <= 14
      ? 'City / Town View (Zoom in for street-level roads)'
      : 'Street-Level View';

  return (
    <div
      className={`relative h-full w-full min-h-[380px] overflow-hidden rounded-2xl border border-slate-200/80 shadow-md ${
        pickLocationMode ? 'cursor-crosshair' : ''
      }`}
    >
      <div
        ref={containerRef}
        className={`h-full w-full min-h-[380px] ${
          layers.baseMode === 'satellite' ? 'map-dark-base' : ''
        }`}
      />

      {/* TOP-LEFT SEARCH + QUICK NAVIGATION (INDIA / TAMIL NADU / WORLD) */}
      <div className="absolute top-3 left-3 z-[600] flex flex-col gap-2 w-[calc(100%-1.5rem)] sm:w-96">
        <div className="relative flex items-center rounded-full bg-white px-3.5 py-2 shadow-lg border border-slate-200 text-slate-800">
          <Search className="h-4 w-4 text-slate-500 shrink-0 mr-2.5" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search for a place, city, district or street"
            value={searchQuery}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowDropdown(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults.length > 0) {
                handleSelectPlace(searchResults[0]);
              }
            }}
            placeholder="Search for a place, city, district or street"
            className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              title="Clear search"
              className="ml-1 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* India / Tamil Nadu / World Quick Jump Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            title="Return to full India view showing states & union territories"
            onClick={() => {
              mapRef.current?.flyTo(INDIA_VIEWPORT.center, INDIA_VIEWPORT.zoom, {
                duration: 1.0,
              });
              onViewportPreset?.(INDIA_VIEWPORT.center, INDIA_VIEWPORT.zoom);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-md border border-slate-200 hover:bg-blue-50 hover:border-blue-300 transition cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5 text-orange-600" />
            <span>India</span>
          </button>

          <button
            type="button"
            title="Zoom to Tamil Nadu and view all 38 districts"
            onClick={() => {
              mapRef.current?.flyTo(TAMIL_NADU_VIEWPORT.center, TAMIL_NADU_VIEWPORT.zoom, {
                duration: 1.0,
              });
              onViewportPreset?.(TAMIL_NADU_VIEWPORT.center, TAMIL_NADU_VIEWPORT.zoom);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-blue-700 shadow-md border border-blue-200 hover:bg-blue-50 transition cursor-pointer"
          >
            <MapIcon className="h-3.5 w-3.5 text-blue-600" />
            <span>Tamil Nadu</span>
          </button>

          <button
            type="button"
            title="Switch to global World View"
            onClick={() => {
              mapRef.current?.flyTo(WORLD_VIEWPORT.center, WORLD_VIEWPORT.zoom, {
                duration: 1.0,
              });
              onViewportPreset?.(WORLD_VIEWPORT.center, WORLD_VIEWPORT.zoom);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-md border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
          >
            <Globe className="h-3 w-3 text-slate-500" />
            <span>World View</span>
          </button>
        </div>

        {showDropdown && (
          <div className="max-h-64 overflow-y-auto rounded-2xl bg-white shadow-xl border border-slate-200 py-1.5 text-slate-800">
            {(searchResults.length > 0 ? searchResults : searchLocalPlaces('')).map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => handleSelectPlace(place)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs hover:bg-slate-100 transition"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{place.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">{place.displayName}</div>
                </div>
                {place.placeType && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 capitalize">
                    {place.placeType}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TOP-RIGHT PROMINENT REPORT FLOOD BUTTON */}
      {onOpenReportModal && !pickLocationMode && (
        <div className="absolute top-3 right-3 z-[600] flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={onOpenReportModal}
            title="Report a flood anywhere in India and analyze affected areas"
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-blue-900/25 hover:bg-blue-700 transition cursor-pointer"
          >
            <Waves className="h-4 w-4" />
            <span>Report Flood</span>
          </button>
          <span className="hidden md:inline-block rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs border border-slate-200">
            {zoomHierarchyHint}
          </span>
        </div>
      )}

      {/* PICK LOCATION MODE BANNER */}
      {pickLocationMode && (
        <div className="absolute top-24 sm:top-16 left-1/2 -translate-x-1/2 z-[650] flex items-center gap-3 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          <span>Click anywhere on the map to choose the flood location</span>
          {onCancelPickLocation && (
            <button
              type="button"
              onClick={onCancelPickLocation}
              className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] hover:bg-white/30"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {geoNotice && (
        <div className="absolute bottom-20 right-3 z-[600] rounded-lg bg-slate-900/90 px-3 py-1.5 text-[11px] text-white shadow-lg">
          {geoNotice}
        </div>
      )}

      {/* BOTTOM-LEFT MAP | SATELLITE | TERRAIN SWITCH (Professional SVG Icons + Tooltips) */}
      {onBaseModeChange && (
        <div className="absolute bottom-4 left-3 z-[600] flex items-center gap-1 rounded-xl bg-white p-1 shadow-lg border border-slate-200 text-xs font-semibold text-slate-700">
          <button
            type="button"
            onClick={() => onBaseModeChange('map')}
            title="Standard Road Map"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
              layers.baseMode === 'map'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Map</span>
          </button>
          <button
            type="button"
            onClick={() => onBaseModeChange('satellite')}
            title="Satellite View"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
              layers.baseMode === 'satellite'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Satellite className="h-3.5 w-3.5" />
            <span>Satellite</span>
          </button>
          <button
            type="button"
            onClick={() => onBaseModeChange('terrain')}
            title="Terrain View"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
              layers.baseMode === 'terrain'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" />
            <span>Terrain</span>
          </button>
        </div>
      )}

      {/* BOTTOM-RIGHT MY LOCATION & ZOOM CONTROLS */}
      <div className="absolute bottom-4 right-3 z-[600] flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={handleMyLocation}
          title="My Location"
          aria-label="My Location"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg border border-slate-200 hover:bg-slate-50 hover:text-blue-600 transition cursor-pointer"
        >
          <LocateFixed className="h-4 w-4" />
        </button>

        <div className="flex flex-col rounded-xl bg-white shadow-lg border border-slate-200 overflow-hidden text-slate-700">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            title="Zoom In"
            aria-label="Zoom In"
            className="flex h-9 w-10 items-center justify-center hover:bg-slate-100 transition border-b border-slate-200 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            title="Zoom Out"
            aria-label="Zoom Out"
            className="flex h-9 w-10 items-center justify-center hover:bg-slate-100 transition cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
