import { haversineDistanceMeters } from '@/lib/georef/engine';
import {
  CriticalFacility,
  DamageSeverity,
  FloodObservationType,
  FloodReportSummary,
  FloodSeverityLevel,
  FloodZonePolygon,
  RawDetectionInput,
  RoadSegment,
  UavTelemetryFrame,
} from '@/types/aegis';

const SEVERITY_TO_DAMAGE: Record<FloodSeverityLevel, DamageSeverity> = {
  low: 'intact',
  moderate: 'moderate',
  severe: 'severe',
  critical: 'destroyed',
};

const CITY_AREA_MULTIPLIER: Record<FloodSeverityLevel, number> = {
  low: 2.1,
  moderate: 5.4,
  severe: 11.8,
  critical: 18.6,
};

function offsetLatLon(
  baseLat: number,
  baseLon: number,
  northMeters: number,
  eastMeters: number
): [number, number] {
  const dLat = northMeters / 111320;
  const dLon = eastMeters / (111320 * Math.max(0.2, Math.cos((baseLat * Math.PI) / 180)));
  return [
    Number((baseLat + dLat).toFixed(6)),
    Number((baseLon + dLon).toFixed(6)),
  ];
}

export interface GeneratedFloodScenario {
  missionName: string;
  frames: UavTelemetryFrame[];
  rawDetections: RawDetectionInput[];
  roads: RoadSegment[];
  facilities: CriticalFacility[];
  floodZones: FloodZonePolygon[];
  reportSummary: Omit<
    FloodReportSummary,
    'nearestHospitalName' | 'nearestHospitalKm' | 'nearestShelterName' | 'nearestShelterKm'
  >;
}

