"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MobileMenu } from "./mobile-menu";
import { SearchPill } from "./search-pill";
import { SeasonChip } from "./season-chip";
import { SiteNav } from "./site-nav";

/** The name of the site, in marigold with a red shade. */
export function Wordmark({ size = "text-[28px] lg:text-4xl" }: { size?: string }) {
  return (
    <span
      className={`font-display leading-[1.1] text-marigold ${size}`}
      style={{ textShadow: "2px 2px 0 var(--color-red)" }}
    >
      openIPL
    </span>
  );
}

/**
 * The aubergine bar on every page. On phones it sticks to the top and slides
 * away while scrolling down; the season tabs rise with it (see globals.css).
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
    <header className="openipl-mobile-header on-dark relative z-50 flex min-h-[60px] shrink-0 items-center gap-2 bg-ink py-1.5 pr-3 pl-4 md:min-h-[66px] md:gap-4 md:px-8 md:py-1 lg:gap-[30px]">
      <Link href="/" aria-label="openIPL home" className="flex items-baseline gap-2">
        <Wordmark />
        <span className="text-sm font-bold text-glow max-[379px]:hidden md:max-lg:hidden">beta</span>
      </Link>
      <SiteNav />
      <div className="ml-auto flex items-center gap-2 md:gap-3">
        <SearchPill />
        <SeasonChip />
      </div>
      <MobileMenu />
    </header>
  );
}
