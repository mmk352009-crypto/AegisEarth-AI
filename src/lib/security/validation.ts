import { z } from 'zod';

export const USER_ROLES = [
  'Commander',
  'Analyst',
  'Field_Responder',
  'Viewer',
] as const;

export const OBJECT_CLASSES = [
  'person',
  'vehicle',
  'damaged_building',
  'blocked_road',
  'flooded_zone',
] as const;

export const DAMAGE_SEVERITIES = [
  'intact',
  'moderate',
  'severe',
  'destroyed',
] as const;

export const EDGE_PROFILES = [
  'tensorrt_int8',
  'onnx_fp16',
  'pytorch_fp32',
] as const;

export const LoginRequestSchema = z
  .object({
    role: z.enum(USER_ROLES),
    passcode: z.string().min(4).max(64).optional(),
    operatorName: z.string().min(2).max(64).optional(),
  })
  .strict();

export const CameraIntrinsicsSchema = z
  .object({
    focalLengthMm: z.number().finite().min(2).max(500),
    sensorWidthMm: z.number().finite().min(1).max(100),
    sensorHeightMm: z.number().finite().min(1).max(100),
    imageWidthPx: z.number().int().min(64).max(16384),
    imageHeightPx: z.number().int().min(64).max(16384),
    principalPointX: z.number().finite().min(0).max(16384).optional(),
    principalPointY: z.number().finite().min(0).max(16384).optional(),
  })
  .strict();

export const UavTelemetryFrameSchema = z
  .object({
    frameId: z.number().int().min(0).max(100000),
    timestampSec: z.number().finite().min(0).max(86400),
    isoTimestamp: z.string().min(8).max(64),
    gnss: z
      .object({
        lat: z.number().finite().min(-89.9).max(89.9),
        lon: z.number().finite().min(-180).max(180),
        altAglM: z.number().finite().min(5).max(15000),
        hdop: z.number().finite().min(0.1).max(50),
      })
      .strict(),
    attitude: z
      .object({
        rollDeg: z.number().finite().min(-60).max(60),
        pitchDeg: z.number().finite().min(-90).max(15),
        yawDeg: z.number().finite().min(-360).max(360),
      })
      .strict(),
    intrinsics: CameraIntrinsicsSchema,
    groundSpeedMps: z.number().finite().min(0).max(150),
  })
  .strict();

export const RawDetectionInputSchema = z
  .object({
    id: z.string().min(1).max(64),
    frameId: z.number().int().min(0).max(100000),
    object_class: z.enum(OBJECT_CLASSES),
    bounding_box: z.tuple([
      z.number().finite().min(0).max(16384),
      z.number().finite().min(0).max(16384),
      z.number().finite().min(1).max(16384),
      z.number().finite().min(1).max(16384),
    ]),
    confidence: z.number().finite().min(0).max(1),
    damage_severity: z.enum(DAMAGE_SEVERITIES),
    population_at_risk: z.number().int().min(0).max(100000).optional(),
    ground_truth_lat: z.number().finite().min(-89.9).max(89.9).optional(),
    ground_truth_lon: z.number().finite().min(-180).max(180).optional(),
    sector_name: z.string().max(80).optional(),
    notes: z.string().max(500).optional(),
    timestamp: z.string().min(8).max(64),
  })
  .strict();

export const TelemetryIngestionPayloadSchema = z
  .object({
    missionName: z.string().min(2).max(120).optional(),
    frames: z.array(UavTelemetryFrameSchema).min(1).max(500),
    detections: z.array(RawDetectionInputSchema).min(1).max(2000),
  })
  .strict();

export const GeoJsonFeatureSchema = z.object({
  type: z.literal('Feature'),
  properties: z.record(z.string(), z.unknown()).optional(),
  geometry: z.object({
    type: z.enum(['Point', 'LineString', 'Polygon']),
    coordinates: z.unknown(),
  }),
});

export const GeoJsonCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(GeoJsonFeatureSchema).min(1).max(2000),
});

export const AgentRunRequestSchema = z
  .object({
    confidenceThreshold: z.number().finite().min(0.1).max(0.99).default(0.55),
    edgeProfile: z.enum(EDGE_PROFILES).default('tensorrt_int8'),
    operatorDirective: z.string().max(400).optional(),
  })
  .strict();

export const DispatchActionSchema = z
  .object({
    dispatchId: z.string().min(2).max(64),
    action: z.enum(['approve', 'acknowledge']),
    operatorNotes: z.string().max(300).optional(),
  })
  .strict();

export interface FileValidationResult {
  valid: boolean;
  sanitizedFilename: string;
  detectedKind: 'mp4' | 'webm' | 'png' | 'jpeg' | 'tiff' | 'json' | 'geojson' | 'csv';
  error?: string;
}

const MAX_BYTES_BY_EXT: Record<string, number> = {
  mp4: 25 * 1024 * 1024,
  webm: 25 * 1024 * 1024,
  png: 10 * 1024 * 1024,
  jpg: 10 * 1024 * 1024,
  jpeg: 10 * 1024 * 1024,
  tif: 15 * 1024 * 1024,
  tiff: 15 * 1024 * 1024,
  json: 5 * 1024 * 1024,
  geojson: 5 * 1024 * 1024,
  csv: 5 * 1024 * 1024,
};

/**
 * Strip path traversal components, control characters, and unsafe symbols from filenames.
 */
export function sanitizeFilename(rawName: string): string {
  const baseOnly = rawName.replace(/\\/g, '/').split('/').pop() ?? 'upload.bin';
  const noNulls = baseOnly.replace(/\0/g, '');
  const cleaned = noNulls.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return cleaned.slice(0, 96) || 'upload.bin';
}

