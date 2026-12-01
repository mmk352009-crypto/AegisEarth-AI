import { runMultiAgentPipeline } from '@/lib/agents/orchestrator';
import {
  DEMO_AGENCY_BANNER,
  DEMO_FACILITIES,
  DEMO_FLOOD_REPORT,
  DEMO_FLOOD_ZONES,
  DEMO_MISSION_ID,
  DEMO_MISSION_NAME,
  DEMO_RAW_DETECTIONS,
  DEMO_ROADS,
  DEMO_SATELLITE_LAYERS,
  DEMO_SECTOR_CENTER,
  DEMO_UAV_FRAMES,
} from '@/lib/demo/cycloneDemoData';
import { georeferenceDetections, haversineDistanceMeters } from '@/lib/georef/engine';
import { generateRegionalFloodScenario } from '@/lib/mission/floodScenario';
import { appendAuditEvent, sha256Hex } from '@/lib/security/audit';
import { neutralizeCsvCell } from '@/lib/security/validation';
import {
  CriticalFacility,
  EdgeGpuProfile,
  FloodObservationType,
  FloodReportSummary,
  FloodSeverityLevel,
  FloodZonePolygon,
  GeoreferencedDetection,
  MissionStateSnapshot,
  RawDetectionInput,
  RoadSegment,
  SessionUser,
  UavTelemetryFrame,
} from '@/types/aegis';

interface InternalMissionStore {
  snapshot: MissionStateSnapshot;
  rawDetections: RawDetectionInput[];
}

const globalForMission = globalThis as unknown as {
  __aegisMissionStore?: InternalMissionStore;
};

function buildMissionState(params: {
  missionId: string;
  missionName: string;
  isDemoActive: boolean;
  frames: UavTelemetryFrame[];
  rawDetections: RawDetectionInput[];
  roads: RoadSegment[];
  facilities: CriticalFacility[];
  floodZones: FloodZonePolygon[];
  activeFloodReport: FloodReportSummary;
  telemetrySha256: string;
  confidenceThreshold: number;
  edgeProfile: EdgeGpuProfile;
  operatorDirective?: string;
  priorStats?: MissionStateSnapshot['guardrailStats'];
}): InternalMissionStore {
  const { detections, accuracy, boundsClampedCount } = georeferenceDetections(
    params.frames,
    params.rawDetections
  );

  const pipeline = runMultiAgentPipeline({
    detections,
    roads: params.roads,
    facilities: params.facilities,
    confidenceThreshold: params.confidenceThreshold,
    edgeProfile: params.edgeProfile,
    operatorDirective: params.operatorDirective,
  });

  const centerLat =
    detections.length > 0
      ? Number(
          (
            detections.reduce((acc, d) => acc + d.latitude, 0) / detections.length
          ).toFixed(5)
        )
      : DEMO_SECTOR_CENTER[0];
  const centerLon =
    detections.length > 0
      ? Number(
          (
            detections.reduce((acc, d) => acc + d.longitude, 0) /
            detections.length
          ).toFixed(5)
        )
      : DEMO_SECTOR_CENTER[1];

  const prev = params.priorStats ?? {
    sanitizedInputs: 0,
    blockedInjections: 0,
    schemaValidationsPassed: 0,
    boundsClamped: 0,
  };

  const snapshot: MissionStateSnapshot = {
    missionId: params.missionId,
    missionName: params.missionName,
    agencyBanner: DEMO_AGENCY_BANNER,
    sectorCenter: params.isDemoActive ? DEMO_SECTOR_CENTER : [centerLat, centerLon],
    telemetrySha256: params.telemetrySha256,
    lastUpdated: new Date().toISOString(),
    isDemoActive: params.isDemoActive,
    frames: params.frames,
    detections,
    accuracy,
    roads: params.roads,
    facilities: params.facilities,
    satelliteLayers: DEMO_SATELLITE_LAYERS,
    agentTrace: pipeline.agentTrace,
    dispatches: pipeline.dispatches,
    edgeGpu: pipeline.edgeGpu,
    activeFloodReport: params.activeFloodReport,
    floodZones: params.floodZones,
    guardrailStats: {
      sanitizedInputs: prev.sanitizedInputs + pipeline.sanitizedCount,
      blockedInjections: prev.blockedInjections + pipeline.blockedInjections,
      schemaValidationsPassed:
        prev.schemaValidationsPassed + pipeline.schemaValidationsPassed,
      boundsClamped: prev.boundsClamped + boundsClampedCount,
    },
  };

  return {
    snapshot,
    rawDetections: params.rawDetections,
  };
}

