/**
 * Shared product identifier used across every marketing integration:
 *
 *   GA4 `item_id`  ===  Heureka/Zboží `ITEM_ID`  ===  Google Ads `ecomm_prodid`
 *
 * One product variant (slug + volume) must map to exactly one stable id so
 * that ad platforms can join the behavioural data (GA4 / remarketing) with the
 * product feeds. Keep this pure and dependency-free — it runs both in the
 * browser (dataLayer pushes) and on the server (feed routes).
 */

/** Normalise a volume label for use inside an id: "500 ml" → "500ml", "1 L" → "1l". */
export function normalizeVolume(volume?: string | null): string | undefined {
  if (!volume) return undefined;
  const cleaned = volume
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/[^a-z0-9.]/g, '');
  return cleaned || undefined;
}

/** The variant whose normalised volume equals `volume` (e.g. from `?objem=1000ml`). */
export function pickVariant<V extends { volume?: string | null }>(
  variants: V[],
  volume?: string | null
): V | undefined {
  const wanted = normalizeVolume(volume);
  if (!wanted) return undefined;
  return variants.find((v) => normalizeVolume(v.volume) === wanted);
}

/**
 * Build the canonical item id.
 *
 *   buildItemId('malina')           → 'malina'
 *   buildItemId('malina', '500ml')  → 'malina-500ml'
 *   buildItemId('malina', '1000 ml')→ 'malina-1000ml'
 */
export function buildItemId(slug: string, volume?: string | null): string {
  const vol = normalizeVolume(volume);
  return vol ? `${slug}-${vol}` : slug;
}
