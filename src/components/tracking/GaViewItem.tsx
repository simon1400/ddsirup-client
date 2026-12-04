'use client';

import { useEffect } from 'react';
import { trackGaViewItem } from '@/lib/ga4';
import { pickVariant } from '@/lib/item-id';
import type { Product } from '@/types/product';

/**
 * Fires GA4 `view_item` once per product page mount, for the variant the page
 * opened with: the one from `?objem=` (feed links), otherwise the default
 * (most expensive) variant — same choice as ProductVariantSection.
 */
export function GaViewItem({ product, initialVolume }: { product: Product; initialVolume?: string }) {
  useEffect(() => {
    const variants = product.variants ?? [];
    const defaultVariant =
      pickVariant(variants, initialVolume) ??
      variants
        .filter((v) => typeof v.price === 'number' && v.price > 0)
        .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0];
    trackGaViewItem(product, defaultVariant);
    // Only re-fire when the product itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.documentId, initialVolume]);

  return null;
}