function getOrInitStore(): InternalMissionStore {
  if (globalForMission.__aegisMissionStore) {
    return globalForMission.__aegisMissionStore;
  }
  const canonicalPayload = JSON.stringify({
    frames: DEMO_UAV_FRAMES,
    detections: DEMO_RAW_DETECTIONS,
  });
  const store = buildMissionState({
    missionId: DEMO_MISSION_ID,
    missionName: DEMO_MISSION_NAME,
    isDemoActive: true,
    frames: DEMO_UAV_FRAMES,
    rawDetections: DEMO_RAW_DETECTIONS,
    roads: DEMO_ROADS,
    facilities: DEMO_FACILITIES,
    floodZones: DEMO_FLOOD_ZONES,
    activeFloodReport: DEMO_FLOOD_REPORT,
    telemetrySha256: sha256Hex(canonicalPayload),
    confidenceThreshold: 0.55,
    edgeProfile: 'tensorrt_int8',
  });
  globalForMission.__aegisMissionStore = store;

  appendAuditEvent({
    actorId: 'system-boot',
    actorName: 'AegisEarth Mission Controller',
    actorRole: 'Commander',
    action: 'DEMO_LOADED',
    resource: DEMO_MISSION_ID,
    status: 'ALLOWED',
    details: `Initialized Cyclone Vayu-Shakti demo baseline (${store.snapshot.detections.length} detections, MPE ${store.snapshot.accuracy.meanPositionalErrorM}m).`,
    payloadForDigest: canonicalPayload,
  });

  return store;
}

export function getMissionSnapshot(): MissionStateSnapshot {
  return getOrInitStore().snapshot;
}

export function reloadDemoMission(
  actor: SessionUser,
  confidenceThreshold = 0.55,
  edgeProfile: EdgeGpuProfile = 'tensorrt_int8'
): MissionStateSnapshot {
  const canonicalPayload = JSON.stringify({
    frames: DEMO_UAV_FRAMES,
    detections: DEMO_RAW_DETECTIONS,
  });
  const digest = sha256Hex(canonicalPayload);
  const current = getOrInitStore();

  const updated = buildMissionState({
    missionId: DEMO_MISSION_ID,
    missionName: DEMO_MISSION_NAME,
    isDemoActive: true,
    frames: DEMO_UAV_FRAMES,
    rawDetections: DEMO_RAW_DETECTIONS,
    roads: DEMO_ROADS,
    facilities: DEMO_FACILITIES,
    floodZones: DEMO_FLOOD_ZONES,
    activeFloodReport: DEMO_FLOOD_REPORT,
    telemetrySha256: digest,
    confidenceThreshold,
    edgeProfile,
    priorStats: current.snapshot.guardrailStats,
  });
  globalForMission.__aegisMissionStore = updated;

  appendAuditEvent({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'DEMO_LOADED',
    resource: DEMO_MISSION_ID,
    status: 'ALLOWED',
    details: `1-Click Live Cyclone/Flood Demo triggered (${updated.snapshot.detections.length} detections georeferenced; MPE ${updated.snapshot.accuracy.meanPositionalErrorM}m).`,
    payloadForDigest: canonicalPayload,
  });

  return updated.snapshot;
}

export function ingestTelemetryMission(params: {
  actor: SessionUser;
  missionName?: string;
  frames: UavTelemetryFrame[];
  detections: RawDetectionInput[];
  rawPayloadBytes: Uint8Array | string;
  sourceLabel: string;
}): MissionStateSnapshot {
  const current = getOrInitStore();
  const digest = sha256Hex(params.rawPayloadBytes);

  const updated = buildMissionState({
    missionId: `ISRO-ING-${Date.now().toString(36).toUpperCase()}`,
    missionName: params.missionName?.trim() || `Custom Telemetry: ${params.sourceLabel}`,
    isDemoActive: false,
    frames: params.frames,
    rawDetections: params.detections,
    roads: current.snapshot.roads,
    facilities: current.snapshot.facilities,
    floodZones: current.snapshot.floodZones,
    activeFloodReport: current.snapshot.activeFloodReport,
    telemetrySha256: digest,
    confidenceThreshold: current.snapshot.edgeGpu.confidenceThreshold,
    edgeProfile: current.snapshot.edgeGpu.profile,
    priorStats: current.snapshot.guardrailStats,
  });
  globalForMission.__aegisMissionStore = updated;

  appendAuditEvent({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'DATA_INGEST',
    resource: params.sourceLabel,
    status: 'ALLOWED',
    details: `Ingested ${params.frames.length} UAV frame(s) & ${params.detections.length} detection(s). SHA-256 verified: ${digest.slice(0, 16)}...`,
    payloadForDigest: params.rawPayloadBytes,
  });

  return updated.snapshot;
}

