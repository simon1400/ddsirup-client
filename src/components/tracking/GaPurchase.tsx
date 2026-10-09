'use client';

import { useEffect, useRef } from 'react';
import { trackGaPurchase } from '@/lib/ga4';
import type { Order } from '@/types/order';

/**
 * Fires GA4 `purchase` on the success page, deduplicated per order number
 * (see trackGaPurchase). The Facebook Purchase is handled separately by
 * FacebookPurchase — the two are independent.
 */
export function GaPurchase({ order, vatRate }: { order: Order; vatRate: number }) {
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    trackGaPurchase(order, vatRate);
  }, [order, vatRate]);

  return null;
}
