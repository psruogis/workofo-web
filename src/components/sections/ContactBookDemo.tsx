import { withSwedish } from '../../lib/swedish/react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type CSSProperties } from 'react';
import { ui, type Locale } from '../../lib/locales';
import { localePath } from '../../lib/paths';
import { FORM_FALLBACK_EMAIL } from '../../lib/form-mail';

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
  fields?: FieldModel[];
  formId?: string;
  loadError?: string;
  locale?: Locale;
};

const CLIENT_LOGOS = [
  { name: 'Telenordi', image: '/clients/telenordi.png?v=2' },
  { name: 'Senukai', image: '/clients/senukai.png?v=2' },
  { name: 'Barbora', image: '/clients/barbora.png?v=2' },
  { name: 'Tele2', image: '/clients/tele2.png?v=2' },
  { name: 'Decathlon', image: '/logos/decathlon-logo.png?v=2' },
] as const;

const LOGO_RATIOS: Record<string, number> = {
  telenordi: 8.07,
  senukai: 2.98,
  barbora: 4.77,
  tele2: 2.65,
  decathlon: 6.62,
};

const DEFAULT_EMPLOYEE_CHIPS = [
  'Up to 100',
  '101–250',
  '251–1000',
  '1001–5000',
  'More than 5000',
] as const;

const DEFAULT_INDUSTRY_CHIPS = [
  'Retail',
  'Contact Centre',
  'Aviation',
  'Logistics',
  'Restaurants',
] as const;

const NEXT_STEPS = [
  {
    title: 'We read your request',
    body: 'A scheduling specialist gets back to you about your request.',
  },
  {
    title: 'We tailor the demo',
    body: 'Built around your industry, sites, roles and working-time rules.',
  },
  {
    title: 'You see it in action',
    body: 'Find better uses for the hours you already have. No commitment.',
  },
] as const;

function logoWidth(name: string): number | undefined {
  const ratio = LOGO_RATIOS[name.trim().toLowerCase()];
  if (!ratio) return undefined;
  return Math.round(Math.sqrt(2500 * ratio));
}

function matchField(fields: FieldModel[], needles: string[]): FieldModel | undefined {
  const lower = needles.map((n) => n.toLowerCase());
  return fields.find((f) => {
    const t = `${f.target} ${f.label}`.toLowerCase();
    return lower.some((n) => t.includes(n));
  });
}

function fieldError(field: FieldModel | undefined, raw: string, locale: Locale): string {
  if (!field) return '';
  const v = (raw ?? '').trim();
  if (field.required && !v) {
    return locale === 'lt'
      ? `${field.label} privalomas.`
      : locale === 'se'
        ? `${field.label} krävs.`
        : `${field.label} is required.`;
  }
  if (!v) return '';
  if (field.format === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return locale === 'lt'
      ? 'Įveskite galiojantį el. paštą.'
      : locale === 'se'
        ? 'Ange en giltig e-postadress.'
        : 'Please enter a valid email address.';
  }
  return '';
}

function employeeRangeLabel(chip: string, locale: string) {
  if (locale !== 'se') return chip;
  if (chip === 'Up to 100') return 'Upp till 100';
  if (chip === 'More than 5000') return 'Fler än 5000';
  const range = chip.replace(/,/g, '').match(/^(\d+)\s*[-–]\s*(\d+)$/);
  if (!range) return chip;
  const format = new Intl.NumberFormat('sv-SE');
  return `${format.format(Number(range[1]))}–${format.format(Number(range[2]))}`;
}

const INTRO_COPY = {
  en: {
    title: 'See Workofo with your own data.',
    lede: 'Your demand data and scheduling rules, planned in 15-minute intervals.',
  },
  se: {
    title: 'See what Workofo can do with your demand data and scheduling rules.',
    lede: 'Plan staffing in 15-minute intervals, with your working-time rules built in.',
  },
  lt: {
    title: 'Pamatykite, kaip „Workofo“ veikia su jūsų duomenimis.',
    lede: 'Planuojame 15 minučių intervalais pagal jūsų paklausos duomenis ir grafikų sudarymo taisykles.',
  },
} satisfies Record<Locale, { title: string; lede: string }>;

