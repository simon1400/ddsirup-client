'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuantityControl } from '@/components/ui/QuantityControl';
import { CartSummary } from '@/components/cart/CartSummary';
import { UnavailableItemsAlert } from '@/components/cart/UnavailableItemsAlert';
import { CheckoutStepper } from '@/components/checkout/CheckoutStepper';
import RelatedProducts from '@/components/shop/RelatedProducts';
import { Container } from '@/components/ui/Container';
import { useCartStore } from '@/store/cart.store';
import { useCartValidation } from '@/hooks/use-cart-validation';
import { formatPrice, formatPriceWithoutVat, getStrapiImageUrl, getProductUrl } from '@/lib/utils';
import { useVatRate } from '@/providers/vat-rate-provider';
import { trackGaViewCart, trackGaRemoveFromCart, trackGaCartQuantityChange } from '@/lib/ga4';
import type { Product } from '@/types/product';
import type { CartItem as CartItemType } from '@/types/cart';

export default function CartPage() {
  const vatRate = useVatRate();
  const { items, removeItem, updateQuantity } = useCartStore();
  const { statusByItemId, unavailableItems } = useCartValidation();
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);

  // GA4 view_cart once per visit of the cart page (after hydration of the persisted cart).
  const viewTracked = useRef(false);
  useEffect(() => {
    if (!viewTracked.current && items.length > 0) {
      viewTracked.current = true;
      trackGaViewCart(items);
    }
  }, [items]);

  function handleRemove(item: CartItemType) {
    trackGaRemoveFromCart(item);
    removeItem(item.id);
  }

  function handleQuantity(item: CartItemType, qty: number) {
    trackGaCartQuantityChange(item, qty);
    updateQuantity(item.id, qty);
  }

  useEffect(() => {
    fetch('/api/products/related')
      .then((r) => r.json())
      .then((data) => setRelatedProducts(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  if (items.length === 0) {
    return (
      <Container className="py-8">
        <CheckoutStepper activeStep={1} />
        <div className="text-center py-16">
          <h1 className="text-3xl font-bold mb-4">Košík</h1>
          <p className="text-muted-foreground mb-8">Váš košík je prázdný</p>
          <Button asChild>
            <Link href="/pro-kazdeho">Pokračovat v nákupu</Link>
          </Button>
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-8">
      <CheckoutStepper activeStep={1} />

      <UnavailableItemsAlert
        items={unavailableItems}
        statusByItemId={statusByItemId}
        className="mb-6"
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 min-h-[50vh]">
        {/* Left: Cart table + coupon */}
        <div className="lg:col-span-3">
          {/* Table header */}
          <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-4 pb-3 border-b text-sm font-semibold text-muted-foreground">
            <span>Produkt</span>
            <span className="w-24 text-center">Cena</span>
            <span className="w-28 text-center">Množství</span>
            <span className="w-24 text-right">Mezisoučet</span>
          </div>

          {/* Cart items */}
          <div className="divide-y">
            {items.map((item) => {
              const imgUrl = getStrapiImageUrl(item.thumbnail);
              const status = statusByItemId[item.id];
              const unavailable = status?.available === false;
              return (
                <div key={item.id} className={`py-4 ${unavailable ? 'opacity-60' : ''}`}>
                  {/* Desktop row */}
                  <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleRemove(item)}
                        className="text-coral hover:text-coral/70 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <div className="relative h-16 w-12 shrink-0">
                        {imgUrl ? (
                          <Image src={imgUrl} alt={item.name} fill className="object-contain" />
                        ) : (
                          <div className="w-full h-full bg-muted rounded" />
                        )}
                      </div>
                      <div>
                        <Link href={getProductUrl(item.slug, item.categorySlug)} className="font-medium hover:underline text-sm">
                          {item.name}
                        </Link>
                        {item.variant && (
                          <p className="text-xs text-muted-foreground">{item.variant.name}</p>
                        )}
                        {unavailable && (
                          <p className="text-xs font-semibold text-coral mt-1">
                            {status?.issue === 'out-of-stock' ? 'Vyprodáno' : 'Není dostupné'}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="w-24 text-center">
                      <span className="text-sm text-coral font-medium">{formatPrice(item.price)}</span>
                      <p className="text-xs text-muted-foreground">{formatPriceWithoutVat(item.price, vatRate)} bez DPH</p>
                    </div>
                    <div className="w-28 flex justify-center">
                      <QuantityControl
                        value={item.quantity}
                        onDecrement={() => handleQuantity(item, item.quantity - 1)}
                        onIncrement={() => handleQuantity(item, item.quantity + 1)}
                        size="md"
                        bordered
                      />
                    </div>
                    <div className="w-24 text-right">
                      <span className="text-sm text-coral font-medium">{formatPrice(item.price * item.quantity)}</span>
                      <p className="text-xs text-muted-foreground">{formatPriceWithoutVat(item.price * item.quantity, vatRate)} bez DPH</p>
                    </div>
                  </div>

                  {/* Mobile card */}
                  <div className="sm:hidden flex gap-3">
                    <div className="relative h-20 w-16 shrink-0">
                      {imgUrl ? (
                        <Image src={imgUrl} alt={item.name} fill className="object-contain" />
                      ) : (
                        <div className="w-full h-full bg-muted rounded" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link href={getProductUrl(item.slug, item.categorySlug)} className="font-medium hover:underline text-sm leading-tight">
                            {item.name}
                          </Link>
                          {item.variant && (
                            <p className="text-xs text-muted-foreground">{item.variant.name}</p>
                          )}
                          {unavailable && (
                            <p className="text-xs font-semibold text-coral mt-1">
                              {status?.issue === 'out-of-stock' ? 'Vyprodáno' : 'Není dostupné'}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => handleRemove(item)}
                          className="text-coral hover:text-coral/70 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-sm text-coral font-medium mt-1">{formatPrice(item.price)}</p>
                      <p className="text-xs text-muted-foreground">{formatPriceWithoutVat(item.price, vatRate)} bez DPH</p>
                      <div className="flex items-center justify-between mt-2">
                        <QuantityControl
                          value={item.quantity}
                          onDecrement={() => handleQuantity(item, item.quantity - 1)}
                          onIncrement={() => handleQuantity(item, item.quantity + 1)}
                          size="md"
                          bordered
                        />
                        <div className="text-right">
                          <span className="text-sm text-coral font-medium">{formatPrice(item.price * item.quantity)}</span>
                          <p className="text-xs text-muted-foreground">{formatPriceWithoutVat(item.price * item.quantity, vatRate)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* Right: Summary */}
        <div className="lg:col-span-2">
          <CartSummary />
        </div>
      </div>

      <RelatedProducts products={relatedProducts} className="mt-20 mb-8" />
    </Container>
  );
}
