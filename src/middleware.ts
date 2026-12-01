import { defineMiddleware } from 'astro:middleware';
import { legacyPathRedirect } from './lib/paths';
import { normalizeSeoHtml } from './lib/seo-html';
import { translateLocalizedHtml } from './lib/swedish/html';
import { swedishInternalPath, swedishPublicPath } from './lib/swedish/paths';
import { lithuanianInternalPath, lithuanianPublicPath } from './lib/lithuanian/paths';

const LOCALE_HOME_FINGERPRINT = 'workofo-locale-home-891441d-v5';
const MW_FINGERPRINT = 'seo-remain-v5';

type WorkofoLocals = {
  /** Set before context.rewrite so re-entered middleware serves /se|/lt pages instead of 301ing them. */
  workofoInternalRewrite?: boolean;
};

function isLocaleRoot(pathname: string): boolean {
  return pathname === '/sv' || pathname === '/sv/' || pathname === '/lt' || pathname === '/lt/';
}

/** Public-facing legacy home aliases only (never internal /se/* — those 301 to /sv). */
function isPublicLegacyLocaleHome(pathname: string): boolean {
  return (
    pathname === '/sv/startsida' ||
    pathname === '/sv/startsida/' ||
    pathname === '/sv/home' ||
    pathname === '/sv/home/' ||
    pathname === '/lt/pradzia' ||
    pathname === '/lt/pradzia/' ||
    pathname === '/lt/home' ||
    pathname === '/lt/home/'
  );
}

function isExternalSeHomeAlias(pathname: string): boolean {
  return (
    pathname === '/se' ||
    pathname === '/se/' ||
    pathname === '/se/startsida' ||
    pathname === '/se/startsida/' ||
    pathname === '/se/home' ||
    pathname === '/se/home/'
  );
}

