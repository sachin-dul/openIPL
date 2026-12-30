"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import { cardLine, RERUN_SQL, stageOn, type RerunMatch } from "../rerun/rerun";
import { useToday } from "./browser-state";

const NOTHING = "SELECT 1 AS season WHERE FALSE";

/** The way in to the rerun, under the countdown. It goes once the new season has started. */
export function RerunCard() {
  const today = useToday();
  const running = today !== null && stageOn(today) === "during";
  const season = useDuckQuery<RerunMatch>(running ? RERUN_SQL : NOTHING);
  const line = useMemo(() => {
    if (!today || (running && season.status !== "success")) return null;
    return cardLine(today, running && season.status === "success" ? season.data : []);
  }, [today, running, season]);
  if (!line) return null;
  return (
    <Link href="/rerun" className="bill block bg-white px-5 pt-4 pb-[18px] text-ink no-underline">
      <span className="font-display block text-[28px] leading-[1.08] text-red md:text-[32px]">The rerun</span>
      <span className="mt-1.5 block text-[17px] leading-[1.4] font-semibold">{line}</span>
    </Link>
  );
}
