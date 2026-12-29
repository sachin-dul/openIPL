"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PAINT, RAY } from "@/lib/palette";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { rays } from "./poster/band";
import { navItemsFor } from "./nav-items";
import { Wordmark } from "./site-header";

/** The menu button on phones and the full-screen menu it opens. */
export function MobileMenu() {
  const pathname = usePathname();
  // Remember which page the menu was opened on, so going to another page
  // closes it without an effect.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;
  const close = () => setOpenedAt(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const overflow = document.body.style.overflow;
    const button = opener.current;
    html.dataset.menuOpen = "true";
    html.dataset.navHidden = "false";
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenedAt(null);
      if (e.key !== "Tab" || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>("a, button")];
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      html.dataset.menuOpen = "false";
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [open]);

  const items = [{ label: "Home", href: "/", active: pathname === "/" }, ...navItemsFor(pathname)];
  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={() => setOpenedAt(pathname)}
        aria-label="Open menu"
        aria-expanded={open}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-white md:hidden"
      >
        <svg aria-hidden width="24" height="20" viewBox="0 0 24 20" stroke="currentColor" strokeWidth="3">
          <path d="M0 3 H24 M0 10 H24 M0 17 H24" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-modal
            aria-label="Menu"
            className="on-dark fixed inset-0 z-[60] flex flex-col overflow-y-auto text-white md:hidden"
            style={rays(PAINT.ink, RAY.ink, "100% 110%")}
          >
            <div className="flex min-h-[60px] shrink-0 items-center border-b-4 border-marigold py-1.5 pr-3 pl-4">
              <Wordmark size="text-[28px]" />
              <button
                type="button"
                onClick={close}
                className="ml-auto min-h-11 cursor-pointer bg-marigold px-3.5 text-[17px] font-extrabold text-ink"
              >
                Close
              </button>
            </div>
            <nav aria-label="Main" className="grid gap-1 px-4 py-[18px]">
              {items.map((it) => (
                <Link
                  key={it.label}
                  href={it.href}
                  onClick={close}
                  aria-current={it.active ? "page" : undefined}
                  className={`font-display flex min-h-[62px] items-center text-[42px] leading-[1.15] ${
                    it.active ? "text-marigold" : "text-white"
                  }`}
                  style={{ textShadow: `3px 3px 0 ${it.active ? "#000000" : PAINT.red}` }}
                >
                  {it.label}
                </Link>
              ))}
            </nav>
            <p className="mx-4 mt-auto mb-[22px] text-base font-semibold text-glow">
              openIPL beta. IPL seasons from {SEASONS[0]} to {LATEST_SEASON}.
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
