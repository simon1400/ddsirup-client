import { generateFeed } from '@/lib/feeds';

/**
 * Heureka.cz product feed — https://ddsirup.co/heureka.xml
 * Heureka pulls it every 2–4 h; we regenerate on request from Strapi.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const xml = await generateFeed('heureka');
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch (err) {
    console.error('[feed:heureka] failed', err);
    return new Response('feed unavailable', { status: 503 });
  }
}
