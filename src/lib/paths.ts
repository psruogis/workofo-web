import { DEFAULT_LOCALE, type Locale } from './locales';
import { isIndustrySlug, type IndustrySlug } from './solutions';
import { swedishPublicPath } from './swedish/paths';
import { lithuanianPublicPath } from './lithuanian/paths';

/** Production site origin for canonical / hreflang. */
export const SITE_ORIGIN = 'https://www.workofo.com';

/** Path relative to locale root, always starting with `/` (e.g. `/home`, `/blog/foo`). */
export function normalizePath(path = '/'): string {
  if (!path || path === '/') return '/';
  return path.startsWith('/') ? path : `/${path}`;
}

/**
 * Build a locale-aware href. English (default) has no `/en` prefix.
 * Locale homepages: EN `/`, SV `/sv/`, LT `/lt/`.
 */
export function localePath(locale: Locale, path = '/'): string {
  const p = normalizePath(path);
  if (locale === 'se') {
    const pub = swedishPublicPath(p);
    // Wix CDN 301s `/sv/` → `/sv`, so the live 200 homepage is slashless.
    if (pub === '/') return '/sv';
    return `/sv${pub}`;
  }
  if (locale === 'lt') {
    const pub = lithuanianPublicPath(p);
    if (pub === '/') return '/lt';
    return `/lt${pub}`;
  }
  if (locale === DEFAULT_LOCALE) {
    if (p === '/cookie-policy') return '/cookies';
    return p === '/' ? '/' : p;
  }
  if (p === '/') return `/${locale}`;
  return `/${locale}${p}`;
}

/** Absolute HTTPS www canonical for a locale-relative path. */
export function canonicalUrl(locale: Locale, path = '/', host?: string): string {
  const origin =
    host === 'workofo.com' || host === 'www.workofo.com' || !host ? SITE_ORIGIN : `https://${host}`;
  return `${origin}${localePath(locale, path)}`;
}

/** Canonical industry URLs: `/industries/{slug}` (EN unprefixed). */
export function industryPath(locale: Locale, slug: IndustrySlug): string {
  return localePath(locale, `/industries/${slug}`);
}

/** Confirmed legacy /post/ → /blog/ mappings (content-verified + Max 2026-12-01). */
export const CONFIRMED_POST_REDIRECTS: Record<string, string> = {
  'how-workforce-management-solutions-can-reduce-costs':
    '/blog/how-workforce-management-solutions-can-reduce-costs',
  'summer-vacation-challenges-to-workforce-management-be-prepared':
    '/blog/summer-vacation-challenges-to-workforce-management-be-prepared',
  '10-best-workforce-optimization-software-for-your-business':
    '/blog/10-best-workforce-optimization-software-for-your-business',
  'workforce-optimization-software':
    '/blog/10-best-workforce-optimization-software-for-your-business',
  'contact-center-workforce-management':
    '/blog/contact-center-workforce-management-made-easy-tips-and-tricks',
  'workforce-management-industry-trends-and-the-path-to-automated-planning-solutions':
    '/blog/workforce-management-industry-trends-and-the-path-to-automated-planning-solutions',
  '7-best-ways-to-improve-your-workforce-management':
    '/blog/7-best-ways-to-improve-your-workforce-management',
  'ai-and-machine-learning-in-retail-staffing':
    '/blog/technology-in-retail-how-ai-and-machine-learning-revolutionize-staffing',
};

/**
 * Map legacy public paths to the current canonical pathname.
 * Returns null when no redirect is needed.
 */
