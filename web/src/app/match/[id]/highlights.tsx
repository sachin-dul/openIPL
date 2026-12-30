"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { BallTape, Disc, SectionTitle } from "@/components/poster";
import { plural } from "@/lib/format";
import { BALL, PAPER, type Ball } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { lastOverHistory, type PastChase } from "./chases";
import { lastOverRecord, lastOverStory, playerFinding, sameTeam } from "./findings";
import type { SidePaint } from "./match-band";
import {
  battingTape,
  bowlingTape,
  NOTHING,
  type Innings,
  type MatchInfo,
  type SuperOverSide,
} from "./match-data";
import { isNotOut, type BatRow, type BowlRow } from "./scorecards";

const dark = (paint: SidePaint) => (paint.ink === PAPER.white ? "on-dark " : "");

/* ── Player of the match ───────────────────────────────────────────────── */

/** Every final won with a six, for the caption when this one was too. */
const FINAL_SIXES_SQL = `
SELECT CAST(b.season AS INTEGER) AS season, ARG_MAX(b.batter, b.over * 100 + TRY_CAST(b.ball AS INTEGER)) AS batter,
       CAST(ARG_MAX(b.batter_runs, b.over * 100 + TRY_CAST(b.ball AS INTEGER)) AS INTEGER) AS shot
  FROM ball_by_ball b JOIN matches m USING (season, match_number)
 WHERE LOWER(m.match_stage) = 'final' AND m.winner = m.team_2 AND m.win_by_wickets > 0
   AND b.innings = 2 AND POSITION('.' IN b.ball) = 0
 GROUP BY b.season ORDER BY season`;

export function PlayerOfTheMatch({
  m,
  innings,
  bat,
  bowl,
  paint,
}: {
  m: MatchInfo;
  innings: readonly [Innings, Innings];
  bat: readonly BatRow[];
  bowl: readonly BowlRow[];
  paint: (team: string) => SidePaint;
}) {
  const { resolve, short } = usePlayerNames();
  const player = m.player_of_match;
  const chase = innings[1].balls;
  const wonWithSix =
    (m.match_stage ?? "").toLowerCase() === "final" &&
    sameTeam(m.winner, m.team_2) &&
    chase[chase.length - 1]?.batter === player &&
    chase[chase.length - 1]?.batter_runs === 6;
  const sixes = useDuckQuery<{ season: number; batter: string; shot: number }>(wonWithSix ? FINAL_SIXES_SQL : NOTHING);
  const others = useMemo(
    () =>
      sixes.status === "success" && wonWithSix
        ? sixes.data.filter((r) => r.shot === 6 && r.season !== m.season)
        : null,
    [sixes, wonWithSix, m.season],
  );
  if (!player) return null;

  const batted = bat.find((r) => r.batter === player);
  const bowled = bowl.find((r) => r.bowler === player);
  const team = batted?.team ?? bowled?.team;
  if (!team) return null;
  const p = paint(team);
  const deliveries = innings.flatMap((i) => i.balls);
  const batTape = battingTape(deliveries, player);
  const bowlTape = bowlingTape(deliveries, player);
  const both = batTape.length > 0 && bowlTape.length > 0;
  const figures = [
    batted && batTape.length > 0
      ? `${batted.runs}${isNotOut(batted.dismissal) ? " not out" : ""} off ${batted.balls}`
      : null,
    bowled ? `${bowled.wickets} for ${bowled.runs}` : null,
  ].filter(Boolean);
  const finding = playerFinding(m, player, short, innings, batted ?? null, others, resolve);

  return (
    <section
      className={`${dark(p)}flex flex-wrap items-center gap-x-5 gap-y-3 px-4 pt-[18px] pb-5 md:gap-x-10 md:gap-y-3.5 md:px-[26px] md:py-6`}
      style={{ background: p.background, color: p.ink }}
    >
      <div className="flex min-w-0 items-center gap-[18px]">
        <span className="md:hidden">
          <Disc team={team} size={84} />
        </span>
        <span className="hidden md:inline">
          <Disc team={team} size={110} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold md:text-lg">Player of the match</h2>
          <Link
            href={`/player/${encodeURIComponent(player)}`}
            className="font-display block text-[32px] leading-[1.05] hover:underline md:text-[46px]"
          >
            {resolve(player)}
          </Link>
          <p className="text-[19px] leading-[1.25] font-extrabold md:text-[23px]">{figures.join(", and ")}</p>
        </div>
      </div>
      <div className="grid min-w-0 flex-[1_1_300px] gap-2.5 md:flex-[1_1_560px]">
        {batTape.length > 0 && <Tape label={both ? "Batting" : null} balls={batTape} name={`${resolve(player)} batting`} />}
        {bowlTape.length > 0 && <Tape label={both ? "Bowling" : null} balls={bowlTape} name={`${resolve(player)} bowling`} />}
        {finding && <p className="text-[17px] leading-[1.35] font-bold">{finding}</p>}
      </div>
    </section>
  );
}

