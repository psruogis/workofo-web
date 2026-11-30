import { defineMiddleware } from 'astro:middleware';
import { legacyPathRedirect } from './lib/paths';
import { normalizeSeoHtml } from './lib/seo-html';
import { translateLocalizedHtml } from './lib/swedish/html';
import { swedishInternalPath, swedishPublicPath } from './lib/swedish/paths';
import { lithuanianInternalPath, lithuanianPublicPath } from './lib/lithuanian/paths';

/**
 * English is the default locale and must not use `/en/…` in public URLs.
 * Swedish public URLs use `/sv` (ISO 639-1); legacy `/se` 301s to `/sv`.
 * Locale homepages are `/`, `/sv/`, `/lt/` (not startsida/pradzia).
 * Industry slugs 301 to `/industries/…`.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Keep retired policy URLs out of the generic localized CMS route.
  if (/^\/(?:(?:en|se|sv|lt)\/)?(?:ai-transparency|ai-transparens|di-skaidrumas|terms|allmanna-villkor|bendrosios-salygos)\/?$/.test(pathname)) {
    return new Response('Not found', { status: 404 });
  }

  // Unknown legacy /post/ slugs: real 404 (no soft redirect to homepage).
  const unknownPost = pathname.match(/^\/post\/([^/]+)\/?$/);
  if (unknownPost) {
    const target = legacyPathRedirect(pathname.replace(/\/$/, '') || pathname);
    if (target) {
      return context.redirect(target + context.url.search, 301);
    }
    return new Response('Not found', { status: 404 });
  }

  // Global legacy redirects (industry ranking URLs, /home, privacy, confirmed /post/, …).
  const legacyTarget = legacyPathRedirect(pathname);
  if (legacyTarget != null && legacyTarget !== pathname) {
    return context.redirect(legacyTarget + context.url.search, 301);
  }

  // Legacy country-code prefix `/se` → language-code `/sv`.
  if (pathname === '/se' || pathname.startsWith('/se/')) {
    const url = new URL(context.url);
    const rest = pathname === '/se' || pathname === '/se/' ? '/' : pathname.slice(3);
    // Home aliases under /se go straight to /sv/.
    if (rest === '/' || rest === '/startsida' || rest === '/home') {
      url.pathname = '/sv';
    } else {
      url.pathname = `/sv${rest}`;
    }
    return context.redirect(url.pathname + url.search, 301);
  }

  // Locale roots: prefer `/sv/` and `/lt/` in links/canonicals, but Wix CDN
  // strips trailing slashes (`/sv/` → `/sv`). Serving 200 at both avoids a loop.
  const urlLocale = pathname.match(/^\/(sv|lt)(?:\/|$)/)?.[1];
  if (urlLocale === 'sv' || urlLocale === 'lt') {
    // Astro routes + CMS still use internal locale `se` for Swedish.
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicSlug = urlLocale === 'lt' ? lithuanianPublicPath : swedishPublicPath;
    const internalSlug = urlLocale === 'lt' ? lithuanianInternalPath : swedishInternalPath;
    const rest = pathname.slice(3) || '/';
    const publicRest = publicSlug(rest);
    // Homepage public forms: /sv, /sv/, /lt, /lt/
    const isLocaleHome = publicRest === '/';
    const publicPath = isLocaleHome
      ? (pathname.endsWith('/') ? `/${urlLocale}/` : `/${urlLocale}`)
      : `/${urlLocale}${publicRest}`;
    if (!isLocaleHome && publicPath !== pathname) {
      return context.redirect(publicPath + context.url.search, 301);
    }
    // Legacy home aliases already handled by legacyPathRedirect; if we still
    // see /startsida|pradzia here, send to slashless locale root (CDN canonical).
    if (isLocaleHome && (rest === '/startsida' || rest === '/pradzia' || rest === '/home')) {
      return context.redirect(`/${urlLocale}` + context.url.search, 301);
    }
    let internal = internalSlug(rest);
    if (internal === '/' || internal === '') internal = '/home';
    const internalUrl = new URL(context.url);
    // Serve locale homepage via /{se|lt}/home so [lang]/[slug] renders CmsPage.
    if (internal === '/home') {
      internalUrl.pathname = `/${routeLocale}/home`;
    } else {
      internalUrl.pathname = `/${routeLocale}${internal}`;
    }
    const response = await next(internalUrl.pathname !== pathname ? internalUrl : undefined);
    if (!response.headers.get('content-type')?.includes('text/html') || (response.status !== 200 && response.status !== 404)) {
      return response;
    }
    const page = internal.slice(1) || 'home';
    let html = translateLocalizedHtml(await response.text(), page === 'book-a-demo' ? 'get-in-touch' : page, context.url.origin, routeLocale);
    if (response.status === 200) {
      html = normalizeSeoHtml(html, publicPath, context.url.host);
    }
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-language', urlLocale === 'sv' ? 'sv' : 'lt');
    return new Response(html, { status: response.status, headers });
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
    return new Response(html, { status: response.status, headers });
  }
  return response;
});