export function runAgentsOnCurrentMission(params: {
  actor: SessionUser;
  confidenceThreshold: number;
  edgeProfile: EdgeGpuProfile;
  operatorDirective?: string;
}): MissionStateSnapshot {
  const current = getOrInitStore();
  const updated = buildMissionState({
    missionId: current.snapshot.missionId,
    missionName: current.snapshot.missionName,
    isDemoActive: current.snapshot.isDemoActive,
    frames: current.snapshot.frames,
    rawDetections: current.rawDetections,
    roads: current.snapshot.roads,
    facilities: current.snapshot.facilities,
    floodZones: current.snapshot.floodZones,
    activeFloodReport: current.snapshot.activeFloodReport,
    telemetrySha256: current.snapshot.telemetrySha256,
    confidenceThreshold: params.confidenceThreshold,
    edgeProfile: params.edgeProfile,
    operatorDirective: params.operatorDirective,
    priorStats: current.snapshot.guardrailStats,
  });
  globalForMission.__aegisMissionStore = updated;

  appendAuditEvent({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'AGENT_RUN_COMPLETED',
    resource: updated.snapshot.missionId,
    status: 'ALLOWED',
    details: `Executed 5-agent pipeline (${params.edgeProfile}, conf >= ${params.confidenceThreshold}); generated ${updated.snapshot.dispatches.length} dispatch plans.`,
    payloadForDigest: JSON.stringify(updated.snapshot.agentTrace),
  });

  return updated.snapshot;
}

export function updateDispatchStatus(params: {
  actor: SessionUser;
  dispatchId: string;
  action: 'approve' | 'acknowledge';
  operatorNotes?: string;
}): { snapshot: MissionStateSnapshot; found: boolean } {
  const current = getOrInitStore();
  const target = current.snapshot.dispatches.find(
    (d) => d.id === params.dispatchId
  );
  if (!target) {
    return { snapshot: current.snapshot, found: false };
  }

  target.status = params.action === 'approve' ? 'approved' : 'acknowledged';
  if (params.action === 'approve') {
    target.approvedBy = `${params.actor.name} (${params.actor.callsign})`;
    target.approvedAt = new Date().toISOString();
  }
  current.snapshot.lastUpdated = new Date().toISOString();

  appendAuditEvent({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action:
      params.action === 'approve'
        ? 'DISPATCH_APPROVED'
        : 'DISPATCH_ACKNOWLEDGED',
    resource: `${params.dispatchId} (${target.targetZone})`,
    status: 'ALLOWED',
    details: `${params.action === 'approve' ? 'Approved' : 'Acknowledged'} ${target.recommendedUnit} via ${target.routeMode}${
      params.operatorNotes ? ` — Note: ${params.operatorNotes.slice(0, 120)}` : ''
    }`,
    payloadForDigest: JSON.stringify(target),
  });

  return { snapshot: current.snapshot, found: true };
}

export function submitFloodReportMission(params: {
  actor: SessionUser | null;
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
  rawPayloadForHash: string | Uint8Array;
}): MissionStateSnapshot {
  const current = getOrInitStore();
  const digest = sha256Hex(params.rawPayloadForHash);

  const scenario = generateRegionalFloodScenario({
    lat: params.lat,
    lon: params.lon,
    locationName: params.locationName,
    severity: params.severity,
    observations: params.observations,
    description: params.description,
    customDetections: params.customDetections,
    customFrames: params.customFrames,
    mediaFilename: params.mediaFilename,
    mediaKind: params.mediaKind,
    sha256: digest,
  });

  const hospitals = scenario.facilities.filter((f) => f.type === 'hospital');
  const shelters = scenario.facilities.filter((f) => f.type === 'shelter');
  const nearestHosp = hospitals[0] ?? scenario.facilities[0];
  const nearestShel = shelters[0] ?? scenario.facilities[0];

  const activeFloodReport: FloodReportSummary = {
    ...scenario.reportSummary,
    nearestHospitalName: nearestHosp.name,
    nearestHospitalKm: Number(
      (
        haversineDistanceMeters(params.lat, params.lon, nearestHosp.lat, nearestHosp.lon) /
        1000
      ).toFixed(1)
    ),
    nearestShelterName: nearestShel.name,
    nearestShelterKm: Number(
      (
        haversineDistanceMeters(params.lat, params.lon, nearestShel.lat, nearestShel.lon) /
        1000
      ).toFixed(1)
    ),
  };

  const updated = buildMissionState({
    missionId: activeFloodReport.id,
    missionName: scenario.missionName,
    isDemoActive: false,
    frames: scenario.frames,
    rawDetections: scenario.rawDetections,
    roads: scenario.roads,
    facilities: scenario.facilities,
    floodZones: scenario.floodZones,
    activeFloodReport,
    telemetrySha256: digest,
    confidenceThreshold: current.snapshot.edgeGpu.confidenceThreshold,
    edgeProfile: current.snapshot.edgeGpu.profile,
    operatorDirective: params.description,
    priorStats: current.snapshot.guardrailStats,
  });
  updated.snapshot.sectorCenter = [params.lat, params.lon];
  globalForMission.__aegisMissionStore = updated;

  appendAuditEvent({
    actorId: params.actor?.id ?? 'citizen-reporter',
    actorName: params.actor?.name ?? 'Public Flood Reporter',
    actorRole: params.actor?.role ?? 'Viewer',
    action: 'FLOOD_REPORTED',
    resource: `${activeFloodReport.title} (${params.lat.toFixed(4)}, ${params.lon.toFixed(4)})`,
    status: 'ALLOWED',
    details: `Submitted ${params.severity.toUpperCase()} flood report at ${params.locationName}. AI assessed ${activeFloodReport.affectedAreaKm2} km² area & ${activeFloodReport.peopleAtRisk} people at risk.`,
    payloadForDigest: params.rawPayloadForHash,
  });

  return updated.snapshot;
}

