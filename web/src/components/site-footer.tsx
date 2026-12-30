"use client";

import { count, formatDate } from "@/lib/format";
import { useDuckQuery } from "@/lib/use-duck-query";

/** The line a poster printer leaves at the foot of the sheet. */
export function SiteFooter() {
  const q = useDuckQuery<{ matches: number; updated: string }>(
    `SELECT CAST(COUNT(cricsheet_match_id) AS BIGINT) AS matches, (SELECT updated FROM site_info LIMIT 1) AS updated
       FROM matches WHERE match_stage <> 'league_replayed'`,
  );
  const row = q.status === "success" ? q.data[0] : null;
  return (
    <footer className="mt-auto flex items-center justify-between gap-4 px-4 pt-3.5 pb-5 text-center text-[13px] leading-[1.35] font-semibold md:px-8 md:pt-4 md:pb-[22px] md:text-sm">
      <RegisterMark />
      <span data-loading={q.status === "loading" ? "" : undefined}>
        {row
          ? `Up to date on ${formatDate(row.updated)}. Covers ${count(row.matches)} matches.`
          : "Ball-by-ball records from every IPL season."}
      </span>
      <RegisterMark />
    </footer>
  );
}

function RegisterMark() {
  return (
    <svg
      aria-hidden
      width="22"
      height="22"
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      className="shrink-0"
    >
      <circle cx="11" cy="11" r="6" />
      <path d="M11 0 V22 M0 11 H22" />
    </svg>
  );
}
