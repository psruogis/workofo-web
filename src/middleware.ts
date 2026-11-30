import { defineMiddleware } from 'astro:middleware';
import { legacyPathRedirect } from './lib/paths';
import { normalizeSeoHtml } from './lib/seo-html';
import { translateLocalizedHtml } from './lib/swedish/html';
import { swedishInternalPath, swedishPublicPath } from './lib/swedish/paths';
import { lithuanianInternalPath, lithuanianPublicPath } from './lib/lithuanian/paths';

/**
 * English is the default locale and must not use `/en/…` in public URLs.
 * Swedish public URLs use `/sv` (ISO 639-1); legacy `/se` 301s to `/sv`.
 * Locale homepages: serve 200 at BOTH `/sv` and `/sv/` (and `/lt` / `/lt/`)
 * so we never fight CDN or Redirect Manager slash rules.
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
  // Skip slash-only variants of locale roots — both forms must 200.
  if (pathname !== '/sv/' && pathname !== '/lt/') {
    const legacyTarget = legacyPathRedirect(pathname);
    if (legacyTarget != null && legacyTarget !== pathname) {
      return context.redirect(legacyTarget + context.url.search, 301);
    }
  }

  // Legacy country-code prefix `/se` → language-code `/sv`.
  if (pathname === '/se' || pathname.startsWith('/se/')) {
    const url = new URL(context.url);
    const rest = pathname === '/se' || pathname === '/se/' ? '/' : pathname.slice(3);
    if (rest === '/' || rest === '/startsida' || rest === '/home') {
      // Prefer slashless; both /sv and /sv/ 200 anyway.
      url.pathname = '/sv';
    } else {
      url.pathname = `/sv${rest}`;
    }
    return context.redirect(url.pathname + url.search, 301);
  }

  // Do NOT redirect between /sv and /sv/ (or /lt and /lt/). Serving both
  // as 200 breaks the edge/CDN slash fight that caused an infinite loop.

  const urlLocale = pathname.match(/^\/(sv|lt)(?:\/|$)/)?.[1];
  if (urlLocale === 'sv' || urlLocale === 'lt') {
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicSlug = urlLocale === 'lt' ? lithuanianPublicPath : swedishPublicPath;
    const internalSlug = urlLocale === 'lt' ? lithuanianInternalPath : swedishInternalPath;
    // `/sv` → rest ''; `/sv/` → rest '/'; both are homepage.
    const restRaw = pathname.slice(3);
    const rest = restRaw === '' || restRaw === '/' ? '/' : restRaw;
    const publicRest = publicSlug(rest);
    const isLocaleHome = publicRest === '/';
    // Canonical public path keeps the request's slash form to avoid bounce.
    const publicPath = isLocaleHome
      ? pathname.endsWith('/')
        ? `/${urlLocale}/`
        : `/${urlLocale}`
      : `/${urlLocale}${publicRest}`;

    if (!isLocaleHome && publicPath !== pathname) {
      return context.redirect(publicPath + context.url.search, 301);
    }

    let internal = internalSlug(rest);
    if (internal === '/' || internal === '') internal = '/home';

    const rewritePath = internal === '/home' ? `/${routeLocale}/home` : `/${routeLocale}${internal}`;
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
      html = normalizeSeoHtml(html, publicPath, context.url.host);
    }
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-language', urlLocale === 'sv' ? 'sv' : 'lt');
    // Prevent sticky CDN caches of prior slash 301 experiments.
    if (isLocaleHome || status === 404) {
      headers.set('cache-control', 'private, no-store, max-age=0, must-revalidate');
      headers.set('cdn-cache-control', 'no-store');
    }
    if (status === 404) {
      headers.set('x-robots-tag', 'noindex');
    }
    return new Response(html, { status, headers });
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
