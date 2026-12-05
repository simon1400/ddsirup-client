import { buildItemId } from './item-id';
import type { Order } from '@/types/order';

/**
 * Heureka "Ověřeno zákazníky" — after a paid order, tell Heureka who bought
 * what, so it emails the customer a satisfaction questionnaire.
 *
 * API: POST https://api.heureka.cz/shop-certification/v2/order/log
 * Docs: https://github.com/heureka/overeno-zakazniky/blob/master/docs/api-documentation-cs.md
 *
 * Server-side only (the API key must never reach the browser). Skipped when
 * the key is not configured or the customer ticked the opt-out at checkout.
 * `productItemIds` must equal the ITEM_IDs of the Heureka feed.
 */

const ENDPOINT = 'https://api.heureka.cz/shop-certification/v2/order/log';
const TIMEOUT_MS = 10_000;

export type HeurekaLogResult = 'sent' | 'skipped-no-key' | 'skipped-opt-out';

export async function logOrderToHeureka(order: Order): Promise<HeurekaLogResult> {
  const apiKey = process.env.HEUREKA_OVERENO_KEY;
  if (!apiKey) return 'skipped-no-key';
  if (order.heurekaOptOut) return 'skipped-opt-out';

  const productItemIds = [
    ...new Set((order.items ?? []).map((i) => buildItemId(i.productSlug, i.variantVolume))),
  ];

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json;charset=utf-8' },
    body: JSON.stringify({
      apiKey,
      email: order.customerEmail,
      orderId: order.orderNumber,
      ...(productItemIds.length ? { productItemIds } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const data = (await res.json().catch(() => null)) as { code?: number; message?: string } | null;
  if (!res.ok || data?.code !== 200) {
    throw new Error(`Heureka order/log ${res.status}: ${JSON.stringify(data)}`);
  }
  return 'sent';
}
