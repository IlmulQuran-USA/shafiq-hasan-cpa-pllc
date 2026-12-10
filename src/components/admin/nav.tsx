"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode };

/**
 * The admin menu: icon and text per item, the current screen marked for screen readers
 * (aria-current). Owner-only items are left out by the layout for staff, so they are not
 * in the page at all.
 */
export function AdminNav({ label, items }: { label: string; items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="adm-menu">
      <ul>
        {items.map((item) => {
          const current = path === item.href || path.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={current ? "page" : undefined}
                className="adm-menu-item"
              >
                {item.icon}
                <span className="adm-menu-label">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
