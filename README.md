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
| `PUBLIC_WIX_DEMO_FORM_ID` | Wix Forms schema id for Book a Demo / contact. Default in `src/lib/config.ts`: `6486f3c4-153f-4704-9180-82dc3572dc2f` |

See `.env.example`. Demo + contact forms (EN/SV/LT) POST to `/api/demo-form`, which calls `submissions.createSubmission` on that form id. **Notification email is sent by Wix** (Forms dashboard Automations / email notifications) — not by Resend or any app mail provider.

### Field map (`/api/demo-form` → Wix)

| Wix key | Source |
|---------|--------|
| `first_name` | Full name minus last word (or whole name if one word) |
| `last_name` | Last word of full name (same as first when single word); also accepts explicit `last_name` |
| `email` | Email |
| `company` | Company |
| `phone` | Phone |
| `employees` (+ `employee_count` alias) | Employees / team size |
| `industry` | Industry |
| `challenges` / `message` | Challenges or contact message (both filled when present) |
| `systems` | Systems / tools |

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
