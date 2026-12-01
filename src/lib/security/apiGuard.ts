import { NextRequest, NextResponse } from 'next/server';
import { appendAuditEvent } from '@/lib/security/audit';
import {
  getSessionFromRequest,
  hasPermission,
  Permission,
  verifyCsrfIfMutating,
  verifySameOriginRequest,
} from '@/lib/security/auth';
import { applySecurityHeaders } from '@/lib/security/headers';
import {
  checkRateLimit,
  getClientIdentifier,
  rateLimitHeaders,
} from '@/lib/security/rateLimit';
import { SessionUser } from '@/types/aegis';

export interface ApiGuardOptions {
  permission?: Permission;
  requireAuth?: boolean;
  requireCsrf?: boolean;
  rateLimitPerMin?: number;
  resourceName: string;
}

export async function withApiGuard(
  req: NextRequest,
  options: ApiGuardOptions,
  handler: (user: SessionUser | null) => Promise<NextResponse> | NextResponse
): Promise<NextResponse> {
  if (!verifySameOriginRequest(req)) {
    appendAuditEvent({
      actorId: 'anonymous',
      actorName: 'External Origin',
      actorRole: 'Anonymous',
      action: 'SECURITY_BLOCKED',
      resource: options.resourceName,
      status: 'BLOCKED',
      details: `Blocked cross-origin request from Origin="${req.headers.get('origin') ?? 'unknown'}".`,
    });
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'CORS policy: Origin not in strict allowlist.' },
        { status: 403 }
      )
    );
  }

  const user = getSessionFromRequest(req);
  const clientId = getClientIdentifier(req, user?.id);
  const rl = checkRateLimit(
    `${options.resourceName}:${clientId}`,
    options.rateLimitPerMin ?? 60,
    60_000
  );
  const rlHeaders = rateLimitHeaders(rl);

  if (!rl.allowed) {
    appendAuditEvent({
      actorId: user?.id ?? clientId,
      actorName: user?.name ?? 'Unauthenticated Client',
      actorRole: user?.role ?? 'Anonymous',
      action: 'RATE_LIMIT_HIT',
      resource: options.resourceName,
      status: 'BLOCKED',
      details: `Rate limit exceeded (${rl.limit}/min). Retry after ${rl.retryAfterSec}s.`,
    });
    return applySecurityHeaders(
      NextResponse.json(
        { error: `Rate limit exceeded. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      ),
      rlHeaders
    );
  }

  const requireAuth = options.requireAuth ?? Boolean(options.permission);
  if (requireAuth && !user) {
    appendAuditEvent({
      actorId: clientId,
      actorName: 'Unauthenticated Client',
      actorRole: 'Anonymous',
      action: 'RBAC_DENIED',
      resource: options.resourceName,
      status: 'DENIED',
      details: `Missing or invalid JWT session on protected endpoint ${req.method} ${options.resourceName}.`,
    });
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'Authentication required. Please sign in to an operator role.' },
        { status: 401 }
      ),
      rlHeaders
    );
  }

  if (options.requireCsrf !== false && !verifyCsrfIfMutating(req)) {
    appendAuditEvent({
      actorId: user?.id ?? clientId,
      actorName: user?.name ?? 'Unknown',
      actorRole: user?.role ?? 'Anonymous',
      action: 'SECURITY_BLOCKED',
      resource: options.resourceName,
      status: 'BLOCKED',
      details: `CSRF token mismatch or missing X-CSRF-Token header on ${req.method} ${options.resourceName}.`,
    });
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'Invalid or missing CSRF verification token.' },
        { status: 403 }
      ),
      rlHeaders
    );
  }

  if (options.permission && user && !hasPermission(user.role, options.permission)) {
    appendAuditEvent({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'RBAC_DENIED',
      resource: options.resourceName,
      status: 'DENIED',
      details: `Role "${user.role}" lacks required permission "${options.permission}".`,
    });
    return applySecurityHeaders(
      NextResponse.json(
        {
          error: `RBAC Forbidden: role "${user.role}" cannot perform "${options.permission}".`,
          requiredPermission: options.permission,
          currentRole: user.role,
        },
        { status: 403 }
      ),
      rlHeaders
    );
  }

  const res = await handler(user);
  return applySecurityHeaders(res, rlHeaders);
}
