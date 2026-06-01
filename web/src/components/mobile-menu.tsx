"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { navItemsFor } from "./nav-items";

/**
 * Hamburger button + slide-down panel for `<md` widths. Lives at the far
 * right of the site header so it's reachable by thumb on phones. The panel
 * itself is positioned absolutely to the header (full-width drop).
 */
export function MobileMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = navItemsFor(pathname);

  // Auto-close when the route changes so the panel doesn't linger over the
  // new page after a tap.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // While the panel is open, freeze body scroll and flag the header's
  // auto-hide watcher to stand down so the slide-up doesn't snatch the
  // hamburger out from under an open menu.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    if (open) {
      html.dataset.menuOpen = "true";
      html.dataset.navHidden = "false";
      const prev = body.style.overflow;
      body.style.overflow = "hidden";
      return () => {
        html.dataset.menuOpen = "false";
        body.style.overflow = prev;
      };
    }
    html.dataset.menuOpen = "false";
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-ipl-sub hover:text-ipl-ink hover:bg-ipl-line2/60"
      >
        {open ? <CloseIcon /> : <BurgerIcon />}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close menu overlay"
            onClick={() => setOpen(false)}
            className="md:hidden fixed inset-0 top-[52px] z-30 bg-black/30"
          />
          <div className="md:hidden absolute left-0 right-0 top-[52px] z-40 bg-ipl-surface border-b border-ipl-line shadow-[0_8px_24px_-12px_rgba(15,17,26,0.18)]">
            <nav className="flex flex-col py-2">
              {items.map((it) => (
                <Link
                  key={it.label}
                  href={it.href}
                  onClick={() => setOpen(false)}
                  className={
                    "px-5 py-2.5 text-[15px] border-l-2 " +
                    (it.active
                      ? "text-ipl-ink font-semibold bg-ipl-line2 border-ipl-accent"
                      : "text-ipl-sub font-medium border-transparent hover:text-ipl-ink hover:bg-ipl-line2/60")
                  }
                >
                  {it.label}
                </Link>
              ))}
            </nav>
          </div>
        </>
      )}
    </>
  );
}

function BurgerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M2 5 H16 M2 9 H16 M2 13 H16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M4 4 L14 14 M14 4 L4 14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
