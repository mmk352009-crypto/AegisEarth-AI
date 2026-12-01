import { MapBaseMode } from '@/types/aegis';

export interface TileProviderSpec {
  id: string;
  name: string;
  url: string;
  subdomains?: string;
  attribution: string;
  maxZoom: number;
  fallbackUrl?: string;
  labelOverlayUrl?: string;
  labelOverlaySubdomains?: string;
}

/**
 * Swappable Map Tile Provider Registry.
 * Allows switching between OpenStreetMap / CARTO / Esri / commercial licensed map providers
 * without changing map component logic.
 */
export const MAP_TILE_PROVIDERS: Record<MapBaseMode, TileProviderSpec> = {
  map: {
    id: 'carto_voyager_osm',
    name: 'Standard Road Map (OpenStreetMap / CARTO)',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    fallbackUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: 'Map data © OpenStreetMap contributors, CARTO',
    maxZoom: 19,
  },
  satellite: {
    id: 'esri_world_imagery',
    name: 'Satellite Imagery + Road Labels',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelOverlayUrl:
      'https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png',
    labelOverlaySubdomains: 'abcd',
    attribution: 'Imagery © Esri • Labels © OpenStreetMap / CARTO',
    maxZoom: 19,
  },
  terrain: {
    id: 'esri_world_topo',
    name: 'Terrain & Elevation Map',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    fallbackUrl: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: 'Terrain © Esri / OpenStreetMap contributors',
    maxZoom: 18,
  },
};

export const INDIA_VIEWPORT = {
  center: [22.5937, 78.9629] as [number, number],
  zoom: 5,
  label: 'India',
};

export const TAMIL_NADU_VIEWPORT = {
  center: [11.1271, 78.6569] as [number, number],
  zoom: 7,
  bounds: {
    minLat: 7.9,
    maxLat: 13.7,
    minLon: 76.1,
    maxLon: 80.5,
  },
  label: 'Tamil Nadu',
};

export const WORLD_VIEWPORT = {
  center: [20.0, 15.0] as [number, number],
  zoom: 2,
  label: 'World View',
};
