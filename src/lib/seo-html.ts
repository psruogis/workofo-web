import { SITE_ORIGIN } from './paths';

function productionOrigin(requestHost?: string): string {
  if (requestHost === 'workofo.com' || requestHost === 'www.workofo.com' || !requestHost) {
    return SITE_ORIGIN;
  }
  return `https://${requestHost}`;
}

/** Final public href for a pathname. Locale roots keep the requested slash form. */
export function publicHref(publicPathname: string, requestHost?: string): string {
  const origin = productionOrigin(requestHost);
  if (publicPathname === '/') return `${origin}/`;
  // Prefer slashless in emitted canonicals/links (both /sv and /sv/ 200).
  if (publicPathname === '/sv/' || publicPathname === '/sv') return `${origin}/sv`;
  if (publicPathname === '/lt/' || publicPathname === '/lt') return `${origin}/lt`;
  const trimmed = publicPathname.replace(/\/+$/, '') || '/';
  return `${origin}${trimmed}`;
}

/**
 * Collapse duplicate canonical tags to a single absolute HTTPS www URL for the
 * public pathname (middleware may have rewritten the internal Astro path).
 */
export function normalizeSeoHtml(html: string, publicPathname: string, requestHost?: string): string {
  const href = publicHref(publicPathname, requestHost);
  let out = html.replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>\s*/gi, '');
  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (open) => `${open}\n    <meta name="workofo-mw" content="5951a94" />\n    <link rel="canonical" href="${href}" />`);
  }
  return out;
}

/** Resolve public HTTPS page URL for Wix SEO.Tags (avoids http:// and rewritten paths). */
export function publicPageUrl(request: Request, fallbackHref: string, publicPathname?: string): string {
  const forwarded = request.headers.get('x-wix-forwarded-url');
  if (forwarded && URL.canParse(forwarded) && /^https?:$/i.test(new URL(forwarded).protocol)) {
    const u = new URL(forwarded);
    u.protocol = 'https:';
    if (u.hostname === 'workofo.com') u.hostname = 'www.workofo.com';
    if (publicPathname) u.pathname = publicPathname;
    return u.toString();
  }
  try {
    const u = new URL(fallbackHref);
    u.protocol = 'https:';
    if (u.hostname === 'workofo.com') u.hostname = 'www.workofo.com';
    if (publicPathname) u.pathname = publicPathname;
    return u.toString();
  } catch {
    return fallbackHref;
  }
}
