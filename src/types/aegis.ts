export type UserRole = 'Commander' | 'Analyst' | 'Field_Responder' | 'Viewer';

export interface SessionUser {
  id: string;
  name: string;
  callsign: string;
  role: UserRole;
  issuedAt: number;
  expiresAt: number;
  jti: string;
}

export type ObjectClass =
  | 'person'
  | 'vehicle'
  | 'damaged_building'
  | 'blocked_road'
  | 'flooded_zone';

export type DamageSeverity = 'intact' | 'moderate' | 'severe' | 'destroyed';

export type SensorLayerId =
  | 'optical_pre'
  | 'optical_post'
  | 'sar_flood'
  | 'hysis_hyperspectral';

export interface CameraIntrinsics {
  focalLengthMm: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  imageWidthPx: number;
  imageHeightPx: number;
  principalPointX?: number;
  principalPointY?: number;
}

export interface UavTelemetryFrame {
  frameId: number;
  timestampSec: number;
  isoTimestamp: string;
  gnss: {
    lat: number;
    lon: number;
    altAglM: number;
    hdop: number;
  };
  attitude: {
    rollDeg: number;
    pitchDeg: number;
    yawDeg: number;
  };
  intrinsics: CameraIntrinsics;
  groundSpeedMps: number;
}

export interface RawDetectionInput {
  id: string;
  frameId: number;
  object_class: ObjectClass;
  /** [x, y, width, height] in source image pixels */
  bounding_box: [number, number, number, number];
  confidence: number;
  damage_severity: DamageSeverity;
  population_at_risk?: number;
  ground_truth_lat?: number;
  ground_truth_lon?: number;
  sector_name?: string;
  notes?: string;
  timestamp: string;
}

export interface GeoreferencedDetection extends RawDetectionInput {
  latitude: number;
  longitude: number;
  estimated_range_m: number;
  gsd_cm_per_px: number;
  positional_error_m?: number;
  sector_name: string;
  validated_bounds: boolean;
}

export interface AccuracyMetrics {
  sampleCount: number;
  meanPositionalErrorM: number;
  rmseM: number;
  medianErrorM: number;
  p90ErrorM: number;
  maxErrorM: number;
  within10mTargetPct: number;
  meetsIsro10mTarget: boolean;
  meanGsdCm: number;
  errorBuckets: { range: string; count: number; targetLimit: boolean }[];
  frameErrors: {
    id: string;
    frameId: number;
    timestampSec: number;
    errorM: number;
    pitchDeg: number;
    altM: number;
    objectClass: ObjectClass;
  }[];
}

export interface RoadSegment {
  id: string;
  name: string;
  fromNode: string;
  toNode: string;
  coordinates: [number, number][];
  distanceKm: number;
  status: 'passable' | 'degraded' | 'blocked';
  obstructionReason?: string;
  floodDepthCm: number;
}

export interface CriticalFacility {
  id: string;
  name: string;
  type: 'hospital' | 'shelter' | 'helipad' | 'depot' | 'fire_station' | 'police';
  lat: number;
  lon: number;
  capacity: number;
  availableCapacity: number;
  status: 'operational' | 'strained' | 'offline';
  nodeId: string;
}

export type MapBaseMode = 'map' | 'satellite' | 'terrain';

export type FloodSeverityLevel = 'low' | 'moderate' | 'severe' | 'critical';

export type FloodObservationType =
  | 'roads_flooded'
  | 'buildings_damaged'
  | 'people_trapped'
  | 'vehicles_stuck'
  | 'water_in_houses'
  | 'other';

export interface FloodZonePolygon {
  id: string;
  centerLat: number;
  centerLon: number;
  radiusM: number;
  severity: FloodSeverityLevel;
  label: string;
}

export interface FloodReportSummary {
  id: string;
  title: string;
  locationName: string;
  lat: number;
  lon: number;
  severity: FloodSeverityLevel;
  observations: FloodObservationType[];
  description: string;
  affectedAreaKm2: number;
  peopleAtRisk: number;
  blockedRoadsCount: number;
  damagedBuildingsCount: number;
  nearestHospitalName: string;
  nearestHospitalKm: number;
  nearestShelterName: string;
  nearestShelterKm: number;
  recommendedAction: string;
  reportedAt: string;
  mediaFilename?: string;
  mediaKind?: string;
  sha256?: string;
}

