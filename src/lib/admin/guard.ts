import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { adminSupabase } from "@/lib/supabase/admin-server";
import { readAccess, type Access } from "./access";

/**
 * The one guard for every admin page, Server Action and route handler
 * (docs/04-ARCHITECTURE.md "Admin"). The proxy checks the same thing early, but it
 * is never the only check: Next.js accepts a Server Action posted to any address,
 * and the proxy runs only for /admin. The database checks again (is_staff_mfa, and
 * is_owner_mfa for the owner's functions).
 */

/**
 * Pages: the staff member's Supabase client, or a redirect to the sign-in page.
 * Memoised for one request, so the layout and the page share one check.
 */
export const requireStaffPage = cache(async () => {
  const supabase = await adminSupabase();
  const access = await readAccess(supabase);
  if (access.state !== "staff") redirect("/admin/login");
  return staffOf(supabase, access);
});

/**
 * Owner-only pages (the Audit log): a staff member gets the admin's "not found" page,
 * as if the page did not exist (N-D8); the menu does not show it to them either.
 */
export const requireOwnerPage = cache(async () => {
  const staff = await requireStaffPage();
  if (staff.role !== "owner") notFound();
  return staff;
});

/** Actions and route handlers: the client, or null (the caller answers "unauthorized"). */
export async function staffOrNull() {
  const supabase = await adminSupabase();
  const access = await readAccess(supabase);
  return access.state === "staff" ? staffOf(supabase, access) : null;
}

type StaffAccess = Extract<Access, { state: "staff" }>;
export type Staff = ReturnType<typeof staffOf>;

function staffOf(supabase: Awaited<ReturnType<typeof adminSupabase>>, a: StaffAccess) {
  return {
    supabase,
    userId: a.userId,
    role: a.role,
    name: a.name,
    email: a.email,
    codeAt: a.codeAt,
    aal: a.aal,
    hasFactor: a.hasFactor,
    policy: a.policy,
  };
}