/**
 * Serve SV/LT homepages with HTTP 200 at every known alias — never 301 between
 * slash variants (that fights CDN/RM and loops).
 *
 * Critical: context.rewrite re-runs this middleware on the internal /se|/lt path.
 * Without a locals guard, `/se/* → /sv/*` would 301 the rewrite target and 508-loop.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const locals = context.locals as WorkofoLocals;

  const stamp = (response: Response) => {
    const headers = new Headers(response.headers);
    headers.set('x-workofo-mw', MW_FINGERPRINT);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  // Internal rewrite re-entry: serve the CMS/Astro page as-is (no /se→/sv bounce).
  if (locals.workofoInternalRewrite) {
    return stamp(await next());
  }

  if (/^\/(?:(?:en|se|sv|lt)\/)?(?:ai-transparency|ai-transparens|di-skaidrumas|terms|allmanna-villkor|bendrosios-salygos)\/?$/.test(pathname)) {
    return stamp(new Response('Not found', { status: 404 }));
  }

  // /post/* → confirmed blog URL or /blog (never 404 or soft-home)
  const unknownPost = pathname.match(/^\/post\/([^/]+)\/?$/);
  if (unknownPost) {
    const target = legacyPathRedirect(pathname.replace(/\/$/, '') || pathname) || '/blog';
    return context.redirect(target + context.url.search, 301);
  }

  // External hits on old /se home aliases → public /sv (CDN may strip trailing slash).
  if (isExternalSeHomeAlias(pathname)) {
    return context.redirect('/sv' + context.url.search, 301);
  }

  // Legacy public home aliases → slashless locale roots (one 301; CDN may also strip trailing slash).
  // Keep workofoInternalRewrite guard below so /sv|/lt themselves never fight slash rules.
  if (isPublicLegacyLocaleHome(pathname)) {
    const target = pathname.startsWith('/lt') ? '/lt' : '/sv';
    return context.redirect(target + context.url.search, 301);
  }

  // Locale roots only: rewrite to homepage at slashless `/sv` / `/lt` (200). Never slash-bounce.
  if (isLocaleRoot(pathname)) {
    const urlLocale = pathname.startsWith('/lt') ? 'lt' : 'sv';
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicPath = `/${urlLocale}`;

    locals.workofoInternalRewrite = true;
    const response = await context.rewrite(`/${routeLocale}/home`);
    if (!response.headers.get('content-type')?.includes('text/html')) {
      return response;
    }
    let html = translateLocalizedHtml(await response.text(), 'home', context.url.origin, routeLocale);
    if (response.status === 200) {
      html = normalizeSeoHtml(html, publicPath, context.url.host);
    }
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-language', urlLocale);
    headers.set('x-workofo-fix', LOCALE_HOME_FINGERPRINT);
    headers.set('x-workofo-mw', MW_FINGERPRINT);
    headers.set('cache-control', 'private, no-store, max-age=0, must-revalidate');
    headers.set('cdn-cache-control', 'no-store');
    headers.set('cloudflare-cdn-cache-control', 'no-store');
    return new Response(html, { status: 200, headers });
  }

  // External /se/* bookmarks → public /sv/* (internal rewrites never reach here).
  if (pathname === '/se' || pathname.startsWith('/se/')) {
    const url = new URL(context.url);
    url.pathname = pathname === '/se' || pathname === '/se/' ? '/sv' : `/sv${pathname.slice(3)}`;
    return context.redirect(url.pathname + url.search, 301);
  }

  const legacyTarget = legacyPathRedirect(pathname);
  if (legacyTarget != null && legacyTarget !== pathname) {
    return context.redirect(legacyTarget + context.url.search, 301);
  }

  const urlLocale = pathname.match(/^\/(sv|lt)(\/|$)/)?.[1];
  if (urlLocale === 'sv' || urlLocale === 'lt') {
    // Bare /sv and /lt already handled above; this covers /sv/... and /lt/...
    if (pathname === '/sv' || pathname === '/sv/' || pathname === '/lt' || pathname === '/lt/') {
      // unreachable safety
    } else {
      const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
      const publicSlug = urlLocale === 'lt' ? lithuanianPublicPath : swedishPublicPath;
      const internalSlug = urlLocale === 'lt' ? lithuanianInternalPath : swedishInternalPath;
      const rest = pathname.slice(3) || '/';
      const publicRest = publicSlug(rest);
      const publicPath = `/${urlLocale}${publicRest === '/' ? '' : publicRest}`;

      // Canonicalize English/internal slugs under /sv|/lt to the public slug.
      const normalizedPath = pathname.replace(/\/$/, '') || pathname;
      const normalizedPublic = publicPath.replace(/\/$/, '') || publicPath;
      if (normalizedPublic !== normalizedPath && publicRest !== '/') {
        return context.redirect(publicPath + context.url.search, 301);
      }

      let internal = internalSlug(rest);
      if (internal === '/' || internal === '') internal = '/home';
      const rewritePath = `/${routeLocale}${internal === '/home' ? '/home' : internal}`;
      locals.workofoInternalRewrite = true;
      const response = await context.rewrite(rewritePath);
      if (!response.headers.get('content-type')?.includes('text/html') || (response.status !== 200 && response.status !== 404)) {
        return response;
      }
      const page = internal.slice(1) || 'home';
      let html = translateLocalizedHtml(await response.text(), page === 'book-a-demo' ? 'get-in-touch' : page, context.url.origin, routeLocale);
      let status = response.status;
      if (
        status === 200 &&
        /class="not-translated"/i.test(html) &&
        /Sidan hittades inte|Page not found|Puslapis nerastas|Inte översatt ännu|Not translated yet|Dar neišversta/i.test(html)
      ) {
        status = 404;
      }
      if (status === 200) {
        html = normalizeSeoHtml(html, publicPath || `/${urlLocale}`, context.url.host);
      }
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('etag');
      headers.set('content-language', urlLocale === 'sv' ? 'sv' : 'lt');
      if (status === 404) {
        headers.set('cache-control', 'no-store');
        headers.set('x-robots-tag', 'noindex');
      }
      headers.set('x-workofo-mw', MW_FINGERPRINT);
      return new Response(html, { status, headers });
    }
  }

  const response = await next();
  if (
    response.headers.get('content-type')?.includes('text/html') &&
    response.status === 200 &&
    (context.url.host === 'www.workofo.com' || context.url.host === 'workofo.com')
  ) {
    const html = normalizeSeoHtml(await response.text(), pathname, context.url.host);
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('x-workofo-mw', MW_FINGERPRINT);
    return new Response(html, { status: response.status, headers });
  }
  return stamp(response);
});
