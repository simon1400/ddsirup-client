import { generateFeed } from '@/lib/feeds';

/**
 * Zboží.cz product feed — https://ddsirup.co/zbozi.xml
 * Also used by Sklik product ads (they read the Zboží feed).
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const xml = await generateFeed('zbozi');
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch (err) {
    console.error('[feed:zbozi] failed', err);
    return new Response('feed unavailable', { status: 503 });
  }
}
