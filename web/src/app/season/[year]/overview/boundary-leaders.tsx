"use client";

import { useState } from "react";
import { BarList, Figure, Named, Note, QueryView, Sheet, Switch } from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { listWords, numberWord } from "@/lib/format";
import { teamColor } from "@/lib/teams";
import { usePlayerNames } from "@/lib/player-names";
import type { DuckQueryState } from "@/lib/use-duck-query";
import type { BatterRow } from "./caps-and-records";
import { boundaryFinding, type BoundaryMode } from "./findings";

const TOP = 5;

const MODES = [
  { value: "total", label: "Total" },
  { value: "best", label: "Best innings" },
] as const;

/** Top five for sixes or fours, over the season or in one innings. */
export function BoundaryLeaders({ kind, query }: { kind: "sixes" | "fours"; query: DuckQueryState<BatterRow> }) {
  const [mode, setMode] = useState<BoundaryMode>("total");
  const { short } = usePlayerNames();
  const name = kind === "sixes" ? "Most sixes" : "Most fours";
  const ranked =
    query.status === "success"
      ? query.data
          .map((r) => ({ batter: r.batter, team: r.team, value: mode === "total" ? r[kind] : r[`best_${kind}`] }))
          .filter((r) => r.value > 0)
          .sort((a, b) => b.value - a.value)
      : [];
  const top = ranked.slice(0, TOP);
  const last = top[TOP - 1]?.value;
  const more = ranked.slice(TOP).filter((r) => r.value === last);
  const finding = boundaryFinding(ranked, mode, short);
  return (
    <Sheet
      title={finding ?? name}
      right={
        <>
          {finding && (
            <span className="text-[15px] font-bold text-glow">{kind === "sixes" ? "Sixes" : "Fours"}</span>
          )}
          <Switch options={MODES} value={mode} onChange={setMode} label={name} dark />
        </>
      }
    >
      <QueryView query={query} empty="Nobody has batted this season yet.">
        {() => (
          <>
            <BarList
              rows={top.map((r) => ({
                key: r.batter,
                label: (
                  <Named team={r.team} size={28}>
                    <PlayerLink name={r.batter} className="link -my-1 block py-1 max-md:-my-2 max-md:py-2" />
                  </Named>
                ),
                value: r.value,
                figure: (
                  <Figure size={24} className="font-normal text-ink">
                    {r.value}
                  </Figure>
                ),
                color: teamColor(r.team),
              }))}
            />
            {more.length > 0 && (
              <Note>
                {more.length <= 2
                  ? listWords(more.map((r) => short(r.batter)))
                  : `${numberWord(more.length, true)} more batters`}{" "}
                also hit {last}
                {mode === "best" && " in an innings"}.
              </Note>
            )}
          </>
        )}
      </QueryView>
    </Sheet>
  );
}
