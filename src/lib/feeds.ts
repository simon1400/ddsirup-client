import { getProducts, getGlobalInfo } from './strapi';
import { buildItemId, normalizeVolume } from './item-id';
import { formatVolumeShort, getProductUrl, getStrapiImageUrl } from './utils';
import { SITE_URL } from './constants';
import type { Product, ProductVariant } from '@/types/product';
import type { GlobalInfo } from '@/types/global-info';

/**
 * Product feed generation for Heureka.cz and Zboží.cz.
 *
 * Specs (checked 2026-10-09):
 *  - Heureka: https://sluzby.heureka.cz/napoveda/xml-feed/
 *  - Zboží:   https://napoveda.sklik.cz/en/shopping-ads/xml-feed-shopping/specifications/
 *
 * Rules shared by both:
 *  - one SHOPITEM per variant (volume); product without variants → one item
 *  - ITEM_ID = buildItemId(slug, volume) — the same id the site pushes to GA4
 *    as `item_id`, so remarketing data and feed products line up
 *  - ITEMGROUP_ID = product slug groups the volumes of one syrup
 *  - sold-out variants (`inStock === false`) are skipped; `null` means in stock
 *  - prices incl. VAT, CZK
 */

const DEFAULTS = {
  brand: 'DD Sirup',
  // Must be an existing leaf of each site's official tree, otherwise the offer
  // stays uncategorised ("Nezařazeno do kategorie"):
  //  - Heureka has no "Sirupy" leaf; syrups live in Šťávy (id 3807),
  //    https://www.heureka.cz/direct/xml-export/shops/heureka-sekce.xml
  //  - Zboží: id 1537, https://www.zbozi.cz/static/categories.csv
  heurekaCategory: 'Heureka.cz | Jídlo a nápoje | Nealkoholické nápoje | Šťávy',
  zboziCategory: 'Potraviny a nápoje | Nápoje | Nealkoholické nápoje | Sirupy',
  deliveryDays: 0,
  deliveryId: 'MESSENGER',
  deliveryPrice: 162,
  freeDeliveryFrom: 999,
} as const;

export type FeedKind = 'heureka' | 'zbozi';

export interface FeedItem {
  itemId: string;
  groupId?: string;
  name: string;
  description: string;
  url: string;
  images: string[];
  priceVat: number;
  vatPercent: number;
  deliveryDays: number;
  deliveryId: string;
  deliveryPrice: number;
  deliveryPriceCod?: number;
  manufacturer: string;
  heurekaCategory: string;
  zboziCategory: string;
  ean?: string;
  productNo?: string;
  volume?: string;
  /** Normalised volume, e.g. "500ml" (Google unit pricing). */
  volumeNorm?: string;
}

/** HTML → plain text, keeping a space where block elements / line breaks were. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\/(p|div|li|h[1-6]|tr|br)\s*>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function money(n: number): string {
  // Max two decimals, dot separator, no thousands separator.
  return (Math.round(n * 100) / 100).toString();
}

function absolute(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith('http') ? url : `${SITE_URL}${url}`;
}

function cleanEan(ean?: string | null): string | undefined {
  const digits = (ean ?? '').replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 14 ? digits : undefined;
}

/**
 * Heureka and Zboží both require a unique URL per offer, variants included
 * (same URL for 0,5 l and 1 l → Heureka rejects one as "Duplicitní záznam URL").
 * `?objem=` uses the same normalised volume as ITEM_ID and preselects that
 * variant on the product page; the page's canonical stays without it.
 */
export function variantUrl(slug: string, categorySlug: string, volume?: string | null): string {
  const base = `${SITE_URL}${getProductUrl(slug, categorySlug)}`;
  const vol = normalizeVolume(volume);
  return vol ? `${base}?objem=${encodeURIComponent(vol)}` : base;
}

/** Build one feed item from a product and (optionally) one of its variants. */
export function buildFeedItem(
  product: Product,
  variant: ProductVariant | undefined,
  info: GlobalInfo | null,
  vatPercent: number
): FeedItem | null {
  const price = variant?.price ?? product.price;
  if (!price || price <= 0) return null;
  if (!product.category?.slug) return null;

  const brand = info?.feedBrand || DEFAULTS.brand;
  const volumeLabel = variant ? formatVolumeShort(variant.volume) ?? variant.name : undefined;
  const name = [brand, product.name, volumeLabel].filter(Boolean).join(' ');

  const images = (product.images ?? [])
    .map((img) => absolute(getStrapiImageUrl(img.url)))
    .filter((u): u is string => !!u);
  if (images.length === 0) return null;

  const freeFrom = info?.feedFreeDeliveryFrom ?? DEFAULTS.freeDeliveryFrom;
  const deliveryPrice = price >= freeFrom ? 0 : (info?.feedDeliveryPrice ?? DEFAULTS.deliveryPrice);
  const deliveryPriceCod =
    info?.feedDeliveryPriceCod != null && info.feedDeliveryPriceCod > 0
      ? price >= freeFrom
        ? 0
        : info.feedDeliveryPriceCod
      : undefined;

  const description = product.description ? htmlToText(product.description) : product.name;

  return {
    itemId: buildItemId(product.slug, variant?.volume),
    groupId: variant ? product.slug : undefined,
    name,
    description,
    url: variantUrl(product.slug, product.category.slug, variant?.volume),
    images,
    priceVat: price,
    vatPercent,
    deliveryDays: info?.feedDeliveryDays ?? DEFAULTS.deliveryDays,
    deliveryId: info?.feedDeliveryId || DEFAULTS.deliveryId,
    deliveryPrice,
    deliveryPriceCod,
    manufacturer: brand,
    heurekaCategory: product.heurekaCategory || info?.feedHeurekaCategory || DEFAULTS.heurekaCategory,
    zboziCategory: product.zboziCategory || info?.feedZboziCategory || DEFAULTS.zboziCategory,
    ean: cleanEan(variant ? variant.ean : product.ean),
    productNo: product.productNo || undefined,
    volume: volumeLabel,
    volumeNorm: normalizeVolume(variant?.volume),
  };
}

