import { listBlogPosts } from './blog';
import { listPublishedJobs } from './jobs';
import type { Locale } from './locales';
import { SITE_ORIGIN, localePath } from './paths';
import { INDUSTRY_SLUGS } from './solutions';

export type SitemapUrl = {
  loc: string;
  lastmod?: string;
};

/** Internal (EN-shaped) paths that are indexable in every locale. */
const INDEXABLE_INTERNAL_PATHS: string[] = [
  '/',
  '/product',
  '/about',
  '/contact',
  '/get-in-touch',
  '/calculator',
  '/customers',
  '/jobs',
  '/blog',
  '/privacy',
  '/cookies',
  '/system-requirements',
  ...INDUSTRY_SLUGS.map((slug) => `/industries/${slug}`),
];

const LOCALES: Locale[] = ['en', 'se', 'lt'];

function absolute(pathname: string): string {
  if (pathname === '/') return `${SITE_ORIGIN}/`;
  return `${SITE_ORIGIN}${pathname.replace(/\/+$/, '')}`;
}

function toIsoDate(value: unknown): string | undefined {
  if (!value) return undefined;
  try {
    const d = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(d.getTime())) return undefined;
    return d.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

/**
 * Canonical indexable URLs for EN / SV / LT (pages, industries, jobs, blog).
 * Served at `/sitemap-index.xml` because Wix reserves `/sitemap.xml` and `*-sitemap.xml`.
 */
export async function buildCanonicalSitemapUrls(): Promise<SitemapUrl[]> {
  const urls: SitemapUrl[] = [];
  const seen = new Set<string>();

  const add = (pathname: string, lastmod?: string) => {
    const loc = absolute(pathname);
    if (seen.has(loc)) return;
    seen.add(loc);
    urls.push(lastmod ? { loc, lastmod } : { loc });
  };

  for (const locale of LOCALES) {
    for (const path of INDEXABLE_INTERNAL_PATHS) {
      add(localePath(locale, path));
    }
  }

  const [{ posts }, enJobs, seJobs, ltJobs] = await Promise.all([
    listBlogPosts(100),
    listPublishedJobs('en'),
    listPublishedJobs('se'),
    listPublishedJobs('lt'),
  ]);

  for (const post of posts) {
    if (!post.slug) continue;
    const lastmod = toIsoDate(post.firstPublishedDate);
    const enPath = `/blog/${post.slug}`;
    for (const locale of LOCALES) {
      add(localePath(locale, enPath), lastmod);
    }
  }

  const addJobs = (locale: Locale, result: Awaited<ReturnType<typeof listPublishedJobs>>) => {
    if (result.status !== 'ok') return;
    for (const job of result.jobs) {
      if (!job.slug) continue;
      add(localePath(locale, `/jobs/${job.slug}`));
    }
  };
  addJobs('en', enJobs);
  addJobs('se', seJobs);
  addJobs('lt', ltJobs);

  return urls.sort((a, b) => a.loc.localeCompare(b.loc));
}

export function renderUrlset(urls: SitemapUrl[]): string {
  const body = urls
    .map((u) => {
      const last = u.lastmod ? `\n<lastmod>${u.lastmod}</lastmod>` : '';
      return `<url>\n<loc>${escapeXml(u.loc)}</loc>${last}\n</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
