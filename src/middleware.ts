import { NextRequest, NextResponse } from 'next/server';
import { getSecurityHeaders } from '@/lib/security/headers';

export function middleware(_req: NextRequest) {
  const response = NextResponse.next();
  const headers = getSecurityHeaders();
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
