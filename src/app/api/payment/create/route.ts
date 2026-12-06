import { NextRequest, NextResponse } from 'next/server';
import { createPayment } from '@/lib/comgate';
import {
  createOrder,
  incrementCouponUsage,
  getGlobalInfo,
} from '@/lib/strapi';
import { computeAuthoritativeOrder, OrderPricingError } from '@/lib/order-pricing';
import type { CreateOrderPayload } from '@/types/order';
import { SITE_URL } from '@/lib/constants';
import { buildOrderSuccessPath } from '@/lib/order-access';
import { CONSENT_COOKIE } from '@/lib/consent';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as CreateOrderPayload;

    // 1. Recompute all monetary values server-side from authoritative Strapi
    //    data. Client-sent prices / shipping / discount / total are ignored —
    //    they cannot be trusted (a tampered request could otherwise pay less).
    const priced = await computeAuthoritativeOrder({
      items: body.items,
      couponCode: body.couponCode,
    });

    // 2. Record the cookie consent at checkout. The webhook sends the
    //    server-side Meta CAPI Purchase (hashed e-mail/phone) only when the
    //    customer accepted all cookies — read from the cookie here, never
    //    from the request body. With consent, also keep the Facebook
    //    attribution cookies so that Purchase can be matched to the ad click.
    const trackingConsent = req.cookies.get(CONSENT_COOKIE)?.value === 'all';
    const fbp = trackingConsent ? req.cookies.get('_fbp')?.value : undefined;
    const fbc = trackingConsent ? req.cookies.get('_fbc')?.value : undefined;

    // 3. Create order in Strapi with the verified figures.
    const order = await createOrder({
      ...body,
      items: priced.items,
      subtotal: priced.subtotal,
      shippingCost: priced.shippingCost,
      totalWeight: priced.totalWeight,
      total: priced.total,
      couponCode: priced.couponCode,
      discountAmount: priced.discountAmount > 0 ? priced.discountAmount : undefined,
      orderStatus: 'pending',
      fbp,
      fbc,
      trackingConsent,
    });

    // 4. Increment coupon usage only if the coupon was actually valid & applied.
    if (priced.couponCode) {
      await incrementCouponUsage(priced.couponCode).catch((err) =>
        console.error('[payment/create] Failed to increment coupon usage:', err)
      );
    }

    // 5. Create Comgate payment for the verified total.
    const globalInfo = await getGlobalInfo();
    // Signed link: the bare order number must not unlock the order's PII.
    const successPath = buildOrderSuccessPath(body.orderNumber);
    const payment = await createPayment({
      price: Math.round(priced.total * 100), // to cents
      curr: body.currency || 'CZK',
      label: body.orderNumber.slice(0, 16),
      refId: body.orderNumber,
      email: body.customerEmail,
      method: body.paymentMethod ?? 'ALL',
      returnUrl: `${SITE_URL}${successPath}`,
      cancelUrl: `${SITE_URL}/pokladna?cancelled=1`,
      notifUrl: `${SITE_URL}/api/payment/webhook`,
      test: globalInfo?.comgateTestMode,
    });

    if (payment.code !== '0') {
      return NextResponse.json(
        { error: `Comgate: ${payment.message}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      orderId: order.documentId,
      orderNumber: body.orderNumber,
      transId: payment.transId,
      redirect: payment.redirect,
      successPath,
    });
  } catch (err) {
    if (err instanceof OrderPricingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[payment/create]', err);
    return NextResponse.json(
      { error: 'Interní chyba serveru' },
      { status: 500 }
    );
  }
}
