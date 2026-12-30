"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { BallTape, Disc, Door, Doors, OverBorder } from "@/components/poster";
import { count } from "@/lib/format";
import { FRANCHISES } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { PAINT, type Ball } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePhone } from "@/lib/use-phone";
import { saveStored, useStored, useToday } from "./browser-state";
import { ODD_MATCHES_SQL, oddMatchFor, oversSql, type OddMatch } from "./odd-matches";

/** Most balls shown on the door. */
const TAPE = 12;

/**
 * The leading run-scorer against whichever of the five leading wicket-takers
 * has got them out most often: every ball of the match that brought most runs.
 */
const RIVALS_SQL = `
  WITH bat AS (
    SELECT batter FROM batting_scorecard GROUP BY batter ORDER BY SUM(runs) DESC, SUM(balls), batter LIMIT 1
  ), bowl AS (
    SELECT bowler FROM bowling_scorecard GROUP BY bowler ORDER BY SUM(wickets) DESC, SUM(runs), bowler LIMIT 5
  ), pair AS (
    SELECT p.batter, p.bowler FROM player_bowler_matchups p JOIN bat USING (batter) JOIN bowl USING (bowler)
     ORDER BY p.outs DESC, p.balls DESC LIMIT 1
  ), faced AS (
    SELECT b.* FROM ball_by_ball b JOIN pair USING (batter, bowler) WHERE COALESCE(b.wides, 0) = 0
  ), best AS (
    SELECT season, match_number FROM faced GROUP BY season, match_number
     ORDER BY SUM(batter_runs) DESC, season DESC, match_number DESC LIMIT 1
  )
  SELECT batter, bowler, CAST(batter_runs AS BIGINT) AS runs,
         player_out = batter AND COALESCE(wicket_kind, '') <> 'retired hurt' AS is_out
    FROM faced JOIN best USING (season, match_number)
   ORDER BY innings, over, CAST(SPLIT_PART(ball, '.', 1) AS INTEGER),
            CASE WHEN COALESCE(noballs, 0) > 0 THEN 0 ELSE 1 END
   LIMIT ${TAPE}`;

/** The order of the logos on "Pick your team". A team that isn't here goes last. */
const LOGOS = ["CSK", "MI", "RCB", "KKR", "RR", "SRH", "DC", "PBKS", "GT", "LSG"];
const place = (code: string) => (LOGOS.includes(code) ? LOGOS.indexOf(code) : LOGOS.length);
const TEAMS_NOW = FRANCHISES.filter((f) => !f.isDefunct).sort((a, b) => place(a.code) - place(b.code));

const DROPS = "openipl-drops";
const dropsSoFar = (stored: unknown) => (typeof stored === "number" && stored >= 0 ? Math.floor(stored) : 0);

export function HomeDoors() {
  const router = useRouter();
  const phone = usePhone();
  const { resolve } = usePlayerNames();
  const today = useToday();
  const drops = useStored(DROPS, dropsSoFar);
  const rivals = useDuckQuery<{ batter: string; bowler: string; runs: number; is_out: boolean | null }>(RIVALS_SQL);
  const odd = useDuckQuery<OddMatch>(ODD_MATCHES_SQL);
  const played = useDuckQuery<{ matches: number }>(
    "SELECT CAST(COUNT(cricsheet_match_id) AS BIGINT) AS matches FROM matches WHERE match_stage <> 'league_replayed'",
  );
  const next = useMemo(
    () => (odd.status === "success" && today ? oddMatchFor(odd.data, today, drops) : null),
    [odd, today, drops],
  );
  const overs = useDuckQuery<{ innings: number; over: number; runs: number }>(oversSql(next));

  const balls = rivals.status === "success" ? rivals.data : [];
  const batter = balls[0]?.batter;
  const bowler = balls[0]?.bowler;
  const runsIn = (innings: number) => {
    const list: number[] = [];
    if (overs.status === "success") {
      for (const o of overs.data) if (o.innings === innings) list[o.over - 1] = o.runs;
    }
    return Array.from(list, (n) => n ?? 0);
  };
  const first = runsIn(1);

  return (
    <div className="bg-pale pt-[22px] pb-4 md:px-8 md:pt-[34px] md:pb-[26px]">
      <div className="mx-auto max-w-[1256px]">
        <Doors>
          <Door
            title="Settle an argument"
            line={
              batter && bowler
                ? `See every ball ${resolve(batter)} has faced from ${resolve(bowler)}, or pick two players of your own.`
                : "See every ball one player has bowled to another, for any pair you like."
            }
            href={
              batter && bowler
                ? `/matchup?batter=${encodeURIComponent(batter)}&bowler=${encodeURIComponent(bowler)}`
                : "/matchup"
            }
            background={PAINT.red}
            picture={
              balls.length > 0 && (
                <span aria-hidden>
                  <BallTape
                    size={phone ? 22 : 26}
                    balls={balls.map((b) => (b.is_out ? "W" : (String(b.runs) as Ball)))}
                  />
                </span>
              )
            }
          />
          <Door
            title="Pick your team"
            line="How they finished each year, the finals they lost and the players they let go."
            href="/teams"
            background={PAINT.ink}
            picture={
              <span aria-hidden className="flex flex-wrap gap-2">
                {TEAMS_NOW.map((f) => (
                  <Disc key={f.code} team={f.name} size={42} season={null} />
                ))}
              </span>
            }
          />
          <Door
            title="Drop me anywhere"
            line={
              played.status === "success"
                ? `We'll open one of the odder matches from the ${count(played.data[0].matches)} played so far.`
                : "We'll open one of the odder matches in IPL history."
            }
            onClick={() => {
              if (!next) return;
              saveStored(DROPS, drops + 1);
              router.push(matchHref(next));
            }}
            background={PAINT.marigold}
            color={PAINT.ink}
            picture={
              <span aria-hidden className="block min-h-[78px] bg-white p-1.5">
                {next && first.length > 0 && (
                  <OverBorder
                    first={first}
                    second={runsIn(2)}
                    teams={[next.team_1, next.team_2]}
                    width={300}
                    height={30}
                  />
                )}
              </span>
            }
          />
        </Doors>
      </div>
    </div>
  );
}
