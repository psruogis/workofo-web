import type { APIRoute } from 'astro';
import { submissions } from '@wix/forms';
import { DEMO_FORM_ID } from '../../lib/config';
import { validateAndMapForm, type FormInput } from '../../lib/form-wix';

/**
 * Demo + contact form submissions → Wix Forms.
 * Notification email is sent by Wix (form / Automations settings) — not by this app.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as FormInput;
    const formId = String(body.formId || DEMO_FORM_ID);

    const validated = validateAndMapForm(body);
    if (!validated.ok) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: validated.error,
          fieldErrors: validated.fieldErrors,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (validated.honeypot) {
      return new Response(JSON.stringify({ ok: true, honeypot: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const result = await submissions.createSubmission({
      formId,
      submissions: validated.submissions,
    });

    return new Response(JSON.stringify({ ok: true, id: result._id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const anyErr = err as {
      message?: string;
      details?: { validationError?: { fieldViolations?: Array<{ data?: { errors?: Array<{ errorPath?: string; errorMessage?: string }> } }> } };
    };
    console.error('[api/demo-form] Wix Forms submit failed', err);

    const violations = anyErr?.details?.validationError?.fieldViolations ?? [];
    const fieldErrors: Record<string, string> = {};
    for (const v of violations) {
      for (const fe of v?.data?.errors ?? []) {
        if (fe.errorPath && !fieldErrors[fe.errorPath]) {
          fieldErrors[fe.errorPath] = fe.errorMessage ?? 'Invalid value';
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: false,
        error: anyErr?.message || (err instanceof Error ? err.message : 'Submission failed'),
        fieldErrors: Object.keys(fieldErrors).length ? fieldErrors : undefined,
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
};