/** Load every published product and expand it into feed items. */
export async function loadFeedItems(): Promise<FeedItem[]> {
  const [productsRes, info] = await Promise.all([
    getProducts({ pageSize: 200 }),
    getGlobalInfo(),
  ]);
  const vatPercent = info?.vatRate ?? 12;

  const items: FeedItem[] = [];
  for (const product of productsRes.data) {
    if (product.excludeFromFeed) continue;
    if (!product.publishedAt) continue;

    const variants = (product.variants ?? []).filter((v) => v.inStock !== false);
    if ((product.variants ?? []).length > 0 && variants.length === 0) continue; // all sold out

    if (variants.length === 0) {
      const item = buildFeedItem(product, undefined, info, vatPercent);
      if (item) items.push(item);
      continue;
    }
    for (const variant of variants) {
      const item = buildFeedItem(product, variant, info, vatPercent);
      if (item) items.push(item);
    }
  }
  return items;
}

function deliveryXml(item: FeedItem, indent: string): string {
  const lines = [
    `${indent}<DELIVERY>`,
    `${indent}  <DELIVERY_ID>${xmlEscape(item.deliveryId)}</DELIVERY_ID>`,
    `${indent}  <DELIVERY_PRICE>${money(item.deliveryPrice)}</DELIVERY_PRICE>`,
  ];
  if (item.deliveryPriceCod != null) {
    lines.push(`${indent}  <DELIVERY_PRICE_COD>${money(item.deliveryPriceCod)}</DELIVERY_PRICE_COD>`);
  }
  lines.push(`${indent}</DELIVERY>`);
  return lines.join('\n');
}

function paramXml(item: FeedItem, indent: string): string {
  if (!item.volume) return '';
  return [
    `${indent}<PARAM>`,
    `${indent}  <PARAM_NAME>Objem</PARAM_NAME>`,
    `${indent}  <VAL>${xmlEscape(item.volume)}</VAL>`,
    `${indent}</PARAM>`,
  ].join('\n');
}

function shopItemXml(item: FeedItem, kind: FeedKind): string {
  const i = '  ';
  const ii = '    ';
  const [img, ...alt] = item.images;
  const lines: string[] = [
    `${i}<SHOPITEM>`,
    `${ii}<ITEM_ID>${xmlEscape(item.itemId)}</ITEM_ID>`,
    `${ii}<PRODUCTNAME>${xmlEscape(item.name)}</PRODUCTNAME>`,
    `${ii}<PRODUCT>${xmlEscape(item.name)}</PRODUCT>`,
    `${ii}<DESCRIPTION>${xmlEscape(item.description)}</DESCRIPTION>`,
    `${ii}<URL>${xmlEscape(item.url)}</URL>`,
    `${ii}<IMGURL>${xmlEscape(img)}</IMGURL>`,
    ...alt.map((u) => `${ii}<IMGURL_ALTERNATIVE>${xmlEscape(u)}</IMGURL_ALTERNATIVE>`),
    `${ii}<PRICE_VAT>${money(item.priceVat)}</PRICE_VAT>`,
  ];
  if (kind === 'heureka') {
    lines.push(`${ii}<VAT>${item.vatPercent}%</VAT>`);
  }
  lines.push(`${ii}<MANUFACTURER>${xmlEscape(item.manufacturer)}</MANUFACTURER>`);
  lines.push(
    `${ii}<CATEGORYTEXT>${xmlEscape(kind === 'heureka' ? item.heurekaCategory : item.zboziCategory)}</CATEGORYTEXT>`
  );
  if (item.ean) lines.push(`${ii}<EAN>${item.ean}</EAN>`);
  if (item.productNo) lines.push(`${ii}<PRODUCTNO>${xmlEscape(item.productNo)}</PRODUCTNO>`);
  if (item.groupId) lines.push(`${ii}<ITEMGROUP_ID>${xmlEscape(item.groupId)}</ITEMGROUP_ID>`);
  lines.push(`${ii}<DELIVERY_DATE>${item.deliveryDays}</DELIVERY_DATE>`);
  lines.push(deliveryXml(item, ii));
  const param = paramXml(item, ii);
  if (param) lines.push(param);
  lines.push(`${i}</SHOPITEM>`);
  return lines.join('\n');
}

export function renderFeed(items: FeedItem[], kind: FeedKind): string {
  const root = kind === 'zbozi' ? '<SHOP xmlns="http://www.zbozi.cz/ns/offer/1.0">' : '<SHOP>';
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    root,
    ...items.map((item) => shopItemXml(item, kind)),
    '</SHOP>',
    '',
  ].join('\n');
}

/** Full pipeline: Strapi → XML string. */
export async function generateFeed(kind: FeedKind): Promise<string> {
  const items = await loadFeedItems();
  return renderFeed(items, kind);
}
