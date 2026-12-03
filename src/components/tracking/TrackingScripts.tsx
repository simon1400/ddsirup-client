'use client';

import { useEffect, useState, useCallback } from 'react';
import Script from 'next/script';
import { isTrackingAllowed } from '@/lib/consent';

/**
 * Tracking scripts — strict consent.
 *
 * Nothing third-party loads until the visitor clicks "Přijmout vše":
 * - GTM (GA4, Sklik, …) is injected only when consent is `all` — on mount for
 *   a returning visitor, or right at the banner click (no reload needed).
 *   Without consent there are no cookieless GA4 pings and no Sklik hits.
 * - Facebook Pixel likewise loads only after consent.
 *
 * GTM's own `gtm.js` page view then fires the page-view tags for the current
 * page; ecommerce events queued before consent are flushed by src/lib/ga4.ts.
 */
export function TrackingScripts({
  gtmId,
  fbPixelId,
}: {
  gtmId?: string;
  fbPixelId?: string;
}) {
  const [fbAllowed, setFbAllowed] = useState(false);

  const handleConsentUpdate = useCallback(() => {
    const allowed = isTrackingAllowed();
    setFbAllowed(allowed);
    if (allowed && gtmId) loadGtm(gtmId);
  }, [gtmId]);

  useEffect(() => {
    // Returning visitor with an existing consent cookie
    handleConsentUpdate();
    // Banner clicks
    window.addEventListener('consent-updated', handleConsentUpdate);
    return () =>
      window.removeEventListener('consent-updated', handleConsentUpdate);
  }, [handleConsentUpdate]);

  return (
    <>
      {/* Facebook Pixel — only after consent */}
      {fbAllowed && fbPixelId && (
        <Script
          id="fb-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${fbPixelId}');`,
          }}
        />
      )}
    </>
  );
}

/**
 * Inject GTM once per page lifetime. Consent defaults are pushed as granted
 * (we only get here with consent) before `gtm.start`, so Google tags report
 * the correct consent state (gcs=G111).
 */
function loadGtm(gtmId: string) {
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; __ddGtmLoaded?: boolean };
  if (w.__ddGtmLoaded) return;
  w.__ddGtmLoaded = true;
  w.dataLayer = w.dataLayer ?? [];
  const dataLayer = w.dataLayer;
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  w.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'granted',
    ad_user_data: 'granted',
    ad_personalization: 'granted',
  });
  dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
  document.head.appendChild(script);
}
