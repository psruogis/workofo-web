import { marked } from 'marked';
import type { Locale } from './locales';
import { localePath } from './paths';
import termsMarkdown from '../../content/terms.md?raw';
import aiTransparencyMarkdown from '../../content/ai-transparency.md?raw';

export const legalDocs = {
  terms: {
    file: 'terms.md',
    path: '/terms',
    en: 'Terms',
    se: 'Villkor',
    lt: 'Sąlygos',
    markdown: termsMarkdown,
  },
  'ai-transparency': {
    file: 'ai-transparency.md',
    path: '/ai-transparency',
    en: 'AI transparency',
    se: 'AI-transparens',
    lt: 'DI skaidrumas',
    markdown: aiTransparencyMarkdown,
  },
} as const;

export type LegalDocKey = keyof typeof legalDocs;

export function isLegalDoc(slug: string | undefined): slug is LegalDocKey {
  return !!slug && Object.hasOwn(legalDocs, slug);
}

export function legalDocsAvailable(): boolean {
  return (Object.keys(legalDocs) as LegalDocKey[]).every((key) => !!legalDocs[key].markdown?.trim());
}

function rewriteLocaleLinks(html: string, locale: Locale): string {
  return html.replace(/href="(\/[^"]*)"/g, (_match, path: string) => {
    if (path.startsWith('//')) return `href="${path}"`;
    if (path.startsWith('/#')) return `href="${path}"`;
    if (/^\/(sv|lt|en|se)(\/|$)/.test(path)) return `href="${path}"`;
    return `href="${localePath(locale, path)}"`;
  });
}

export function loadLegalHtml(key: LegalDocKey, locale: Locale): string {
  const markdown = legalDocs[key].markdown;
  // Drop the first H1 — page chrome already renders the localized title.
  const withoutTitle = markdown.replace(/^#\s+[^\n]+\n+/, '');
  const html = marked.parse(withoutTitle, { async: false }) as string;
  return rewriteLocaleLinks(html, locale);
}
