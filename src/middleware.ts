import { defineMiddleware } from 'astro:middleware';
import { legacyPathRedirect } from './lib/paths';
import { translateLocalizedHtml } from './lib/swedish/html';
import { swedishInternalPath, swedishPublicPath } from './lib/swedish/paths';
import { lithuanianInternalPath, lithuanianPublicPath } from './lib/lithuanian/paths';

/**
 * English is the default locale and must not use `/en/…` in public URLs.
 * Swedish public URLs use `/sv` (ISO 639-1); legacy `/se` 301s to `/sv`.
 * Industry slugs 301 to `/industries/…`.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  // Keep retired policy URLs out of the generic localized CMS route.
  if (/^\/(?:(?:en|se|sv|lt)\/)?(?:ai-transparency|ai-transparens|di-skaidrumas|terms|allmanna-villkor|bendrosios-salygos)\/?$/.test(pathname)) {
    return new Response('Not found', { status: 404 });
  }

  // Legacy country-code prefix `/se` → language-code `/sv`.
  if (pathname === '/se' || pathname.startsWith('/se/')) {
    const url = new URL(context.url);
    url.pathname = pathname === '/se' || pathname === '/se/' ? '/sv' : `/sv${pathname.slice(3)}`;
    return context.redirect(url.pathname + url.search, 301);
  }

  const urlLocale = pathname.match(/^\/(sv|lt)(?:\/|$)/)?.[1];
  if (urlLocale === 'sv' || urlLocale === 'lt') {
    // Astro routes + CMS still use internal locale `se` for Swedish.
    const routeLocale = urlLocale === 'sv' ? 'se' : 'lt';
    const publicSlug = urlLocale === 'lt' ? lithuanianPublicPath : swedishPublicPath;
    const internalSlug = urlLocale === 'lt' ? lithuanianInternalPath : swedishInternalPath;
    const publicPath = `/${urlLocale}${publicSlug(pathname.slice(3) || '/')}`;
    if (publicPath !== pathname) return context.redirect(publicPath + context.url.search, 301);
    const internal = internalSlug(pathname.slice(3));
    const internalUrl = new URL(context.url);
    internalUrl.pathname = `/${routeLocale}${internal}`;
    const response = await next(internalUrl.pathname !== pathname ? internalUrl : undefined);
    if (!response.headers.get('content-type')?.includes('text/html') || response.status !== 200) return response;
    const page = internal.slice(1) || 'home';
    const html = translateLocalizedHtml(await response.text(), page === 'book-a-demo' ? 'get-in-touch' : page, context.url.origin, routeLocale);
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-language', urlLocale === 'sv' ? 'sv' : 'lt');
    return new Response(html, { status: response.status, headers });
  }
  const target = legacyPathRedirect(pathname);
  if (target != null && target !== pathname) {
    const url = new URL(context.url);
    url.pathname = target;
    return context.redirect(url.pathname + url.search, 301);
  }
  return next();
});
