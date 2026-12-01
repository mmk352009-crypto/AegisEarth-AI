import { NextRequest, NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/security/apiGuard';
import { getAuditLog, verifyAuditChain } from '@/lib/security/audit';

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    {
      permission: 'view_audit',
      requireAuth: true,
      requireCsrf: false,
      resourceName: '/api/audit',
    },
    async () => {
      return NextResponse.json({
        auditLog: getAuditLog(100),
        auditIntegrity: verifyAuditChain(),
      });
    }
  );
}
