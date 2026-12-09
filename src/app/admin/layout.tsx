import type { Metadata } from "next";
import { connection } from "next/server";
import { adminText } from "@/lib/admin/text";
import "./admin.css";

/**
 * Every /admin page (docs/04-ARCHITECTURE.md "Admin"). Rendered per request:
 * `await connection()` before anything else, so the whole response is rendered with
 * the proxy's nonce (a prerendered shell could not carry it), and `instant = false`
 * so Cache Components accepts a route that waits for the request. Never indexed.
 */
export const instant = false;

export const metadata: Metadata = {
  title: { absolute: adminText.meta.title, template: `%s · ${adminText.meta.area}` },
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await connection();
  return <div className="adm">{children}</div>;
}
