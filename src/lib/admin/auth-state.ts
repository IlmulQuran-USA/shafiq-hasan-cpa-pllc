/**
 * What a sign-in step answers (src/lib/admin/auth-steps.ts), as JSON from
 * POST /admin/session/<step>:
 * - `error`: a key into the form's texts in content/admin.json; `field`: the field it
 *   concerns (focus goes there), if any.
 * - `done`: the step finished and the form shows its "done" text (the reset email).
 * - `go`: the next page. The form loads it in full: nothing of the previous sign-in
 *   screen stays in memory, and the new session cookie is read by a fresh request.
 * - `n`: counts answers, so the same error twice still moves focus and resets the
 *   security check.
 */
export type AuthFormState = { error?: string; field?: string; done?: boolean; go?: string; n: number } | null;
