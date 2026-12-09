import type { Metadata } from "next";
import { connection } from "next/server";
import "./admin.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Spike: render per request so the proxy's nonce reaches every script. */
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await connection();
  return <div className="admin">{children}</div>;
}
