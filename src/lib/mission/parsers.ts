import { sanitizeAgentInput } from '@/lib/security/aiGuardrails';
import {
  assertNoPrototypePollution,
  DAMAGE_SEVERITIES,
  GeoJsonCollectionSchema,
  OBJECT_CLASSES,
  TelemetryIngestionPayloadSchema,
  validateCoordinatePair,
} from '@/lib/security/validation';
import {
  DamageSeverity,
  ObjectClass,
  RawDetectionInput,
  UavTelemetryFrame,
} from '@/types/aegis';

export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function buildSynthesizedFrameForPoint(
  lat: number,
  lon: number,
  frameId = 1
): UavTelemetryFrame {
  return {
    frameId,
    timestampSec: (frameId - 1) * 1.5,
    isoTimestamp: new Date().toISOString(),
    gnss: { lat, lon, altAglM: 120, hdop: 0.8 },
    attitude: { rollDeg: 0, pitchDeg: -90, yawDeg: 0 },
    intrinsics: {
      focalLengthMm: 24,
      sensorWidthMm: 35.9,
      sensorHeightMm: 24.0,
      imageWidthPx: 3840,
      imageHeightPx: 2160,
      principalPointX: 1920,
      principalPointY: 1080,
    },
    groundSpeedMps: 14.0,
  };
}

export function parseSafeCsvRows(csvText: string): {
  detections: RawDetectionInput[];
  frames: UavTelemetryFrame[];
  neutralizedFormulas: number;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include header row and at least 1 data row.');
  }
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  let neutralizedFormulas = 0;
  const detections: RawDetectionInput[] = [];
  const frames: UavTelemetryFrame[] = [];

  for (let i = 1; i < Math.min(lines.length, 501); i++) {
    const rawCells = splitCsvLine(lines[i]);
    const cells = rawCells.map((c) => {
      const stripped = c.trim();
      if (/^[=+\-@\t\r]/.test(stripped) && Number.isNaN(Number(stripped))) {
        neutralizedFormulas += 1;
        return stripped.replace(/^[=+\-@\t\r]+/, '');
      }
      return stripped;
    });

    const rawClass = (cells[idx('object_class')] ?? 'damaged_building') as ObjectClass;
    const objClass: ObjectClass = OBJECT_CLASSES.includes(rawClass)
      ? rawClass
      : 'damaged_building';
    const rawSev = (cells[idx('damage_severity')] ?? 'moderate') as DamageSeverity;
    const sev: DamageSeverity = DAMAGE_SEVERITIES.includes(rawSev) ? rawSev : 'moderate';
    const lat = Number(cells[idx('latitude')]);
    const lon = Number(cells[idx('longitude')]);
    const conf = Number(cells[idx('confidence')] ?? 0.85);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -89.9 ||
      lat > 89.9 ||
      lon < -180 ||
      lon > 180
    ) {
      continue;
    }

    const frameId = detections.length + 1;
    frames.push(buildSynthesizedFrameForPoint(lat, lon, frameId));
    detections.push({
      id: sanitizeAgentInput(cells[idx('id')] || `CSV-${i}`, 32).sanitizedText || `CSV-${i}`,
      frameId,
      object_class: objClass,
      bounding_box: [1820, 980, 180, 140],
      confidence: Number.isFinite(conf) ? Math.max(0.1, Math.min(1, conf)) : 0.85,
      damage_severity: sev,
      population_at_risk: objClass === 'person' ? 8 : 2,
      ground_truth_lat: lat,
      ground_truth_lon: lon,
      sector_name:
        sanitizeAgentInput(cells[idx('sector_name')] || `CSV Sector ${i}`, 60).sanitizedText ||
        `CSV Sector ${i}`,
      notes: `Imported via validated CSV row #${i}`,
      timestamp:
        sanitizeAgentInput(cells[idx('timestamp')] || new Date().toISOString(), 40)
          .sanitizedText || new Date().toISOString(),
    });
  }

  if (detections.length === 0) {
    throw new Error('No valid georeferenceable rows with latitude/longitude found in CSV.');
  }

  return { detections, frames, neutralizedFormulas };
}

