"use client";

import { useMemo, type ReactNode } from "react";
import { OutPage } from "@/app/out-page";
import { OverByOver, type BorderSide } from "@/components/charts/manhattan-chart";
import { PartnershipRibbons, type PartnershipRow } from "@/components/charts/partnership-ribbons";
import { WormChart, type WormSide } from "@/components/charts/worm-chart";
import {
  Disc,
  ErrorStrip,
  Fold,
  Folds,
  Lede,
  LoadingFigure,
  LoadingStrips,
  Note,
  PageBody,
  SectionTitle,
  Sheet,
  Wide,
} from "@/components/poster";
import { SeasonProvider } from "@/components/season-context";
import { TeamBadge } from "@/components/team-badge";
import { numberWord, plural } from "@/lib/format";
import { pairPaint, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { describeResult, outcomeOf, useSuperOverWinners } from "@/lib/results";
import { LATEST_SEASON } from "@/lib/seasons";
import { teamCity } from "@/lib/teams";
import { useDuckQuery, type DuckQueryState } from "@/lib/use-duck-query";
import { usePhone } from "@/lib/use-phone";
import { useTitle } from "@/lib/use-title";
import { BeenHere, type Finish } from "./been-here";
import { biggestLastOver, buildChase, CHASES_SQL, decodeChase, type Chase, type ChaseRow } from "./chases";
import {
  billLine,
  borderFinding,
  decidedInLastOver,
  partnershipFinding,
  sameTeam,
  shortenedTo,
} from "./findings";
import { LastOver, PlayerOfTheMatch, SuperOver } from "./highlights";
import { Credits, MatchHalf, MatchStrip, ResultBill, type SidePaint } from "./match-band";
import {
  ballNumber,
  buildInnings,
  deliveriesSql,
  isLegal,
  isOut,
  NOTHING,
  stageLabel,
  superOverRounds,
  type Delivery,
  type Innings,
  type MatchInfo,
  type SeasonMatch,
  type SuperOverBall,
} from "./match-data";
import { BattingSheet, BowlingSheet, DotsAndMaidens, FallOfWickets, type BatRow, type BowlRow } from "./scorecards";
import {
  FIRST_REVIEWS,
  ImpactSheet,
  isImpact,
  ReviewsSheet,
  substitutesSql,
  type ReviewRow,
  type SubstituteRow,
} from "./side-sheets";
import { WashedOut } from "./washed-out";
import { starOf, Ways } from "./ways";

const MATCH_COLUMNS = `
SELECT CAST(season AS INTEGER) AS season, CAST(match_number AS INTEGER) AS match_number,
       CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id, date, venue, team_1, team_2,
       winner, result, CAST(win_by_runs AS INTEGER) AS win_by_runs,
       CAST(win_by_wickets AS INTEGER) AS win_by_wickets, toss_winner, toss_decision,
       player_of_match, team_1_score, team_2_score, CAST(team_1_overs AS DOUBLE) AS team_1_overs,
       CAST(team_2_overs AS DOUBLE) AS team_2_overs, match_stage, method,
       CAST(target_overs AS INTEGER) AS target_overs, umpire_1, umpire_2, tv_umpire, match_referee
  FROM matches`;

/**
 * Match ids are numbers in the data, so anything else in the address is turned
 * away before it reaches SQL. The exception is a washout, which has no id and
 * goes by season and match number, and that form only ever finds a washout.
 */
function matchSql(rawId: string): string | null {
  if (/^\d+$/.test(rawId)) return `${MATCH_COLUMNS} WHERE cricsheet_match_id = ${Number(rawId)} LIMIT 1`;
  const slug = /^(\d{4})-(\d{1,3})$/.exec(rawId);
  if (!slug) return null;
  return `${MATCH_COLUMNS}
 WHERE season = ${Number(slug[1])} AND match_number = ${Number(slug[2])} AND cricsheet_match_id IS NULL LIMIT 1`;
}

export function MatchContent({ rawId }: { rawId: string }) {
  const sql = matchSql(rawId);
  const q = useDuckQuery<MatchInfo>(sql ?? NOTHING);
  if (sql == null) return <NoMatch />;
  if (q.status === "loading") return <Waiting />;
  if (q.status === "error") {
    return (
      <PageBody>
        <ErrorStrip />
      </PageBody>
    );
  }
  const m = q.data[0];
  if (!m) return <NoMatch />;
  if (m.cricsheet_match_id == null) return <WashedOut m={m} />;
  return <Played key={`${m.season}-${m.match_number}`} m={m} />;
}

function NoMatch() {
  useTitle("Match not found");
  return (
    <OutPage
      what="match"
      ways={[
        { label: `${LATEST_SEASON} matches`, href: `/season/${LATEST_SEASON}/matches` },
        { label: "Home", href: "/" },
      ]}
    />
  );
}

/** The shape of the page while its first query runs. */
function Waiting() {
  return (
    <div role="status" aria-label="Loading the match">
      <div className="border-t-4 border-marigold bg-ink px-4 py-3 text-3xl leading-[1.1] text-white md:px-8">
        <LoadingFigure width="10ch" />
      </div>
      <div className="grid md:grid-cols-2">
        {["left", "right"].map((side) => (
          <div
            key={side}
            className="h-[212px] border-white px-4 pt-7 text-[84px] md:h-[368px] md:px-8 md:text-[158px] md:odd:border-r-2"
            style={{ background: PAPER.light }}
          >
            <LoadingFigure width="2.4ch" />
          </div>
        ))}
      </div>
      <Wide>
        <LoadingStrips rows={6} />
      </Wide>
    </div>
  );
}

/* ── A match somebody played ───────────────────────────────────────────── */

type PartnershipRaw = {
  innings: number;
  team: string;
  wicket_number: number;
  batter_1: string;
  batter_1_runs: number;
  batter_1_balls: number;
  batter_2: string;
  batter_2_runs: number;
  batter_2_balls: number;
  total_runs: number;
  total_balls: number;
};

const chaseOf = (m: MatchInfo, innings: readonly [Innings, Innings], length: number): Chase =>
  buildChase(
    innings[0].runs + 1,
    sameTeam(m.winner, m.team_2),
    innings[1].balls.map((d) => ({
      over: d.over,
      ball: ballNumber(d),
      legal: isLegal(d),
      runs: d.total_runs,
      out: isOut(d),
    })),
    length,
  );

const rowsOf = <T,>(q: DuckQueryState<T>): readonly T[] => (q.status === "success" ? q.data : []);

function Played({ m }: { m: MatchInfo }) {
  const key = `season = ${m.season} AND match_number = ${m.match_number}`;
  const tied = outcomeOf(m) === "tie";

  const deliveries = useDuckQuery<Delivery>(deliveriesSql(m.season, m.match_number));
  const batQ = useDuckQuery<BatRow>(
    `SELECT CAST(innings AS INTEGER) AS innings, team, batter, CAST(runs AS INTEGER) AS runs,
            CAST(balls AS INTEGER) AS balls, CAST(fours AS INTEGER) AS fours,
            CAST(sixes AS INTEGER) AS sixes, CAST(strike_rate AS DOUBLE) AS strike_rate, dismissal,
            CAST(batting_position AS INTEGER) AS batting_position
       FROM batting_scorecard WHERE ${key} ORDER BY innings, batting_position`,
  );
  const bowlQ = useDuckQuery<BowlRow>(
    `SELECT CAST(innings AS INTEGER) AS innings, team, bowler, CAST(overs AS DOUBLE) AS overs,
            CAST(maidens AS INTEGER) AS maidens, CAST(runs AS INTEGER) AS runs,
            CAST(wickets AS INTEGER) AS wickets, CAST(economy AS DOUBLE) AS economy,
            CAST(dots AS INTEGER) AS dots
       FROM bowling_scorecard WHERE ${key} ORDER BY innings, wickets DESC, runs, overs DESC`,
  );
  const standsQ = useDuckQuery<PartnershipRaw>(
    `SELECT CAST(innings AS INTEGER) AS innings, team, CAST(wicket_number AS INTEGER) AS wicket_number,
            batter_1, CAST(batter_1_runs AS INTEGER) AS batter_1_runs,
            CAST(batter_1_balls AS INTEGER) AS batter_1_balls,
            batter_2, CAST(batter_2_runs AS INTEGER) AS batter_2_runs,
            CAST(batter_2_balls AS INTEGER) AS batter_2_balls,
            CAST(total_runs AS INTEGER) AS total_runs, CAST(total_balls AS INTEGER) AS total_balls
       FROM partnerships WHERE ${key} ORDER BY innings, wicket_number`,
  );
  const reviewsQ = useDuckQuery<ReviewRow>(
    m.season >= FIRST_REVIEWS
      ? `SELECT team, CAST(innings AS INTEGER) AS innings, decision,
                COALESCE(umpires_call, FALSE) AS umpires_call FROM reviews WHERE ${key}`
      : NOTHING,
  );
  const subsQ = useDuckQuery<SubstituteRow>(substitutesSql(m.season, m.match_number));
  // Rows come back in the order they were bowled, which is the order in the file.
  const superQ = useDuckQuery<SuperOverBall>(
    tied
      ? `SELECT team, batter, bowler, CAST(batter_runs AS INTEGER) AS batter_runs,
                CAST(total_runs AS INTEGER) AS total_runs, extra_type,
                COALESCE(is_wicket, FALSE) AS is_wicket, player_out FROM super_over WHERE ${key}`
      : NOTHING,
  );
  const seasonQ = useDuckQuery<SeasonMatch>(
    `SELECT CAST(match_number AS INTEGER) AS match_number,
            CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id, date, team_1, team_2,
            team_1_score, team_2_score, match_stage, winner, CAST(win_by_runs AS INTEGER) AS win_by_runs,
            CAST(win_by_wickets AS INTEGER) AS win_by_wickets, CAST(team_2_overs AS DOUBLE) AS team_2_overs,
            CAST(target_overs AS INTEGER) AS target_overs
       FROM matches WHERE season = ${m.season} ORDER BY date, match_number`,
  );
  const chasesQ = useDuckQuery<ChaseRow>(CHASES_SQL);

  const superOverWinner = useSuperOverWinners()(m.season, m.match_number);
  const { resolve, short } = usePlayerNames();
  const phone = usePhone();

  const [paintA, paintB] = useMemo(() => pairPaint(m.team_1, m.team_2), [m.team_1, m.team_2]);
  const paint = (team: string): SidePaint => (sameTeam(team, m.team_2) ? paintB : paintA);

  const innings = useMemo(
    () => buildInnings(rowsOf(deliveries), [m.team_1, m.team_2]),
    [deliveries, m.team_1, m.team_2],
  );
  const [first, second] = innings;
  const loaded = deliveries.status === "success";
  const overs = m.target_overs ?? 20;
  const length = overs * 6;

  // A D/L target isn't in the data, so those chases have no runs needed.
  const chase = useMemo(
    () => (loaded && !m.method && (m.winner || tied) && second.balls.length > 0 ? chaseOf(m, innings, length) : null),
    [loaded, m, tied, second, innings, length],
  );
  const decided = m.winner ? chase : null;
  const chases = useMemo(() => {
    if (chasesQ.status !== "success") return null;
    const all = chasesQ.data.map(decodeChase);
    return {
      all,
      others: all.filter((c) => c.season !== m.season || c.match_number !== m.match_number),
    };
  }, [chasesQ, m.season, m.match_number]);

  const rounds = useMemo(() => superOverRounds(rowsOf(superQ)), [superQ]);
  const seasonMatches = rowsOf(seasonQ);
  const bat = rowsOf(batQ);
  const bowl = rowsOf(bowlQ);
  const subs = rowsOf(subsQ);
  const impact = useMemo(() => new Set(rowsOf(subsQ).filter(isImpact).map((s) => s.player_in)), [subsQ]);

  const cities: [string, string] = [teamCity(m.team_1), teamCity(m.team_2)];
  const stage = stageLabel(m.match_stage);
  const event = stage === "Final" ? `final ${m.season}` : `IPL ${m.season}`;
  useTitle(`${cities[0]} v ${cities[1]}, ${event}`);

  const need = decided ? decidedInLastOver(m, decided) : null;
  const replay =
    m.match_stage === "league_replayed"
      ? seasonMatches.find(
          (o) =>
            o.match_number !== m.match_number &&
            o.date > m.date &&
            [o.team_1, o.team_2].every((t) => t === m.team_1 || t === m.team_2),
        )
      : undefined;
  const waiting = seasonQ.status === "loading" || !loaded || (tied && superQ.status === "loading");
  const line = waiting ? null : billLine(m, innings, decided, rounds, seasonMatches);

  const officials: [string, string | null][] = [
    ["Toss", m.toss_winner && `${teamCity(m.toss_winner)}, chose to ${m.toss_decision === "bat" ? "bat" : "field"}`],
    ["Umpires", [m.umpire_1, m.umpire_2].filter(Boolean).join(", ")],
    ["TV umpire", m.tv_umpire],
    ["Referee", m.match_referee],
    ["Method", m.method],
    ["Overs", shortenedTo(m)],
  ];

  const border = (side: Innings, p: SidePaint): BorderSide => ({
    name: teamCity(side.team),
    color: p.mark,
    overs: side.overs.map((o) => ({ ...o, bowlers: o.bowlers.map(resolve), out: o.out.map(resolve) })),
  });
  const worm = (side: Innings, p: SidePaint): WormSide => ({
    name: teamCity(side.team),
    color: p.mark,
    balls: wormBalls(side, resolve),
  });

  const stands = (side: Innings) => {
    // When a wicket fell to the last ball, the data lists the last stand twice.
    const rows = rowsOf(standsQ)
      .filter((s) => s.team === side.team)
      .filter((s, i, all) => {
        const before = all[i - 1];
        return !(
          before &&
          s.batter_1 === before.batter_1 &&
          s.batter_2 === before.batter_2 &&
          s.total_runs === before.total_runs &&
          s.total_balls === before.total_balls
        );
      });
    if (rows.length === 0) return null;
    // Two names and a total have to fit on one line of a phone.
    const called = phone ? short : resolve;
    const lines: PartnershipRow[] = rows.map((s) => ({
      wicket: s.wicket_number,
      batter1: {
        key: s.batter_1,
        name: called(s.batter_1),
        runs: s.batter_1_runs,
        balls: s.batter_1_balls,
      },
      batter2: {
        key: s.batter_2,
        name: called(s.batter_2),
        runs: s.batter_2_runs,
        balls: s.batter_2_balls,
      },
      runs: s.total_runs,
      balls: s.total_balls,
    }));
    const p = paint(side.team);
    return {
      team: side.team,
      finding: partnershipFinding(rows, side, short),
      ribbons: <PartnershipRibbons rows={lines} color={p.mark} />,
    };
  };
  const partnerships = innings.map(stands).filter((s) => s != null);
  const score = (team: string) => (team === m.team_1 ? m.team_1_score : m.team_2_score);
  const showImpact = subs.length > 0;
  const showReviews = m.season >= FIRST_REVIEWS;

  // Above the scorecards on a wide screen, below them on a phone.
  const been = chase && chases && (
    <BeenHere
      me={chase}
      length={length}
      others={chases.others}
      city={cities[1]}
      finish={finishOf(m, tied, chase, second)}
    />
  );

  return (
    <SeasonProvider season={m.season}>
      <MatchStrip m={m} />
      <div className="grid md:grid-cols-2">
        <MatchHalf team={m.team_1} paint={paintA} score={m.team_1_score} innings={first} loaded={loaded} />
        <MatchHalf team={m.team_2} paint={paintB} score={m.team_2_score} innings={second} loaded={loaded} right />
      </div>
      <ResultBill team={m.winner ?? superOverWinner} line={line}>
        {describeResult(m, superOverWinner)}
      </ResultBill>

      <Wide className="pt-[26px]! pb-6! md:pt-9! md:pb-[34px]!">
        {deliveries.status === "error" ? (
          <ErrorStrip />
        ) : !loaded ? (
          <LoadingStrips rows={8} />
        ) : (
          <>
            <SectionTitle>
              {borderFinding(m, innings, decided, overs) ?? "Over by over"}
            </SectionTitle>
            {/* A match with its own last over section goes straight to the picture. */}
            {need == null && (
              <Lede>
                {second.balls.length > 0
                  ? `${cities[0]}'s overs are on top and ${cities[1]}'s are underneath.`
                  : `These are ${cities[0]}'s overs. ${cities[1]} didn't bat.`}
              </Lede>
            )}
            <TeamLine team={m.team_1} className="mt-4">
              {cities[0]}, {first.overs.length === 1 ? "one over" : `overs 1 to ${first.overs.length}`}
            </TeamLine>
            <OverByOver first={border(first, paintA)} second={border(second, paintB)} />
            {second.balls.length > 0 && <TeamLine team={m.team_2}>{cities[1]}</TeamLine>}
            <Note className="mt-3.5!">
              Each spike is an over, and a taller one means more runs. Red rings are wickets. We use the same scale for
              every match so you can compare them.
            </Note>
          </>
        )}
      </Wide>

      {need != null && (
        <LastOver
          need={need}
          won={sameTeam(m.winner, m.team_2)}
          innings={second}
          others={chases?.others ?? null}
          paint={paintB}
        />
      )}
      {tied && rounds.length > 0 && (
        <SuperOver rounds={rounds} winner={superOverWinner} paint={paint(superOverWinner ?? m.team_1)} />
      )}
      <Credits items={officials.filter((o): o is [string, string] => Boolean(o[1]))} />

      <PageBody>
        {loaded && batQ.status === "success" && bowlQ.status === "success" && (
          <PlayerOfTheMatch m={m} innings={innings} bat={bat} bowl={bowl} paint={paint} />
        )}
        {!phone && been}
        {batQ.status === "error" || bowlQ.status === "error" ? (
          <ErrorStrip />
        ) : batQ.status === "loading" || bowlQ.status === "loading" || !loaded ? (
          <Pair>
            {cities.map((city) => (
              <Sheet key={city} title={`${city} batting`}>
                <LoadingStrips rows={9} />
              </Sheet>
            ))}
          </Pair>
        ) : (
          <>
            <Pair>
              {innings
                .filter((side) => bat.some((r) => r.team === side.team))
                .map((side) => (
                  <BattingSheet
                    key={side.team}
                    team={side.team}
                    score={score(side.team)}
                    rows={bat.filter((r) => r.team === side.team)}
                    innings={side}
                    impact={impact}
                  />
                ))}
            </Pair>
            <Pair>
              {[m.team_2, m.team_1]
                .filter((team) => bowl.some((r) => r.team === team))
                .map((team) => (
                  <BowlingSheet key={team} team={team} rows={bowl.filter((r) => r.team === team)} impact={impact} />
                ))}
            </Pair>
          </>
        )}
        {phone && been}
        {!phone && partnerships.length > 0 && (
          <Pair>
            {partnerships.map((p) => (
              <Sheet
                key={p.team}
                title={p.finding ?? `${teamCity(p.team)} partnerships`}
                right={<Disc team={p.team} size={34} />}
                className="[&>div:first-child]:flex-nowrap"
              >
                {p.ribbons}
              </Sheet>
            ))}
          </Pair>
        )}
        {standsQ.status === "error" && <ErrorStrip />}
        {(showReviews || showImpact) && (
          <div
            className={`grid gap-3.5 md:gap-[22px] ${
              showReviews && showImpact ? "md:grid-cols-[1fr_1.17fr]" : ""
            }`}
          >
            {showReviews && <ReviewsSheet m={m} query={reviewsQ} />}
            {showImpact && <ImpactSheet subs={subs} bat={bat} bowl={bowl} />}
          </div>
        )}
        {loaded && (
          <div>
            <Folds>
              {phone && partnerships.length > 0 && (
                <Fold title="Every partnership" line={partnerships.find((p) => p.finding)?.finding}>
                  <div className="grid gap-6">
                    {partnerships.map((p) => (
                      <div key={p.team}>
                        <h3 className="mb-3 text-[17px] font-extrabold">{teamCity(p.team)}</h3>
                        {p.ribbons}
                      </div>
                    ))}
                  </div>
                </Fold>
              )}
              <Fold
                title="The running score"
                line={second.balls.length > 0 ? "both innings, over by over" : `${cities[0]}'s innings, over by over`}
              >
                <div className="max-w-[900px]">
                  <WormChart
                    first={worm(first, paintA)}
                    second={worm(second, paintB)}
                    label={`The running score of both innings. ${cities[0]} finished on ${m.team_1_score}${
                      second.balls.length > 0 ? ` and ${cities[1]} on ${m.team_2_score}` : ""
                    }.`}
                  />
                  <Note>Rings are wickets. The numbers along the bottom are overs.</Note>
                  <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
                    <FallOfWickets innings={first} color={paintA.mark} />
                    <FallOfWickets innings={second} color={paintB.mark} />
                  </div>
                </div>
              </Fold>
              {phone && bowl.length > 0 && (
                <Fold title="Dot balls and maidens" line="for every bowler">
                  <DotsAndMaidens
                    teams={[m.team_2, m.team_1]
                      .map((team) => ({ team, rows: bowl.filter((r) => r.team === team) }))
                      .filter((t) => t.rows.length > 0)}
                  />
                </Fold>
              )}
            </Folds>
          </div>
        )}
        <div>
          {seasonQ.status !== "loading" && chasesQ.status !== "loading" && (
            <Ways
              m={m}
              replay={replay}
              season={seasonMatches}
              winner={m.winner ?? superOverWinner}
              paint={paint}
              close={need != null}
              record={chases ? biggestLastOver(chases.all) : null}
              star={starOf(m.player_of_match, bat, bowl)}
            />
          )}
        </div>
      </PageBody>
    </SeasonProvider>
  );
}

const Pair = ({ children }: { children: ReactNode }) => (
  <div className="grid gap-3.5 md:auto-cols-fr md:grid-flow-col md:gap-[22px]">{children}</div>
);

function TeamLine({ team, className = "", children }: { team: string; className?: string; children: ReactNode }) {
  return (
    <div className={`flex items-center gap-2.5 text-base font-extrabold md:text-[19px] ${className}`}>
      <TeamBadge team={team} size={34} />
      <span>{children}</span>
    </div>
  );
}

/** How the last step of a chase reads. */
function finishOf(m: MatchInfo, tied: boolean, chase: Chase, innings: Innings): Finish {
  const { left, down } = chase.end;
  const result = tied
    ? "It finished level"
    : chase.won
      ? left === 0
        ? "Won off the last ball"
        : `Won with ${plural(left, "ball")} left`
      : down >= 10 && left > 0
        ? `All out with ${plural(left, "ball")} left`
        : `Lost by ${plural(m.win_by_runs ?? 0, "run")}`;
  const d = innings.balls[innings.balls.length - 1];
  const lastBall = isOut(d)
    ? "the last ball took a wicket"
    : d.wides > 0
      ? "the last ball was a wide"
      : d.noballs > 0
        ? "the last ball was a no-ball"
        : d.total_runs === 0
          ? "the last ball was a dot"
          : `the last ball went for ${numberWord(d.total_runs)}`;
  return { result, lastBall };
}

/** A point for every ball. A wide sits at the same place as the ball before. */
function wormBalls(side: Innings, resolve: (key: string) => string): WormSide["balls"] {
  let total = 0;
  let wickets = 0;
  return side.balls.map((d) => {
    total += d.total_runs;
    if (isOut(d)) wickets += 1;
    const done = Math.min(6, isLegal(d) ? ballNumber(d) : ballNumber(d) - 1);
    return {
      x: d.over - 1 + done / 6,
      total,
      wickets,
      out: isOut(d) && d.player_out ? resolve(d.player_out) : null,
    };
  });
}
