import { NextRequest, NextResponse } from 'next/server';
import { updateDispatchStatus } from '@/lib/mission/store';
import { withApiGuard } from '@/lib/security/apiGuard';
import { appendAuditEvent, getAuditLog, verifyAuditChain } from '@/lib/security/audit';
import { hasPermission } from '@/lib/security/auth';
import { sanitizeAgentInput } from '@/lib/security/aiGuardrails';
import { DispatchActionSchema } from '@/lib/security/validation';

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      requireAuth: true,
      requireCsrf: true,
      rateLimitPerMin: 30,
      resourceName: '/api/dispatch',
    },
    async (user) => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
      }

      const parsed = DispatchActionSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Dispatch schema validation failed', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const requiredPerm =
        parsed.data.action === 'approve' ? 'approve_dispatch' : 'acknowledge_dispatch';

      if (!hasPermission(user!.role, requiredPerm)) {
        appendAuditEvent({
          actorId: user!.id,
          actorName: user!.name,
          actorRole: user!.role,
          action: 'RBAC_DENIED',
          resource: `/api/dispatch (${parsed.data.dispatchId})`,
          status: 'DENIED',
          details: `Role "${user!.role}" denied "${parsed.data.action}" dispatch action (requires "${requiredPerm}").`,
        });
        return NextResponse.json(
          {
            error: `RBAC Forbidden: role "${user!.role}" does not have "${requiredPerm}" permission.`,
            requiredPermission: requiredPerm,
            currentRole: user!.role,
          },
          { status: 403 }
        );
      }

      const noteCheck = sanitizeAgentInput(parsed.data.operatorNotes, 250);
      const { snapshot, found } = updateDispatchStatus({
        actor: user!,
        dispatchId: parsed.data.dispatchId,
        action: parsed.data.action,
        operatorNotes: noteCheck.sanitizedText,
      });

      if (!found) {
        return NextResponse.json(
          { error: `Dispatch ID "${parsed.data.dispatchId}" not found.` },
          { status: 404 }
        );
      }

      return NextResponse.json({
        mission: snapshot,
        auditLog: getAuditLog(60),
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
