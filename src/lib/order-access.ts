import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Capability token for the order success page (`/pokladna/uspech`).
 *
 * The order number (`ORD-YYYY-NNNNN`) is generated in the browser and has only
 * 100 000 values per year, so it must never by itself unlock an order: the
 * success page shows the customer's e-mail, phone and addresses. Only someone
 * holding `t = HMAC(orderNumber)` — handed out by `/api/payment/create` and
 * baked into the Comgate return URL — gets the order details.
 *
 * Server-only (uses the secret). Reuses INTERNAL_WEBHOOK_SECRET with a purpose
 * prefix so the same key never produces a token valid for another use.
 */

const PURPOSE = 'ddsirup:order-success:v1:';

/**
 * The token must not stay in the address bar: GA4 (page_location), Sklik
 * (`url`) and any third-party script read the full URL. `src/proxy.ts` moves
 * `?t=` into this httpOnly cookie and redirects to the clean URL; the success
 * page then reads the token from here. Value: `${orderNumber}:${token}`.
 */
export const ORDER_ACCESS_COOKIE = 'dd_order_access';
export const ORDER_ACCESS_PATH = '/pokladna/uspech';
export const ORDER_ACCESS_MAX_AGE = 60 * 60 * 24 * 30; // 30 days — customer may come back to the page

/** Token from the cookie, only if it was issued for this order. */
export function readOrderAccessCookie(cookieValue: string | undefined, orderNumber: string | undefined): string | undefined {
  if (!cookieValue || !orderNumber) return undefined;
  const sep = cookieValue.lastIndexOf(':');
  if (sep <= 0) return undefined;
  return cookieValue.slice(0, sep) === orderNumber ? cookieValue.slice(sep + 1) : undefined;
}
const TOKEN_HEX_LENGTH = 32; // 128 bits

function getSecret(): string | null {
  return process.env.INTERNAL_WEBHOOK_SECRET || null;
}

/** Returns null when no secret is configured — callers then link without a token. */
export function createOrderAccessToken(orderNumber: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac('sha256', secret)
    .update(PURPOSE + orderNumber)
    .digest('hex')
    .slice(0, TOKEN_HEX_LENGTH);
}

/** Fails closed: missing secret, missing token or wrong length → false. */
export function verifyOrderAccessToken(
  orderNumber: string | undefined,
  token: string | undefined
): boolean {
  if (!orderNumber || !token || token.length !== TOKEN_HEX_LENGTH) return false;
  const expected = createOrderAccessToken(orderNumber);
  if (!expected) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** Path of the success page for an order, signed when a secret is configured. */
export function buildOrderSuccessPath(orderNumber: string): string {
  const params = new URLSearchParams({ order: orderNumber });
  const token = createOrderAccessToken(orderNumber);
  if (token) params.set('t', token);
  return `/pokladna/uspech?${params.toString()}`;
}
