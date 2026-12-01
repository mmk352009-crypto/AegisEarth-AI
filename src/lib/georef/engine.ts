import {
  AccuracyMetrics,
  GeoreferencedDetection,
  RawDetectionInput,
  UavTelemetryFrame,
} from '@/types/aegis';

const WGS84_A = 6378137.0;
const WGS84_E2 = 0.00669437999014;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export interface GeoProjectionResult {
  latitude: number;
  longitude: number;
  deltaNorthM: number;
  deltaEastM: number;
  estimatedRangeM: number;
  gsdCmPerPx: number;
  validatedBounds: boolean;
}

/**
 * Clamp and verify WGS84 coordinate validity to prevent map rendering crashes
 * or out-of-range geospatial injection.
 */
export function clampCoordinates(lat: number, lon: number): {
  lat: number;
  lon: number;
  clamped: boolean;
} {
  const validLat = Number.isFinite(lat) ? Math.max(-89.9, Math.min(89.9, lat)) : 0;
  const validLon = Number.isFinite(lon) ? Math.max(-180, Math.min(180, lon)) : 0;
  return {
    lat: Number(validLat.toFixed(7)),
    lon: Number(validLon.toFixed(7)),
    clamped: validLat !== lat || validLon !== lon,
  };
}

/**
 * Compute exact Haversine surface distance in metres between two WGS84 points.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const rLat1 = lat1 * DEG_TO_RAD;
  const rLat2 = lat2 * DEG_TO_RAD;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return 6371000 * c;
}

/**
 * Photogrammetric ray-ground intersection from UAV GNSS + IMU attitude + camera intrinsics.
 * Convention:
 *  - pitchDeg = -90 is straight nadir downward; -60 pitches 30 deg forward.
 *  - rollDeg = 0 is wings level; positive rolls right wing down.
 *  - yawDeg = clockwise heading from True North (0 = N, 90 = E).
 */
export function projectPixelToGround(
  frame: UavTelemetryFrame,
  pixelX: number,
  pixelY: number
): GeoProjectionResult {
  const { intrinsics, attitude, gnss } = frame;
  const cx = intrinsics.principalPointX ?? intrinsics.imageWidthPx / 2;
  const cy = intrinsics.principalPointY ?? intrinsics.imageHeightPx / 2;

  const pixelPitchX = intrinsics.sensorWidthMm / intrinsics.imageWidthPx;
  const pixelPitchY = intrinsics.sensorHeightMm / intrinsics.imageHeightPx;

  // Camera normalized focal-plane ray
  const xCam = ((pixelX - cx) * pixelPitchX) / intrinsics.focalLengthMm;
  const yCam = ((pixelY - cy) * pixelPitchY) / intrinsics.focalLengthMm;
  const zCam = 1.0;

  // Map camera axes to nadir-aligned local frame (top of image -> forward/North, right -> East, boresight -> Down)
  const n0 = -yCam;
  const e0 = xCam;
  const d0 = zCam;

  // Apply Roll around forward axis
  const rollRad = attitude.rollDeg * DEG_TO_RAD;
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  const n1 = n0;
  const e1 = e0 * cosR - d0 * sinR;
  const d1 = e0 * sinR + d0 * cosR;

  // Apply forward Pitch tilt from nadir (alpha = pitchDeg + 90)
  const alphaRad = (attitude.pitchDeg + 90) * DEG_TO_RAD;
  const cosP = Math.cos(alphaRad);
  const sinP = Math.sin(alphaRad);
  const n2 = n1 * cosP + d1 * sinP;
  const e2 = e1;
  const d2 = -n1 * sinP + d1 * cosP;

  // Rotate by Yaw clockwise from True North into NED frame
  const yawRad = attitude.yawDeg * DEG_TO_RAD;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const dNorth = n2 * cosY - e2 * sinY;
  const dEast = n2 * sinY + e2 * cosY;
  const dDown = Math.max(d2, 0.08); // Prevent horizon singularity

  const altAgl = Math.max(5, gnss.altAglM);
  const t = altAgl / dDown;
  const deltaNorthM = t * dNorth;
  const deltaEastM = t * dEast;
  const estimatedRangeM = t * Math.sqrt(dNorth * dNorth + dEast * dEast + dDown * dDown);

  // WGS84 ellipsoid curvature radii at UAV latitude
  const lat0Rad = gnss.lat * DEG_TO_RAD;
  const sinLat = Math.sin(lat0Rad);
  const w = Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const rMeridional = (WGS84_A * (1 - WGS84_E2)) / (w * w * w);
  const rPrimeVertical = WGS84_A / w;

  const rawLat = gnss.lat + (deltaNorthM / rMeridional) * RAD_TO_DEG;
  const rawLon =
    gnss.lon + (deltaEastM / (rPrimeVertical * Math.cos(lat0Rad))) * RAD_TO_DEG;

  const safeCoords = clampCoordinates(rawLat, rawLon);
  const gsdCmPerPx =
    ((estimatedRangeM * pixelPitchX) / intrinsics.focalLengthMm) * 100;

  return {
    latitude: safeCoords.lat,
    longitude: safeCoords.lon,
    deltaNorthM: Number(deltaNorthM.toFixed(2)),
    deltaEastM: Number(deltaEastM.toFixed(2)),
    estimatedRangeM: Number(estimatedRangeM.toFixed(2)),
    gsdCmPerPx: Number(gsdCmPerPx.toFixed(2)),
    validatedBounds: !safeCoords.clamped,
  };
}

/**
 * Inverse projection helper useful for verifying synthetic ground truth calibration
 * or rendering projected ground markers back into pixel coordinates.
 */
