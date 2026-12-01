import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/security/apiGuard';
import { appendAuditEvent } from '@/lib/security/audit';
import {
  createSignedJwt,
  CSRF_COOKIE_NAME,
  getSessionFromRequest,
  ROLE_PERMISSIONS,
  SESSION_COOKIE_NAME,
  verifyRolePasscode,
} from '@/lib/security/auth';
import { LoginRequestSchema } from '@/lib/security/validation';
import { UserRole } from '@/types/aegis';

function setSessionCookies(
  req: NextRequest,
  res: NextResponse,
  token: string,
  csrfToken: string
): void {
  const isHttps =
    req.nextUrl.protocol === 'https:' ||
    req.headers.get('x-forwarded-proto') === 'https';
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: isHttps,
    path: '/',
    maxAge: 3600 * 8,
  });
  res.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false, // Readable by client JS to attach X-CSRF-Token header
    sameSite: 'strict',
    secure: isHttps,
    path: '/',
    maxAge: 3600 * 8,
  });
}

export async function GET(req: NextRequest) {
  return withApiGuard(
    req,
    { requireAuth: false, requireCsrf: false, resourceName: '/api/auth/session' },
    async () => {
      const existing = getSessionFromRequest(req);
      if (existing) {
        let csrfToken = req.cookies.get(CSRF_COOKIE_NAME)?.value;
        const res = NextResponse.json({
          authenticated: true,
          user: existing,
          permissions: ROLE_PERMISSIONS[existing.role],
          csrfToken: csrfToken ?? '',
        });
        if (!csrfToken) {
          csrfToken = randomBytes(24).toString('hex');
          const { token } = createSignedJwt(existing.role, existing.name);
          setSessionCookies(req, res, token, csrfToken);
        }
        return res;
      }

      // Auto-provision signed Commander Demo session on initial Command Center boot
      // while allowing 1-click switching across all 4 RBAC roles to verify enforcement.
      const defaultRole: UserRole = 'Commander';
      const { token, user } = createSignedJwt(defaultRole);
      const csrfToken = randomBytes(24).toString('hex');

      appendAuditEvent({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'AUTH_LOGIN',
        resource: '/api/auth/session',
        status: 'ALLOWED',
        details: `Issued initial signed HS256 JWT session for demo role ${user.role}.`,
      });

      const res = NextResponse.json({
        authenticated: true,
        user,
        permissions: ROLE_PERMISSIONS[user.role],
        csrfToken,
      });
      setSessionCookies(req, res, token, csrfToken);
      return res;
    }
  );
}

export async function POST(req: NextRequest) {
  return withApiGuard(
    req,
    {
      requireAuth: false,
      requireCsrf: false,
      rateLimitPerMin: 30,
      resourceName: '/api/auth/session',
    },
    async () => {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
      }

      const parsed = LoginRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Validation failed', issues: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const { role, passcode, operatorName } = parsed.data;
      if (!verifyRolePasscode(role, passcode)) {
        const current = getSessionFromRequest(req);
        appendAuditEvent({
          actorId: current?.id ?? 'anonymous',
          actorName: current?.name ?? 'Unauthenticated Client',
          actorRole: current?.role ?? 'Anonymous',
          action: 'AUTH_FAILED',
          resource: `/api/auth/session (${role})`,
          status: 'DENIED',
          details: `Rejected RBAC authentication/elevation to "${role}": invalid or missing scrypt-verified passcode.`,
        });
        return NextResponse.json(
          {
            error: `Authentication failed: invalid or missing operator passcode for role "${role}".`,
          },
          { status: 401 }
        );
      }

      const { token, user } = createSignedJwt(role, operatorName);
      const csrfToken = randomBytes(24).toString('hex');

      appendAuditEvent({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'AUTH_LOGIN',
        resource: '/api/auth/session',
        status: 'ALLOWED',
        details: `Authenticated operator session switched to RBAC role "${user.role}" (${user.callsign}).`,
      });

      const res = NextResponse.json({
        authenticated: true,
        user,
        permissions: ROLE_PERMISSIONS[user.role],
        csrfToken,
      });
      setSessionCookies(req, res, token, csrfToken);
      return res;
    }
  );
}