export type EdgeGpuProfile = 'tensorrt_int8' | 'onnx_fp16' | 'pytorch_fp32';

export interface EdgeGpuStatus {
  device: string;
  profile: EdgeGpuProfile;
  quantizationLabel: string;
  fps: number;
  latencyMs: number;
  gpuUtilPct: number;
  vramUsedGb: number;
  vramTotalGb: number;
  confidenceThreshold: number;
  activeDetectionsCount: number;
}

export type AgentId =
  | 'image_interpretation'
  | 'damage_analysis'
  | 'spatial_reasoning'
  | 'prioritisation'
  | 'emergency_response';

export interface AgentStepTrace {
  agentId: AgentId;
  agentName: string;
  stepOrder: number;
  status: 'completed' | 'warning' | 'blocked';
  durationMs: number;
  confidence: number;
  guardrailVerified: boolean;
  summary: string;
  structuredOutput: Record<string, unknown>;
  reasoningBullets: string[];
  timestamp: string;
}

export interface DispatchRecommendation {
  id: string;
  priorityRank: number;
  urgencyTier: 'CRITICAL' | 'MODERATE' | 'LOW';
  urgencyScore: number;
  targetZone: string;
  targetLat: number;
  targetLon: number;
  affectedPopulation: number;
  severity: DamageSeverity;
  recommendedUnit: string;
  equipment: string[];
  routeMode: 'ground_convoy' | 'amphibious_boat' | 'helicopter_airlift';
  routeNodeIds: string[];
  routeCoordinates: [number, number][];
  routeDistanceKm: number;
  etaMinutes: number;
  destinationFacility: string;
  whyThisPriority: string[];
  status: 'pending_approval' | 'approved' | 'acknowledged';
  approvedBy?: string;
  approvedAt?: string;
}

export type AuditAction =
  | 'AUTH_LOGIN'
  | 'AUTH_FAILED'
  | 'AUTH_LOGOUT'
  | 'DATA_INGEST'
  | 'DEMO_LOADED'
  | 'FLOOD_REPORTED'
  | 'AGENT_RUN_COMPLETED'
  | 'DISPATCH_APPROVED'
  | 'DISPATCH_ACKNOWLEDGED'
  | 'EXPORT_GEOJSON'
  | 'EXPORT_CSV'
  | 'RBAC_DENIED'
  | 'SECURITY_BLOCKED'
  | 'RATE_LIMIT_HIT';

export interface AuditEvent {
  id: string;
  seq: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'Anonymous';
  action: AuditAction;
  resource: string;
  status: 'ALLOWED' | 'DENIED' | 'BLOCKED';
  details: string;
  payloadSha256: string;
  prevHash: string;
  entryHash: string;
}

export interface SatelliteLayerMeta {
  id: SensorLayerId;
  name: string;
  sensor: string;
  acquisitionTime: string;
  resolutionM: number;
  cloudCoverPct: number;
  bounds: [[number, number], [number, number]];
  description: string;
}

export interface MissionStateSnapshot {
  missionId: string;
  missionName: string;
  agencyBanner: string;
  sectorCenter: [number, number];
  telemetrySha256: string;
  lastUpdated: string;
  isDemoActive: boolean;
  frames: UavTelemetryFrame[];
  detections: GeoreferencedDetection[];
  accuracy: AccuracyMetrics;
  roads: RoadSegment[];
  facilities: CriticalFacility[];
  satelliteLayers: SatelliteLayerMeta[];
  agentTrace: AgentStepTrace[];
  dispatches: DispatchRecommendation[];
  edgeGpu: EdgeGpuStatus;
  activeFloodReport: FloodReportSummary;
  floodZones: FloodZonePolygon[];
  guardrailStats: {
    sanitizedInputs: number;
    blockedInjections: number;
    schemaValidationsPassed: number;
    boundsClamped: number;
  };
}