export function legacyPathRedirect(pathname: string): string | null {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  // Max 2026-12-01 service / demo aliases
  if (path === '/service-page/demo-version') return '/get-in-touch';
  if (path === '/pricing') return '/calculator';
  if (path === '/restaurants') return '/industries/restaurants';
  if (path === '/contact-centres' || path === '/contact-centers') return '/industries/contact-centre';
  if (path === '/logistic-centres' || path === '/logistic-centers' || path === '/logistics') {
    return '/industries/logistics';
  }
  if (path === '/aviation') return '/industries/aviation';
  if (path === '/industries') return '/#industries';
  if (path === '/case-studies') return '/#industries';

  // Blog tag archives → blog index
  if (path === '/blog/tags' || path.startsWith('/blog/tags/')) return '/blog';

  // EN ranking / short industry aliases
  if (path === '/aviation-scheduling-software') return '/industries/aviation';
  if (path === '/contact-centre-scheduling-software') return '/industries/contact-centre';
  if (path === '/restaurant-scheduling-software') return '/industries/restaurants';
  if (path === '/logistics-scheduling-software') return '/industries/logistics';
  if (path === '/retail') return '/industries/retail';
  if (path === '/retail-scheduling-software') return '/industries/retail';

  // About alias → canonical About page
  if (path === '/about-us') return '/about';
  const locAboutUs = path.match(/^\/(sv|lt)\/about-us$/);
  if (locAboutUs) return localePath(locAboutUs[1] === 'sv' ? 'se' : 'lt', '/about');

  // Spanish locale removed → English equivalents (strip /es)
  if (path === '/es' || path === '/es/') return '/';
  if (path.startsWith('/es/')) {
    const rest = path.slice(3) || '/';
    const mapped = legacyPathRedirect(rest);
    if (mapped) return mapped;
    if (rest === '/home' || rest === '/') return '/';
    return rest;
  }

  // English used to live under `/en/…`; strip and remap.
  if (path === '/en' || path === '/en/') return '/';
  if (path.startsWith('/en/')) {
    const rest = path.slice(3) || '/';
    if (rest === '/home' || rest === '/') return '/';
    if (rest === '/retail-scheduling-software' || rest === '/retail') return '/industries/retail';
    if (rest === '/aviation-scheduling-software') return '/industries/aviation';
    if (rest === '/contact-centre-scheduling-software') return '/industries/contact-centre';
    if (rest === '/restaurant-scheduling-software') return '/industries/restaurants';
    if (rest === '/logistics-scheduling-software') return '/industries/logistics';
    const enSolutions = rest.match(/^\/solutions\/([^/]+)$/);
    if (enSolutions && isIndustrySlug(enSolutions[1])) {
      return `/industries/${enSolutions[1]}`;
    }
    const enIndustries = rest.match(/^\/industries\/([^/]+)$/);
    if (enIndustries && isIndustrySlug(enIndustries[1])) {
      return `/industries/${enIndustries[1]}`;
    }
    const nested = legacyPathRedirect(rest);
    if (nested) return nested;
    return rest;
  }

  // Unprefixed EN `/solutions/{slug}` → `/industries/{slug}`
  const enSolutions = path.match(/^\/solutions\/([^/]+)$/);
  if (enSolutions && isIndustrySlug(enSolutions[1])) {
    return `/industries/${enSolutions[1]}`;
  }

  // Prefixed locales: `/sv|lt/solutions/{slug}` and ranking slug
  const locSolutions = path.match(/^\/(sv|lt)\/solutions\/([^/]+)$/);
  if (locSolutions && isIndustrySlug(locSolutions[2])) {
    return localePath(locSolutions[1] === 'sv' ? 'se' : 'lt', `/industries/${locSolutions[2]}`);
  }
  const locRetail = path.match(/^\/(sv|lt)\/retail-scheduling-software$/);
  if (locRetail) {
    return localePath(locRetail[1] === 'sv' ? 'se' : 'lt', '/industries/retail');
  }

  // Swedish legacy industry / privacy aliases (brief §3)
  if (path === '/sv/contact-centre-scheduling-software') return '/sv/branscher/kontaktcenter';
  if (path === '/sv/restaurant-scheduling-software') return '/sv/branscher/restauranger';
  if (path === '/sv/retail') return '/sv/branscher/handel';
  if (path === '/sv/privacy-policy') return '/sv/integritetspolicy';
  if (path === '/sv/aviation-scheduling-software') return '/sv/branscher/flygplatser';
  if (path === '/sv/logistics-scheduling-software') return '/sv/branscher/logistik';
  if (path === '/sv/retail-scheduling-software') return '/sv/branscher/handel';

  // Lithuanian legacy industry / privacy aliases (same shape as EN/SV)
  if (path === '/lt/contact-centre-scheduling-software') return '/lt/sektoriai/kontaktu-centrai';
  if (path === '/lt/restaurant-scheduling-software') return '/lt/sektoriai/restoranai';
  if (path === '/lt/retail') return '/lt/sektoriai/mazmenine-prekyba';
  if (path === '/lt/privacy-policy') return '/lt/privatumo-politika';
  if (path === '/lt/aviation-scheduling-software') return '/lt/sektoriai/aviacija';
  if (path === '/lt/logistics-scheduling-software') return '/lt/sektoriai/logistika';
  if (path === '/lt/retail-scheduling-software') return '/lt/sektoriai/mazmenine-prekyba';

  // Legacy homepage / privacy / demo aliases
  if (path === '/home') return '/';
  if (path === '/privacy-policy') return '/privacy';
  if (path === '/book-a-demo') return '/get-in-touch';
  if (path === '/cookie-policy') return '/cookies';
  // Locale home aliases (/sv/startsida, /lt/pradzia, /sv/home, …) 301 in middleware
  // to slashless `/sv` / `/lt`. Never redirect between /sv ↔ /sv/ or /lt ↔ /lt/.

  // Confirmed /post/ → /blog/ (unknown posts → /blog via middleware)
  const postMatch = path.match(/^\/post\/([^/]+)$/);
  if (postMatch) {
    const target = CONFIRMED_POST_REDIRECTS[postMatch[1]];
    if (target) return target;
    return '/blog';
  }

  return null;
}

/** @deprecated Prefer legacyPathRedirect; kept for callers that only strip `/en`. */
export function stripDefaultLocalePrefix(pathname: string): string | null {
  if (!pathname.startsWith('/en')) return null;
  return legacyPathRedirect(pathname);
}
