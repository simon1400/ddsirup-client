import { loadFeedItems, money, xmlEscape, type FeedItem } from './feeds';

/**
 * Google Merchant Center product feed (RSS 2.0 + g: namespace).
 * Spec: https://support.google.com/merchants/answer/7052112
 *
 * Built from the same items as the Heureka/Zboží feeds, so `g:id` = ITEM_ID =
 * GA4 `item_id` / Ads `ecomm_prodid`, and every volume has its own `?objem=` link.
 */

// Food, Beverages & Tobacco > Beverages > Fruit Flavored Drinks — the closest
// non-alcoholic leaf for syrups (Cocktail Mixes sits under Alcoholic Beverages).
const GOOGLE_PRODUCT_CATEGORY = '8036';

/** "500ml" → "500ml", "1000ml" → "1000ml"; anything that isn't <number><ml|l> is dropped. */
function unitMeasure(volumeNorm?: string): string | undefined {
  return volumeNorm && /^\d+(\.\d+)?(ml|l)$/.test(volumeNorm) ? volumeNorm : undefined;
}

function itemXml(item: FeedItem): string {
  const t = '      ';
  const [img, ...alt] = item.images;
  const lines = [
    '    <item>',
    `${t}<g:id>${xmlEscape(item.itemId)}</g:id>`,
    `${t}<g:title>${xmlEscape(item.name.slice(0, 150))}</g:title>`,
    `${t}<g:description>${xmlEscape(item.description.slice(0, 5000))}</g:description>`,
    `${t}<g:link>${xmlEscape(item.url)}</g:link>`,
    `${t}<g:image_link>${xmlEscape(img)}</g:image_link>`,
    ...alt.slice(0, 10).map((u) => `${t}<g:additional_image_link>${xmlEscape(u)}</g:additional_image_link>`),
    `${t}<g:availability>in_stock</g:availability>`,
    `${t}<g:price>${money(item.priceVat)} CZK</g:price>`,
    `${t}<g:brand>${xmlEscape(item.manufacturer)}</g:brand>`,
    item.ean ? `${t}<g:gtin>${item.ean}</g:gtin>` : `${t}<g:identifier_exists>no</g:identifier_exists>`,
    `${t}<g:condition>new</g:condition>`,
    `${t}<g:google_product_category>${GOOGLE_PRODUCT_CATEGORY}</g:google_product_category>`,
  ];
  if (item.groupId) lines.push(`${t}<g:item_group_id>${xmlEscape(item.groupId)}</g:item_group_id>`);
  if (item.volume) lines.push(`${t}<g:size>${xmlEscape(item.volume)}</g:size>`);
  const measure = unitMeasure(item.volumeNorm);
  if (measure) {
    lines.push(`${t}<g:unit_pricing_measure>${measure}</g:unit_pricing_measure>`);
    lines.push(`${t}<g:unit_pricing_base_measure>1l</g:unit_pricing_base_measure>`);
  }
  lines.push(
    `${t}<g:shipping>`,
    `${t}  <g:country>CZ</g:country>`,
    `${t}  <g:service>Messenger</g:service>`,
    `${t}  <g:price>${money(item.deliveryPrice)} CZK</g:price>`,
    `${t}</g:shipping>`,
    '    </item>'
  );
  return lines.join('\n');
}

export function renderGoogleFeed(items: FeedItem[]): string {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '  <channel>',
    '    <title>DD Sirup</title>',
    '    <link>https://ddsirup.co</link>',
    '    <description>DD Sirup – sirupy z pravého ovoce</description>',
    ...items.map(itemXml),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export async function generateGoogleFeed(): Promise<string> {
  return renderGoogleFeed(await loadFeedItems());
}