const DEMO_SUCCESS_COPY = {
  en: {
    title: (name: string) => `Thanks, ${name}. Your demo request is in.`,
    bodyBefore: 'A scheduling specialist will contact you at ',
    bodyAfter: ' within one working day.',
    requestLabel: 'Your request',
    sent: 'Request sent',
    needMore: 'Need to add something?',
    explore: 'Explore the product',
    step1Done: 'Request received',
  },
  se: {
    title: (name: string) => `Tack, ${name}. Din demoförfrågan är inne.`,
    bodyBefore: 'En schemaläggningsspecialist kontaktar dig på ',
    bodyAfter: ' inom en arbetsdag.',
    requestLabel: 'Din förfrågan',
    sent: 'Förfrågan skickad',
    needMore: 'Behöver du komplettera?',
    explore: 'Utforska produkten',
    step1Done: 'Förfrågan mottagen',
  },
  lt: {
    title: (name: string) => `Ačiū, ${name}. Jūsų demonstracijos užklausa gauta.`,
    bodyBefore: 'Planavimo specialistas susisieks su jumis adresu ',
    bodyAfter: ' per vieną darbo dieną.',
    requestLabel: 'Jūsų užklausa',
    sent: 'Užklausa išsiųsta',
    needMore: 'Reikia ką nors papildyti?',
    explore: 'Susipažinkite su produktu',
    step1Done: 'Užklausa gauta',
  },
} as const;

