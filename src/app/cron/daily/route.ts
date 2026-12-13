import { notFound } from "next/navigation";
import { bearerToken, runDailyJob } from "@/lib/jobs/daily";

/*
 * The daily job's endpoint (docs/admin-v2-plan.md L1, G6), called once a day by Vercel
 * Cron (vercel.json). Vercel sends its own CRON_SECRET as `Authorization: Bearer …`;
 * the app never reads that variable: it passes the header's token to the database, which
 * keeps only the token's SHA-256 and refuses any other (as record_visit does, L7).
 *
 * A missing, malformed or unknown token gets the "not found" page: the route does not
 * show that it exists. Nothing here is cached (it reads the request). A run that worked
 * answers 200; a failure answers 500 and is logged with a code (src/lib/jobs/daily.ts).
 */

export async function GET(request: Request) {
  const token = bearerToken(request.headers.get("authorization"));
  if (!token) notFound();
  const outcome = await runDailyJob(token);
  if (outcome === "refused") notFound();
  return Response.json(
    { ok: outcome === "done" },
    { status: outcome === "done" ? 200 : 500, headers: { "Cache-Control": "no-store" } },
  );
}

/** Without this, Next.js would answer HEAD with the GET handler and run the job. */
export function HEAD() {
  notFound();
}
