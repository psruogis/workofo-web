import { withSwedish } from '../../lib/swedish/react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DEMO_FORM_ID } from '../../lib/config';
import { ui, type Locale } from '../../lib/locales';
import { localePath } from '../../lib/paths';

type FieldModel = {
  target: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  format?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  viewFieldType?: string;
  options?: Array<{ value: string; label: string }>;
};

type Props = {
  heading?: string;
  subheading?: string;
  fields: FieldModel[];
  formId?: string;
  loadError?: string;
  locale?: Locale;
};

const DEMO_SUCCESS_COPY = {
  en: {
    title: (name: string) => `Thanks, ${name}. Your demo request is in.`,
    bodyBefore: 'A scheduling specialist will contact you at ',
    bodyAfter: ' within one working day.',
    requestLabel: 'Your request',
    sent: 'Request sent',
    needMore: 'Need to add something?',
    explore: 'Explore the product',
  },
  se: {
    title: (name: string) => `Tack, ${name}. Din demoförfrågan är inne.`,
    bodyBefore: 'En schemaläggningsspecialist kontaktar dig på ',
    bodyAfter: ' inom en arbetsdag.',
    requestLabel: 'Din förfrågan',
    sent: 'Förfrågan skickad',
    needMore: 'Behöver du komplettera?',
    explore: 'Utforska produkten',
  },
  lt: {
    title: (name: string) => `Ačiū, ${name}. Jūsų demonstracijos užklausa gauta.`,
    bodyBefore: 'Planavimo specialistas susisieks su jumis adresu ',
    bodyAfter: ' per vieną darbo dieną.',
    requestLabel: 'Jūsų užklausa',
    sent: 'Užklausa išsiųsta',
    needMore: 'Reikia ką nors papildyti?',
    explore: 'Susipažinkite su produktu',
  },
} as const;

function fieldError(field: FieldModel, raw: string, locale: Locale): string {
  const v = (raw ?? '').trim();
  if (field.required && !v) {
    return locale === 'lt'
      ? `${field.label} privalomas.`
      : locale === 'se'
        ? `${field.label} krävs.`
        : `${field.label} is required.`;
  }
  if (!v) return '';
  if (field.minLength && v.length < field.minLength) {
    return `${field.label}: min ${field.minLength}`;
  }
  if (field.maxLength && v.length > field.maxLength) {
    return `${field.label}: max ${field.maxLength}`;
  }
  if (field.format === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return locale === 'lt'
      ? 'Įveskite galiojantį el. paštą.'
      : locale === 'se'
        ? 'Ange en giltig e-postadress.'
        : 'Please enter a valid email address.';
  }
  if (field.pattern && !new RegExp(field.pattern).test(v)) {
    return `${field.label} format`;
  }
  return '';
}

