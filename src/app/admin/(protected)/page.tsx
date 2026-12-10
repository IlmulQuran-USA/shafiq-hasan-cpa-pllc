import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/guard";

/**
 * /admin: the Leads page until the Dashboard arrives (Stage 7). The filters of an old
 * link or bookmark (/admin?status=new&page=2) are kept.
 */
export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  await requireStaffPage();
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if ((key === "status" || key === "page") && typeof value === "string") q.set(key, value);
  }
  const s = q.toString();
  redirect(s ? `/admin/leads?${s}` : "/admin/leads");
}
