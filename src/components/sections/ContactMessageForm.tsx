import { withSwedish } from '../../lib/swedish/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DEMO_FORM_ID } from '../../lib/config';
import { ui, type Locale } from '../../lib/locales';
import { localePath } from '../../lib/paths';

const TOPICS = [
  'General question',
  'Partnership',
  'Press',
  'Support',
  'Other',
] as const;

type Props = {
  locale?: Locale;
  formId?: string;
  demoHref: string;
};

const CONTACT_SUCCESS_COPY = {
  en: {
    title: (name: string) => `Thanks, ${name}. Your message is in.`,
    bodyBefore: 'We will get back to you at ',
    bodyAfter: ' within one working day.',
    requestLabel: 'Your message',
    sent: 'Request sent',
    needMore: 'Need to add something?',
    explore: 'Explore the product',
  },
  se: {
    title: (name: string) => `Tack, ${name}. Ditt meddelande är skickat.`,
    bodyBefore: 'Vi återkommer till dig på ',
    bodyAfter: ' inom en arbetsdag.',
    requestLabel: 'Ditt meddelande',
    sent: 'Förfrågan skickad',
    needMore: 'Behöver du komplettera?',
    explore: 'Utforska produkten',
  },
  lt: {
    title: (name: string) => `Ačiū, ${name}. Jūsų žinutė gauta.`,
    bodyBefore: 'Susisieksime su jumis adresu ',
    bodyAfter: ' per vieną darbo dieną.',
    requestLabel: 'Jūsų žinutė',
    sent: 'Užklausa išsiųsta',
    needMore: 'Reikia ką nors papildyti?',
    explore: 'Susipažinkite su produktu',
  },
} as const;

type SubmittedContact = {
  first_name: string;
  email: string;
  company: string;
  phone: string;
  message: string;
  topic: string;
};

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
 * Contact page message form — posts to /api/demo-form → Wix Forms (EN/SV/LT).
 */
