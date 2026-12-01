import { createHmac, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { SessionUser, UserRole } from '@/types/aegis';

export type Permission =
  | 'view_dashboard'
  | 'ingest_data'
  | 'run_agents'
  | 'approve_dispatch'
  | 'acknowledge_dispatch'
  | 'export_data'
  | 'view_audit';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  Commander: [
    'view_dashboard',
    'ingest_data',
    'run_agents',
    'approve_dispatch',
    'acknowledge_dispatch',
    'export_data',
    'view_audit',
  ],
  Analyst: [
    'view_dashboard',
    'ingest_data',
    'run_agents',
    'export_data',
    'view_audit',
  ],
  Field_Responder: [
    'view_dashboard',
    'acknowledge_dispatch',
    'view_audit',
  ],
  Viewer: ['view_dashboard'],
};

const ROLE_PROFILES: Record<UserRole, { id: string; name: string; callsign: string }> = {
  Commander: {
    id: 'usr-cmd-01',
    name: 'Dr. Vikramaditya Rao',
    callsign: 'ISRO-NDMA-CMD-01',
  },
  Analyst: {
    id: 'usr-anl-02',
    name: 'Ananya Deshmukh',
    callsign: 'NRSC-EO-ANALYST-02',
  },
  Field_Responder: {
    id: 'usr-rsp-03',
    name: 'Cmdt. Arjun Nayak',
    callsign: 'NDRF-8BN-FIELD-03',
  },
  Viewer: {
    id: 'usr-obs-04',
    name: 'State EOC Observer',
    callsign: 'ODISHA-SDMA-OBS-04',
  },
};

export const SESSION_COOKIE_NAME = 'aegis_session';
export const CSRF_COOKIE_NAME = 'aegis_csrf';

// Per-role scrypt-hashed passcodes so role switching/elevation enforces real credential verification
const ROLE_PASSCODE_SALT = 'aegisearth-isro-dmsp-salt-v1';

export const DEMO_ROLE_PASSCODES: Record<UserRole, string> = {
  Commander: process.env.AEGIS_CMD_PASSCODE || 'CMD-ISRO-2026',
  Analyst: process.env.AEGIS_ANL_PASSCODE || 'ANL-NRSC-2026',
  Field_Responder: process.env.AEGIS_RSP_PASSCODE || 'NDRF-8BN-2026',
  Viewer: process.env.AEGIS_OBS_PASSCODE || 'OBS-SDMA-2026',
};

const ROLE_PASSCODE_HASHES: Record<UserRole, Buffer> = {
  Commander: scryptSync(DEMO_ROLE_PASSCODES.Commander, ROLE_PASSCODE_SALT, 32),
  Analyst: scryptSync(DEMO_ROLE_PASSCODES.Analyst, ROLE_PASSCODE_SALT, 32),
  Field_Responder: scryptSync(DEMO_ROLE_PASSCODES.Field_Responder, ROLE_PASSCODE_SALT, 32),
  Viewer: scryptSync(DEMO_ROLE_PASSCODES.Viewer, ROLE_PASSCODE_SALT, 32),
};

export function verifyRolePasscode(role: UserRole, passcode: string | undefined): boolean {
  if (!passcode || typeof passcode !== 'string') return false;
  const expected = ROLE_PASSCODE_HASHES[role];
  if (!expected) return false;
  const candidate = scryptSync(passcode, ROLE_PASSCODE_SALT, 32);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

// Ephemeral CSPRNG fallback per server boot if AEGIS_JWT_SECRET is not set via env
const globalForAuth = globalThis as unknown as {
  __aegisJwtSecret?: string;
};

function getJwtSecret(): string {
  if (process.env.AEGIS_JWT_SECRET && process.env.AEGIS_JWT_SECRET.length >= 32) {
    return process.env.AEGIS_JWT_SECRET;
  }
  if (!globalForAuth.__aegisJwtSecret) {
    globalForAuth.__aegisJwtSecret = createHmac('sha256', randomUUID())
      .update(process.pid.toString())
      .update(Date.now().toString())
      .digest('hex');
  }
  return globalForAuth.__aegisJwtSecret;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function createSignedJwt(
  role: UserRole,
  customOperatorName?: string,
  ttlSeconds = 3600 * 8
): { token: string; user: SessionUser } {
  const profile = ROLE_PROFILES[role];
  const nowSec = Math.floor(Date.now() / 1000);
  const user: SessionUser = {
    id: profile.id,
    name: customOperatorName?.trim() ? customOperatorName.trim().slice(0, 64) : profile.name,
    callsign: profile.callsign,
    role,
    issuedAt: nowSec,
    expiresAt: nowSec + ttlSeconds,
    jti: randomUUID(),
  };

  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      name: user.name,
      callsign: user.callsign,
      role: user.role,
      iat: user.issuedAt,
      exp: user.expiresAt,
      jti: user.jti,
      iss: 'aegisearth-command',
      aud: 'isro-dmsp-operator',
    })
  );

  const signingInput = `${header}.${payload}`;
  const sig = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(signingInput).digest()
  );

  return { token: `${signingInput}.${sig}`, user };
}

export function verifySignedJwt(token: string | undefined | null): SessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  const expectedSig = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const claims = JSON.parse(base64UrlDecode(payloadB64)) as {
      sub?: string;
      name?: string;
      callsign?: string;
      role?: UserRole;
      iat?: number;
      exp?: number;
      jti?: string;
      iss?: string;
    };

    if (claims.iss !== 'aegisearth-command') return null;
    if (!claims.sub || !claims.role || !(claims.role in ROLE_PERMISSIONS)) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!claims.exp || claims.exp < nowSec) return null;

    return {
      id: claims.sub,
      name: claims.name ?? ROLE_PROFILES[claims.role].name,
      callsign: claims.callsign ?? ROLE_PROFILES[claims.role].callsign,
      role: claims.role,
      issuedAt: claims.iat ?? nowSec,
      expiresAt: claims.exp,
      jti: claims.jti ?? 'unknown',
    };
  } catch {
    return null;
  }
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getSessionFromRequest(req: NextRequest): SessionUser | null {
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (cookieToken) {
    const verified = verifySignedJwt(cookieToken);
    if (verified) return verified;
  }
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return verifySignedJwt(bearer);
  }
  return null;
}

export function verifyCsrfIfMutating(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const csrfCookie = req.cookies.get(CSRF_COOKIE_NAME)?.value;
  const csrfHeader = req.headers.get('x-csrf-token');
  if (!csrfCookie || !csrfHeader) return false;
  const a = Buffer.from(csrfCookie);
  const b = Buffer.from(csrfHeader);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifySameOriginRequest(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // Same-origin fetch or non-browser CLI without Origin
  const host = req.headers.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    const envAllow = (process.env.AEGIS_CORS_ALLOWLIST ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (envAllow.includes(parsedOrigin.origin)) return true;
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}
