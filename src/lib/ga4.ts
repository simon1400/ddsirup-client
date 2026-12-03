'use client';

import { buildItemId } from './item-id';
import { isTrackingAllowed } from './consent';
import type { CartItem } from '@/types/cart';
import type { Product, ProductVariant } from '@/types/product';
import type { Order, OrderItem } from '@/types/order';

/**
 * GA4 e-commerce tracking via the GTM dataLayer.
 *
 * Every helper pushes a standard GA4 ecommerce payload
 * (https://developers.google.com/analytics/devguides/collection/ga4/ecommerce)
 * into `window.dataLayer`. GTM picks it up with a Custom Event trigger and
 * forwards it to GA4 / Google Ads / Sklik.
 *
 * Consent (strict): GTM itself only loads after "Přijmout vše"
 * (TrackingScripts.tsx), and nothing is pushed to the dataLayer before that.
 * Events fired before consent wait in an in-memory queue; when the visitor
 * accepts, only the events of the page they are on are flushed (e.g. a
 * purchase on the success page, view_item on the product they are looking
 * at); events from earlier pages are dropped. Rejecting clears the queue.
 *
 * `item_id` is the shared id from `buildItemId()` — identical to the feed
 * ITEM_ID and the Google Ads `ecomm_prodid`, so remarketing lists can be
 * joined with the product feeds.
 */

export const GA4_CURRENCY = 'CZK';
export const GA4_BRAND = 'DD Sirup';

export interface Ga4Item {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  item_variant?: string;
  price: number;
  quantity: number;
  index?: number;
}

export type Ga4EcommerceEvent =
  | 'view_item'
  | 'select_item'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'view_cart'
  | 'begin_checkout'
  | 'add_shipping_info'
  | 'add_payment_info'
  | 'purchase';

/** Google Ads dynamic remarketing page types (retail vertical). */
export type EcommPageType = 'home' | 'category' | 'product' | 'cart' | 'purchase' | 'other';

interface EcommercePayload {
  currency: string;
  value: number;
  items: Ga4Item[];
  coupon?: string;
  transaction_id?: string;
  tax?: number;
  shipping?: number;
  shipping_tier?: string;
  payment_type?: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getDataLayer(): unknown[] | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer ?? [];
  return w.dataLayer;
}

// ── Consent queue ────────────────────────────────────────────────────

type QueuedPush = { path: string; message: Record<string, unknown> };
let consentQueue: QueuedPush[] = [];
let consentListenerAttached = false;

function ensureConsentListener() {
  if (consentListenerAttached || typeof window === 'undefined') return;
  consentListenerAttached = true;
  window.addEventListener('consent-updated', () => {
    const pending = consentQueue;
    consentQueue = [];
    if (!isTrackingAllowed()) return;
    const path = window.location.pathname;
    // Next tick: let TrackingScripts' listener inject GTM (consent default +
    // gtm.start) first, whatever order the listeners were registered in.
    setTimeout(() => {
      pending.filter((q) => q.path === path).forEach((q) => pushNow(q.message));
    }, 0);
  });
}

function pushNow(message: Record<string, unknown>) {
  const dl = getDataLayer();
  if (!dl) return;
  // Always clear the previous `ecommerce` object first, otherwise GTM merges
  // stale `items` from an earlier event into this one.
  dl.push({ ecommerce: null });
  dl.push(message);
}

/** Push an ecommerce event now, or queue it until the visitor accepts cookies. */
export function pushEcommerce(
  event: Ga4EcommerceEvent,
  ecommerce: EcommercePayload,
  extra: Record<string, unknown> = {}
) {
  if (typeof window === 'undefined') return;
  const message = {
    event,
    ecommerce: { ...ecommerce, value: round2(ecommerce.value) },
    ...extra,
  };
  if (isTrackingAllowed()) {
    pushNow(message);
    return;
  }
  consentQueue.push({ path: window.location.pathname, message });
  ensureConsentListener();
}

/**
 * Google Ads dynamic remarketing parameters, pushed alongside the GA4 payload.
 * GTM reads them via Data Layer Variables for the Ads Remarketing tag.
 */
function ecommParams(pageType: EcommPageType, items: Ga4Item[], value: number) {
  return {
    ecomm_pagetype: pageType,
    ecomm_prodid: items.map((i) => i.item_id),
    ecomm_totalvalue: round2(value),
  };
}

// ── Item builders ────────────────────────────────────────────────────

export function ga4ItemFromProduct(
  product: Product,
  variant?: ProductVariant,
  quantity = 1
): Ga4Item {
  return {
    item_id: buildItemId(product.slug, variant?.volume),
    item_name: product.name,
    item_brand: GA4_BRAND,
    item_category: product.category?.name ?? product.category?.slug,
    item_variant: variant?.name ?? variant?.volume,
    price: round2(variant?.price ?? product.price),
    quantity,
  };
}

export function ga4ItemFromCartItem(item: CartItem, quantity = item.quantity): Ga4Item {
  return {
    item_id: buildItemId(item.slug, item.variant?.volume),
    item_name: item.name,
    item_brand: GA4_BRAND,
    item_category: item.categorySlug,
    item_variant: item.variant?.name ?? item.variant?.volume,
    price: round2(item.price),
    quantity,
  };
}

