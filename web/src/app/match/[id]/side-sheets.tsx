"use client";

import { useMemo, type CSSProperties } from "react";
import { PlayerLink } from "@/components/player-link";
import { ErrorStrip, Key, LoadingStrips, Named, Sheet, Tag } from "@/components/poster";
import { plural } from "@/lib/format";
import { CHART } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { canonicalTeam, teamCity } from "@/lib/teams";
import type { DuckQueryState } from "@/lib/use-duck-query";
import { impactFinding, reviewFinding, type ReviewTally } from "./findings";
import type { MatchInfo } from "./match-data";
import type { BatRow, BowlRow } from "./scorecards";

/* ── Reviews ───────────────────────────────────────────────────────────── */

export type ReviewRow = { team: string; innings: number; decision: string; umpires_call: boolean };

/** Teams could first review decisions in 2018. */
export const FIRST_REVIEWS = 2018;

const OUTCOMES: { key: keyof ReviewTally; label: string; color: string }[] = [
  { key: "overturned", label: "Decision overturned", color: CHART.teal },
  { key: "umpiresCall", label: "Umpire's call", color: CHART.amber },
  { key: "stood", label: "Decision stood", color: CHART.red },
];

const blank = (): ReviewTally => ({ overturned: 0, umpiresCall: 0, stood: 0 });

function outcomeOf(r: ReviewRow): keyof ReviewTally {
  if ((r.decision ?? "").toLowerCase() === "upheld") return "overturned";
  return r.umpires_call ? "umpiresCall" : "stood";
}

/** Umpire's call neither wins nor costs a review, so it is counted apart. */
function verdict(t: ReviewTally): string {
  const decided = t.overturned + t.stood;
  const calls = t.umpiresCall > 0 ? plural(t.umpiresCall, "umpire's call", "umpire's calls") : "";
  if (decided === 0) return calls;
  return `${t.overturned} of ${decided} right${calls && `, ${calls}`}`;
}

