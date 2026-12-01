import { NextRequest, NextResponse } from 'next/server';
import {
  buildDetectionsCsv,
  buildDetectionsGeoJson,
} from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'export_data',
      requireAuth: true,
      requireCsrf: false,
      rateLimitPerMin: 20,
      resourceName: '/api/export',
    },
    async (user) => {
      const format = req.nextUrl.searchParams.get('format')?.toLowerCase() ?? 'geojson';
      const confParam = req.nextUrl.searchParams.get('confidence');
      const confMin = confParam ? Math.max(0, Math.min(1, Number(confParam))) : undefined;

      if (format === 'csv') {
        const csv = buildDetectionsCsv(user!, Number.isFinite(confMin) ? confMin : undefined);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="aegisearth-detections.csv"',
            'Cache-Control': 'no-store',
          },
        });
      }

      if (format === 'geojson') {
        const geojson = buildDetectionsGeoJson(
          user!,
          Number.isFinite(confMin) ? confMin : undefined
        );
        return new NextResponse(geojson, {
          status: 200,
          headers: {
            'Content-Type': 'application/geo+json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="aegisearth-detections.geojson"',
            'Cache-Control': 'no-store',
          },
        });
      }

      return NextResponse.json(
        { error: 'Invalid export format. Expected "geojson" or "csv".' },
        { status: 400 }
      );
    }
  );
}
