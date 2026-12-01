# Workofo — Wix-managed headless SaaS marketing site

Astro + React frontend hosted on **Wix**, content in **Wix CMS** (`SitePages` / `SiteSections`), blog via **Wix Blog**, leads via **Wix Forms**. Dashboard edits appear on the live site without a code redeploy (SSR).

Design system: [`design.md`](design.md) (Aura AI System) applied as CSS on the existing Wix/Astro stack — no Tailwind rewrite. Legacy test collections `Pages` / `Sections` are unused.

## Locales

| URL segment | Language |
|-------------|----------|
| `en` (default) | English — `/` redirects here |
| `en` | English |
| `se` | Swedish (`lang="sv"`) |

All pages live under `/[lang]/…`. Localization is **CMS `language` fields**, not translation-key files.

## CMS collections (redesign)

### `SitePages`

| Field | Type | Notes |
|-------|------|--------|
| `title` | Text | Page / document title |
| `slug` | Text | Shared across languages (`home`, `get-in-touch`, `jobs`, …) |
| `language` | Text | `lt` \| `en` \| `se` |
| `navLabel` | Text | Optional nav label |
| `navOrder` | Number | Nav sort (home excluded from nav links) |

### `SiteSections`

| Field | Type | Notes |
|-------|------|--------|
| `page` | Reference → SitePages | Parent page |
| `order` | Number | Ascending render order |
| `type` | Text | See section types below |
| `heading` / `subheading` | Text | |
| `body` | Rich text | |
| `image` | Image | Optional |
| `ctaLabel` / `ctaUrl` | Text | |
| `items` | Text | JSON array (shape depends on `type`) |

**Section types:** `hero` · `logoStrip` · `problem` · `steps` · `benefits` · `testimonial` · `caseStudies` · `demoForm` · `richText` · `jobList`

Permissions: **read = Anyone**.

### `Jobs` (open roles)

Managed in **Wix dashboard → CMS → Jobs**. Listing: `/jobs`. Detail: `/jobs/{slug}`.

| Field | Type | Notes |
|-------|------|--------|
| `title` | Text | Role title |
| `slug` | Text | URL segment under `/jobs/` |
| `location` | Text | Tag, e.g. Vilnius, Lithuania |
| `department` | Text | Team tag, e.g. Engineering |
| `employmentType` | Text | Type tag, e.g. Hybrid / Remote / On-site |
| `summary` | Text | Short blurb on the Open roles board |
| `description` | Rich text | Full role body on `/jobs/{slug}` |
| `applyUrl` | Text | Absolute or site path (`/get-in-touch`) |
| `applyEmail` | Text | Optional; used as `mailto:` if `applyUrl` empty |
| `sortOrder` | Number | Ascending on `/jobs` |
| `published` | Boolean | Only `true` rows appear |
| `language` | Text | `en` \| `se` \| `lt` (EN used as fallback) |

Create / update collection: `node scripts/ensure-jobs-collection.mjs`

Permissions: **read = Anyone**.

### Seeded content (from workofo.com)

- **en + lt:** `home` (full marketing stack), `get-in-touch` (hero + demo form)
- **Jobs:** open roles live in the `Jobs` collection (not SiteSections JSON)
- Blog posts remain in **Wix Blog** (previously migrated)

Legacy `Pages` / `Sections` are abandoned — do not edit them for the live site.

## Config

| Variable | Purpose |
|----------|---------|
| `FORM_RECIPIENT` | Demo/contact email recipient. Default `max@arvinge.se`. Later: `contact@workofo.com` |
| `RESEND_API_KEY` | **Required on www.** Resend API key for live delivery |
| `FORM_FROM_EMAIL` | Optional Resend From address (default `Workofo <onboarding@resend.dev>`) |
| `FORM_MAIL_MOCK` | Set `1` to allow mock success without a Resend key (local/CI). Production without key returns 502 |
| `PUBLIC_WIX_DEMO_FORM_ID` | Legacy Wix Forms id (no longer required for email) |

See `.env.example`. Demo + contact forms POST to `/api/demo-form` and email `FORM_RECIPIENT`.

### Bind live email (Max)

`wix env pull` currently has **no** `RESEND_API_KEY` / `FORM_RECIPIENT` — that is why submissions showed success with no inbox mail (mock path).

CLI `wix env set` needs `VELO.APP_ENVIRONMENT_VARIABLE_UPSERT` (denied for `max@arvinge.se` as of 2026-12-01). Use the dashboard:

1. Open the Workofo **headless** project dashboard (site bound to www.workofo.com).
2. **Developer Tools → Secrets Manager → Add Secret**
3. Add exactly:
   - `RESEND_API_KEY` = `re_…` from [resend.com/api-keys](https://resend.com/api-keys)
   - `FORM_RECIPIENT` = `max@arvinge.se` (optional; code already defaults to this)
   - optional `FORM_FROM_EMAIL` = a Resend-verified from address
4. Re-release: `CI=1 npm run build` then `npm run release` (or release after next code ship).
5. Submit one demo/contact form → email should arrive at `max@arvinge.se`.

## Develop

```bash
npx @wix/cli@latest login
npm install --ignore-scripts
# optional re-seed CMS + form:
node scripts/seed.mjs
# copy form id into .env.local as PUBLIC_WIX_DEMO_FORM_ID
npm run dev
```

Always use `npm install --ignore-scripts` (sharp unused).

## Build & release

```bash
npx @wix/cli@latest build
CI=1 npx @wix/cli@latest release
```

Re-release only when **frontend** code changes; CMS/Blog/Forms are runtime.

## Project notes

- Managed Astro: no OAuth client in app code (`@wix/astro` auto-auth).
- Site / app ids: `wix.config.json`.
- Seed: `node scripts/seed.mjs` (CLI login required).
