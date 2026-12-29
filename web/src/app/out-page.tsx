"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Band, Headline, LoadingFigure } from "@/components/poster";
import { count } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";

type Duck = {
  batter: string;
  team: string;
  dismissal: string;
  season: number;
  match_number: number;
  cricsheet_match_id: number;
  match_stage: string;
  against: string;
  ducks: number;
};

/**
 * First-ball ducks by people who usually make runs: 1,500 of them for one in a
 * final, 4,000 for one anywhere. Finals come first, starting with whoever has
 * batted most often, and then the latest. `ducks` is every duck there has been.
 */
const DUCKS_SQL = `
WITH ducks AS (
  SELECT season, match_number, batter, team, innings, balls, dismissal
    FROM batting_scorecard
   WHERE runs = 0 AND dismissal IS NOT NULL AND dismissal <> 'not out' AND dismissal NOT LIKE 'retired%'
), career AS (
  SELECT batter, SUM(runs) AS runs, COUNT(*) AS innings FROM batting_scorecard GROUP BY batter
)
SELECT d.batter, d.team, d.dismissal,
       CAST(d.season AS INTEGER) AS season, CAST(d.match_number AS INTEGER) AS match_number,
       CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id, m.match_stage,
       CASE WHEN d.team = m.team_1 THEN m.team_2 ELSE m.team_1 END AS against,
       (SELECT CAST(COUNT(*) AS INTEGER) FROM ducks) AS ducks
  FROM ducks d JOIN career c USING (batter) JOIN matches m USING (season, match_number)
 WHERE d.balls = 1 AND d.dismissal NOT LIKE 'run out%'
   AND c.runs >= CASE WHEN LOWER(m.match_stage) = 'final' THEN 1500 ELSE 4000 END
 ORDER BY LOWER(m.match_stage) = 'final' DESC,
          CASE WHEN LOWER(m.match_stage) = 'final' THEN c.innings END DESC, m.date DESC, c.runs DESC`;

const BUTTON =
  "inline-flex min-h-[52px] cursor-pointer items-center border-2 border-ink px-[22px] text-[17px] font-extrabold";

/** "Out!", for an address with nothing behind it. */
export function OutPage({ what, ways }: { what: string; ways: { label: string; href: string }[] }) {
  const q = useDuckQuery<Duck>(DUCKS_SQL);
  const [at, setAt] = useState(0);
  const { resolve, short } = usePlayerNames();
  const ducks = q.status === "success" ? q.data : [];
  const duck = ducks[at % Math.max(1, ducks.length)];
  const found = q.status === "error" || (q.status === "success" && !duck);

  return (
    <>
      <Band at="50% 26%" className="nothing-here pt-10! pb-11! md:pt-[54px]! md:pb-[70px]!">
        <div className="text-center">
          <Headline size="clamp(120px, 24vw, 280px)">Out!</Headline>
          <h1 className="mt-4 text-xl leading-[1.3] font-extrabold md:text-[26px]">
            We can&apos;t find that {what}
            {found ? "." : ", so here's a duck instead."}
          </h1>
          {!found && (
            <>
              <div
                aria-live="polite"
                className="bill mx-auto mt-5 max-w-[700px] bg-white px-4 pt-[18px] pb-5 md:px-[30px] md:pt-6 md:pb-[26px]"
                style={{ "--tilt": "-1deg" } as CSSProperties}
              >
                {duck ? (
                  <>
                    <p className="font-display text-4xl leading-[1.05] text-red md:text-[56px]">
                      {`${called(resolve(duck.batter))} 0`}
                    </p>
                    <p className="mt-1.5 text-lg leading-[1.35] font-bold md:text-[22px]">
                      {inWords(duck.dismissal, short)}
                    </p>
                    <p className="text-[17px] font-semibold text-quiet">
                      First ball,{" "}
                      <Link href={matchHref(duck)} className="link">
                        {duck.match_stage.toLowerCase() === "final"
                          ? `in the ${duck.season} final`
                          : `against ${teamCity(duck.against)} in ${duck.season}`}
                      </Link>
                    </p>
                  </>
                ) : (
                  <p className="font-display text-4xl leading-[1.05] text-red md:text-[56px]">
                    <LoadingFigure width="7ch" />
                  </p>
                )}
              </div>
              <p className="mt-[18px] text-[17px] font-bold">
                {duck ? `One of ${count(duck.ducks)} ducks in the IPL so far.` : <LoadingFigure width="14ch" />}
              </p>
            </>
          )}
          <div className="mt-[18px] flex flex-wrap justify-center gap-3">
            {ducks.length > 1 && (
              <button
                type="button"
                onClick={() => setAt((n) => n + 1)}
                className={`${BUTTON} bg-ink text-white hover:bg-ink-ray`}
              >
                Show me another
              </button>
            )}
            {ways.map((w) => (
              <Link key={w.href} href={w.href} className={`${BUTTON} bg-white text-ink hover:bg-pale-light`}>
                {w.label}
              </Link>
            ))}
          </div>
        </div>
      </Band>
      <div className="h-[30px] md:h-[50px]" />
    </>
  );
}

/** Full names, except MS Dhoni, who nobody calls Mahendra Singh. */
const called = (name: string) => name.replace("Mahendra Singh ", "MS ");

/** "c DA Miller b MM Sharma" gives "caught Miller, bowled Mohit Sharma". */
function inWords(dismissal: string, short: (key: string) => string): string {
  const two = /^(c|st) (.+) b (.+)$/.exec(dismissal);
  if (two && !dismissal.startsWith("c & b")) {
    return `${two[1] === "c" ? "caught" : "stumped"} ${short(two[2])}, bowled ${short(two[3])}`;
  }
  const one = /^(c & b|lbw b|hit wicket b|b) (.+)$/.exec(dismissal);
  if (!one) return dismissal;
  const how = { "c & b": "caught and bowled", "lbw b": "lbw, bowled", "hit wicket b": "hit wicket, bowled", b: "bowled" }[
    one[1]
  ];
  return `${how} ${short(one[2])}`;
}
