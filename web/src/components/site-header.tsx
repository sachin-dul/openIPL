"use client";

import Link from "next/link";
import { useEffect } from "react";
import { SiteNav } from "./site-nav";
import { MobileMenu } from "./mobile-menu";
import { SearchPill } from "./search-pill";
import { SeasonChip } from "./season-chip";

/**
 * Top-of-page chrome shared by every layout. 52px tall, light surface, single
 * 1px line beneath. Houses brand + BETA pill on the left, the inline nav at
 * `md+`, the search pill + season chip on the right, and a hamburger pinned to
 * the far right below `md`. On mobile it becomes sticky and auto-hides on
 * scroll-down to reclaim viewport; the season sub-nav rises with it.
 */
export function SiteHeader() {
  useEffect(() => {
    const html = document.documentElement;
    let last = window.scrollY;
    let ticking = false;

    const update = () => {
      const cur = window.scrollY;
      const delta = cur - last;
      const mobile = window.innerWidth < 768;
      const menuOpen = html.dataset.menuOpen === "true";
      if (mobile && !menuOpen) {
        if (delta > 4 && cur > 60) {
          html.dataset.navHidden = "true";
        } else if (delta < -4 || cur < 10) {
          html.dataset.navHidden = "false";
        }
      } else if (html.dataset.navHidden === "true") {
        html.dataset.navHidden = "false";
      }
      last = cur;
      ticking = false;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      html.dataset.navHidden = "false";
    };
  }, []);

  return (
    <header className="openipl-mobile-header relative h-[52px] shrink-0 flex items-center gap-3 sm:gap-5 px-4 sm:px-6 bg-ipl-surface border-b border-ipl-line">
      <Link
        href="/"
        className="flex items-center gap-2.5 text-ipl-ink no-underline"
      >
        <Logo />
        <span className="font-semibold text-base tracking-[-0.3px]">openIPL</span>
        <span className="hidden sm:inline-block font-mono text-[10px] text-ipl-sub border border-ipl-line rounded px-[5px] py-[1px] leading-[1.4]">
          BETA
        </span>
      </Link>
      <SiteNav />
      <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
        <SearchPill />
        <SeasonChip />
      </div>
      <MobileMenu />
    </header>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
      <circle
        cx="11"
        cy="11"
        r="10"
        stroke="var(--color-ipl-accent2)"
        strokeWidth="1.4"
      />
      <path
        d="M3 11 Q11 4 19 11"
        stroke="var(--color-ipl-accent)"
        strokeWidth="1.4"
        fill="none"
      />
      <path
        d="M3 11 Q11 18 19 11"
        stroke="var(--color-ipl-accent)"
        strokeWidth="1.4"
        fill="none"
      />
      <line
        x1="11"
        y1="1"
        x2="11"
        y2="21"
        stroke="var(--color-ipl-accent2)"
        strokeWidth="1.2"
      />
    </svg>
  );
}