export function ga4ItemFromOrderItem(item: OrderItem): Ga4Item {
  return {
    item_id: buildItemId(item.productSlug, item.variantVolume),
    item_name: item.productName,
    item_brand: GA4_BRAND,
    item_category: item.productCategorySlug,
    item_variant: item.variantName ?? item.variantVolume,
    price: round2(item.unitPrice),
    quantity: item.quantity,
  };
}

function itemsValue(items: Ga4Item[]): number {
  return items.reduce((sum, i) => sum + i.price * i.quantity, 0);
}

// ── Events ───────────────────────────────────────────────────────────

export function trackGaViewItem(product: Product, variant?: ProductVariant) {
  const items = [ga4ItemFromProduct(product, variant, 1)];
  const value = itemsValue(items);
  pushEcommerce('view_item', { currency: GA4_CURRENCY, value, items }, ecommParams('product', items, value));
}

export function trackGaAddToCart(product: Product, variant: ProductVariant | undefined, quantity: number) {
  const items = [ga4ItemFromProduct(product, variant, quantity)];
  pushEcommerce('add_to_cart', { currency: GA4_CURRENCY, value: itemsValue(items), items });
}

/** Removing a whole cart line (trash / X button). */
export function trackGaRemoveFromCart(item: CartItem, quantity = item.quantity) {
  const items = [ga4ItemFromCartItem(item, quantity)];
  pushEcommerce('remove_from_cart', { currency: GA4_CURRENCY, value: itemsValue(items), items });
}

/**
 * Quantity stepper in the cart: a decrease is a `remove_from_cart` for the
 * difference, an increase an `add_to_cart` for the difference. Call it with
 * the line as it is *before* the change.
 */
export function trackGaCartQuantityChange(item: CartItem, newQuantity: number) {
  const diff = newQuantity - item.quantity;
  if (diff === 0) return;
  const items = [ga4ItemFromCartItem(item, Math.abs(diff))];
  pushEcommerce(diff > 0 ? 'add_to_cart' : 'remove_from_cart', {
    currency: GA4_CURRENCY,
    value: itemsValue(items),
    items,
  });
}

export function trackGaViewCart(cartItems: CartItem[]) {
  if (cartItems.length === 0) return;
  const items = cartItems.map((i) => ga4ItemFromCartItem(i));
  const value = itemsValue(items);
  pushEcommerce('view_cart', { currency: GA4_CURRENCY, value, items }, ecommParams('cart', items, value));
}

export function trackGaBeginCheckout(cartItems: CartItem[], coupon?: string) {
  if (cartItems.length === 0) return;
  const items = cartItems.map((i) => ga4ItemFromCartItem(i));
  pushEcommerce('begin_checkout', {
    currency: GA4_CURRENCY,
    value: itemsValue(items),
    items,
    ...(coupon ? { coupon } : {}),
  });
}

export function trackGaAddShippingInfo(cartItems: CartItem[], coupon?: string, shippingTier = 'Messenger') {
  if (cartItems.length === 0) return;
  const items = cartItems.map((i) => ga4ItemFromCartItem(i));
  pushEcommerce('add_shipping_info', {
    currency: GA4_CURRENCY,
    value: itemsValue(items),
    items,
    shipping_tier: shippingTier,
    ...(coupon ? { coupon } : {}),
  });
}

export function trackGaAddPaymentInfo(cartItems: CartItem[], paymentType: string, coupon?: string) {
  if (cartItems.length === 0) return;
  const items = cartItems.map((i) => ga4ItemFromCartItem(i));
  pushEcommerce('add_payment_info', {
    currency: GA4_CURRENCY,
    value: itemsValue(items),
    items,
    payment_type: paymentType,
    ...(coupon ? { coupon } : {}),
  });
}

const PURCHASE_STORAGE_PREFIX = 'ga_purchase_';

/**
 * `purchase` on the success page. Deduplicated per order number in
 * localStorage so a refresh, a back-navigation or the "Zpět" from the bank
 * never produces a second transaction in GA4 / Ads / Sklik.
 *
 * `value` = order total incl. VAT and shipping (what the customer paid).
 * `tax`   = VAT portion of the total, derived from the Global Info VAT rate.
 */
export function trackGaPurchase(order: Order, vatRate: number): boolean {
  if (typeof window === 'undefined') return false;
  const key = PURCHASE_STORAGE_PREFIX + order.orderNumber;
  try {
    if (window.localStorage.getItem(key)) return false;
  } catch {
    // Storage blocked (private mode) — still track, we just can't dedupe.
  }

  const items = order.items.map((i) => ga4ItemFromOrderItem(i));
  const total = order.total;
  const tax = total - total / (1 + vatRate / 100);

  pushEcommerce(
    'purchase',
    {
      transaction_id: order.orderNumber,
      currency: order.currency || GA4_CURRENCY,
      value: total,
      tax: round2(tax),
      shipping: round2(order.shippingCost ?? 0),
      items,
      ...(order.couponCode ? { coupon: order.couponCode } : {}),
    },
    {
      ...ecommParams('purchase', items, total),
      payment_type: order.paymentMethod,
    }
  );

  try {
    window.localStorage.setItem(key, String(Date.now()));
  } catch {
    // ignore
  }
  return true;
}
