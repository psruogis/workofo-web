/**
 * Demo + contact form → Wix Forms submissions.
 * Notification email is sent by Wix (Automations / form settings), not by this app.
 *
 * Submissions are schema-driven: only keys present on the live Wix form are sent.
 * Values without a matching field (e.g. employees, industry) append to
 * message/challenges as plain lines.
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

/** Logical value → candidate Wix field targets (first match wins). */
const FIELD_ALIASES: Record<string, string[]> = {
  first_name: ['first_name', 'full_name', 'name'],
  last_name: ['last_name'],
  email: ['email'],
  company: ['company'],
  phone: ['phone', 'tel', 'mobile'],
  employees: ['employees', 'employee_count', 'team_size', 'headcount', 'company_size'],
  industry: ['industry', 'sector'],
  challenges: ['challenges', 'message', 'hoping'],
  message: ['message', 'challenges', 'hoping'],
  systems: ['systems', 'tools'],
};

/**
 * Human labels when a value must be folded into message/challenges.
 * Only UI extras that often aren't on the Wix schema — never core identity fields.
 */
const OVERFLOW_LABELS: Record<string, string> = {
  employees: 'Employees working shifts',
  industry: 'Industry',
  systems: 'Current systems',
};

const MESSAGE_SINKS = ['challenges', 'message', 'hoping'] as const;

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

export function extractFormFieldTargets(form: { fields?: Array<{ target?: string; hidden?: boolean }> }): string[] {
  const fields = form?.fields ?? [];
  const targets: string[] = [];
  const seen = new Set<string>();
  for (const f of fields) {
    const target = String(f?.target || '').trim();
    if (!target || f?.hidden || seen.has(target)) continue;
    seen.add(target);
    targets.push(target);
  }
  return targets;
}

type LogicalValues = {
  first_name: string;
  last_name: string;
  email: string;
  company: string;
  phone: string;
  employees: string;
  industry: string;
  challenges: string;
  message: string;
  systems: string;
};

function collectLogicalValues(input: FormInput): LogicalValues {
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

  const withTopic =
    message && topic && !message.includes(topic) ? `[${topic}] ${message}` : message;

  return {
    first_name,
    last_name,
    email,
    company,
    phone,
    employees,
    industry,
    challenges: challenges || withTopic,
    message: withTopic || challenges,
    systems,
  };
}

/**
 * Map logical form values onto keys that exist on the Wix form schema.
 * Unmatched values (employees, industry, …) append to message/challenges sinks.
 */
export function buildWixSubmissions(
  input: FormInput,
  schemaTargets?: Iterable<string>,
): Record<string, string> {
  const logical = collectLogicalValues(input);
  const allowed = schemaTargets ? new Set(Array.from(schemaTargets).map(String)) : null;

  // No schema yet (validation path): keep a permissive candidate map for required-field checks.
  if (!allowed) {
    const submissions: Record<string, string> = {};
    if (logical.first_name) submissions.first_name = logical.first_name;
    if (logical.last_name) submissions.last_name = logical.last_name;
    if (logical.email) submissions.email = logical.email;
    if (logical.company) submissions.company = logical.company;
    if (logical.phone) submissions.phone = logical.phone;
    if (logical.employees) {
      submissions.employees = logical.employees;
      submissions.employee_count = logical.employees;
    }
    if (logical.industry) submissions.industry = logical.industry;
    if (logical.challenges) submissions.challenges = logical.challenges;
    if (logical.message) submissions.message = logical.message;
    if (logical.systems) submissions.systems = logical.systems;
    return submissions;
  }

  const submissions: Record<string, string> = {};
  const overflow: string[] = [];
  const usedOverflowLabels = new Set<string>();

  const place = (logicalKey: keyof LogicalValues, value: string) => {
    if (!value) return;
    const aliases = FIELD_ALIASES[logicalKey] || [logicalKey];
    const match = aliases.find((k) => allowed.has(k));
    if (match) {
      // Prefer first matching alias; don't dual-write aliases.
      if (!submissions[match]) submissions[match] = value;
      return;
    }
    const label = OVERFLOW_LABELS[logicalKey];
    if (!label || usedOverflowLabels.has(label)) return;
    usedOverflowLabels.add(label);
    overflow.push(`${label}: ${value}`);
  };

  // Identity / core fields first so sinks exist before overflow append.
  place('first_name', logical.first_name);
  place('last_name', logical.last_name);
  place('email', logical.email);
  place('company', logical.company);
  place('phone', logical.phone);

  // Message sinks: write once per distinct schema key.
  const sinkKeys = MESSAGE_SINKS.filter((k) => allowed.has(k));
  const bodyText = logical.challenges || logical.message;
  if (bodyText && sinkKeys.length) {
    for (const sink of sinkKeys) {
      submissions[sink] = bodyText;
    }
  } else if (bodyText) {
    overflow.push(`Message: ${bodyText}`);
  }

  place('employees', logical.employees);
  place('industry', logical.industry);
  place('systems', logical.systems);

  if (overflow.length && sinkKeys.length) {
    const block = overflow.join('\n');
    for (const sink of sinkKeys) {
      const existing = submissions[sink] || '';
      submissions[sink] = existing ? `${existing}\n\n${block}` : block;
    }
  } else if (overflow.length) {
    // No message/challenges on the form: cannot send free-text extras without
    // triggering "additional properties". Schema fields still submit.
    console.warn(
      '[form-wix] Dropping unmatched fields (no message/challenges on form schema):',
      overflow.join(' | '),
    );
  }

  // Drop anything not on the schema (defensive).
  for (const key of Object.keys(submissions)) {
    if (!allowed.has(key)) delete submissions[key];
  }

  return submissions;
}

export type FormValidation =
  | {
      ok: true;
      honeypot?: boolean;
      kind: FormKind;
      submissions: Record<string, string>;
      logical: LogicalValues;
    }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function validateAndMapForm(body: FormInput): FormValidation {
  const kind: FormKind = body.kind === 'contact' ? 'contact' : 'demo';
  const website = String(body.website ?? body.submissions?.website ?? '').trim();
  if (website) {
    return {
      ok: true,
      honeypot: true,
      kind,
      submissions: {},
      logical: collectLogicalValues(body),
    };
  }

  const logical = collectLogicalValues(body);
  // Unfiltered map for required-field checks (schema filter applied after getForm).
  const submissions = buildWixSubmissions(body);
  const fieldErrors: Record<string, string> = {};

  if (!logical.first_name) fieldErrors.first_name = 'Name is required.';
  if (!logical.email) fieldErrors.email = 'Email is required.';
  else if (!EMAIL_RE.test(logical.email)) {
    fieldErrors.email = 'Please enter a valid email address.';
  }
  if (kind === 'demo' && !logical.company) {
    fieldErrors.company = 'Company is required.';
  }
  if (kind === 'contact' && !logical.message && !logical.challenges) {
    fieldErrors.message = 'Message is required.';
  }

  const opened = Number(body.formOpenedAt ?? body.submissions?.formOpenedAt);
  if (!Number.isFinite(opened) || Date.now() - opened < MIN_FORM_MS) {
    return { ok: false, error: 'Please wait a moment and try again.', fieldErrors };
  }

  if (Object.keys(fieldErrors).length) {
    return { ok: false, error: 'Please check the highlighted fields.', fieldErrors };
  }

  return { ok: true, kind, submissions, logical };
}
