import { NextRequest, NextResponse } from 'next/server';
import { getMissionSnapshot, reloadDemoMission } from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';
import { getAuditLog, verifyAuditChain } from '@/lib/security/audit';
import { hasPermission } from '@/lib/security/auth';
import { EDGE_PROFILES } from '@/lib/security/validation';
import { z } from 'zod';

const DemoRequestSchema = z
  .object({
    confidenceThreshold: z.number().finite().min(0.1).max(0.99).optional(),
    edgeProfile: z.enum(EDGE_PROFILES).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'view_dashboard',
      requireAuth: false,
      requireCsrf: false,
      resourceName: '/api/mission',
    },
    async (user) => {
      const snapshot = getMissionSnapshot();
      const canViewAudit = user ? hasPermission(user.role, 'view_audit') : false;
      return NextResponse.json({
        mission: snapshot,
        auditLog: canViewAudit ? getAuditLog(60) : [],
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'ingest_data',
      requireAuth: true,
      requireCsrf: true,
      rateLimitPerMin: 25,
      resourceName: '/api/mission',
    },
    async (user) => {
      let body: unknown = {};
      try {
        const text = await req.text();
        if (text.trim().length > 0) body = JSON.parse(text);
      } catch {
        return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
      }

      const parsed = DemoRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid demo parameters', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const snapshot = reloadDemoMission(
        user!,
        parsed.data.confidenceThreshold ?? 0.55,
        parsed.data.edgeProfile ?? 'tensorrt_int8'
      );

      return NextResponse.json({
        mission: snapshot,
        auditLog: getAuditLog(60),
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
