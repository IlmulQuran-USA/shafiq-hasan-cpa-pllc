import "server-only";
import { rpcCode } from "./access";
import { staffOrNull } from "./guard";
import { NO_STORE } from "./http";
import { sameOrigin } from "./origin";
import { checkOwnerCode, ownerRpcProblem, readReason, SESSION_ENDED, type OwnerProblem } from "./owner-step";

/*
 * The owner's downloads, the leads (C7) and the Audit log (L10), both POST from the
 * owner's dialog. In this order, each step refusing before the next reads anything:
 *   1. from this site only (Sec-Fetch-Site and Origin, as every admin POST);
 *   2. a staff session (401 sends the dialog to the sign-in page), and an owner;
 *   3. the form: the reason where one is asked, then the code (checked with Auth only
 *      when the fields are right, so a mistake does not use up a code);
 *   4. the database function, which checks the owner and the code's time again and
 *      writes the "export" row with the read.
 * A refusal answers JSON { error } for the dialog to show, never cached; the file is a
 * private, uncached download. Nothing about a lead or a reason is logged.
 */

type Staff = NonNullable<Awaited<ReturnType<typeof staffOrNull>>>;

export type DownloadFile = { body: string; name: string; headers?: Record<string, string> };
/** A database error to turn into the dialog's words. */
export class DownloadRpcError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** The downloads' refusals; the team's and settings' own problems never reach a download (400). */
const STATUS: Partial<Record<OwnerProblem | typeof SESSION_ENDED, number>> = {
  expired: 401,
  refused: 403,
  reason: 422,
  confirm: 422,
  code_format: 422,
  code_wrong: 422,
  code_needed: 422,
  rate_limited: 429,
  invalid: 400,
  missing: 404,
  unavailable: 503,
};

export const refuse = (error: OwnerProblem | typeof SESSION_ENDED) =>
  Response.json({ error }, { status: STATUS[error] ?? 400, headers: NO_STORE });

export async function ownerDownload(
  request: Request,
  name: string,
  opts: { reason: boolean },
  read: (supabase: Staff["supabase"], form: FormData, reason: string | null) => Promise<DownloadFile | OwnerProblem>,
): Promise<Response> {
  if (!sameOrigin(request)) return refuse("refused");

  let staff;
  try {
    staff = await staffOrNull();
  } catch {
    return refuse("unavailable");
  }
  if (!staff) return refuse(SESSION_ENDED);
  if (staff.role !== "owner") return refuse("refused");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse("invalid");
  }
  let reason: string | null = null;
  if (opts.reason) {
    reason = readReason(form.get("reason"));
    if (!reason) return refuse("reason");
  }

  let problem;
  try {
    problem = await checkOwnerCode(staff.supabase, form.get("code"));
  } catch {
    problem = "unavailable" as const;
  }
  if (problem) return refuse(problem);

  let file: DownloadFile | OwnerProblem;
  try {
    file = await read(staff.supabase, form, reason);
  } catch (err) {
    const code = err instanceof DownloadRpcError ? err.code : "rpc";
    console.warn(`[admin] ${name} failed (${code})`);
    return refuse(ownerRpcProblem(code));
  }
  if (typeof file === "string") return refuse(file);

  return new Response(file.body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${file.name}"`,
      ...NO_STORE,
      "x-content-type-options": "nosniff",
      ...file.headers,
    },
  });
}

/** The function's answer, or a DownloadRpcError with the database's code. */
export async function rpcData<T>(promise: PromiseLike<{ data: T | null; error: { code?: unknown } | null }>) {
  const { data, error } = await promise;
  if (error) throw new DownloadRpcError(rpcCode(error));
  return data;
}