type SubmittedDemo = {
  first_name: string;
  email: string;
  company: string;
  phone: string;
  employees: string;
  industry: string;
  challenges: string;
  systems: string;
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

export default function ContactBookDemo({
  fields = [],
  loadError,
  locale = 'en',
}: Props) {
  const privacyHref = localePath(locale, '/privacy');
  const productHref = localePath(locale, '/product');
  const intro = INTRO_COPY[locale];
  const successCopy = DEMO_SUCCESS_COPY[locale];
  const openedAt = useRef(Date.now());
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [employeeChip, setEmployeeChip] = useState('251–1000');
  const [industryChip, setIndustryChip] = useState('Retail');
  const [submitted, setSubmitted] = useState<SubmittedDemo | null>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const isSuccess = status === 'success' && submitted !== null;
  const map = useMemo(() => {
    const name =
      matchField(fields, ['full_name', 'fullname', 'first_name', 'name']) ||
      ({ target: 'first_name', label: 'Full name', required: true, placeholder: 'Anna Svensson' } as FieldModel);
    const email =
      matchField(fields, ['email', 'work email']) ||
      ({
        target: 'email',
        label: 'Work email',
        required: true,
        format: 'EMAIL',
        placeholder: 'anna@company.com',
      } as FieldModel);
    const company =
      matchField(fields, ['company', 'organisation', 'organization']) ||
      ({ target: 'company', label: 'Company', required: true, placeholder: 'Company name' } as FieldModel);
    const phone =
      matchField(fields, ['phone', 'tel', 'mobile']) ||
      ({
        target: 'phone',
        label: 'Phone',
        required: false,
        format: 'PHONE',
        placeholder: '+46 70 000 00 00',
      } as FieldModel);
    const employees =
      matchField(fields, ['team_size', 'employees', 'employee', 'headcount', 'company_size']) ||
      ({ target: 'employees', label: 'Employees working shifts', required: true } as FieldModel);
    const industry =
      matchField(fields, ['industry', 'sector']) ||
      ({ target: 'industry', label: 'Industry', required: false } as FieldModel);
    const challenges =
      matchField(fields, ['challenge', 'message', 'hoping', 'solve']) ||
      ({
        target: 'challenges',
        label: 'What would you like to improve about employee scheduling?',
        viewFieldType: 'TEXT_AREA',
        placeholder: 'e.g. last-minute changes, overtime, labour rules, forecasting demand…',
      } as FieldModel);
    const tools =
      matchField(fields, ['tool', 'system', 'erp', 'software']) ||
      ({
        target: 'systems',
        label: 'Which tools do you use today?',
        required: false,
        placeholder: 'e.g. Excel, an ERP system, another scheduling tool',
      } as FieldModel);

    const employeeChips =
      employees.options && employees.options.length > 0
        ? employees.options.map((o) => o.label || o.value)
        : [...DEFAULT_EMPLOYEE_CHIPS];
    const industryChips = [...DEFAULT_INDUSTRY_CHIPS];

    return {
      name,
      email,
      company,
      phone,
      employees,
      industry,
      challenges,
      tools,
      employeeChips,
      industryChips,
    };
  }, [fields]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'success' || status === 'loading') return;
    setFormError('');
    const form = e.currentTarget;
    const fd = new FormData(form);
    const honeypot = String(fd.get('website') ?? '');
    const data = {
      kind: 'demo' as const,
      first_name: String(fd.get('first_name') ?? '').trim(),
      email: String(fd.get('email') ?? '').trim(),
      company: String(fd.get('company') ?? '').trim(),
      phone: String(fd.get('phone') ?? '').trim(),
      challenges: String(fd.get('challenges') ?? '').trim(),
      systems: String(fd.get('systems') ?? '').trim(),
      employees: employeeChip,
      industry: industryChip,
      locale,
      pageUrl: typeof window !== 'undefined' ? window.location.href : '',
      website: honeypot,
      formOpenedAt: openedAt.current,
    };

    const nextErrors: Record<string, string> = {};
    for (const key of ['name', 'email', 'company', 'phone', 'challenges', 'tools'] as const) {
      const field = map[key];
      const value =
        key === 'name'
          ? data.first_name
          : key === 'email'
            ? data.email
            : key === 'company'
              ? data.company
              : key === 'phone'
                ? data.phone
                : key === 'challenges'
                  ? data.challenges
                  : data.systems;
      const msg = fieldError(
        key === 'name' || key === 'email' || key === 'company'
          ? { ...field, required: true }
          : field,
        value,
        locale,
      );
      if (msg) nextErrors[field.target] = msg;
    }
    if (map.employees.required && !employeeChip) {
      nextErrors.employees = `${map.employees.label} is required.`;
    }
    if (!privacy) {
      nextErrors.privacy =
        locale === 'se'
          ? 'Godkänn integritetspolicyn för att fortsätta.'
          : locale === 'lt'
            ? 'Sutikite su privatumo politika, kad galėtume susisiekti.'
            : 'Please agree so we can contact you about a demo.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setStatus('loading');
    try {
      const res = await fetch('/api/demo-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.fieldErrors) setErrors(json.fieldErrors);
        const fallback = json.fallback || FORM_FALLBACK_EMAIL;
        setFormError(
          `${json.error || ui('formFail', locale)} (${fallback})`.replace(
            ` (${fallback}) (${fallback})`,
            ` (${fallback})`,
          ),
        );
        setStatus('error');
        return;
      }
      setSubmitted({
        first_name: data.first_name,
        email: data.email,
        company: data.company,
        phone: data.phone,
        employees: data.employees,
        industry: data.industry,
        challenges: data.challenges,
        systems: data.systems,
      });
      setStatus('success');
    } catch {
      setFormError(ui('formNetwork', locale));
      setStatus('error');
    }
  }

  if (loadError) {
    return (
      <section className="contact-demo">
        <div className="contact-demo__inner">
          <p className="dev-msg" data-reveal>
            {loadError}
          </p>
        </div>
      </section>
    );
  }

  const steps = isSuccess
    ? [
        { title: successCopy.step1Done, body: NEXT_STEPS[0].body, state: 'done' as const },
        { title: NEXT_STEPS[1].title, body: NEXT_STEPS[1].body, state: 'current' as const },
        { title: NEXT_STEPS[2].title, body: NEXT_STEPS[2].body, state: 'upcoming' as const },
      ]
    : NEXT_STEPS.map((step, i) => ({
        ...step,
        state: (i === NEXT_STEPS.length - 1 ? 'current' : 'upcoming') as 'current' | 'upcoming',
      }));

  return (
    <section className={`contact-demo${isSuccess ? ' contact-demo--success' : ''}`}>
      <div className="contact-demo__inner">
        <div className="contact-demo__split">
          <div className="contact-demo__left">
            <div className="contact-demo__copy">
              <div className="contact-demo__intro" data-reveal>
                <h1 data-split>{intro.title}</h1>
                <p className="lede contact-demo__lede">{intro.lede}</p>
                <p className="contact-demo__next-title">What happens next</p>
                <ol className="contact-demo__next">
                  {steps.map((step, i) => (
                    <li
                      key={`${step.title}-${i}`}
                      className={`contact-demo__step contact-demo__step--${step.state}`}
                    >
                      <span className={`contact-demo__step-n contact-demo__step-n--${step.state}`} aria-hidden="true">
                        {step.state === 'done' ? <CheckIcon size={14} /> : i + 1}
                      </span>
                      <div>
                        <strong className="contact-demo__step-heading">{step.title}</strong>
                        <p className="contact-demo__step-body">{step.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="contact-demo__trust" data-reveal>
                <p className="contact-demo__trust-label">Used by multi-site teams across Europe</p>
                <div className="contact-demo__logos" aria-label="Customers">
                  <ul className="logo-proof__row contact-demo__logos-row">
                    {CLIENT_LOGOS.map((item) => {
                      const w = logoWidth(item.name);
                      return (
                        <li
                          className="logo-proof__item"
                          key={item.name}
                          style={w ? ({ '--logo-w': `${w}px` } as CSSProperties) : undefined}
                        >
                          <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="contact-demo__card" data-reveal>
            {isSuccess && submitted ? (
              <div className="contact-demo__form contact-demo__form--sent">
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
                  <div className="contact-demo__row">
                    <label className="contact-demo__field">
                      <span>Full name</span>
                      <input type="text" value={submitted.first_name} readOnly tabIndex={-1} />
                    </label>
                    <label className="contact-demo__field">
                      <span>Work email</span>
                      <input type="email" value={submitted.email} readOnly tabIndex={-1} />
                    </label>
                  </div>
                  <div className="contact-demo__row">
                    <label className="contact-demo__field">
                      <span>Company</span>
                      <input type="text" value={submitted.company} readOnly tabIndex={-1} />
                    </label>
                    <label className="contact-demo__field">
                      <span>Phone</span>
                      <input type="tel" value={submitted.phone} readOnly tabIndex={-1} />
                    </label>
                  </div>
                  <div className="contact-demo__chips contact-demo__chips--readonly" aria-hidden="true">
                    {submitted.employees ? (
                      <span className="contact-demo__chip contact-demo__chip--static">
                        {employeeRangeLabel(submitted.employees, locale)}
                      </span>
                    ) : null}
                    {submitted.industry ? (
                      <span className="contact-demo__chip contact-demo__chip--static">
                        {submitted.industry}
                      </span>
                    ) : null}
                  </div>
                </fieldset>

                <button
                  className="btn contact-demo__submit contact-demo__submit--sent"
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
            ) : (
              <>
                <h3 className="contact-demo__card-title">Tell us about your operation</h3>
                <p className="lede contact-demo__card-lede">
                  We&apos;ll tailor the demo for you. Takes about a minute.
                </p>

                <form className="contact-demo__form" onSubmit={onSubmit} noValidate>
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="contact-demo__hp"
                    style={{ position: 'absolute', left: '-9999px', height: 0, width: 0, opacity: 0 }}
                  />
                  <input type="hidden" name="employees" value={employeeChip} />
                  <input type="hidden" name="industry" value={industryChip} />

                  <fieldset className="contact-demo__group">
                    <legend className="contact-demo__group-label">About you</legend>
                    <div className="contact-demo__row">
                      <label className="contact-demo__field">
                        <span>Full name *</span>
                        <input
                          name="first_name"
                          type="text"
                          required
                          placeholder={map.name.placeholder || 'Anna Svensson'}
                          autoComplete="name"
                        />
                        {errors.first_name && <em className="field-error">{errors.first_name}</em>}
                      </label>
                      <label className="contact-demo__field">
                        <span>Work email *</span>
                        <input
                          name="email"
                          type="email"
                          required
                          placeholder={map.email.placeholder || 'anna@company.com'}
                          autoComplete="email"
                        />
                        {errors.email && <em className="field-error">{errors.email}</em>}
                      </label>
                    </div>

                    <div className="contact-demo__row">
                      <label className="contact-demo__field">
                        <span>Company *</span>
                        <input
                          name="company"
                          type="text"
                          required
                          placeholder={map.company.placeholder || 'Company name'}
                          autoComplete="organization"
                        />
                        {errors.company && <em className="field-error">{errors.company}</em>}
                      </label>
                      <label className="contact-demo__field">
                        <span>
                          Phone <i>(optional)</i>
                        </span>
                        <input
                          name="phone"
                          type="tel"
                          placeholder={map.phone.placeholder || '+46 70 000 00 00'}
                          autoComplete="tel"
                        />
                        {errors.phone && <em className="field-error">{errors.phone}</em>}
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="contact-demo__group">
                    <legend className="contact-demo__group-label">Your operation</legend>
                    <div className="contact-demo__fieldset">
                      <span className="contact-demo__chip-label" id="contact-demo-employees">
                        {locale === 'se'
                          ? 'Hur många medarbetare ska schemaläggas?'
                          : 'Employees working shifts'}
                      </span>
                      <div
                        className="contact-demo__chips"
                        role="group"
                        aria-labelledby="contact-demo-employees"
                      >
                        {map.employeeChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            className={`contact-demo__chip${employeeChip === chip ? ' is-on' : ''}`}
                            aria-pressed={employeeChip === chip}
                            onClick={() => setEmployeeChip(chip)}
                          >
                            {employeeRangeLabel(chip, locale)}
                          </button>
                        ))}
                      </div>
                      {errors.employees && <em className="field-error">{errors.employees}</em>}
                    </div>

                    <div className="contact-demo__fieldset">
                      <span className="contact-demo__chip-label" id="contact-demo-industry">
                        Industry <i>(optional)</i>
                      </span>
                      <div
                        className="contact-demo__chips"
                        role="group"
                        aria-labelledby="contact-demo-industry"
                      >
                        {map.industryChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            className={`contact-demo__chip${industryChip === chip ? ' is-on' : ''}`}
                            aria-pressed={industryChip === chip}
                            onClick={() => setIndustryChip(chip)}
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="contact-demo__field contact-demo__field--full">
                      <span>What would you like to improve about employee scheduling?</span>
                      <textarea
                        name="challenges"
                        rows={3}
                        placeholder={
                          map.challenges.placeholder ||
                          'e.g. last-minute changes, overtime, labor rules, forecasting demand…'
                        }
                      />
                      {errors.challenges && <em className="field-error">{errors.challenges}</em>}
                    </label>

                    <label className="contact-demo__field contact-demo__field--full">
                      <span>
                        Which tools do you use today? <i>(optional)</i>
                      </span>
                      <input
                        name="systems"
                        type="text"
                        placeholder={
                          map.tools.placeholder ||
                          'e.g. Excel, an ERP system, another scheduling tool'
                        }
                      />
                    </label>
                  </fieldset>

                  <label className="contact-demo__privacy">
                    <input
                      type="checkbox"
                      checked={privacy}
                      onChange={(e) => setPrivacy(e.target.checked)}
                    />
                    <span>
                      I agree that Workofo may store my details to contact me about a demo.{' '}
                      <a href={privacyHref} className="contact-demo__privacy-link">
                        Privacy policy
                      </a>
                    </span>
                  </label>
                  {errors.privacy && <em className="field-error">{errors.privacy}</em>}

                  {formError && <p className="form-error">{formError}</p>}

                  <button
                    className="btn btn--primary btn--cta contact-demo__submit"
                    type="submit"
                    disabled={status === 'loading'}
                  >
                    {status === 'loading' ? ui('formSending', locale) : 'Book my demo'}
                  </button>
                  <p className="contact-demo__footnote">
                    We'll get back to you about your demo. No commitment.
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export const SwedishContactBookDemo = withSwedish(ContactBookDemo, 'get-in-touch');
