import type { APIRoute } from 'astro';
import {
  FORM_FROM_EMAIL,
  FORM_MAIL_MOCK,
  FORM_RECIPIENT,
  RESEND_API_KEY,
} from 'astro:env/server';
import { sendFormEmail, validateFormPayload, FORM_FALLBACK_EMAIL, type FormPayload } from '../../lib/form-mail';

/**
 * Demo + contact form submissions → email via Resend.
 * Recipient: FORM_RECIPIENT (default max@arvinge.se).
 * Secrets come from astro:env/server (Wix Secrets Manager / wix env).
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as Partial<FormPayload> & {
      submissions?: Record<string, string>;
      formId?: string;
    };

    // Accept both the new flat payload and legacy { submissions } shape from older clients.
    const legacy = body.submissions || {};
    const merged: Partial<FormPayload> = {
      kind: body.kind,
      first_name: body.first_name ?? legacy.first_name ?? legacy.full_name ?? legacy.name,
      email: body.email ?? legacy.email,
      company: body.company ?? legacy.company,
      phone: body.phone ?? legacy.phone,
      challenges:
        body.challenges ?? legacy.challenges ?? legacy.message ?? legacy.hoping,
      systems: body.systems ?? legacy.systems ?? legacy.tools,
      employees: body.employees ?? legacy.employees ?? legacy.team_size,
      industry: body.industry ?? legacy.industry,
      topic: body.topic ?? legacy.topic,
      message: body.message ?? legacy.message,
      locale: body.locale ?? legacy.locale,
      pageUrl: body.pageUrl ?? legacy.pageUrl,
      website: body.website ?? legacy.website,
      formOpenedAt: body.formOpenedAt ?? legacy.formOpenedAt,
    };

    const validated = validateFormPayload(merged);
    if (!validated.ok) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: validated.error,
          fieldErrors: validated.fieldErrors,
          fallback: FORM_FALLBACK_EMAIL,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const result = await sendFormEmail(validated.data, {
      recipient: FORM_RECIPIENT,
      apiKey: RESEND_API_KEY,
      from: FORM_FROM_EMAIL,
      mock: FORM_MAIL_MOCK,
    });
    if (!result.ok) {
      console.error('[api/demo-form] send failed', result.error);
      return new Response(
        JSON.stringify({
          ok: false,
          error: result.error,
          fallback: FORM_FALLBACK_EMAIL,
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ ok: true, mock: result.mock === true, id: result.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[api/demo-form] unexpected error', err);
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Submission failed',
        fallback: FORM_FALLBACK_EMAIL,
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
};
