import { generateGoogleFeed } from '@/lib/google-feed';

/**
 * Google Merchant Center product feed — https://ddsirup.co/google-merchant.xml
 * Merchant Center fetches it on its schedule (daily); regenerated from Strapi per request.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const xml = await generateGoogleFeed();
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch (err) {
    console.error('[feed:google] failed', err);
    return new Response('feed unavailable', { status: 503 });
  }
}
