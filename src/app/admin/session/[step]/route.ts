import type { AuthFormState } from "@/lib/admin/auth-state";
import {
  confirmLinkStep,
  enrolStep,
  forgotStep,
  setPasswordStep,
  signInStep,
  verifyCodeStep,
} from "@/lib/admin/auth-steps";
import { sameOrigin } from "@/lib/admin/origin";

/**
 * POST /admin/session/<step>: one step of signing in (password, code, first-time
 * authenticator, reset request, invitation or reset link, new password). The form
 * sends it by fetch and gets JSON back (src/lib/admin/auth-state.ts); on `go` it loads
 * the next page in full.
 *
 * Plain route handlers, not Server Actions: after a Server Action changes a cookie,
 * Next.js sends the re-rendered page in the same answer, and loading the next page cut
 * that answer off, which showed Next.js's error screen for a moment (and broke the
 * step under load). A JSON answer has nothing to cut off.
 *
 * Open in every session state (src/lib/admin/routing.ts): each step checks the
 * session itself. Same origin only, never cached.
 */
const STEPS: Record<string, (prev: AuthFormState, form: FormData) => Promise<AuthFormState>> = {
  "sign-in": signInStep,
  code: verifyCodeStep,
  enrol: enrolStep,
  forgot: forgotStep,
  confirm: confirmLinkStep,
  "set-password": setPasswordStep,
};

const NO_STORE = { "cache-control": "private, no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  const run = Object.hasOwn(STEPS, step) ? STEPS[step] : undefined;
  if (!run) return new Response(null, { status: 404, headers: NO_STORE });
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response(null, { status: 400, headers: NO_STORE });
  }
  const n = Number(form.get("n"));
  const prev: AuthFormState = { n: Number.isSafeInteger(n) && n >= 0 ? n : 0 };
  try {
    return Response.json(await run(prev, form), { headers: NO_STORE });
  } catch {
    console.warn(`[admin] ${step} failed (unavailable)`);
    return Response.json({ error: "unavailable", n: prev.n + 1 } satisfies AuthFormState, { status: 503, headers: NO_STORE });
  }
}
