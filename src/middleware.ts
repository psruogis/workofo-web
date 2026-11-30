import { defineMiddleware } from 'astro:middleware';
import { legacyPathRedirect } from './lib/paths';
import { normalizeSeoHtml } from './lib/seo-html';
import { translateLocalizedHtml } from './lib/swedish/html';
import { swedishInternalPath, swedishPublicPath } from './lib/swedish/paths';
import { lithuanianInternalPath, lithuanianPublicPath } from './lib/lithuanian/paths';

const LOCALE_HOME_FINGERPRINT = 'workofo-locale-home-891441d-v2';

function isLocaleRoot(pathname: string): boolean {
  return pathname === '/sv' || pathname === '/sv/' || pathname === '/lt' || pathname === '/lt/';
}

function isLegacyLocaleHome(pathname: string): boolean {
  return (
    pathname === '/sv/startsida' ||
    pathname === '/sv/startsida/' ||
    pathname === '/sv/home' ||
    pathname === '/sv/home/' ||
    pathname === '/lt/pradzia' ||
    pathname === '/lt/pradzia/' ||
    pathname === '/lt/home' ||
    pathname === '/lt/home/' ||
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
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Deploy fingerprint: every response that passes through this middleware.
  const stamp = (response: Response) => {
    const headers = new Headers(response.headers);
    headers.set('x-workofo-mw', 'ffd4c04-v3');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  if (/^\/(?:(?:en|se|sv|lt)\/)?(?:ai-transparency|ai-transparens|di-skaidrumas|terms|allmanna-villkor|bendrosios-salygos)\/?$/.test(pathname)) {
    return stamp(new Response('Not found', { status: 404 }));
  }

  const unknownPost = pathname.match(/^\/post\/([^/]+)\/?$/);
  if (unknownPost) {
    const target = legacyPathRedirect(pathname.replace(/\/$/, '') || pathname);
    if (target) return context.redirect(target + context.url.search, 301);
    return new Response('Not found', { status: 404 });
  }

  // Locale roots + legacy home aliases: ALWAYS rewrite to homepage, never redirect.
  if (isLocaleRoot(pathname) || isLegacyLocaleHome(pathname)) {
    const urlLocale = pathname.startsWith('/lt') ? 'lt' : 'sv';
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicPath = pathname.endsWith('/') ? `/${urlLocale}/` : `/${urlLocale}`;

    const response = await context.rewrite(`/${routeLocale}/home`);
    if (!response.headers.get('content-type')?.includes('text/html')) {
      return response;
    }
    let html = translateLocalizedHtml(await response.text(), 'home', context.url.origin, routeLocale);
    if (response.status === 200) {
      html = normalizeSeoHtml(html, publicPath.replace(/\/$/, '') || publicPath, context.url.host);
    }
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-language', urlLocale);
    headers.set('x-workofo-fix', LOCALE_HOME_FINGERPRINT);
    headers.set('x-workofo-mw', 'ffd4c04-v3');
    headers.set('cache-control', 'private, no-store, max-age=0, must-revalidate');
    headers.set('cdn-cache-control', 'no-store');
    headers.set('cloudflare-cdn-cache-control', 'no-store');
    return new Response(html, { status: 200, headers });
  }

  // Remaining /se/* → /sv/*
  if (pathname === '/se' || pathname.startsWith('/se/')) {
    const url = new URL(context.url);
    url.pathname = pathname === '/se' || pathname === '/se/' ? '/sv' : `/sv${pathname.slice(3)}`;
    return context.redirect(url.pathname + url.search, 301);
  }

  const legacyTarget = legacyPathRedirect(pathname);
  if (legacyTarget != null && legacyTarget !== pathname) {
    return context.redirect(legacyTarget + context.url.search, 301);
  }

  const urlLocale = pathname.match(/^\/(sv|lt)\//)?.[1];
  if (urlLocale === 'sv' || urlLocale === 'lt') {
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicSlug = urlLocale === 'lt' ? lithuanianPublicPath : swedishPublicPath;
    const internalSlug = urlLocale === 'lt' ? lithuanianInternalPath : swedishInternalPath;
    const rest = pathname.slice(3) || '/';
    const publicRest = publicSlug(rest);
    const publicPath = `/${urlLocale}${publicRest}`;

    if (publicPath !== pathname && publicRest !== '/') {
      return context.redirect(publicPath + context.url.search, 301);
    }

    let internal = internalSlug(rest);
    if (internal === '/' || internal === '') internal = '/home';
    const rewritePath = `/${routeLocale}${internal === '/home' ? '/home' : internal}`;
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
    if (status === 404) {
      headers.set('cache-control', 'no-store');
      headers.set('x-robots-tag', 'noindex');
    }
    headers.set('x-workofo-mw', 'ffd4c04-v3');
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
    headers.set('x-workofo-mw', 'ffd4c04-v3');
    return new Response(html, { status: response.status, headers });
  }
  return stamp(response);
});

