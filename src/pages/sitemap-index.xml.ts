import type { APIRoute } from 'astro';
import { buildCanonicalSitemapUrls, renderUrlset } from '../lib/sitemap';

/**
 * Canonical sitemap for crawlers. Wix reserves `/sitemap.xml` and `*-sitemap.xml`
 * (those still need dashboard Blog Page URL + robots Sitemap line updates).
 */
export const GET: APIRoute = async () => {
  const urls = await buildCanonicalSitemapUrls();
  return new Response(renderUrlset(urls), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
