/**
 * Cookie consent management.
 *
 * Consent values:
 * - "all"       — user accepted all cookies (analytics + marketing)
 * - "necessary"  — user rejected optional cookies
 * - undefined   — user hasn't decided yet (banner should be shown)
 *
 * Cookie name: dd_cookie_consent, expires in 365 days.
 */

export const CONSENT_COOKIE = 'dd_cookie_consent';
const CONSENT_EXPIRY_DAYS = 365;

export type ConsentValue = 'all' | 'necessary';

/** Read consent from cookie (client-side only) */
export function getConsent(): ConsentValue | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=([^;]*)`)
  );
  const val = match ? decodeURIComponent(match[1]) : undefined;
  if (val === 'all' || val === 'necessary') return val;
  return undefined;
}

/** Write consent cookie */
export function setConsent(value: ConsentValue): void {
  if (typeof document === 'undefined') return;
  const expires = new Date();
  expires.setDate(expires.getDate() + CONSENT_EXPIRY_DAYS);
  document.cookie = `${CONSENT_COOKIE}=${value};path=/;expires=${expires.toUTCString()};SameSite=Lax`;
}

/** Whether analytics/marketing tracking is allowed */
export function isTrackingAllowed(): boolean {
  return getConsent() === 'all';
}

/** Window event that reopens the consent banner (footer "Nastavení cookies"). */
export const OPEN_COOKIE_SETTINGS_EVENT = 'open-cookie-settings';

// First-party cookies set by GA4, Google Ads, the Meta Pixel and Seznam (Sklik/Zboží: sid, udid).
const TRACKING_COOKIE_RE = /^(_ga|_gid|_gat|_gcl_|_fbp|_fbc)|^(sid|udid)$/;

/**
 * Withdrawal of consent: tell Google tags consent is denied and delete the
 * first-party tracking cookies. The caller reloads the page afterwards so
 * the already-running scripts (GTM, Pixel) are gone too.
 */
export function revokeTracking(): void {
  if (typeof document === 'undefined') return;
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  w.gtag?.('consent', 'update', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  const host = window.location.hostname;
  const bare = host.replace(/^www\./, '');
  const domains = ['', `;domain=${host}`, `;domain=.${bare}`];
  const past = 'Thu, 01 Jan 1970 00:00:00 GMT';
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0].trim();
    if (!TRACKING_COOKIE_RE.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=;path=/;expires=${past}${d}`;
    }
  }
}