export default function ContactMessageForm({
  locale = 'en',
  formId,
  demoHref,
}: Props) {
  const resolvedFormId = formId || DEMO_FORM_ID;
  const privacyHref = localePath(locale, '/privacy');
  const productHref = localePath(locale, '/product');
  const successCopy = CONTACT_SUCCESS_COPY[locale];
  const openedAt = useRef(Date.now());
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('General question');
  const [privacy, setPrivacy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState<SubmittedContact | null>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'success' || status === 'loading') return;
    setFormError('');
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get('first_name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const company = String(fd.get('company') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const message = String(fd.get('message') ?? '').trim();
    const website = String(fd.get('website') ?? '');

    const nextErrors: Record<string, string> = {};
    if (!name) nextErrors.first_name = 'Full name is required.';
    if (!email) {
      nextErrors.email = 'Email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!message) nextErrors.message = 'Message is required.';
    if (!privacy) {
      nextErrors.privacy = 'Please agree so we can answer your message.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setStatus('loading');
    try {
      const res = await fetch('/api/demo-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'contact',
          formId: resolvedFormId,
          first_name: name,
          email,
          company,
          phone,
          message,
          challenges: message,
          topic,
          locale,
          pageUrl: typeof window !== 'undefined' ? window.location.href : '',
          website,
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
      setSubmitted({
        first_name: name,
        email,
        company,
        phone,
        message,
        topic,
      });
      setStatus('success');
    } catch {
      setFormError(ui('formNetwork', locale));
      setStatus('error');
    }
  }

  if (status === 'success' && submitted) {
    return (
      <div className="contact-page__form contact-page__form--success">
        <div className="contact-demo__confirm" role="status" aria-live="polite">
          <span className="contact-demo__confirm-icon" aria-hidden="true">
            <CheckIcon size={18} />
          </span>
          <h3 className="contact-demo__confirm-title">
            {successCopy.title(firstNameOf(submitted.first_name))}
          </h3>
          <p className="contact-demo__confirm-body">
            {successCopy.bodyBefore}
            <strong>{submitted.email}</strong>
            {successCopy.bodyAfter}
          </p>
        </div>

        <hr className="contact-demo__divider" />

        <fieldset className="contact-demo__group contact-demo__group--readonly" disabled>
          <legend className="contact-demo__group-label">{successCopy.requestLabel}</legend>
          <div className="contact-demo__chips contact-demo__chips--readonly" aria-hidden="true">
            <span className="contact-demo__chip contact-demo__chip--static">{submitted.topic}</span>
          </div>
          <div className="contact-page__form-row">
            <label className="contact-page__field">
              <span className="contact-page__label">Full name</span>
              <input type="text" value={submitted.first_name} readOnly tabIndex={-1} />
            </label>
            <label className="contact-page__field">
              <span className="contact-page__label">Email</span>
              <input type="email" value={submitted.email} readOnly tabIndex={-1} />
            </label>
          </div>
          <div className="contact-page__form-row">
            <label className="contact-page__field">
              <span className="contact-page__label">
                {locale === 'se' ? 'Företag' : 'Company'}
              </span>
              <input type="text" value={submitted.company} readOnly tabIndex={-1} />
            </label>
            <label className="contact-page__field">
              <span className="contact-page__label">Phone</span>
              <input type="tel" value={submitted.phone} readOnly tabIndex={-1} />
            </label>
          </div>
          <label className="contact-page__field">
            <span className="contact-page__label">Message</span>
            <textarea value={submitted.message} readOnly tabIndex={-1} rows={5} />
          </label>
        </fieldset>

        <button
          className="btn contact-page__submit contact-demo__submit--sent"
          type="button"
          disabled
        >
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
    );
  }

  return (
    <form className="contact-page__form" onSubmit={onSubmit} noValidate>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: 'absolute', left: '-9999px', height: 0, width: 0, opacity: 0 }}
      />

      <div className="contact-page__field">
        <span className="contact-page__label">What is it about?</span>
        <div className="contact-demo__chips" role="group" aria-label="Topic">
          {TOPICS.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`contact-demo__chip${topic === chip ? ' is-on' : ''}`}
              aria-pressed={topic === chip}
              onClick={() => setTopic(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <div className="contact-page__form-row">
        <label className="contact-page__field">
          <span className="contact-page__label">Full name</span>
          <input
            name="first_name"
            type="text"
            required
            placeholder="Anna Svensson"
            autoComplete="name"
          />
          {errors.first_name && <em className="field-error">{errors.first_name}</em>}
        </label>
        <label className="contact-page__field">
          <span className="contact-page__label">Email</span>
          <input
            name="email"
            type="email"
            required
            placeholder="anna@company.com"
            autoComplete="email"
          />
          {errors.email && <em className="field-error">{errors.email}</em>}
        </label>
      </div>

      <div className="contact-page__form-row">
        <label className="contact-page__field">
          <span className="contact-page__label">
            {locale === 'se' ? 'Företag' : 'Company'} <i>(optional)</i>
          </span>
          <input
            name="company"
            type="text"
            placeholder="Company name"
            autoComplete="organization"
          />
        </label>
        <label className="contact-page__field">
          <span className="contact-page__label">
            Phone <i>(optional)</i>
          </span>
          <input name="phone" type="tel" placeholder="+46 70 000 00 00" autoComplete="tel" />
        </label>
      </div>

      <label className="contact-page__field">
        <span className="contact-page__label">Message</span>
        <textarea
          name="message"
          rows={5}
          required
          placeholder="How can we help?"
        />
        {errors.message && <em className="field-error">{errors.message}</em>}
      </label>

      <label className="contact-demo__privacy">
        <input
          type="checkbox"
          checked={privacy}
          onChange={(e) => setPrivacy(e.target.checked)}
        />
        <span>
          I agree that Workofo may store my details to answer my message.{' '}
          <a href={privacyHref} className="contact-demo__privacy-link">
            Privacy policy
          </a>
        </span>
      </label>
      {errors.privacy && <em className="field-error">{errors.privacy}</em>}

      {formError && <p className="form-error">{formError}</p>}

      <button
        className="btn btn--primary btn--cta contact-page__submit"
        type="submit"
        disabled={status === 'loading'}
      >
        {status === 'loading' ? ui('formSending', locale) : 'Send message'}
      </button>

      <p className="contact-page__form-note">
        Looking for a demo?{' '}
        <a href={demoHref}>Book one here</a>
      </p>
    </form>
  );
}

export const SwedishContactMessageForm = withSwedish(ContactMessageForm, 'contact');
