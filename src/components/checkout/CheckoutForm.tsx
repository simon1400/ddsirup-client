'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useCartStore, useCartTotals } from '@/store/cart.store';
import { useCartValidation } from '@/hooks/use-cart-validation';
import { UnavailableItemsAlert } from '@/components/cart/UnavailableItemsAlert';
import { formatPrice, generateOrderNumber } from '@/lib/utils';
import { checkoutSchema, ZIP_REGEX, type CheckoutFormValues } from './checkout.schema';
import { FieldError } from './checkout.helpers';
import { BillingSection } from './BillingSection';
import { ShippingSection } from './ShippingSection';
import { CouponSection } from './CouponSection';
import { OrderSummary } from './OrderSummary';
import { PaymentSection } from './PaymentSection';
import { FreeShippingProgress } from '@/components/shop/FreeShippingProgress';
import { trackGaAddShippingInfo, trackGaAddPaymentInfo } from '@/lib/ga4';

export function CheckoutForm() {
  const router = useRouter();
  const { items, clearCart, appliedCoupon } = useCartStore();
  const { subtotal, discount, shipping, total, totalWeight, packageCount } = useCartTotals();
  const { statusByItemId, unavailableItems, hasBlockingIssues } = useCartValidation();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      billingAddress: { country: 'CZ' },
      shippingAddress: { country: 'CZ' },
      isCompany: false,
      shipToDifferentAddress: false,
      paymentMethod: 'ALL',
      agreedToTerms: false,
      heurekaOptOut: false,
      forChildren: 'false',
      forBar: 'false',
    },
  });

  const shipToDifferentAddress = form.watch('shipToDifferentAddress');
  const paymentMethod = form.watch('paymentMethod');
  const errors = form.formState.errors;

  // GA4 add_shipping_info: once, the first time a complete delivery address
  // exists (billing address, or the separate shipping address when enabled).
  const shippingTracked = useRef(false);
  const [bStreet, bCity, bZip, sStreet, sCity, sZip] = form.watch([
    'billingAddress.street',
    'billingAddress.city',
    'billingAddress.zip',
    'shippingAddress.street',
    'shippingAddress.city',
    'shippingAddress.zip',
  ]);
  useEffect(() => {
    if (shippingTracked.current || items.length === 0) return;
    const [street, city, zip] = shipToDifferentAddress
      ? [sStreet, sCity, sZip]
      : [bStreet, bCity, bZip];
    const complete = !!street && street.length >= 3 && !!city && city.length >= 2 && !!zip && ZIP_REGEX.test(zip);
    if (complete) {
      shippingTracked.current = true;
      trackGaAddShippingInfo(items, appliedCoupon?.code);
    }
  }, [bStreet, bCity, bZip, sStreet, sCity, sZip, shipToDifferentAddress, items, appliedCoupon]);

  // GA4 add_payment_info: once, when the customer actively picks a payment
  // method (the form starts with 'ALL' preselected). If they never touch it,
  // the submit handler sends it instead.
  const paymentTracked = useRef(false);
  const initialPaymentMethod = useRef(paymentMethod);
  useEffect(() => {
    if (paymentTracked.current || items.length === 0) return;
    if (paymentMethod && paymentMethod !== initialPaymentMethod.current) {
      paymentTracked.current = true;
      trackGaAddPaymentInfo(items, paymentMethod, appliedCoupon?.code);
    }
  }, [paymentMethod, items, appliedCoupon]);

  async function onSubmit(values: CheckoutFormValues) {
    if (hasBlockingIssues) {
      setError('Košík obsahuje nedostupné položky. Odeberte je prosím a zkuste to znovu.');
      return;
    }

    if (values.isCompany) {
      let hasError = false;
      const ba = values.billingAddress;
      if (!ba.company || ba.company.length < 2) {
        form.setError('billingAddress.company', { message: 'Název firmy je povinný' });
        hasError = true;
      }
      if (!ba.ico || ba.ico.length < 6) {
        form.setError('billingAddress.ico', { message: 'IČO je povinné' });
        hasError = true;
      }
      if (hasError) return;
    }

    if (values.shipToDifferentAddress) {
      let hasError = false;
      const sa = values.shippingAddress;
      if (!sa?.street || sa.street.length < 3) {
        form.setError('shippingAddress.street', { message: 'Ulice je povinná' });
        hasError = true;
      }
      if (!sa?.city || sa.city.length < 2) {
        form.setError('shippingAddress.city', { message: 'Město je povinné' });
        hasError = true;
      }
      if (!sa?.zip || !ZIP_REGEX.test(sa.zip)) {
        form.setError('shippingAddress.zip', { message: 'Neplatné PSČ (formát: 123 45)' });
        hasError = true;
      }
      if (hasError) return;
    }

    setIsLoading(true);
    setError(null);

    // GA4 funnel fallbacks for customers who never triggered the steps above.
    if (!shippingTracked.current) {
      shippingTracked.current = true;
      trackGaAddShippingInfo(items, appliedCoupon?.code);
    }
    if (!paymentTracked.current) {
      paymentTracked.current = true;
      trackGaAddPaymentInfo(items, values.paymentMethod, appliedCoupon?.code);
    }

    try {
      const orderNumber = generateOrderNumber();

      const shippingAddr = values.shipToDifferentAddress
        ? {
            street: values.shippingAddress!.street!,
            streetLine2: values.shippingAddress!.streetLine2,
            city: values.shippingAddress!.city!,
            zip: values.shippingAddress!.zip!,
            country: 'CZ',
            company: values.shippingAddress!.company,
          }
        : values.billingAddress;

      const res = await fetch('/api/payment/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          items: items.map((item) => ({
            productName: item.name,
            productSlug: item.slug,
            productCategorySlug: item.categorySlug,
            unitPrice: item.price,
            quantity: item.quantity,
            totalPrice: item.price * item.quantity,
            thumbnail: item.thumbnail,
            variantName: item.variant?.name,
            variantVolume: item.variant?.volume,
          })),
          subtotal,
          shippingCost: shipping,
          totalWeight,
          total,
          currency: 'CZK',
          customerEmail: values.email,
          customerFirstName: values.firstName,
          customerLastName: values.lastName,
          customerPhone: values.phone,
          shippingAddress: shippingAddr,
          billingAddress: values.billingAddress,
          notes: values.notes,
          couponCode: appliedCoupon?.code,
          discountAmount: discount > 0 ? discount : undefined,
          paymentMethod: values.paymentMethod,
          customerForChildren: values.forChildren === 'true',
          customerForBar: values.forBar === 'true',
          heurekaOptOut: values.heurekaOptOut,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Chyba při vytváření platby');

      clearCart();

      if (data.redirect) {
        window.location.href = data.redirect;
      } else {
        router.push(data.successPath ?? `/pokladna/uspech?order=${orderNumber}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nastala chyba. Zkuste to prosím znovu.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">
        {/* Left column — Billing */}
        <div className="space-y-4 lg:space-y-6">
          <BillingSection form={form} />
        </div>

        {/* Right column — Shipping, Notes, Payment, Summary */}
        <div className="space-y-4 lg:space-y-6">
          <ShippingSection form={form} shipToDifferentAddress={shipToDifferentAddress} />

          <div className="border-t pt-4 lg:pt-6">
            <h2 className="text-lg font-semibold mb-3">Další informace</h2>
            <div>
              <Label htmlFor="notes">Poznámky k objednávce (volitelný)</Label>
              <Textarea
                id="notes"
                className="mt-1"
                placeholder="Poznámky k Vaší objednávce, např. speciální požadavky na doručení."
                rows={3}
                {...form.register('notes')}
              />
            </div>
          </div>

          <div className="border-t pt-4 lg:pt-6">
            <h2 className="text-lg font-semibold mb-3">Způsob platby</h2>
            <PaymentSection form={form} currentMethod={paymentMethod} />
          </div>

          {/* Order summary card */}
          <div className="bg-muted/50 rounded-2xl p-6 space-y-5">
            <h2 className="text-2xl font-bold italic text-coral">Vaše objednávka</h2>

            <FreeShippingProgress />

            <OrderSummary
              subtotal={subtotal}
              discount={discount}
              shipping={shipping}
              total={total}
              couponCode={appliedCoupon?.code}
              totalWeight={totalWeight}
              packageCount={packageCount}
            />

            <CouponSection />

            

            <div className="space-y-1">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  id="agreedToTerms"
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-foreground"
                  {...form.register('agreedToTerms')}
                />
                <span className="text-sm">
                  Přečetl/a jsem si{' '}
                  <a href="/obchodni-podminky" className="underline hover:text-foreground">
                    obchodní podmínky
                  </a>{' '}
                  a souhlasím s nimi *
                </span>
              </label>
              <FieldError message={errors.agreedToTerms?.message} />
            </div>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                id="heurekaOptOut"
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-foreground"
                {...form.register('heurekaOptOut')}
              />
              <span className="text-sm">
                Nesouhlasím se zasláním dotazníku spokojenosti v rámci programu Ověřeno zákazníky,
                který pomáhá zlepšovat naše služby.
              </span>
            </label>
            <p className="text-xs text-muted-foreground">
              Vaše osobní údaje budou použity k vyřízení Vaší objednávky, zvýšení spokojenosti po celou
              dobu procházení tohoto webu a k dalším účelům popsaným na stránce{' '}
              <a href="/ochrana-osobnich-udaju" className="underline hover:text-foreground">
                ochrana osobních údajů
              </a>
              .
            </p>

            <UnavailableItemsAlert items={unavailableItems} statusByItemId={statusByItemId} />

            {error && (
              <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
            )}

            <Button
              type="submit"
              className="w-full bg-coral hover:bg-coral/90 text-white font-bold uppercase tracking-wider rounded-full h-12 text-base"
              disabled={isLoading || items.length === 0 || hasBlockingIssues}
            >
              {isLoading ? 'Zpracovávám...' : `Zaplatit ${formatPrice(total)}`}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Platba je zpracována bezpečně přes Comgate.
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}