export function hasPathTraversalAttempt(rawName: string): boolean {
  return (
    rawName.includes('..') ||
    rawName.includes('\0') ||
    rawName.includes('/') ||
    rawName.includes('\\')
  );
}

function matchesMagicBytes(ext: string, buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  switch (ext) {
    case 'mp4':
      // ISO Base Media File Format: bytes 4..7 == 'ftyp'
      return (
        buf.length >= 8 &&
        buf[4] === 0x66 &&
        buf[5] === 0x74 &&
        buf[6] === 0x79 &&
        buf[7] === 0x70
      );
    case 'webm':
      // EBML header: 1A 45 DF A3
      return (
        buf[0] === 0x1a &&
        buf[1] === 0x45 &&
        buf[2] === 0xdf &&
        buf[3] === 0xa3
      );
    case 'png':
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case 'jpg':
    case 'jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'tif':
    case 'tiff':
      return (
        (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
        (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
      );
    case 'json':
    case 'geojson':
    case 'csv': {
      // Ensure UTF-8 text without null bytes or PE/ELF/ZIP binary signatures
      if (buf[0] === 0x4d && buf[1] === 0x5a) return false; // MZ executable
      if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46)
        return false; // ELF
      if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)
        return false; // ZIP
      for (let i = 0; i < Math.min(buf.length, 4096); i++) {
        if (buf[i] === 0x00) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

export function validateUploadedFile(
  rawFilename: string,
  mimeType: string,
  bytes: Uint8Array
): FileValidationResult {
  if (hasPathTraversalAttempt(rawFilename)) {
    return {
      valid: false,
      sanitizedFilename: sanitizeFilename(rawFilename),
      detectedKind: 'json',
      error: 'Path traversal or directory separator rejected in filename.',
    };
  }

  const sanitized = sanitizeFilename(rawFilename);
  const ext = sanitized.split('.').pop()?.toLowerCase() ?? '';
  const maxBytes = MAX_BYTES_BY_EXT[ext];
  if (!maxBytes) {
    return {
      valid: false,
      sanitizedFilename: sanitized,
      detectedKind: 'json',
      error: `Unsupported file extension ".${ext}". Allowed: mp4, webm, png, jpg, tif, json, geojson, csv.`,
    };
  }

  if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
    return {
      valid: false,
      sanitizedFilename: sanitized,
      detectedKind: 'json',
      error: `File size (${bytes.byteLength} bytes) exceeds allowed limit (${maxBytes} bytes) or is empty.`,
    };
  }

  const allowedMimesByExt: Record<string, string[]> = {
    mp4: ['video/mp4', 'application/octet-stream'],
    webm: ['video/webm', 'application/octet-stream'],
    png: ['image/png'],
    jpg: ['image/jpeg', 'image/jpg'],
    jpeg: ['image/jpeg', 'image/jpg'],
    tif: ['image/tiff', 'image/x-tiff', 'application/octet-stream'],
    tiff: ['image/tiff', 'image/x-tiff', 'application/octet-stream'],
    json: ['application/json', 'text/plain', 'application/octet-stream'],
    geojson: ['application/geo+json', 'application/json', 'text/plain', 'application/octet-stream'],
    csv: ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'],
  };

  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  if (
    normalizedMime &&
    !allowedMimesByExt[ext]?.includes(normalizedMime)
  ) {
    return {
      valid: false,
      sanitizedFilename: sanitized,
      detectedKind: 'json',
      error: `MIME type "${normalizedMime}" does not match ".${ext}" allowlist.`,
    };
  }

  if (!matchesMagicBytes(ext, bytes)) {
    return {
      valid: false,
      sanitizedFilename: sanitized,
      detectedKind: 'json',
      error: `Magic-byte signature check failed for ".${ext}" payload.`,
    };
  }

  const kindMap: Record<string, FileValidationResult['detectedKind']> = {
    mp4: 'mp4',
    webm: 'webm',
    png: 'png',
    jpg: 'jpeg',
    jpeg: 'jpeg',
    tif: 'tiff',
    tiff: 'tiff',
    json: 'json',
    geojson: 'geojson',
    csv: 'csv',
  };

  return {
    valid: true,
    sanitizedFilename: sanitized,
    detectedKind: kindMap[ext],
  };
}

/**
 * Neutralize spreadsheet formula injection (OWASP CSV Injection defense).
 * Prefixes cells starting with =, +, -, @, tab, or CR (even after leading spaces)
 * with a leading apostrophe (') and applies RFC 4180 CSV quoting.
 */
export function neutralizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const cleaned = raw.replace(/\r?\n/g, ' ');
  const trimmedLeading = cleaned.replace(/^[ \u00A0]+/, '');
  const dangerousStart = /^[=+\-@\t\r]/;
  const safeVal =
    dangerousStart.test(cleaned) || dangerousStart.test(trimmedLeading)
      ? `'${cleaned}`
      : cleaned;
  const escaped = safeVal.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Recursively reject prototype-pollution keys (__proto__, constructor, prototype)
 * in untrusted parsed JSON objects.
 */
export function assertNoPrototypePollution(obj: unknown, depth = 0): void {
  if (depth > 25 || obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      assertNoPrototypePollution(item, depth + 1);
    }
    return;
  }
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      throw new Error(`Blocked unsafe JSON key "${key}"`);
    }
    assertNoPrototypePollution(record[key], depth + 1);
  }
}

export function validateCoordinatePair(coord: unknown): [number, number] | null {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lon = Number(coord[0]);
  const lat = Number(coord[1]);
  if (
    !Number.isFinite(lon) ||
    !Number.isFinite(lat) ||
    lon < -180 ||
    lon > 180 ||
    lat < -89.9 ||
    lat > 89.9
  ) {
    return null;
  }
  return [lon, lat];
}
