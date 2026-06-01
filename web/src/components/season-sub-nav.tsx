"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SEASON_TABS } from "@/lib/seasons";

/**
 * Sub-navigation for the four season views (Overview / Batting / Bowling /
 * Analysis). Renders as a tab strip that "punches through" the 1px line under
 * the page header — the active tab carries a 2px accent border-bottom and
 * sits one pixel below the strip's own underline so the lines overlap cleanly.
 */
export function SeasonSubNav({ year }: { year: number }) {
  const pathname = usePathname();
  return (
    <div className="openipl-mobile-subnav flex border-b border-ipl-line -mt-5 sm:-mt-7 mb-4 overflow-x-auto overflow-y-hidden sleek-scroll -mx-4 px-4 sm:mx-0 sm:px-0">
      {SEASON_TABS.map((tab) => {
        const href = `/season/${year}/${tab.slug}`;
        const active = pathname.startsWith(href);
        return (
          <Link
            key={tab.slug}
            href={href}
            className={
              "text-[13px] px-3 sm:px-3.5 py-2.5 -mb-px border-b-2 transition-colors whitespace-nowrap shrink-0 " +
              (active
                ? "text-ipl-ink font-semibold border-ipl-accent"
                : "text-ipl-sub font-medium border-transparent hover:text-ipl-ink")
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