export function parseStructuredJsonOrGeoJson(buffer: Uint8Array): {
  kind: 'telemetry_json' | 'geojson';
  missionName?: string;
  frames: UavTelemetryFrame[];
  detections: RawDetectionInput[];
} {
  const parsedJson = JSON.parse(Buffer.from(buffer).toString('utf8')) as unknown;
  assertNoPrototypePollution(parsedJson);

  const telemetryCheck = TelemetryIngestionPayloadSchema.safeParse(parsedJson);
  if (telemetryCheck.success) {
    return {
      kind: 'telemetry_json',
      missionName: telemetryCheck.data.missionName,
      frames: telemetryCheck.data.frames,
      detections: telemetryCheck.data.detections,
    };
  }

  const geoCheck = GeoJsonCollectionSchema.safeParse(parsedJson);
  if (geoCheck.success) {
    const frames: UavTelemetryFrame[] = [];
    const detections: RawDetectionInput[] = [];
    geoCheck.data.features.forEach((feat, idx) => {
      let coord: [number, number] | null = null;
      if (feat.geometry.type === 'Point') {
        coord = validateCoordinatePair(feat.geometry.coordinates);
      } else if (
        feat.geometry.type === 'Polygon' &&
        Array.isArray(feat.geometry.coordinates) &&
        Array.isArray(feat.geometry.coordinates[0])
      ) {
        coord = validateCoordinatePair(feat.geometry.coordinates[0][0]);
      } else if (
        feat.geometry.type === 'LineString' &&
        Array.isArray(feat.geometry.coordinates)
      ) {
        coord = validateCoordinatePair(feat.geometry.coordinates[0]);
      }
      if (!coord) return;
      const [lon, lat] = coord;
      const props = feat.properties ?? {};
      const rawClass = String(props.object_class ?? 'damaged_building') as ObjectClass;
      const objClass = OBJECT_CLASSES.includes(rawClass) ? rawClass : 'damaged_building';
      const rawSev = String(props.damage_severity ?? 'severe') as DamageSeverity;
      const sev = DAMAGE_SEVERITIES.includes(rawSev) ? rawSev : 'severe';

      const frameId = idx + 1;
      frames.push(buildSynthesizedFrameForPoint(lat, lon, frameId));
      detections.push({
        id:
          sanitizeAgentInput(String(props.id ?? `GEO-${frameId}`), 32).sanitizedText ||
          `GEO-${frameId}`,
        frameId,
        object_class: objClass,
        bounding_box: [1820, 980, 200, 200],
        confidence: Math.max(0.2, Math.min(1, Number(props.confidence ?? 0.9))),
        damage_severity: sev,
        population_at_risk: Number.isFinite(Number(props.population_at_risk))
          ? Math.max(0, Math.min(5000, Number(props.population_at_risk)))
          : objClass === 'person'
          ? 12
          : 4,
        ground_truth_lat: lat,
        ground_truth_lon: lon,
        sector_name:
          sanitizeAgentInput(String(props.sector_name ?? `GeoJSON Sector ${frameId}`), 64)
            .sanitizedText || `GeoJSON Sector ${frameId}`,
        notes: sanitizeAgentInput(String(props.notes ?? 'Imported via GeoJSON'), 200)
          .sanitizedText,
        timestamp: String(props.timestamp ?? new Date().toISOString()),
      });
    });

    if (detections.length === 0) {
      throw new Error('GeoJSON contained no valid WGS84 coordinates.');
    }

    return { kind: 'geojson', frames, detections };
  }

  throw new Error('JSON did not match UAV Telemetry or GeoJSON FeatureCollection schemas.');
}
