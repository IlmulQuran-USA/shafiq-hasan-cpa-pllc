"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon, MenuIcon } from "@/components/admin/icons";

/**
 * Phones: the menu as a drawer from the left. A native <dialog> opened with showModal():
 * the browser traps focus inside it, Escape closes it, and focus goes back to the
 * menu button. A click on the backdrop closes it too, and so does opening a page.
 */
export function MenuDrawer({
  label,
  openLabel,
  closeLabel,
  children,
}: {
  label: string;
  openLabel: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();

  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  return (
    <>
      <button
        type="button"
        className="adm-menu-button"
        aria-haspopup="dialog"
        aria-controls="adm-drawer"
        onClick={() => dialog.current?.showModal()}
      >
        <MenuIcon />
        <span className="adm-sr">{openLabel}</span>
      </button>
      <dialog
        id="adm-drawer"
        ref={dialog}
        className="adm-drawer"
        aria-label={label}
        onClick={(e) => {
          // The dialog element itself is only hit on its backdrop (its content fills it).
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="adm-drawer-inner">
          <button type="button" className="adm-menu-button adm-drawer-close" onClick={() => dialog.current?.close()}>
            <CloseIcon />
            <span className="adm-sr">{closeLabel}</span>
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