export function georeferenceDetections(
  frames: UavTelemetryFrame[],
  rawDetections: RawDetectionInput[]
): {
  detections: GeoreferencedDetection[];
  accuracy: AccuracyMetrics;
  boundsClampedCount: number;
} {
  const frameMap = new Map<number, UavTelemetryFrame>();
  for (const frame of frames) {
    frameMap.set(frame.frameId, frame);
  }

  let boundsClampedCount = 0;
  const detections: GeoreferencedDetection[] = rawDetections.map((det) => {
    const frame = frameMap.get(det.frameId) ?? frames[0];
    const [bx, by, bw, bh] = det.bounding_box;
    const centerX = bx + bw / 2;
    const centerY = by + bh / 2;

    const proj = projectPixelToGround(frame, centerX, centerY);
    if (!proj.validatedBounds) {
      boundsClampedCount += 1;
    }

    let positionalErrorM: number | undefined;
    if (
      typeof det.ground_truth_lat === 'number' &&
      typeof det.ground_truth_lon === 'number'
    ) {
      positionalErrorM = Number(
        haversineDistanceMeters(
          proj.latitude,
          proj.longitude,
          det.ground_truth_lat,
          det.ground_truth_lon
        ).toFixed(2)
      );
    }

    return {
      ...det,
      latitude: proj.latitude,
      longitude: proj.longitude,
      estimated_range_m: proj.estimatedRangeM,
      gsd_cm_per_px: proj.gsdCmPerPx,
      positional_error_m: positionalErrorM,
      sector_name: det.sector_name ?? `Sector-${String((det.frameId % 4) + 1).padStart(2, '0')}`,
      validated_bounds: proj.validatedBounds,
    };
  });

  const accuracy = computeAccuracyMetrics(frames, detections);
  return { detections, accuracy, boundsClampedCount };
}

export function computeAccuracyMetrics(
  frames: UavTelemetryFrame[],
  detections: GeoreferencedDetection[]
): AccuracyMetrics {
  const frameMap = new Map<number, UavTelemetryFrame>(
    frames.map((f) => [f.frameId, f])
  );

  const evaluated = detections.filter(
    (d) => typeof d.positional_error_m === 'number'
  );

  if (evaluated.length === 0) {
    return {
      sampleCount: 0,
      meanPositionalErrorM: 0,
      rmseM: 0,
      medianErrorM: 0,
      p90ErrorM: 0,
      maxErrorM: 0,
      within10mTargetPct: 100,
      meetsIsro10mTarget: true,
      meanGsdCm: 0,
      errorBuckets: [
        { range: '0-2m', count: 0, targetLimit: true },
        { range: '2-4m', count: 0, targetLimit: true },
        { range: '4-6m', count: 0, targetLimit: true },
        { range: '6-8m', count: 0, targetLimit: true },
        { range: '8-10m', count: 0, targetLimit: true },
        { range: '>10m', count: 0, targetLimit: false },
      ],
      frameErrors: [],
    };
  }

  const errors = evaluated.map((d) => d.positional_error_m as number);
  const sorted = [...errors].sort((a, b) => a - b);
  const sum = errors.reduce((acc, v) => acc + v, 0);
  const sqSum = errors.reduce((acc, v) => acc + v * v, 0);
  const meanPositionalErrorM = Number((sum / errors.length).toFixed(2));
  const rmseM = Number(Math.sqrt(sqSum / errors.length).toFixed(2));
  const medianErrorM = Number(
    sorted[Math.floor(sorted.length / 2)].toFixed(2)
  );
  const p90Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9));
  const p90ErrorM = Number(sorted[p90Idx].toFixed(2));
  const maxErrorM = Number(sorted[sorted.length - 1].toFixed(2));
  const within10mCount = errors.filter((e) => e <= 10.0).length;
  const within10mTargetPct = Number(
    ((within10mCount / errors.length) * 100).toFixed(1)
  );
  const meanGsdCm = Number(
    (
      evaluated.reduce((acc, d) => acc + d.gsd_cm_per_px, 0) / evaluated.length
    ).toFixed(2)
  );

  const buckets = [
    { range: '0-2m', min: 0, max: 2, targetLimit: true },
    { range: '2-4m', min: 2, max: 4, targetLimit: true },
    { range: '4-6m', min: 4, max: 6, targetLimit: true },
    { range: '6-8m', min: 6, max: 8, targetLimit: true },
    { range: '8-10m', min: 8, max: 10.0001, targetLimit: true },
    { range: '>10m', min: 10.0001, max: Infinity, targetLimit: false },
  ];

  const errorBuckets = buckets.map((b) => ({
    range: b.range,
    count: errors.filter((e) => e >= b.min && e < b.max).length,
    targetLimit: b.targetLimit,
  }));

  const frameErrors = evaluated.map((d) => {
    const f = frameMap.get(d.frameId) ?? frames[0];
    return {
      id: d.id,
      frameId: d.frameId,
      timestampSec: f ? f.timestampSec : 0,
      errorM: d.positional_error_m as number,
      pitchDeg: f ? f.attitude.pitchDeg : -90,
      altM: f ? f.gnss.altAglM : 120,
      objectClass: d.object_class,
    };
  });

  return {
    sampleCount: evaluated.length,
    meanPositionalErrorM,
    rmseM,
    medianErrorM,
    p90ErrorM,
    maxErrorM,
    within10mTargetPct,
    meetsIsro10mTarget: meanPositionalErrorM <= 10.0,
    meanGsdCm,
    errorBuckets,
    frameErrors,
  };
}