function firstNameOf(full: string): string {
  const trimmed = full.trim();
  if (!trimmed) return '';
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.2 8.2l3.1 3.1 6.5-6.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Book a Demo — submits to /api/demo-form → Wix Forms (Wix sends the notification email).
 */
export default function DemoForm({
  heading,
  subheading,
  fields,
  formId,
  loadError,
  locale = 'en',
}: Props) {
  const resolvedFormId = formId || DEMO_FORM_ID;
  const productHref = localePath(locale, '/product');
  const successCopy = DEMO_SUCCESS_COPY[locale];
  const openedAt = useRef(Date.now());
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const ordered = useMemo(() => fields.filter((f) => f.target), [fields]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'success' || status === 'loading') return;
    setFormError('');
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;

    const nextErrors: Record<string, string> = {};
    for (const f of ordered) {
      const msg = fieldError(f, data[f.target] ?? '', locale);
      if (msg) nextErrors[f.target] = msg;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const first_name = (data.first_name || data.full_name || data.name || '').trim();
    const email = (data.email || '').trim();
    const company = (data.company || '').trim();

    setStatus('loading');
    try {
      const res = await fetch('/api/demo-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'demo',
          formId: resolvedFormId,
          first_name,
          last_name: data.last_name || '',
          email,
          company,
          phone: data.phone || '',
          challenges: data.challenges || data.message || '',
          message: data.message || data.challenges || '',
          systems: data.systems || data.tools || '',
          employees: data.employees || data.employee_count || data.team_size || '',
          industry: data.industry || '',
          locale,
          pageUrl: typeof window !== 'undefined' ? window.location.href : '',
          website: data.website || '',
          formOpenedAt: openedAt.current,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.fieldErrors) setErrors(json.fieldErrors);
        setFormError(json.error || ui('formFail', locale));
        setStatus('error');
        return;
      }
      setSubmitted({ ...data, first_name, email, company });
      setStatus('success');
    } catch {
      setFormError(ui('formNetwork', locale));
      setStatus('error');
    }
  }

  if (loadError) {
    return (
      <section className="demo-form">
        <div className="demo-form__inner">
          <p className="dev-msg">{loadError}</p>
        </div>
      </section>
    );
  }

  if (status === 'success' && submitted) {
    const displayName =
      submitted.first_name || submitted.full_name || submitted.name || '';
    const email = submitted.email || '';
    return (
      <section className="demo-form demo-form--success">
        <div className="demo-form__inner">
          <div className="contact-demo__confirm" role="status" aria-live="polite">
            <span className="contact-demo__confirm-icon" aria-hidden="true">
              <CheckIcon size={18} />
            </span>
            <h2 className="contact-demo__confirm-title">
              {successCopy.title(firstNameOf(displayName))}
            </h2>
            <p className="contact-demo__confirm-body">
              {successCopy.bodyBefore}
              <strong>{email}</strong>
              {successCopy.bodyAfter}
            </p>
          </div>

          <hr className="contact-demo__divider" />

          <fieldset className="contact-demo__group contact-demo__group--readonly" disabled>
            <legend className="contact-demo__group-label">{successCopy.requestLabel}</legend>
            {ordered.map((field) => {
              const value = submitted[field.target] ?? '';
              if (!value) return null;
              if (field.options?.length) {
                const label =
                  field.options.find((o) => o.value === value || o.label === value)?.label ||
                  value;
                return (
                  <div key={field.target} className="contact-demo__chips contact-demo__chips--readonly">
                    <span className="contact-demo__chip contact-demo__chip--static">{label}</span>
                  </div>
                );
              }
              const isTextarea =
                field.viewFieldType === 'TEXT_AREA' ||
                field.target === 'message' ||
                field.target === 'challenges' ||
                field.target === 'systems';
              return (
                <label
                  key={field.target}
                  className={isTextarea ? 'field field--full' : 'field field--half'}
                >
                  <span>{field.label}</span>
                  {isTextarea ? (
                    <textarea value={value} readOnly tabIndex={-1} rows={2} />
                  ) : (
                    <input type="text" value={value} readOnly tabIndex={-1} />
                  )}
                </label>
              );
            })}
          </fieldset>

          <button className="btn contact-demo__submit--sent" type="button" disabled>
            <CheckIcon size={16} />
            {successCopy.sent}
          </button>

          <div className="contact-demo__after">
            <p className="contact-demo__after-mail">
              {successCopy.needMore}{' '}
              <a href="mailto:contact@workofo.com">contact@workofo.com</a>
            </p>
            <a className="contact-demo__after-link" href={productHref}>
              {successCopy.explore}
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="demo-form">
      <div className="demo-form__inner">
        <div className="demo-form__copy">
          {heading && <h2>{heading}</h2>}
          {subheading && <p className="lede">{subheading}</p>}
          <p className="muted t-body2">{ui('formReply', locale)}</p>
        </div>
        <form onSubmit={onSubmit} noValidate>
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', height: 0, width: 0, opacity: 0 }}
          />
          {ordered.map((field) => {
            const isTextarea =
              field.viewFieldType === 'TEXT_AREA' ||
              field.target === 'message' ||
              field.target === 'challenges' ||
              field.target === 'systems';
            const fieldClass =
              isTextarea && field.target === 'message' ? 'field field--full' : 'field field--half';
            const type =
              field.format === 'EMAIL'
                ? 'email'
                : field.format === 'PHONE'
                  ? 'tel'
                  : field.format === 'URL'
                    ? 'url'
                    : 'text';
            return (
              <label key={field.target} className={fieldClass}>
                <span>
                  {field.label}
                  {field.required ? ' *' : ''}
                </span>
                {field.options?.length ? (
                  <select name={field.target} required={field.required} defaultValue="">
                    <option value="" disabled>
                      {field.placeholder || 'Select…'}
                    </option>
                    {field.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : isTextarea ? (
                  <textarea
                    name={field.target}
                    required={field.required}
                    rows={2}
                    minLength={field.minLength}
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                  />
                ) : (
                  <input
                    name={field.target}
                    type={type}
                    required={field.required}
                    minLength={field.minLength}
                    maxLength={field.maxLength}
                    pattern={field.pattern}
                    placeholder={field.placeholder}
                  />
                )}
                {errors[field.target] && <em className="field-error">{errors[field.target]}</em>}
              </label>
            );
          })}
          <p className="form-legal">{ui('formLegal', locale)}</p>
          {formError && <p className="form-error">{formError}</p>}
          <button className="btn btn--accent" type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? ui('formSending', locale) : ui('bookDemo', locale)}
          </button>
        </form>
      </div>
    </section>
  );
}

export const SwedishDemoForm = withSwedish(DemoForm, 'get-in-touch');
