import { NextRequest, NextResponse } from 'next/server';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. CSRF Defense-in-Depth: validate Origin header matches Host on mutating API calls
  if (pathname.startsWith('/api/') && MUTATING_METHODS.has(req.method)) {
    const origin = req.headers.get('origin');
    const host = req.headers.get('host');
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json({ error: 'Cross-site request blocked (Origin mismatch)' }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: 'Invalid Origin header' }, { status: 403 });
      }
    }
  }

  // 2. Guard /dashboard so unauthenticated users redirect server-side before loading dashboard bundle
  if (pathname.startsWith('/dashboard')) {
    const token = req.cookies.get('fyp_token')?.value;
    if (!token) {
      const loginUrl = new URL('/login', req.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
};