export function ReviewsSheet({ m, query }: { m: MatchInfo; query: DuckQueryState<ReviewRow> }) {
  const sides = useMemo(() => {
    const rows = query.status === "success" ? query.data : [];
    return [m.team_1, m.team_2].map((team) => {
      const byInnings = new Map<number, ReviewTally>();
      const tally = blank();
      for (const r of rows) {
        if (canonicalTeam(r.team) !== canonicalTeam(team)) continue;
        const mine = byInnings.get(r.innings) ?? blank();
        mine[outcomeOf(r)] += 1;
        tally[outcomeOf(r)] += 1;
        byInnings.set(r.innings, mine);
      }
      return { team, tally, byInnings: [...byInnings].sort((a, b) => a[0] - b[0]) };
    });
  }, [query, m.team_1, m.team_2]);
  const any = sides.some((s) => s.byInnings.length > 0);
  const finding = any ? reviewFinding(sides) : null;
  return (
    <Sheet title={finding ?? "Reviews"}>
      {query.status === "loading" && <LoadingStrips rows={2} />}
      {query.status === "error" && <ErrorStrip />}
      {query.status === "success" && !any && (
        <p className="text-lg leading-[1.4] font-bold">No reviews are recorded for this match.</p>
      )}
      {query.status === "success" && any && (
        <>
          <div
            className="grid gap-x-7 gap-y-3.5 md:grid-cols-[var(--columns)]"
            style={{ "--columns": sides.map((s) => (s.byInnings.length > 0 ? "1.5fr" : "1fr")).join(" ") } as CSSProperties}
          >
            {sides.map((s) => (
              <div key={s.team} className="min-w-0">
                <Named team={s.team} size={30}>
                  {teamCity(s.team)}
                </Named>
                {s.byInnings.length === 0 && <p className="mt-1.5 text-[15px] font-semibold text-quiet">No reviews</p>}
                {s.byInnings.map(([innings, tally]) => (
                  <div
                    key={innings}
                    className="mt-1.5 grid grid-cols-[116px_1fr_auto] items-center gap-x-2.5 text-[15px] font-semibold first-of-type:mt-2"
                  >
                    <span>{innings === 1 ? "First" : "Second"} innings</span>
                    <span aria-hidden className="flex flex-wrap gap-1">
                      {OUTCOMES.flatMap((o) =>
                        Array.from({ length: tally[o.key] }, (_, i) => (
                          <span key={`${o.key}-${i}`} className="size-5" style={{ background: o.color }} />
                        )),
                      )}
                    </span>
                    <span>{verdict(tally)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {/* Green alone needs no key, because the count beside it says "right". */}
          {sides.some((s) => s.tally.umpiresCall + s.tally.stood > 0) && (
            <Key items={OUTCOMES.map((o) => ({ label: o.label, color: o.color }))} className="mt-4" />
          )}
        </>
      )}
    </Sheet>
  );
}

/* ── Impact players ────────────────────────────────────────────────────── */

export type SubstituteRow = {
  team: string;
  over: number;
  player_in: string;
  player_out: string;
  reason: string;
  role_in: string | null;
  role_out: string | null;
};

/**
 * Roles come from the season's squad list. It calls some specialists
 * all-rounders, so there the player's own profile decides.
 */
export const substitutesSql = (season: number, match: number) => `
WITH squad AS (
  SELECT player, ANY_VALUE(role) AS role FROM players WHERE season = ${season} GROUP BY player
), profile AS (
  SELECT registry_name AS player,
         ANY_VALUE(CASE LOWER(role) WHEN 'batsman' THEN 'batter' WHEN 'wicket-keeper' THEN 'wicketkeeper'
                                    ELSE LOWER(role) END) AS role
    FROM players_meta GROUP BY registry_name
), roles AS (
  SELECT COALESCE(s.player, p.player) AS player,
         CASE WHEN LOWER(s.role) IN ('batter', 'bowler') THEN LOWER(s.role)
              ELSE COALESCE(p.role, LOWER(s.role)) END AS role
    FROM squad s FULL JOIN profile p USING (player)
)
SELECT s.team, CAST(s.over AS INTEGER) AS over, s.player_in, s.player_out, LOWER(s.reason) AS reason,
       i.role AS role_in, o.role AS role_out
  FROM substitutions_with_void s
  LEFT JOIN roles i ON i.player = s.player_in
  LEFT JOIN roles o ON o.player = s.player_out
 WHERE s.season = ${season} AND s.match_number = ${match}
 ORDER BY s.innings, s.over`;

export const isImpact = (s: SubstituteRow) => s.reason === "impact_player";

function whatFor(s: SubstituteRow): string {
  if (!isImpact(s)) return "Concussion substitute";
  switch (s.role_in) {
    case "bowler":
      return "Bowler brought in";
    case "all-rounder":
      return "All-rounder brought in";
    case "batter":
    case "wicketkeeper":
      return "Batter brought in";
    default:
      return "Impact player";
  }
}

export function ImpactSheet({
  subs,
  bat,
  bowl,
}: {
  subs: readonly SubstituteRow[];
  bat: readonly BatRow[];
  bowl: readonly BowlRow[];
}) {
  const { short } = usePlayerNames();
  const finding = impactFinding(subs.filter(isImpact), bat, bowl, short);
  const person = (key: string, role: string | null) => (
    <>
      <PlayerLink name={key} className="link font-extrabold" />
      {role && `, ${role}`}
    </>
  );
  return (
    <Sheet title={finding ?? "Impact player"}>
      <div className="grid gap-x-7 gap-y-3.5 md:grid-cols-2">
        {subs.map((s, i) => (
          <div key={i} className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
              <Named team={s.team} size={30}>
                {teamCity(s.team)}
              </Named>
              <Tag color="teal">{whatFor(s)}</Tag>
            </div>
            <div className="mt-1.5 text-[15px] leading-[1.45]">
              <strong className="font-extrabold">Over {s.over}</strong>
              <br />
              In: {person(s.player_in, s.role_in)}
              <br />
              Out: {person(s.player_out, s.role_out)}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
