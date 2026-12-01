import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  parseSafeCsvRows,
  parseStructuredJsonOrGeoJson,
} from '@/lib/mission/parsers';
import { submitFloodReportMission } from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';
import { sanitizeAgentInput } from '@/lib/security/aiGuardrails';
import { appendAuditEvent, getAuditLog, sha256Hex, verifyAuditChain } from '@/lib/security/audit';
import { validateUploadedFile } from '@/lib/security/validation';
import {
  FloodObservationType,
  FloodSeverityLevel,
  RawDetectionInput,
  UavTelemetryFrame,
} from '@/types/aegis';

const OBSERVATIONS_ENUM = [
  'roads_flooded',
  'buildings_damaged',
  'people_trapped',
  'vehicles_stuck',
  'water_in_houses',
  'other',
] as const;

const FloodReportSchema = z.object({
  lat: z.number().finite().min(-89.9).max(89.9),
  lon: z.number().finite().min(-180).max(180),
  locationName: z.string().min(2).max(140),
  severity: z.enum(['low', 'moderate', 'severe', 'critical']),
  observations: z.array(z.enum(OBSERVATIONS_ENUM)).max(6).default([]),
  description: z.string().max(500).default(''),
});

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      requireAuth: false,
      requireCsrf: true,
      rateLimitPerMin: 20,
      resourceName: '/api/flood-report',
    },
    async (user) => {
      const contentType = req.headers.get('content-type') ?? '';
      let rawInput: Record<string, unknown> = {};
      let uploadedFile: File | null = null;

      if (contentType.includes('multipart/form-data')) {
        let form: FormData;
        try {
          form = await req.formData();
        } catch {
          return NextResponse.json({ error: 'Invalid flood report form upload.' }, { status: 400 });
        }
        const obsRaw = form.get('observations');
        let observations: unknown = [];
        if (typeof obsRaw === 'string' && obsRaw.trim()) {
          try {
            observations = JSON.parse(obsRaw);
          } catch {
            observations = [];
          }
        }
        rawInput = {
          lat: Number(form.get('lat')),
          lon: Number(form.get('lon')),
          locationName: String(form.get('locationName') ?? ''),
          severity: String(form.get('severity') ?? 'severe'),
          observations,
          description: String(form.get('description') ?? ''),
        };
        const fileEntry = form.get('file');
        if (fileEntry instanceof File && fileEntry.size > 0) {
          uploadedFile = fileEntry;
        }
      } else {
        try {
          rawInput = (await req.json()) as Record<string, unknown>;
        } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
        }
      }

      const parsed = FloodReportSchema.safeParse(rawInput);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Please provide a valid flood location and severity.', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const cleanLocation =
        sanitizeAgentInput(parsed.data.locationName, 140).sanitizedText ||
        `${parsed.data.lat.toFixed(4)}, ${parsed.data.lon.toFixed(4)}`;
      const cleanDescription = sanitizeAgentInput(parsed.data.description, 400).sanitizedText;

      let customDetections: RawDetectionInput[] | undefined;
      let customFrames: UavTelemetryFrame[] | undefined;
      let mediaFilename: string | undefined;
      let mediaKind: string | undefined;
      let rawPayloadForHash: string | Uint8Array = JSON.stringify(parsed.data);

      if (uploadedFile) {
        const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
        const fileCheck = validateUploadedFile(uploadedFile.name, uploadedFile.type, bytes);
        if (!fileCheck.valid) {
          appendAuditEvent({
            actorId: user?.id ?? 'citizen-reporter',
            actorName: user?.name ?? 'Public Flood Reporter',
            actorRole: user?.role ?? 'Viewer',
            action: 'SECURITY_BLOCKED',
            resource: fileCheck.sanitizedFilename,
            status: 'BLOCKED',
            details: `Blocked flood report attachment: ${fileCheck.error}`,
            payloadForDigest: bytes,
          });
          return NextResponse.json({ error: fileCheck.error }, { status: 400 });
        }

        mediaFilename = fileCheck.sanitizedFilename;
        mediaKind = fileCheck.detectedKind;
        rawPayloadForHash = bytes;

        try {
          if (fileCheck.detectedKind === 'json' || fileCheck.detectedKind === 'geojson') {
            const parsedGeo = parseStructuredJsonOrGeoJson(bytes);
            customFrames = parsedGeo.frames;
            customDetections = parsedGeo.detections;
          } else if (fileCheck.detectedKind === 'csv') {
            const csvParsed = parseSafeCsvRows(Buffer.from(bytes).toString('utf8'));
            customFrames = csvParsed.frames;
            customDetections = csvParsed.detections;
          }
        } catch (err) {
          return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Invalid attached data file.' },
            { status: 400 }
          );
        }
      }

      const snapshot = submitFloodReportMission({
        actor: user,
        lat: parsed.data.lat,
        lon: parsed.data.lon,
        locationName: cleanLocation,
        severity: parsed.data.severity as FloodSeverityLevel,
        observations: parsed.data.observations as FloodObservationType[],
        description: cleanDescription,
        customDetections,
        customFrames,
        mediaFilename,
        mediaKind,
        rawPayloadForHash,
      });

      return NextResponse.json({
        status: 'analyzed',
        sha256: sha256Hex(rawPayloadForHash),
        mediaFilename,
        mediaKind,
        mission: snapshot,
        auditLog: user && user.role !== 'Viewer' ? getAuditLog(60) : [],
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
