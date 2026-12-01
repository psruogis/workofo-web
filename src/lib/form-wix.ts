/**
 * Demo + contact form → Wix Forms submissions.
 * Notification email is sent by Wix (Automations / form settings), not by this app.
 */

export type FormKind = 'demo' | 'contact';

export type FormInput = {
  kind?: FormKind;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  name?: string;
  email?: string;
  company?: string;
  phone?: string;
  employees?: string;
  employee_count?: string;
  team_size?: string;
  industry?: string;
  challenges?: string;
  message?: string;
  hoping?: string;
  systems?: string;
  tools?: string;
  topic?: string;
  locale?: string;
  pageUrl?: string;
  /** Honeypot — must be empty */
  website?: string;
  formOpenedAt?: number | string;
  submissions?: Record<string, string>;
  formId?: string;
};

export const MIN_FORM_MS = 2500;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Last word → last_name; single word → both first_name and last_name. */
export function splitFullName(full: string): { first_name: string; last_name: string } {
  const parts = String(full || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { first_name: '', last_name: '' };
  if (parts.length === 1) return { first_name: parts[0], last_name: parts[0] };
  return {
    first_name: parts.slice(0, -1).join(' '),
    last_name: parts[parts.length - 1]!,
  };
}

export function normalizeLocale(raw?: string): 'en' | 'sv' | 'lt' {
  const v = String(raw || 'en').toLowerCase();
  if (v === 'se' || v === 'sv') return 'sv';
  if (v === 'lt') return 'lt';
  return 'en';
}

/**
 * Build the Wix Forms `submissions` map.
 * Keys match the live Book a Demo form (plus last_name when the schema still requires it).
 */
export function buildWixSubmissions(input: FormInput): Record<string, string> {
  const legacy = input.submissions || {};
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const fromInput = (input as Record<string, unknown>)[key];
      if (fromInput != null && String(fromInput).trim()) return String(fromInput).trim();
      const fromLegacy = legacy[key];
      if (fromLegacy != null && String(fromLegacy).trim()) return String(fromLegacy).trim();
    }
    return '';
  };

  const rawFirst = pick('first_name', 'full_name', 'name');
  const rawLast = pick('last_name');
  const split = splitFullName(rawFirst);
  const first_name = split.first_name;
  const last_name = rawLast || split.last_name;

  const email = pick('email');
  const company = pick('company');
  const phone = pick('phone');
  const employees = pick('employees', 'employee_count', 'team_size');
  const industry = pick('industry');
  const challenges = pick('challenges', 'message', 'hoping');
  const message = pick('message', 'challenges', 'hoping');
  const systems = pick('systems', 'tools');
  const topic = pick('topic');

  const submissions: Record<string, string> = {};
  if (first_name) submissions.first_name = first_name;
  if (last_name) submissions.last_name = last_name;
  if (email) submissions.email = email;
  if (company) submissions.company = company;
  if (phone) submissions.phone = phone;
  if (employees) {
    submissions.employees = employees;
    // Seeded form historically used employee_count — keep both for schema drift.
    submissions.employee_count = employees;
  }
  if (industry) submissions.industry = industry;
  if (challenges) submissions.challenges = challenges;
  if (message) {
    const withTopic = topic && !message.includes(topic) ? `[${topic}] ${message}` : message;
    submissions.message = withTopic;
    if (!submissions.challenges) submissions.challenges = withTopic;
  }
  if (systems) submissions.systems = systems;

  return submissions;
}

export type FormValidation =
  | {
      ok: true;
      honeypot?: boolean;
      kind: FormKind;
      submissions: Record<string, string>;
    }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function validateAndMapForm(body: FormInput): FormValidation {
  const kind: FormKind = body.kind === 'contact' ? 'contact' : 'demo';
  const website = String(body.website ?? body.submissions?.website ?? '').trim();
  if (website) {
    return { ok: true, honeypot: true, kind, submissions: {} };
  }

  const submissions = buildWixSubmissions(body);
  const fieldErrors: Record<string, string> = {};

  if (!submissions.first_name) fieldErrors.first_name = 'Name is required.';
  if (!submissions.email) fieldErrors.email = 'Email is required.';
  else if (!EMAIL_RE.test(submissions.email)) {
    fieldErrors.email = 'Please enter a valid email address.';
  }
  if (kind === 'demo' && !submissions.company) {
    fieldErrors.company = 'Company is required.';
  }
  if (kind === 'contact' && !submissions.message && !submissions.challenges) {
    fieldErrors.message = 'Message is required.';
  }

  const opened = Number(body.formOpenedAt ?? body.submissions?.formOpenedAt);
  if (!Number.isFinite(opened) || Date.now() - opened < MIN_FORM_MS) {
    return { ok: false, error: 'Please wait a moment and try again.', fieldErrors };
  }

  if (Object.keys(fieldErrors).length) {
    return { ok: false, error: 'Please check the highlighted fields.', fieldErrors };
  }

  return { ok: true, kind, submissions };
}
