import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/security/apiGuard';

const CACHE = new Map<string, string>();

function loadBoundaryFile(filename: string): string | null {
  if (CACHE.has(filename)) {
    return CACHE.get(filename) ?? null;
  }
  const filePath = path.join(process.cwd(), 'data', 'boundaries', filename);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  CACHE.set(filename, raw);
  return raw;
}

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    {
      requireAuth: false,
      requireCsrf: false,
      rateLimitPerMin: 60,
      resourceName: '/api/boundaries',
    },
    async () => {
      const level = req.nextUrl.searchParams.get('level');
      let filename: string | null = null;
      if (level === 'india_states') {
        filename = 'india-states.geojson';
      } else if (level === 'tn_districts') {
        filename = 'tn-districts.geojson';
      }

      if (!filename) {
        return NextResponse.json(
          { error: 'Invalid level. Expected "india_states" or "tn_districts".' },
          { status: 400 }
        );
      }

      const payload = loadBoundaryFile(filename);
      if (!payload) {
        return NextResponse.json(
          { error: 'Boundary dataset not found.' },
          { status: 404 }
        );
      }

      return new NextResponse(payload, {
        status: 200,
        headers: {
          'Content-Type': 'application/geo+json; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }
  );
}
