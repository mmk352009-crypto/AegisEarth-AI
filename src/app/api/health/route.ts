import { NextRequest, NextResponse } from 'next/server';
import { applySecurityHeaders } from '@/lib/security/headers';
import { verifyAuditChain } from '@/lib/security/audit';

export async function GET(_req: NextRequest) {
  const integrity = verifyAuditChain();
  return applySecurityHeaders(
    NextResponse.json({
      status: 'operational',
      service: 'AegisEarth AI — ISRO DMSP Command Center',
      auditChainIntact: integrity.intact,
      timestamp: new Date().toISOString(),
    })
  );
}
