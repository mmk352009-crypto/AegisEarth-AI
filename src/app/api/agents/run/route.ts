import { NextRequest, NextResponse } from 'next/server';
import { runAgentsOnCurrentMission } from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';
import { getAuditLog, verifyAuditChain } from '@/lib/security/audit';
import { AgentRunRequestSchema } from '@/lib/security/validation';

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'run_agents',
      requireAuth: true,
      requireCsrf: true,
      rateLimitPerMin: 30,
      resourceName: '/api/agents/run',
    },
    async (user) => {
      let body: unknown = {};
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
      }

      const parsed = AgentRunRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Schema validation failed', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const snapshot = runAgentsOnCurrentMission({
        actor: user!,
        confidenceThreshold: parsed.data.confidenceThreshold,
        edgeProfile: parsed.data.edgeProfile,
        operatorDirective: parsed.data.operatorDirective,
      });

      return NextResponse.json({
        mission: snapshot,
        auditLog: getAuditLog(60),
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
