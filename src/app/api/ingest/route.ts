import { NextRequest, NextResponse } from 'next/server';
import {
  parseSafeCsvRows,
  parseStructuredJsonOrGeoJson,
} from '@/lib/mission/parsers';
import {
  getMissionSnapshot,
  ingestTelemetryMission,
} from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';
import { appendAuditEvent, getAuditLog, sha256Hex, verifyAuditChain } from '@/lib/security/audit';
import {
  assertNoPrototypePollution,
  TelemetryIngestionPayloadSchema,
  validateUploadedFile,
} from '@/lib/security/validation';

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'ingest_data',
      requireAuth: true,
      requireCsrf: true,
      rateLimitPerMin: 20,
      resourceName: '/api/ingest',
    },
    async (user) => {
      const contentType = req.headers.get('content-type') ?? '';

      if (contentType.includes('multipart/form-data')) {
        let formData: FormData;
        try {
          formData = await req.formData();
        } catch {
          return NextResponse.json({ error: 'Malformed multipart form upload.' }, { status: 400 });
        }

        const file = formData.get('file');
        const layerType = String(formData.get('layerType') ?? 'uav_media');
        if (!(file instanceof File)) {
          return NextResponse.json({ error: 'Missing "file" upload field.' }, { status: 400 });
        }

        const buffer = new Uint8Array(await file.arrayBuffer());
        const validation = validateUploadedFile(file.name, file.type, buffer);
        const digest = sha256Hex(buffer);

        if (!validation.valid) {
          appendAuditEvent({
            actorId: user!.id,
            actorName: user!.name,
            actorRole: user!.role,
            action: 'SECURITY_BLOCKED',
            resource: validation.sanitizedFilename,
            status: 'BLOCKED',
            details: `File upload rejected: ${validation.error}`,
            payloadForDigest: buffer,
          });
          return NextResponse.json(
            {
              error: validation.error,
              sanitizedFilename: validation.sanitizedFilename,
              auditLog: getAuditLog(60),
            },
            { status: 400 }
          );
        }

        if (validation.detectedKind === 'json' || validation.detectedKind === 'geojson') {
          try {
            const parsed = parseStructuredJsonOrGeoJson(buffer);
            const snapshot = ingestTelemetryMission({
              actor: user!,
              missionName:
                parsed.missionName ||
                `${parsed.kind === 'geojson' ? 'GeoJSON Assessment' : 'Telemetry'}: ${validation.sanitizedFilename}`,
              frames: parsed.frames,
              detections: parsed.detections,
              rawPayloadBytes: buffer,
              sourceLabel: validation.sanitizedFilename,
            });
            return NextResponse.json({
              status: 'ingested',
              kind: parsed.kind,
              sanitizedFilename: validation.sanitizedFilename,
              sha256: digest,
              mission: snapshot,
              auditLog: getAuditLog(60),
              auditIntegrity: verifyAuditChain(),
            });
          } catch (err) {
            appendAuditEvent({
              actorId: user!.id,
              actorName: user!.name,
              actorRole: user!.role,
              action: 'SECURITY_BLOCKED',
              resource: validation.sanitizedFilename,
              status: 'BLOCKED',
              details: `Blocked unsafe or malformed JSON payload: ${
                err instanceof Error ? err.message : 'parse error'
              }`,
              payloadForDigest: buffer,
            });
            return NextResponse.json(
              { error: err instanceof Error ? err.message : 'Malformed or unsafe JSON structure rejected.' },
              { status: 400 }
            );
          }
        }

        if (validation.detectedKind === 'csv') {
          try {
            const csvText = Buffer.from(buffer).toString('utf8');
            const { frames, detections, neutralizedFormulas } = parseSafeCsvRows(csvText);

            const snapshot = ingestTelemetryMission({
              actor: user!,
              missionName: `CSV Telemetry: ${validation.sanitizedFilename}`,
              frames,
              detections,
              rawPayloadBytes: buffer,
              sourceLabel: validation.sanitizedFilename,
            });

            return NextResponse.json({
              status: 'ingested',
              kind: 'csv',
              sanitizedFilename: validation.sanitizedFilename,
              neutralizedFormulas,
              sha256: digest,
              mission: snapshot,
              auditLog: getAuditLog(60),
              auditIntegrity: verifyAuditChain(),
            });
          } catch (err) {
            return NextResponse.json(
              { error: err instanceof Error ? err.message : 'Invalid CSV format.' },
              { status: 400 }
            );
          }
        }

        appendAuditEvent({
          actorId: user!.id,
          actorName: user!.name,
          actorRole: user!.role,
          action: 'DATA_INGEST',
          resource: `${validation.sanitizedFilename} (${layerType})`,
          status: 'ALLOWED',
          details: `Verified ${validation.detectedKind.toUpperCase()} media magic bytes (${buffer.byteLength} bytes); SHA-256 ${digest.slice(0, 16)}...`,
          payloadForDigest: buffer,
        });

        return NextResponse.json({
          status: 'ingested',
          kind: validation.detectedKind,
          layerType,
          sanitizedFilename: validation.sanitizedFilename,
          sizeBytes: buffer.byteLength,
          sha256: digest,
          mission: getMissionSnapshot(),
          auditLog: getAuditLog(60),
          auditIntegrity: verifyAuditChain(),
        });
      }

      let rawText: string;
      let body: unknown;
      try {
        rawText = await req.text();
        body = JSON.parse(rawText);
        assertNoPrototypePollution(body);
      } catch {
        return NextResponse.json({ error: 'Invalid or unsafe JSON body.' }, { status: 400 });
      }

      const parsed = TelemetryIngestionPayloadSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Telemetry schema validation failed', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const snapshot = ingestTelemetryMission({
        actor: user!,
        missionName: parsed.data.missionName,
        frames: parsed.data.frames,
        detections: parsed.data.detections,
        rawPayloadBytes: rawText,
        sourceLabel: 'api-json-telemetry',
      });

      return NextResponse.json({
        status: 'ingested',
        kind: 'telemetry_json',
        sha256: snapshot.telemetrySha256,
        mission: snapshot,
        auditLog: getAuditLog(60),
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
