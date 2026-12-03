import { NextResponse, type NextRequest } from 'next/server';
import { ORDER_ACCESS_COOKIE, ORDER_ACCESS_PATH, ORDER_ACCESS_MAX_AGE } from '@/lib/order-access';

/**
 * Success page: move the order access token from `?t=` into an httpOnly cookie
 * and redirect to the URL without it, before any HTML (and so any analytics
 * script) sees the address. The page verifies the token itself; this only
 * relocates it.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const token = url.searchParams.get('t');
  const order = url.searchParams.get('order');
  if (!token || !order) return NextResponse.next();

  const params = new URLSearchParams(url.searchParams);
  params.delete('t');
  // Behind nginx, nextUrl may carry http:// and the internal port; build the
  // public origin from the headers nginx forwards (Host, X-Forwarded-Proto).
  const host = request.headers.get('host') ?? url.host;
  const proto = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  const res = NextResponse.redirect(`${proto}://${host}${url.pathname}?${params.toString()}`, 303);
  res.cookies.set(ORDER_ACCESS_COOKIE, `${order}:${token}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: ORDER_ACCESS_PATH,
    maxAge: ORDER_ACCESS_MAX_AGE,
  });
  return res;
}

export const config = {
  matcher: '/pokladna/uspech',
};
