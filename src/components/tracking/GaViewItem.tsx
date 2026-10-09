'use client';

import { useEffect } from 'react';
import { trackGaViewItem } from '@/lib/ga4';
import type { Product } from '@/types/product';

/**
 * Fires GA4 `view_item` once per product page mount. Uses the default
 * (most expensive) variant like the price shown in ProductVariantSection.
 */
export function GaViewItem({ product }: { product: Product }) {
  useEffect(() => {
    const variants = product.variants ?? [];
    const defaultVariant = variants
      .filter((v) => typeof v.price === 'number' && v.price > 0)
      .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0];
    trackGaViewItem(product, defaultVariant);
    // Only re-fire when the product itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.documentId]);

  return null;
}