export function buildDetectionsGeoJson(
  actor: SessionUser,
  confidenceMin?: number
): string {
  const snapshot = getOrInitStore().snapshot;
  const threshold = confidenceMin ?? snapshot.edgeGpu.confidenceThreshold;
  const filtered: GeoreferencedDetection[] = snapshot.detections.filter(
    (d) => d.confidence >= threshold
  );

  const fc = {
    type: 'FeatureCollection',
    metadata: {
      missionId: snapshot.missionId,
      missionName: snapshot.missionName,
      telemetrySha256: snapshot.telemetrySha256,
      meanPositionalErrorM: snapshot.accuracy.meanPositionalErrorM,
      exportedAt: new Date().toISOString(),
      exportedBy: `${actor.name} (${actor.role})`,
    },
    features: filtered.map((d) => ({
      type: 'Feature',
      id: d.id,
      geometry: {
        type: 'Point',
        coordinates: [d.longitude, d.latitude],
      },
      properties: {
        id: d.id,
        frameId: d.frameId,
        object_class: d.object_class,
        bounding_box: d.bounding_box,
        latitude: d.latitude,
        longitude: d.longitude,
        damage_severity: d.damage_severity,
        confidence: d.confidence,
        timestamp: d.timestamp,
        positional_error_m: d.positional_error_m ?? null,
        sector_name: d.sector_name,
      },
    })),
  };

  const jsonString = JSON.stringify(fc, null, 2);
  appendAuditEvent({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'EXPORT_GEOJSON',
    resource: `${snapshot.missionId}.geojson`,
    status: 'ALLOWED',
    details: `Exported ${filtered.length} georeferenced detection features (conf >= ${threshold}).`,
    payloadForDigest: jsonString,
  });

  return jsonString;
}

export function buildDetectionsCsv(
  actor: SessionUser,
  confidenceMin?: number
): string {
  const snapshot = getOrInitStore().snapshot;
  const threshold = confidenceMin ?? snapshot.edgeGpu.confidenceThreshold;
  const filtered = snapshot.detections.filter((d) => d.confidence >= threshold);

  const header = [
    'id',
    'object_class',
    'bounding_box',
    'latitude',
    'longitude',
    'damage_severity',
    'confidence',
    'timestamp',
    'positional_error_m',
    'sector_name',
  ].join(',');

  const rows = filtered.map((d) =>
    [
      neutralizeCsvCell(d.id),
      neutralizeCsvCell(d.object_class),
      neutralizeCsvCell(JSON.stringify(d.bounding_box)),
      neutralizeCsvCell(d.latitude),
      neutralizeCsvCell(d.longitude),
      neutralizeCsvCell(d.damage_severity),
      neutralizeCsvCell(d.confidence),
      neutralizeCsvCell(d.timestamp),
      neutralizeCsvCell(d.positional_error_m ?? ''),
      neutralizeCsvCell(d.sector_name),
    ].join(',')
  );

  const csvString = [header, ...rows].join('\r\n');
  appendAuditEvent({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'EXPORT_CSV',
    resource: `${snapshot.missionId}.csv`,
    status: 'ALLOWED',
    details: `Exported ${filtered.length} CSV detection records with OWASP formula neutralization.`,
    payloadForDigest: csvString,
  });

  return csvString;
}
