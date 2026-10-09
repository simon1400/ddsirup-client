'use client';

import { useEffect, useRef } from 'react';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';
import { CheckoutStepper } from '@/components/checkout/CheckoutStepper';
import { Container } from '@/components/ui/Container';
import { useCartStore, useCartTotals } from '@/store/cart.store';
import { trackInitiateCheckout } from '@/lib/facebook-pixel';
import { trackGaBeginCheckout } from '@/lib/ga4';

export default function CheckoutPage() {
  const items = useCartStore((s) => s.items);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const { total, itemCount } = useCartTotals();
  const tracked = useRef(false);

  useEffect(() => {
    if (!tracked.current && items.length > 0) {
      tracked.current = true;
      trackInitiateCheckout({
        contentIds: items.map((i) => String(i.productId)),
        value: total,
        numItems: itemCount,
      });
      trackGaBeginCheckout(items, appliedCoupon?.code);
    }
  }, [items, total, itemCount, appliedCoupon]);

  return (
    <Container className="py-8 min-h-screen">
      <CheckoutStepper activeStep={2} />
      <CheckoutForm />
    </Container>
  );
}
