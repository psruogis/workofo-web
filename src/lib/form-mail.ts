/**
 * Shared contact/demo form validation + email delivery.
 * Recipient: FORM_RECIPIENT (default max@arvinge.se). Later: contact@workofo.com.
 * Delivery: Resend when RESEND_API_KEY is set.
 * Without a key: mock only when FORM_MAIL_MOCK=1 or NODE_ENV !== production;
 * production refuses fake success so submissions are not silently dropped.
 */

export type FormKind = 'demo' | 'contact';

export type FormPayload = {
  kind: FormKind;
  first_name: string;
  email: string;
  company: string;
  phone?: string;
  challenges?: string;
  systems?: string;
  employees?: string;
  industry?: string;
  message?: string;
  topic?: string;
  locale?: string;
  pageUrl?: string;
  /** Honeypot — must be empty */
  website?: string;
  /** Client page-open timestamp (ms) */
  formOpenedAt?: number | string;
};

export const DEFAULT_FORM_RECIPIENT = 'max@arvinge.se';
export const FORM_FALLBACK_EMAIL = 'contact@workofo.com';
export const MIN_FORM_MS = 2500;

export type FormMailEnv = {
  recipient?: string;
  apiKey?: string;
  from?: string;
  /** "1" / "true" forces mock success without an API key */
  mock?: string;
};

function readProcessEnv(key: string): string {
  const fromProcess =
    typeof process !== 'undefined' ? process.env?.[key] : undefined;
  const fromMeta =
    typeof import.meta !== 'undefined'
      ? (import.meta as ImportMeta & { env?: Record<string, string> }).env?.[key]
      : undefined;
  return String(fromProcess || fromMeta || '').trim();
}

export function formRecipient(override?: string): string {
  const fromEnv = String(override || readProcessEnv('FORM_RECIPIENT') || '').trim();
  return fromEnv || DEFAULT_FORM_RECIPIENT;
}

export function normalizeLocale(raw?: string): 'en' | 'sv' | 'lt' {
  const v = String(raw || 'en').toLowerCase();
  if (v === 'se' || v === 'sv') return 'sv';
  if (v === 'lt') return 'lt';
  return 'en';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FormValidation =
  | { ok: true; data: Required<Pick<FormPayload, 'kind' | 'first_name' | 'email' | 'company'>> & FormPayload }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function validateFormPayload(body: Partial<FormPayload>): FormValidation {
  const kind: FormKind = body.kind === 'contact' ? 'contact' : 'demo';
  const first_name = String(body.first_name ?? '').trim();
  const email = String(body.email ?? '').trim();
  const company = String(body.company ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const challenges = String(body.challenges ?? body.message ?? '').trim();
  const systems = String(body.systems ?? '').trim();
  const employees = String(body.employees ?? '').trim();
  const industry = String(body.industry ?? '').trim();
  const topic = String(body.topic ?? '').trim();
  const locale = normalizeLocale(body.locale);
  const pageUrl = String(body.pageUrl ?? '').trim();
  const website = String(body.website ?? '').trim();
  const formOpenedAt = body.formOpenedAt;

  // Honeypot filled → pretend success upstream; caller should short-circuit as ok.
  if (website) {
    return {
      ok: true,
      data: { kind, first_name: 'x', email: 'honeypot@example.com', company: 'x', website },
    };
  }

  const fieldErrors: Record<string, string> = {};
  if (!first_name) fieldErrors.first_name = 'Name is required.';
  if (!email) fieldErrors.email = 'Email is required.';
  else if (!EMAIL_RE.test(email)) fieldErrors.email = 'Please enter a valid email address.';
  if (kind === 'demo' && !company) fieldErrors.company = 'Company is required.';
  if (kind === 'contact' && !challenges) fieldErrors.message = 'Message is required.';

  const opened = Number(formOpenedAt);
  if (!Number.isFinite(opened) || Date.now() - opened < MIN_FORM_MS) {
    return { ok: false, error: 'Please wait a moment and try again.', fieldErrors };
  }

  if (Object.keys(fieldErrors).length) {
    return { ok: false, error: 'Please check the highlighted fields.', fieldErrors };
  }

  return {
    ok: true,
    data: {
      kind,
      first_name,
      email,
      company,
      phone,
      challenges,
      systems,
      employees,
      industry,
      topic,
      locale,
      pageUrl,
      formOpenedAt: opened,
    },
  };
}

function buildSubject(data: FormPayload): string {
  const company = data.company || 'Unknown company';
  return data.kind === 'contact' ? `Contact – ${company}` : `Demo request – ${company}`;
}

function buildBody(data: FormPayload): string {
  const lines = [
    `Kind: ${data.kind}`,
    `Name: ${data.first_name}`,
    `Email: ${data.email}`,
    `Company: ${data.company || '—'}`,
    `Phone: ${data.phone || '—'}`,
    `Employees: ${data.employees || '—'}`,
    `Industry: ${data.industry || '—'}`,
    `Topic: ${data.topic || '—'}`,
    `Challenges / message: ${data.challenges || '—'}`,
    `Systems: ${data.systems || '—'}`,
    `Page URL: ${data.pageUrl || '—'}`,
    `Language: ${normalizeLocale(data.locale)}`,
    `Timestamp: ${new Date().toISOString()}`,
  ];
  return lines.join('\n');
}

export type SendResult =
  | { ok: true; mock?: boolean; id?: string }
  | { ok: false; error: string };

export async function sendFormEmail(
  data: FormPayload,
  env: FormMailEnv = {},
): Promise<SendResult> {
  if (data.website) {
    // Silent honeypot success
    return { ok: true, mock: true };
  }

  const to = formRecipient(env.recipient);
  const subject = buildSubject(data);
  const text = buildBody(data);
  const apiKey = String(env.apiKey || readProcessEnv('RESEND_API_KEY') || '').trim();
  const mockFlag = String(env.mock || readProcessEnv('FORM_MAIL_MOCK') || '')
    .trim()
    .toLowerCase();
  // Only mock when explicitly requested, or during local `wix dev` (NODE_ENV=development).
  // Wix www often has NODE_ENV unset — treat that as live and refuse fake success.
  const nodeEnv =
    (typeof process !== 'undefined' && process.env?.NODE_ENV) ||
    readProcessEnv('NODE_ENV') ||
    '';
  const allowMock =
    mockFlag === '1' ||
    mockFlag === 'true' ||
    nodeEnv === 'development' ||
    nodeEnv === 'test';

  if (!apiKey) {
    if (allowMock) {
      console.info('[form-mail] MOCK send (no RESEND_API_KEY)', {
        to,
        subject,
        replyTo: data.email,
        text,
      });
      return { ok: true, mock: true };
    }
    console.error(
      '[form-mail] RESEND_API_KEY missing — refusing fake success. Set via Wix Secrets Manager.',
    );
    return {
      ok: false,
      error:
        'Email delivery is not configured. Set RESEND_API_KEY in Wix Secrets Manager.',
    };
  }

  const from =
    String(env.from || readProcessEnv('FORM_FROM_EMAIL') || '').trim() ||
    'Workofo <onboarding@resend.dev>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: data.email,
        subject,
        text,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      console.error('[form-mail] Resend error', res.status, json);
      return { ok: false, error: json.message || `Email provider error (${res.status})` };
    }
    return { ok: true, id: json.id };
  } catch (err) {
    console.error('[form-mail] send failed', err);
    return { ok: false, error: err instanceof Error ? err.message : 'Email send failed' };
  }
}