export function generateRegionalFloodScenario(params: {
  lat: number;
  lon: number;
  locationName: string;
  severity: FloodSeverityLevel;
  observations: FloodObservationType[];
  description: string;
  customDetections?: RawDetectionInput[];
  customFrames?: UavTelemetryFrame[];
  mediaFilename?: string;
  mediaKind?: string;
  sha256?: string;
}): GeneratedFloodScenario {
  const cityShort = params.locationName.split(',')[0]?.trim() || 'Local Area';
  const nowIso = new Date().toISOString();
  const dmgSeverity = SEVERITY_TO_DAMAGE[params.severity];

  // Build nearby operational facilities around the reported point
  const [hospLat, hospLon] = offsetLatLon(params.lat, params.lon, 1550, 1280);
  const [shelLat, shelLon] = offsetLatLon(params.lat, params.lon, 1120, -680);
  const [fireLat, fireLon] = offsetLatLon(params.lat, params.lon, 820, 740);
  const [polLat, polLon] = offsetLatLon(params.lat, params.lon, -420, -880);
  const [heliLat, heliLon] = offsetLatLon(params.lat, params.lon, 1360, 1020);
  const [depotLat, depotLon] = offsetLatLon(params.lat, params.lon, 620, -1420);

  const facilities: CriticalFacility[] = [
    {
      id: 'FAC-HOSP-RPT',
      name: `${cityShort} General Hospital`,
      type: 'hospital',
      lat: hospLat,
      lon: hospLon,
      capacity: 320,
      availableCapacity: 96,
      status: 'operational',
      nodeId: 'N-HOSPITAL-HQ',
    },
    {
      id: 'FAC-SHEL-RPT',
      name: `${cityShort} Safe Relief Shelter`,
      type: 'shelter',
      lat: shelLat,
      lon: shelLon,
      capacity: 850,
      availableCapacity: 420,
      status: 'operational',
      nodeId: 'N-SHELTER-S04',
    },
    {
      id: 'FAC-FIRE-RPT',
      name: `${cityShort} Fire & Flood Rescue`,
      type: 'fire_station',
      lat: fireLat,
      lon: fireLon,
      capacity: 60,
      availableCapacity: 44,
      status: 'operational',
      nodeId: 'N-MEDICAL-ROW',
    },
    {
      id: 'FAC-POL-RPT',
      name: `${cityShort} Police Control Post`,
      type: 'police',
      lat: polLat,
      lon: polLon,
      capacity: 40,
      availableCapacity: 31,
      status: 'operational',
      nodeId: 'N-BALIAPANDA',
    },
    {
      id: 'FAC-HELI-RPT',
      name: `${cityShort} Emergency Helipad`,
      type: 'helipad',
      lat: heliLat,
      lon: heliLon,
      capacity: 4,
      availableCapacity: 3,
      status: 'operational',
      nodeId: 'N-HELIPAD-B',
    },
    {
      id: 'FAC-DEPO-RPT',
      name: `${cityShort} Rescue Boat Depot`,
      type: 'depot',
      lat: depotLat,
      lon: depotLon,
      capacity: 100,
      availableCapacity: 82,
      status: 'operational',
      nodeId: 'N-DEPOT-NDRF',
    },
  ];

  // Road accessibility network connecting shelter, hospital, depot, and flood core
  const [midNorthLat, midNorthLon] = offsetLatLon(params.lat, params.lon, 960, 220);
  const [eastBlockLat, eastBlockLon] = offsetLatLon(params.lat, params.lon, 140, 480);
  const [southBlockLat, southBlockLon] = offsetLatLon(params.lat, params.lon, -280, -320);

  const roads: RoadSegment[] = [
    {
      id: 'RD-SAFE-01',
      name: `${cityShort} Depot – Shelter Safe Road`,
      fromNode: 'N-DEPOT-NDRF',
      toNode: 'N-SHELTER-S04',
      coordinates: [
        [depotLat, depotLon],
        [shelLat, shelLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(depotLat, depotLon, shelLat, shelLon) / 1000).toFixed(2)
      ),
      status: 'passable',
      floodDepthCm: 6,
    },
    {
      id: 'RD-SAFE-02',
      name: `${cityShort} Shelter – Hospital Safe Corridor`,
      fromNode: 'N-SHELTER-S04',
      toNode: 'N-MEDICAL-ROW',
      coordinates: [
        [shelLat, shelLon],
        [midNorthLat, midNorthLon],
        [fireLat, fireLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(shelLat, shelLon, fireLat, fireLon) / 1000).toFixed(2)
      ),
      status: 'passable',
      floodDepthCm: 10,
    },
    {
      id: 'RD-SAFE-03',
      name: `Hospital Approach Road`,
      fromNode: 'N-MEDICAL-ROW',
      toNode: 'N-HOSPITAL-HQ',
      coordinates: [
        [fireLat, fireLon],
        [heliLat, heliLon],
        [hospLat, hospLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(fireLat, fireLon, hospLat, hospLon) / 1000).toFixed(2)
      ),
      status: 'passable',
      floodDepthCm: 5,
    },
    {
      id: 'RD-SAFE-04',
      name: `Helipad Link Road`,
      fromNode: 'N-HELIPAD-B',
      toNode: 'N-HOSPITAL-HQ',
      coordinates: [
        [heliLat, heliLon],
        [hospLat, hospLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(heliLat, heliLon, hospLat, hospLon) / 1000).toFixed(2)
      ),
      status: 'passable',
      floodDepthCm: 4,
    },
    {
      id: 'RD-BLK-01',
      name: `${cityShort} Central Flooded Avenue`,
      fromNode: 'N-BALIAPANDA',
      toNode: 'N-PENTHAKATA',
      coordinates: [
        [polLat, polLon],
        [southBlockLat, southBlockLon],
        [params.lat, params.lon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(polLat, polLon, params.lat, params.lon) / 1000).toFixed(2)
      ),
      status: params.severity === 'low' ? 'degraded' : 'blocked',
      obstructionReason: 'Deep standing water blocking passenger vehicles',
      floodDepthCm: params.severity === 'critical' ? 145 : params.severity === 'severe' ? 105 : 55,
    },
    {
      id: 'RD-BLK-02',
      name: `${cityShort} East Connector`,
      fromNode: 'N-PENTHAKATA',
      toNode: 'N-MEDICAL-ROW',
      coordinates: [
        [params.lat, params.lon],
        [eastBlockLat, eastBlockLon],
        [fireLat, fireLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(params.lat, params.lon, fireLat, fireLon) / 1000).toFixed(2)
      ),
      status:
        params.severity === 'critical' || params.severity === 'severe'
          ? 'blocked'
          : 'degraded',
      obstructionReason: 'Road flooded with debris and stalled vehicles',
      floodDepthCm: params.severity === 'critical' ? 120 : 75,
    },
    {
      id: 'RD-DEG-01',
      name: `${cityShort} West Bypass`,
      fromNode: 'N-DEPOT-NDRF',
      toNode: 'N-BALIAPANDA',
      coordinates: [
        [depotLat, depotLon],
        [polLat, polLon],
      ],
      distanceKm: Number(
        (haversineDistanceMeters(depotLat, depotLon, polLat, polLon) / 1000).toFixed(2)
      ),
      status: 'degraded',
      obstructionReason: 'Shallow surface water (35 cm); drive carefully or use rescue boats',
      floodDepthCm: 35,
    },
  ];

  // Multi-ring translucent blue flood zones (normal roads stay visible underneath)
  const outerRadius =
    params.severity === 'critical'
      ? 1100
      : params.severity === 'severe'
      ? 850
      : params.severity === 'moderate'
      ? 600
      : 380;

  const [sec2Lat, sec2Lon] = offsetLatLon(params.lat, params.lon, -220, 340);
  const floodZones: FloodZonePolygon[] = [
    {
      id: 'FZ-RPT-OUTER',
      centerLat: params.lat,
      centerLon: params.lon,
      radiusM: outerRadius,
      severity: params.severity === 'critical' ? 'severe' : 'moderate',
      label: `${cityShort} Outer Flooded Area`,
    },
    {
      id: 'FZ-RPT-CORE',
      centerLat: params.lat,
      centerLon: params.lon,
      radiusM: Math.round(outerRadius * 0.52),
      severity: params.severity,
      label: `${cityShort} Deep Water Zone`,
    },
    {
      id: 'FZ-RPT-EXT',
      centerLat: sec2Lat,
      centerLon: sec2Lon,
      radiusM: Math.round(outerRadius * 0.45),
      severity: params.severity === 'low' ? 'low' : 'severe',
      label: `${cityShort} Lowland Waterlogging`,
    },
  ];

  const intrinsics = {
    focalLengthMm: 24,
    sensorWidthMm: 35.9,
    sensorHeightMm: 24.0,
    imageWidthPx: 3840,
    imageHeightPx: 2160,
    principalPointX: 1920,
    principalPointY: 1080,
  };

  const frames: UavTelemetryFrame[] =
    params.customFrames && params.customFrames.length > 0
      ? params.customFrames
      : [
          {
            frameId: 1,
            timestampSec: 0,
            isoTimestamp: nowIso,
            gnss: { lat: params.lat, lon: params.lon, altAglM: 120, hdop: 0.7 },
            attitude: { rollDeg: 0.4, pitchDeg: -87, yawDeg: 35 },
            intrinsics,
            groundSpeedMps: 14,
          },
          {
            frameId: 2,
            timestampSec: 2,
            isoTimestamp: nowIso,
            gnss: { lat: eastBlockLat, lon: eastBlockLon, altAglM: 122, hdop: 0.7 },
            attitude: { rollDeg: -0.6, pitchDeg: -86, yawDeg: 40 },
            intrinsics,
            groundSpeedMps: 14.2,
          },
          {
            frameId: 3,
            timestampSec: 4,
            isoTimestamp: nowIso,
            gnss: { lat: southBlockLat, lon: southBlockLon, altAglM: 119, hdop: 0.8 },
            attitude: { rollDeg: 0.8, pitchDeg: -85, yawDeg: 30 },
            intrinsics,
            groundSpeedMps: 13.9,
          },
          {
            frameId: 4,
            timestampSec: 6,
            isoTimestamp: nowIso,
            gnss: { lat: midNorthLat, lon: midNorthLon, altAglM: 124, hdop: 0.7 },
            attitude: { rollDeg: -0.4, pitchDeg: -88, yawDeg: 25 },
            intrinsics,
            groundSpeedMps: 14.5,
          },
        ];

  const basePop =
    params.severity === 'critical'
      ? 38
      : params.severity === 'severe'
      ? 24
      : params.severity === 'moderate'
      ? 12
      : 5;

  const rawDetections: RawDetectionInput[] =
    params.customDetections && params.customDetections.length > 0
      ? params.customDetections
      : [
          {
            id: 'RPT-DET-01',
            frameId: 1,
            object_class: 'flooded_zone',
            bounding_box: [1640, 880, 560, 400],
            confidence: 0.96,
            damage_severity: dmgSeverity,
            population_at_risk: basePop,
            ground_truth_lat: params.lat,
            ground_truth_lon: params.lon,
            sector_name: `${cityShort} Main Flood Zone`,
            notes: params.description || `Citizen flood report in ${params.locationName}`,
            timestamp: nowIso,
          },
          {
            id: 'RPT-DET-02',
            frameId: 1,
            object_class: 'person',
            bounding_box: [1890, 1020, 110, 120],
            confidence: 0.93,
            damage_severity: dmgSeverity,
            population_at_risk: params.observations.includes('people_trapped')
              ? Math.round(basePop * 1.4)
              : Math.round(basePop * 0.6),
            ground_truth_lat: params.lat,
            ground_truth_lon: params.lon,
            sector_name: `${cityShort} Main Flood Zone`,
            notes: params.observations.includes('people_trapped')
              ? 'Reported people trapped near flooded buildings'
              : 'Residents in affected neighborhood',
            timestamp: nowIso,
          },
          {
            id: 'RPT-DET-03',
            frameId: 2,
            object_class: 'blocked_road',
            bounding_box: [1760, 960, 320, 180],
            confidence: 0.92,
            damage_severity: dmgSeverity,
            population_at_risk: 0,
            ground_truth_lat: eastBlockLat,
            ground_truth_lon: eastBlockLon,
            sector_name: `${cityShort} East Connector`,
            notes: 'Waterlogged intersection blocking regular traffic',
            timestamp: nowIso,
          },
          {
            id: 'RPT-DET-04',
            frameId: 3,
            object_class: params.observations.includes('vehicles_stuck')
              ? 'vehicle'
              : 'damaged_building',
            bounding_box: [1810, 1000, 240, 190],
            confidence: 0.9,
            damage_severity: dmgSeverity,
            population_at_risk: 8,
            ground_truth_lat: southBlockLat,
            ground_truth_lon: southBlockLon,
            sector_name: `${cityShort} South Ward`,
            notes: 'Water entered ground-floor properties & vehicles stalled',
            timestamp: nowIso,
          },
          {
            id: 'RPT-DET-05',
            frameId: 4,
            object_class: 'damaged_building',
            bounding_box: [1740, 940, 280, 220],
            confidence: 0.89,
            damage_severity: params.severity === 'low' ? 'intact' : 'moderate',
            population_at_risk: 6,
            ground_truth_lat: midNorthLat,
            ground_truth_lon: midNorthLon,
            sector_name: `${cityShort} North Access`,
            notes: 'Safe corridor staging perimeter',
            timestamp: nowIso,
          },
        ];

  const peopleAtRisk =
    params.severity === 'critical'
      ? 3420
      : params.severity === 'severe'
      ? 1850
      : params.severity === 'moderate'
      ? 640
      : 140;

  const blockedRoadsCount = roads.filter((r) => r.status === 'blocked').length;
  const damagedBuildingsCount =
    params.severity === 'critical'
      ? 48
      : params.severity === 'severe'
      ? 24
      : params.severity === 'moderate'
      ? 9
      : 2;

  const recommendedAction =
    params.severity === 'critical' || params.severity === 'severe'
      ? `Evacuate residents from the red/deep-blue flood zone in ${cityShort} and move toward ${cityShort} Safe Relief Shelter via the green safe road.`
      : `Avoid flooded streets in ${cityShort}, monitor water levels, and keep the safe corridor to ${cityShort} General Hospital clear.`;

  return {
    missionName: `${cityShort} Flood Response — ${params.locationName}`,
    frames,
    rawDetections,
    roads,
    facilities,
    floodZones,
    reportSummary: {
      id: `RPT-${Date.now().toString(36).toUpperCase()}`,
      title: `${cityShort} Flood`,
      locationName: params.locationName,
      lat: params.lat,
      lon: params.lon,
      severity: params.severity,
      observations: params.observations,
      description: params.description,
      affectedAreaKm2: CITY_AREA_MULTIPLIER[params.severity],
      peopleAtRisk,
      blockedRoadsCount,
      damagedBuildingsCount,
      recommendedAction,
      reportedAt: nowIso,
      mediaFilename: params.mediaFilename,
      mediaKind: params.mediaKind,
      sha256: params.sha256,
    },
  };
}