function Tape({ label, balls, name }: { label: string | null; balls: Ball[]; name: string }) {
  return (
    <div>
      {label && <div className="pb-1 text-[15px] font-bold">{label}</div>}
      <span className="md:hidden">
        <BallTape balls={balls} size={26} label={name} />
      </span>
      <span className="hidden md:block">
        <BallTape balls={balls} size={31} label={name} />
      </span>
    </div>
  );
}

/* ── Big balls, for an over worth a second look ────────────────────────── */

function BigBalls({ balls, label, small = false }: { balls: readonly Ball[]; label: string; small?: boolean }) {
  const size = small
    ? "size-11 text-[26px] md:size-16 md:text-[38px]"
    : balls.length <= 6
      ? "size-12 text-[30px] md:size-[104px] md:text-[66px]"
      : "size-11 text-[26px] md:size-20 md:text-[50px]";
  return (
    <div role="img" aria-label={`${label}: ${balls.join(", ")}`} className="flex flex-wrap gap-1.5 md:gap-2.5">
      {balls.map((b, i) => (
        <span
          key={i}
          className={`font-display flex shrink-0 items-center justify-center leading-none ${size}`}
          style={{ ...BALL[b], border: b === "w" || b === "n" ? `2px solid ${PAPER.faint}` : undefined }}
        >
          {b}
        </span>
      ))}
    </div>
  );
}

function Stripe({ paint, children }: { paint: SidePaint; children: ReactNode }) {
  return (
    <section
      className={`${dark(paint)}px-4 pt-[22px] pb-6 md:px-8 md:pt-[34px] md:pb-[38px]`}
      style={{ background: paint.background, color: paint.ink }}
    >
      <div className="mx-auto flex max-w-[1256px] flex-wrap items-center justify-between gap-x-10 gap-y-[18px]">
        {children}
      </div>
    </section>
  );
}

/** The last over of a chase that went the distance. */
export function LastOver({
  need,
  won,
  innings,
  others,
  paint,
}: {
  need: number;
  won: boolean;
  innings: Innings;
  others: readonly PastChase[] | null;
  paint: SidePaint;
}) {
  const { resolve } = usePlayerNames();
  const last = innings.overs[innings.overs.length - 1];
  const record = others ? lastOverRecord(need, won, lastOverHistory(need, others)) : null;
  return (
    <Stripe paint={paint}>
      <div className="min-w-0 flex-[1_1_320px]">
        <SectionTitle className="md:text-[46px]!">{`${need} needed off the last over`}</SectionTitle>
        <p className="mt-2 text-[17px] leading-[1.4] font-bold md:text-xl">
          {lastOverStory(innings, need, resolve)} {record}
        </p>
      </div>
      <BigBalls balls={last.balls} label="The last over" />
    </Stripe>
  );
}

/** Both sides of a super over, or of each one when it took two. */
export function SuperOver({
  rounds,
  winner,
  paint,
}: {
  rounds: readonly SuperOverSide[][];
  winner: string | null;
  paint: SidePaint;
}) {
  const { resolve } = usePlayerNames();
  const final = rounds[rounds.length - 1];
  if (!final || final.length < 2) return null;
  const level = final[0].runs === final[1].runs;
  const victor = winner ?? (level ? null : final[0].runs > final[1].runs ? final[0].team : final[1].team);
  const which = rounds.length > 1 ? `the ${rounds.length === 2 ? "second" : "last"} super over` : "the super over";
  return (
    <Stripe paint={paint}>
      <div className="min-w-0 flex-[1_1_320px]">
        <SectionTitle className="md:text-[46px]!">
          {level ? "The super over finished level too" : `${teamCity(victor)} won ${which}`}
        </SectionTitle>
        {level && victor && (
          <p className="mt-2 text-[17px] leading-[1.4] font-bold md:text-xl">
            {`Both sides made ${final[0].runs}, and ${teamCity(victor)} won because they'd hit more boundaries.`}
          </p>
        )}
        {rounds.length > 1 && (
          <p className="mt-2 text-[17px] leading-[1.4] font-bold md:text-xl">
            The first one was level at {rounds[0][0].runs} runs each, so they played another.
          </p>
        )}
      </div>
      <div className="grid gap-5">
        {rounds.map((round, i) => (
          <div key={i} className="grid gap-3">
            {rounds.length > 1 && (
              <h3 className="text-lg font-extrabold">{i === 0 ? "First" : i === 1 ? "Second" : "Last"} super over</h3>
            )}
            {round.map((side) => (
              <div key={side.team} className="grid gap-1.5">
                <div className="flex items-center gap-2.5 text-[17px] leading-[1.25] font-bold">
                  <Disc team={side.team} size={34} />
                  <span>
                    {teamCity(side.team)}, {plural(side.runs, "run")} off {resolve(side.bowler)}
                  </span>
                </div>
                <BigBalls small balls={side.balls} label={`${teamCity(side.team)} in the super over`} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Stripe>
  );
}

