"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { SEASON_TABS } from "@/lib/seasons";

/** The five views of a season, in a second aubergine row under the header. */
export function SeasonSubNav({ year }: { year: number }) {
  const pathname = usePathname();
  const active = useRef<HTMLAnchorElement>(null);

  // On a phone the last tab can start off screen.
  useEffect(() => {
    const el = active.current;
    const row = el?.parentElement;
    if (el && row) row.scrollLeft = el.offsetLeft - (row.clientWidth - el.clientWidth) / 2;
  }, [pathname]);

  return (
    <nav
      aria-label={`IPL ${year}`}
      className="openipl-mobile-subnav on-dark flex min-h-[46px] gap-x-[18px] overflow-x-auto bg-ink-ray px-4 [scrollbar-width:none] md:min-h-[50px] md:gap-x-7 md:px-8"
    >
      {SEASON_TABS.map((tab) => {
        const href = `/season/${year}/${tab.slug}`;
        const on = pathname.startsWith(href);
        return (
          <Link
            key={tab.slug}
            ref={on ? active : undefined}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`shrink-0 border-b-4 pt-[11px] pb-2 text-base leading-[1.4] font-bold text-white focus-visible:-outline-offset-4 md:pt-3 md:text-[17px] ${
              on ? "border-marigold" : "border-transparent hover:text-marigold"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
