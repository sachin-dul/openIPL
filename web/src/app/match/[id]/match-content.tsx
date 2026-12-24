"use client";

import Link from "next/link";
import { Fragment, useMemo } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePlayerNames } from "@/lib/player-names";
import { canonicalTeam, teamColor, teamInfo, teamShort } from "@/lib/teams";
import { TeamBadge } from "@/components/team-badge";
import { SeasonProvider } from "@/components/season-context";
import { PlayerLink } from "@/components/player-link";
import { Card } from "@/components/card";
import { WormChart, type WormSeries, type WormBall } from "@/components/charts/worm-chart";
import {
  ManhattanChart,
  type ManhattanOver,
} from "@/components/charts/manhattan-chart";
import {
  PartnershipRibbons,
  type PartnershipRow as RibbonRow,
} from "@/components/charts/partnership-ribbons";

/* ── Types ─────────────────────────────────────────────────────────────── */

type MatchInfo = {
  cricsheet_match_id: number | null; // null when the match was washed out
  match_number: number;
  season: number;
  date: string;
  venue: string;
  team_1: string;
  team_2: string;
  toss_winner: string | null;
  toss_decision: string | null;
  winner: string | null;
  result: string | null;
  win_by_runs: number | null;
  win_by_wickets: number | null;
  player_of_match: string | null;
  team_1_score: string | null;
  team_2_score: string | null;
  team_1_overs: number | null;
  team_2_overs: number | null;
  match_stage: string | null;
  method: string | null;
  target_overs: number | null;
  umpire_1: string | null;
  umpire_2: string | null;
  tv_umpire: string | null;
  match_referee: string | null;
};

type OverRow = {
  innings: number;
  team: string;
  over: number;
  over_runs: number;
  bat_runs: number;
  extras: number;
  fours: number;
  sixes: number;
  dots: number;
  wkts: number;
  legal_balls: number;
  bowler: string | null;
  wicket_players: string | null;
  phase: "powerplay" | "middle" | "death" | null;
};

type BallRow = {
  innings: number;
  team: string;
  over: number;
  ball: string;
  total_runs: number;
  is_wicket: boolean;
  wicket_kind: string | null;
  player_out: string | null;
  fielder: string | null;
  bowler: string | null;
  extra_type: string | null;
};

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

type ReviewRow = {
  team: string;
  innings: number;
  decision: string;
  umpires_call: boolean;
};

type DrsOutcome = "overturned" | "umpires_call" | "stood";

const DRS_OUTCOME_COLOR: Record<DrsOutcome, string> = {
  overturned: "var(--color-ipl-pos)",
  umpires_call: "#eab308",
  stood: "var(--color-ipl-neg)",
};

const DRS_OUTCOME_LABEL: Record<DrsOutcome, string> = {
  overturned: "Overturned",
  umpires_call: "Umpire's call",
  stood: "On-field stood",
};

function classifyReview(r: ReviewRow): DrsOutcome {
  if ((r.decision ?? "").toLowerCase() === "upheld") return "overturned";
  if (r.umpires_call) return "umpires_call";
  return "stood";
}

function ordinalInn(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

/**
 * Set of player keys that came on as impact players in this match. Used to
 * mark them in the scorecard / partnerships so the substitution shows up
 * everywhere the player is referenced.
 */
function useImpactPlayers(season: number, matchNumber: number): Set<string> {
  const q = useDuckQuery<{ player_in: string }>(
    `SELECT player_in FROM substitutions
     WHERE season = ${season} AND match_number = ${matchNumber}
       AND LOWER(reason) = 'impact_player'`,
  );
  return useMemo(() => {
    if (q.status !== "success") return new Set<string>();
    return new Set(q.data.map((r) => r.player_in));
  }, [q]);
}

function ImpactBadge() {
  return (
    <span
      className="ml-0.5 align-super text-[8px] font-bold"
      style={{ color: "var(--color-ipl-impact)" }}
      title="Impact Player"
    >
      ★
    </span>
  );
}

type PomBatRow = {
  batter: string;
  team: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  dismissal: string | null;
  batting_position: number;
};

type PomBowlRow = {
  bowler: string;
  team: string;
  overs: number;
  runs: number;
  wickets: number;
  economy: number;
};

type ScorecardBatRow = {
  innings: number;
  team: string;
  batter: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  dismissal: string | null;
  batting_position: number;
};

type ScorecardBowlRow = {
  innings: number;
  team: string;
  bowler: string;
  overs: number;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
};

/* ── Main ──────────────────────────────────────────────────────────────── */

export function MatchContent({ rawId }: { rawId: string }) {
  // cricsheet_match_id is stored as BIGINT in the parquet, but the URL slug
  // arrives as a string. Reject anything that isn't a clean integer up-front
  // so we don't blow up DuckDB with a CAST error on stale links like "2025-74".
  // The one exception is a washout, which has no id and is addressed as
  // season-match_number; that form only ever resolves to a washout.
  const idNum = /^\d+$/.test(rawId) ? Number(rawId) : null;
  const washoutSlug = /^(\d{4})-(\d{1,3})$/.exec(rawId);
  const validId = idNum != null || washoutSlug != null;

  const matchQ = useDuckQuery<MatchInfo>(
    idNum != null
      ? `SELECT * FROM matches WHERE cricsheet_match_id = ${idNum} LIMIT 1`
      : washoutSlug
        ? `SELECT * FROM matches
            WHERE season = ${Number(washoutSlug[1])}
              AND match_number = ${Number(washoutSlug[2])}
              AND cricsheet_match_id IS NULL
            LIMIT 1`
        : `SELECT * FROM matches WHERE FALSE`,
  );

  const m =
    matchQ.status === "success" && matchQ.data.length > 0
      ? matchQ.data[0]
      : null;
  const ready = !!m;
  const season = m?.season ?? 0;
  const mn = m?.match_number ?? 0;
  const matchKey = ready ? `season = ${season} AND match_number = ${mn}` : "1=0";

  if (!validId) return <NotFound id={rawId} />;
  if (matchQ.status === "loading") return <PageLoader />;
  if (matchQ.status === "error")
    return <ErrorBlock message={matchQ.error.message} />;
  if (!m) return <NotFound id={rawId} />;
  if (m.cricsheet_match_id == null) return <WashedOut m={m} />;

  return (
    <SeasonProvider season={m.season}>
      <div className="flex flex-col gap-3.5">
        <MatchIdentity m={m} />
        {/* Row 1: team-vs-team hero (2fr) sits alongside the Match Info card
            (1fr). Both stretch to the same row height so the card matches
            the coloured hero block exactly — no whitespace overhang. */}
        <div
          className="grid gap-3.5 items-stretch"
          style={{
            gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)",
          }}
        >
          <TeamHero m={m} />
          <MatchInfoCard m={m} />
        </div>
        {/* Row 2 keeps the worm wide; POM + DRS stack in the slim right
            column underneath. */}
        <div
          className="grid gap-3.5 items-stretch"
          style={{
            gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)",
          }}
        >
          <WormCard m={m} matchKey={matchKey} />
          <div className="flex flex-col gap-3.5 min-w-0">
            <div className="grid grid-cols-2 gap-3.5 items-stretch">
              <PomCard m={m} matchKey={matchKey} />
              {/* DRS lives inside a position:absolute wrapper so its content
                  no longer contributes to the row's intrinsic height — POM
                  alone anchors the row height. The absolute child then
                  stretches to fill, and the card clips any DRS overflow. */}
              <div className="relative min-w-0">
                <div className="absolute inset-0 flex">
                  <DrsCard m={m} matchKey={matchKey} />
                </div>
              </div>
            </div>
            <ImpactSubsCard m={m} />
          </div>
        </div>
        <ScorecardSection m={m} matchKey={matchKey} />
        <ManhattanCard m={m} matchKey={matchKey} />
        <PartnershipsCard m={m} matchKey={matchKey} />
      </div>
    </SeasonProvider>
  );
}

/* ── Washout ───────────────────────────────────────────────────────────── */

function WashedOut({ m }: { m: MatchInfo }) {
  return (
    <SeasonProvider season={m.season}>
      <div className="flex flex-col gap-3.5">
        <MatchIdentity m={m} />
        <div className="border border-ipl-line rounded-[14px] overflow-hidden bg-ipl-surface">
          <div className="grid grid-cols-2">
            <WashedOutSide team={m.team_1} />
            <WashedOutSide team={m.team_2} right />
          </div>
          <div className="px-6 py-10 text-center">
            <h1 className="text-2xl font-bold text-ipl-ink">Match washed out</h1>
            <p className="text-ipl-sub text-sm mt-2">
              {m.method ?? "Abandoned without a ball bowled"}. Both teams got 1 point.
            </p>
            <Link
              href={`/season/${m.season}/matches`}
              className="inline-block mt-4 text-[12px] font-semibold text-ipl-accent underline-offset-2 hover:underline"
            >
              All IPL {m.season} matches
            </Link>
          </div>
        </div>
      </div>
    </SeasonProvider>
  );
}

function WashedOutSide({ team, right }: { team: string; right?: boolean }) {
  const info = teamInfo(team);
  return (
    <div
      className={"flex flex-col gap-2 p-4 sm:p-6 " + (right ? "items-end text-right" : "items-start")}
      style={{ background: info.color, color: info.ink }}
    >
      <TeamBadge team={team} size={28} />
      <div className="text-[16px] sm:text-[22px] font-bold leading-tight tracking-[-0.4px]">
        {team}
      </div>
    </div>
  );
}

/* ── Score header ──────────────────────────────────────────────────────── */

function MatchIdentity({ m }: { m: MatchInfo }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        {m.match_stage && m.match_stage !== "league" && (
          <span
            className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase tracking-[0.16em]"
            style={{
              background: "var(--color-ipl-accent)",
              color: "var(--color-ipl-bg)",
            }}
          >
            {m.match_stage}
          </span>
        )}
        <span className="text-[18px] font-bold tracking-[-0.01em] text-ipl-ink">
          IPL {m.season}
        </span>
        <span className="text-ipl-soft text-[14px]">·</span>
        <span className="text-[14px] font-semibold text-ipl-sub uppercase tracking-[0.08em]">
          Match {m.match_number}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ipl-sub">
        <span className="font-medium text-ipl-ink/80">{m.venue}</span>
        <span className="text-ipl-soft">·</span>
        <span>{formatDate(m.date)}</span>
      </div>
    </div>
  );
}

function TeamHero({ m }: { m: MatchInfo }) {
  const { resolve } = usePlayerNames();
  const pomKey = m.player_of_match;
  const pomDisplay = pomKey ? resolve(pomKey) : null;
  const winner = m.winner ?? "";
  const winnerCanon = canonicalTeam(winner);
  const team1Won = winnerCanon === canonicalTeam(m.team_1);
  const team2Won = winnerCanon === canonicalTeam(m.team_2);
  const resultBg = team1Won
    ? teamColor(m.team_1)
    : team2Won
      ? teamColor(m.team_2)
      : "var(--color-ipl-surface)";
  const margin = m.win_by_runs
    ? `${m.win_by_runs} run${m.win_by_runs === 1 ? "" : "s"}`
    : m.win_by_wickets
      ? `${m.win_by_wickets} wicket${m.win_by_wickets === 1 ? "" : "s"}`
      : "";
  return (
    <div
      className="relative grid border border-ipl-line rounded-[14px] overflow-hidden h-full"
      style={{ gridTemplateColumns: "1fr 1fr" }}
    >
      <HeroSide
        team={m.team_1}
        score={m.team_1_score ?? ""}
        overs={m.team_1_overs ?? 0}
      />
      <HeroSide
        team={m.team_2}
        score={m.team_2_score ?? ""}
        overs={m.team_2_overs ?? 0}
        right
      />
      <HeroCenter
        winner={winner}
        margin={margin}
        pomKey={pomKey}
        pomDisplay={pomDisplay}
        resultBg={resultBg}
        winnerSide={team1Won ? "left" : team2Won ? "right" : null}
        fallback={
          m.result === "tie"
            ? "Tied"
            : m.result === "no result"
              ? "No result"
              : null
        }
      />
    </div>
  );
}

function HeroCenter({
  winner,
  margin,
  pomKey,
  pomDisplay,
  resultBg,
  winnerSide,
  fallback,
}: {
  winner: string;
  margin: string;
  pomKey: string | null;
  pomDisplay: string | null;
  resultBg: string;
  winnerSide: "left" | "right" | null;
  fallback: string | null;
}) {
  const ink = contrastInk(resultBg);
  const isDarkInk = ink === "#0b0b0e";
  const softLine = isDarkInk ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.22)";
  const hasResult = !!winner;
  if (!hasResult && !fallback) return null;
  return (
    <div
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center text-center rounded-[10px] border shadow-[0_4px_18px_rgba(0,0,0,0.28)] px-3.5 py-2 min-w-[170px] max-w-[60%]"
      style={{
        background: hasResult ? resultBg : "var(--color-ipl-surface)",
        color: hasResult ? ink : "var(--color-ipl-ink)",
        borderColor: hasResult ? softLine : "var(--color-ipl-line)",
      }}
    >
      {hasResult ? (
        <>
          <div className="text-[9px] uppercase tracking-[0.14em] font-semibold opacity-70">
            Result
          </div>
          <div className="mt-0.5 text-[13px] font-semibold tracking-[0.02em] leading-tight">
            {teamShort(winner)} won{margin ? ` by ${margin}` : ""}
          </div>
          {pomKey && pomDisplay && (
            <>
              <div
                className="mt-1.5 pt-1.5 w-full text-[9px] uppercase tracking-[0.14em] font-semibold opacity-70 border-t"
                style={{ borderColor: softLine }}
              >
                Player of the match
              </div>
              <Link
                href={`/player/${encodeURIComponent(pomKey)}`}
                className="mt-0.5 text-[12px] font-semibold underline-offset-2 hover:underline leading-tight"
              >
                {pomDisplay}
              </Link>
            </>
          )}
        </>
      ) : (
        <div className="text-[12px] font-semibold tracking-[0.04em] italic">
          {fallback}
        </div>
      )}
      {hasResult && winnerSide && (
        <span
          aria-hidden
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            [winnerSide === "left" ? "right" : "left"]: "calc(100% + 8px)",
            width: 0,
            height: 0,
            borderTop: "12px solid transparent",
            borderBottom: "12px solid transparent",
            [winnerSide === "left" ? "borderRight" : "borderLeft"]:
              `14px solid ${ink}`,
            filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.35))",
          }}
        />
      )}
    </div>
  );
}

function HeroSide({
  team,
  score,
  overs,
  right,
}: {
  team: string;
  score: string;
  overs: number;
  right?: boolean;
}) {
  const info = teamInfo(team);
  const [runs, wkts] = (score || "—/—").split("/");
  const rpo = overs > 0 ? (Number(runs) / overs).toFixed(2) : "—";
  return (
    <div
      className="relative p-6 overflow-hidden"
      style={{
        background: info.color,
        color: info.ink,
        textAlign: right ? "right" : "left",
      }}
    >
      <div
        className="font-mono font-bold text-[64px] leading-[0.85] tracking-[-0.04em]"
        style={{ opacity: 0.95 }}
      >
        {runs}
        <span className="font-medium text-[42px]" style={{ opacity: 0.6 }}>
          /{wkts}
        </span>
      </div>
      <div
        className="text-[11px] mt-2 font-semibold tracking-[0.1em] uppercase flex items-center gap-1.5"
        style={{
          opacity: 0.85,
          justifyContent: right ? "flex-end" : "flex-start",
        }}
      >
        <span>{overs.toFixed(1)} ov</span>
        <span style={{ opacity: 0.5 }}>{'·'}</span>
        <span>{rpo} rpo</span>
      </div>
      <div className="mt-4">
        <div
          className="flex items-center gap-2 mb-1"
          style={{ justifyContent: right ? "flex-end" : "flex-start" }}
        >
          <TeamBadge team={team} size={28} />
          <div
            className="text-[11px] font-semibold tracking-[0.08em]"
            style={{ opacity: 0.7 }}
          >
            {teamShort(team)}
          </div>
        </div>
        <div className="text-[22px] font-bold leading-none tracking-[-0.4px]">
          {team}
        </div>
      </div>
    </div>
  );
}

// Pick black/white ink based on a hex color's perceived luminance so the
// result band stays readable regardless of which team's color it uses.
function contrastInk(bg: string): string {
  const hex = bg.replace("#", "").trim();
  if (hex.length !== 6) return "#ffffff";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma > 160 ? "#0b0b0e" : "#ffffff";
}

/* ── Worm chart ────────────────────────────────────────────────────────── */

function WormCard({ m, matchKey }: { m: MatchInfo; matchKey: string }) {
  const q = useDuckQuery<BallRow>(
    `SELECT CAST(innings AS BIGINT) AS innings,
            team,
            CAST(over AS BIGINT) AS over,
            ball,
            CAST(total_runs AS BIGINT) AS total_runs,
            is_wicket,
            wicket_kind,
            player_out,
            fielder,
            bowler,
            extra_type
     FROM ball_by_ball
     WHERE ${matchKey} AND over BETWEEN 1 AND 20
     ORDER BY innings, over,
              CAST(SPLIT_PART(ball, '.', 1) AS INTEGER),
              CASE WHEN POSITION('.' IN ball) > 0 THEN 0 ELSE 1 END`,
  );
  const { resolve } = usePlayerNames();

  const series = useMemo(() => {
    if (q.status !== "success") return null;
    const byInnings = new Map<number, BallRow[]>();
    for (const r of q.data) {
      const arr = byInnings.get(r.innings) ?? [];
      arr.push(r);
      byInnings.set(r.innings, arr);
    }
    function build(
      innings: number,
      color: string,
      label: string,
      shortLabel: string,
    ): WormSeries {
      const rows = byInnings.get(innings) ?? [];
      const balls: WormBall[] = [];
      let cumulative = 0;
      let wicketsFallen = 0;
      for (const r of rows) {
        cumulative += r.total_runs;
        if (r.is_wicket) wicketsFallen += 1;
        const legalRaw = r.ball.split(".")[0];
        const legalBall = Number.parseInt(legalRaw, 10) || 0;
        // Shared x scale across both innings — same (over, legalBall) lands at
        // the same x for either team. Extras stack at the x of the legal ball
        // they precede so we still get a data point per delivery.
        const xCoord = r.over - 1 + legalBall / 6;
        balls.push({
          x: xCoord,
          cumulative,
          wicketsFallen,
          delta: r.total_runs,
          over: r.over,
          legalBall,
          extraType: r.extra_type,
          isWicket: r.is_wicket,
          wicketKind: r.wicket_kind,
          playerOut: r.player_out ? resolve(r.player_out) : null,
          bowler: r.bowler ? resolve(r.bowler) : null,
          fielder: r.fielder ? resolve(r.fielder) : null,
        });
      }
      return { balls, color, label, shortLabel };
    }
    return {
      a: build(1, teamColor(m.team_1), m.team_1, teamShort(m.team_1)),
      b: build(2, teamColor(m.team_2), m.team_2, teamShort(m.team_2)),
    };
  }, [q, m.team_1, m.team_2, resolve]);

  return (
    <Card title="Fall of Wickets" padded>
      {q.status === "loading" && <LoadingCell />}
      {q.status === "error" && <ErrorBlock message={q.error.message} />}
      {q.status === "success" && series && (
        <>
          <WormChart a={series.a} b={series.b} height={240} />
          <div className="flex gap-4 text-[11px] text-ipl-sub mt-2">
            <LegendDot color={series.a.color} label={`${teamShort(m.team_1)} · ${m.team_1_score ?? ""} in ${(m.team_1_overs ?? 0).toFixed(1)}`} />
            <LegendDot color={series.b.color} label={`${teamShort(m.team_2)} · ${m.team_2_score ?? ""} in ${(m.team_2_overs ?? 0).toFixed(1)}`} />
            <span className="ml-auto">○ = wicket</span>
          </div>
        </>
      )}
    </Card>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-block w-3 h-[3px] rounded-[1px]"
        style={{ background: color }}
      />
      <span>{label}</span>
    </span>
  );
}

/* ── Player of the match ───────────────────────────────────────────────── */

function PomCard({ m, matchKey }: { m: MatchInfo; matchKey: string }) {
  const pom = m.player_of_match;
  const batQ = useDuckQuery<PomBatRow>(
    pom
      ? `SELECT batter, team,
                CAST(runs AS BIGINT) AS runs,
                CAST(balls AS BIGINT) AS balls,
                CAST(fours AS BIGINT) AS fours,
                CAST(sixes AS BIGINT) AS sixes,
                CAST(strike_rate AS DOUBLE) AS strike_rate,
                dismissal,
                CAST(batting_position AS BIGINT) AS batting_position
         FROM batting_scorecard
         WHERE ${matchKey} AND batter = '${sqlEscape(pom)}'
         LIMIT 1`
      : `SELECT NULL AS batter, NULL AS team, 0 AS runs, 0 AS balls, 0 AS fours, 0 AS sixes,
                CAST(0 AS DOUBLE) AS strike_rate, NULL AS dismissal, 0 AS batting_position
         WHERE FALSE`,
  );
  const bowlQ = useDuckQuery<PomBowlRow>(
    pom
      ? `SELECT bowler, team,
                CAST(overs AS DOUBLE) AS overs,
                CAST(runs AS BIGINT) AS runs,
                CAST(wickets AS BIGINT) AS wickets,
                CAST(economy AS DOUBLE) AS economy
         FROM bowling_scorecard
         WHERE ${matchKey} AND bowler = '${sqlEscape(pom)}'
         LIMIT 1`
      : `SELECT NULL AS bowler, NULL AS team, CAST(0 AS DOUBLE) AS overs,
                0 AS runs, 0 AS wickets, CAST(0 AS DOUBLE) AS economy
         WHERE FALSE`,
  );
  const { resolve } = usePlayerNames();

  const bat = batQ.status === "success" ? batQ.data[0] : undefined;
  const bowl = bowlQ.status === "success" ? bowlQ.data[0] : undefined;

  const team = bat?.team ?? bowl?.team ?? null;

  return (
    <Card title="Player of the match" padded>
      {!pom && <div className="text-ipl-sub text-sm">Not yet decided.</div>}
      {pom && (
        <>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-ipl-bg flex items-center justify-center font-mono font-bold text-ipl-sub text-[12px]">
              {initials(resolve(pom))}
            </div>
            <div className="flex-1 min-w-0">
              <Link
                href={`/player/${encodeURIComponent(pom)}`}
                className="font-bold text-[13px] text-ipl-ink hover:text-ipl-accent block truncate"
              >
                {resolve(pom)}
              </Link>
              {team && (
                <div className="flex items-center gap-1.5 text-[10px] text-ipl-sub mt-0.5">
                  <TeamBadge team={team} size={12} />
                  <span className="truncate">{teamShort(team)}</span>
                  {bat && bat.balls > 0 && (
                    <>
                      <span className="text-ipl-soft">·</span>
                      <span>{positionLabel(bat.batting_position)}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {(() => {
            const hasBat = bat && bat.balls > 0;
            const hasBowl = bowl && bowl.overs > 0;
            const allRounder = hasBat && hasBowl;
            if (!hasBat && !hasBowl) return null;
            return (
              <div
                className={
                  "mt-3 pt-2.5 border-t border-ipl-line2 " +
                  (allRounder ? "grid grid-cols-2 gap-3" : "")
                }
              >
                {hasBat && (
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.1em] text-ipl-sub font-semibold mb-1">
                      Batting
                    </div>
                    <div className="font-mono leading-none">
                      <span className="text-[20px] font-semibold tracking-[-0.03em] text-ipl-ink">
                        {bat.runs}
                      </span>
                      <span className="text-[12px] text-ipl-sub ml-1">({bat.balls})</span>
                    </div>
                    {allRounder ? (
                      <>
                        <div className="text-[11px] text-ipl-sub mt-1.5 font-mono">
                          SR <span className="text-ipl-ink font-semibold">{bat.strike_rate.toFixed(1)}</span>
                        </div>
                        <div className="text-[11px] text-ipl-sub mt-0.5 font-mono">
                          {bat.fours}×4 · {bat.sixes}×6
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-ipl-sub mt-1.5 font-mono">
                        SR <span className="text-ipl-ink font-semibold">{bat.strike_rate.toFixed(1)}</span>
                        <span className="mx-1.5 text-ipl-soft">·</span>
                        {bat.fours}×4 · {bat.sixes}×6
                      </div>
                    )}
                  </div>
                )}
                {hasBowl && (
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.1em] text-ipl-sub font-semibold mb-1">
                      Bowling
                    </div>
                    <div className="font-mono text-[20px] font-semibold tracking-[-0.03em] text-ipl-ink leading-none">
                      {bowl.wickets}/{bowl.runs}
                    </div>
                    {allRounder ? (
                      <>
                        <div className="text-[11px] text-ipl-sub mt-1.5 font-mono">
                          {bowl.overs.toFixed(1)} ov
                        </div>
                        <div className="text-[11px] text-ipl-sub mt-0.5 font-mono">
                          econ <span className="text-ipl-ink font-semibold">{bowl.economy.toFixed(2)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-ipl-sub mt-1.5 font-mono">
                        {bowl.overs.toFixed(1)} ov
                        <span className="mx-1.5 text-ipl-soft">·</span>
                        econ <span className="text-ipl-ink font-semibold">{bowl.economy.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}
    </Card>
  );
}

/* ── Partnerships ──────────────────────────────────────────────────────── */

function PartnershipsCard({
  m,
  matchKey,
}: {
  m: MatchInfo;
  matchKey: string;
}) {
  const q = useDuckQuery<PartnershipRaw>(
    `SELECT CAST(innings AS BIGINT) AS innings,
            team,
            CAST(wicket_number AS BIGINT) AS wicket_number,
            batter_1,
            CAST(batter_1_runs AS BIGINT)  AS batter_1_runs,
            CAST(batter_1_balls AS BIGINT) AS batter_1_balls,
            batter_2,
            CAST(batter_2_runs AS BIGINT)  AS batter_2_runs,
            CAST(batter_2_balls AS BIGINT) AS batter_2_balls,
            CAST(total_runs AS BIGINT)     AS total_runs,
            CAST(total_balls AS BIGINT)    AS total_balls
     FROM partnerships
     WHERE ${matchKey}
     ORDER BY innings, wicket_number`,
  );
  const { resolve } = usePlayerNames();
  const impact = useImpactPlayers(m.season, m.match_number);

  const innings = useMemo<{ team: string; rows: RibbonRow[] }[]>(() => {
    if (q.status !== "success") return [];
    const byInn = new Map<number, PartnershipRaw[]>();
    for (const r of q.data) {
      const arr = byInn.get(r.innings) ?? [];
      arr.push(r);
      byInn.set(r.innings, arr);
    }
    return Array.from(byInn.entries())
      .sort(([p], [q2]) => p - q2)
      .map(([, raws]) => ({
        team: raws[0]?.team ?? "",
        rows: raws.map((r) => ({
          wicket: r.wicket_number,
          batter1: {
            key: r.batter_1,
            display: shortName(resolve(r.batter_1)),
            impact: impact.has(r.batter_1),
            runs: r.batter_1_runs,
            balls: r.batter_1_balls,
          },
          batter2: {
            key: r.batter_2,
            display: shortName(resolve(r.batter_2)),
            impact: impact.has(r.batter_2),
            runs: r.batter_2_runs,
            balls: r.batter_2_balls,
          },
          runs: r.total_runs,
          balls: r.total_balls,
        })),
      }));
  }, [q, resolve, impact]);

  return (
    <Card title="Partnerships" padded>
      {q.status === "loading" && <LoadingCell />}
      {q.status === "error" && <ErrorBlock message={q.error.message} />}
      {q.status === "success" && innings.length === 0 && (
        <div className="text-ipl-sub text-sm">No partnership data.</div>
      )}
      {innings.length > 0 && (
        <div
          className="grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${innings.length}, minmax(0, 1fr))`,
          }}
        >
          {innings.map(({ team, rows }) => (
            <div key={team} className="min-w-0">
              <div className="flex items-center gap-2 mb-2.5">
                <TeamBadge team={team} size={24} />
                <span className="text-[15px] font-bold tracking-[0.02em] text-ipl-ink leading-none">
                  {teamShort(team)}
                </span>
              </div>
              {rows.length > 0 ? (
                <PartnershipRibbons rows={rows} color={teamColor(team)} />
              ) : (
                <div className="text-[11px] text-ipl-sub">No partnership data.</div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ── Manhattan ─────────────────────────────────────────────────────────── */

function ManhattanCard({ matchKey }: { m: MatchInfo; matchKey: string }) {
  const q = useDuckQuery<OverRow>(
    `SELECT CAST(innings AS BIGINT) AS innings,
            team,
            CAST(over AS BIGINT) AS over,
            CAST(SUM(total_runs) AS BIGINT) AS over_runs,
            CAST(SUM(batter_runs) AS BIGINT) AS bat_runs,
            CAST(SUM(extra_runs) AS BIGINT) AS extras,
            CAST(SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS BIGINT) AS fours,
            CAST(SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS BIGINT) AS sixes,
            CAST(SUM(CASE WHEN total_runs = 0 AND extra_type IS NULL THEN 1 ELSE 0 END) AS BIGINT) AS dots,
            CAST(SUM(CASE WHEN is_wicket THEN 1 ELSE 0 END) AS BIGINT) AS wkts,
            CAST(SUM(CASE WHEN COALESCE(wides,0) = 0 AND COALESCE(noballs,0) = 0 THEN 1 ELSE 0 END) AS BIGINT) AS legal_balls,
            ANY_VALUE(bowler) AS bowler,
            STRING_AGG(CASE WHEN is_wicket AND player_out IS NOT NULL THEN player_out END, '|') AS wicket_players,
            ANY_VALUE(phase) AS phase
     FROM ball_by_ball
     WHERE ${matchKey} AND over BETWEEN 1 AND 20
     GROUP BY innings, team, over
     ORDER BY innings, over`,
  );
  const { resolve } = usePlayerNames();

  const innings = useMemo<{ team: string; overs: ManhattanOver[] }[]>(() => {
    if (q.status !== "success") return [];
    const byInn = new Map<number, OverRow[]>();
    for (const r of q.data) {
      const arr = byInn.get(r.innings) ?? [];
      arr.push(r);
      byInn.set(r.innings, arr);
    }
    return Array.from(byInn.entries())
      .sort(([p], [q2]) => p - q2)
      .map(([, rows]) => ({
        team: rows[0]?.team ?? "",
        overs: rows.map((r) => ({
          over: r.over,
          runs: r.over_runs,
          batRuns: r.bat_runs,
          extras: r.extras,
          fours: r.fours,
          sixes: r.sixes,
          dots: r.dots,
          wkts: r.wkts,
          legalBalls: r.legal_balls,
          bowler: r.bowler ? resolve(r.bowler) : null,
          wicketPlayers: r.wicket_players
            ? r.wicket_players
                .split("|")
                .filter(Boolean)
                .map((key) => resolve(key))
            : [],
          phase: r.phase,
        })),
      }));
  }, [q, resolve]);

  return (
    <Card title="Manhattan" padded>
      {q.status === "loading" && <LoadingCell />}
      {q.status === "error" && <ErrorBlock message={q.error.message} />}
      {q.status === "success" && innings.length === 0 && (
        <div className="text-ipl-sub text-sm">No ball-by-ball data.</div>
      )}
      {innings.length > 0 && (
        <div
          className="grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${innings.length}, minmax(0, 1fr))`,
          }}
        >
          {innings.map(({ team, overs }) => (
            <div key={team} className="min-w-0">
              <div className="flex items-center gap-2 mb-2.5">
                <TeamBadge team={team} size={24} />
                <span className="text-[15px] font-bold tracking-[0.02em] text-ipl-ink leading-none">
                  {teamShort(team)}
                </span>
              </div>
              <ManhattanChart overs={overs} color={teamColor(team)} />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ── DRS mini summary ──────────────────────────────────────────────────── */

function DrsCard({ m, matchKey }: { m: MatchInfo; matchKey: string }) {
  const q = useDuckQuery<ReviewRow>(
    `SELECT team,
            CAST(innings AS INTEGER) AS innings,
            COALESCE(decision, '') AS decision,
            COALESCE(umpires_call, FALSE) AS umpires_call
     FROM reviews WHERE ${matchKey}`,
  );

  const stats = useMemo(() => {
    if (q.status !== "success") return null;
    const all = q.data;
    const total = all.length;
    type Tally = { overturned: number; umpires_call: number; stood: number; total: number };
    const blank = (): Tally => ({ overturned: 0, umpires_call: 0, stood: 0, total: 0 });
    const perTeamInnings = new Map<string, Map<number, Tally>>();
    for (const r of all) {
      const t = canonicalTeam(r.team);
      let innMap = perTeamInnings.get(t);
      if (!innMap) {
        innMap = new Map();
        perTeamInnings.set(t, innMap);
      }
      let cur = innMap.get(r.innings);
      if (!cur) {
        cur = blank();
        innMap.set(r.innings, cur);
      }
      cur[classifyReview(r)] += 1;
      cur.total += 1;
    }
    return { total, perTeamInnings };
  }, [q]);

  return (
    <Card title="Reviews (DRS)" padded className="flex-1 min-w-0">
      {q.status === "loading" && <LoadingCell />}
      {q.status === "error" && <ErrorBlock message={q.error.message} />}
      {q.status === "success" && stats && stats.total === 0 && (
        <div className="text-ipl-sub text-sm">No reviews this match.</div>
      )}
      {q.status === "success" && stats && stats.total > 0 && (
        <>
          <div className="grid grid-cols-2 gap-x-3 flex-1">
            {[m.team_1, m.team_2].map((team) => {
              const canon = canonicalTeam(team);
              const innMap = stats.perTeamInnings.get(canon);
              const rows =
                innMap && innMap.size > 0
                  ? [...innMap.entries()]
                      .sort((a, b) => a[0] - b[0])
                      .map(([innings, tally]) => ({
                        innings: innings as number | null,
                        tally,
                      }))
                  : [
                      {
                        innings: null,
                        tally: {
                          overturned: 0,
                          umpires_call: 0,
                          stood: 0,
                          total: 0,
                        },
                      },
                    ];
              return (
                <div key={team} className="min-w-0 flex flex-col border-l first:border-l-0 border-ipl-line2 first:pl-0 pl-3">
                  <div className="flex items-center gap-2 mb-2.5">
                    <TeamBadge team={team} size={24} />
                    <span className="text-[15px] font-bold tracking-[0.02em] text-ipl-ink leading-none">
                      {teamShort(team)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 flex-1">
                    {rows.map((row, rowIdx) => {
                      const cells: DrsOutcome[] = [
                        ...Array(row.tally.overturned).fill("overturned"),
                        ...Array(row.tally.umpires_call).fill("umpires_call"),
                        ...Array(row.tally.stood).fill("stood"),
                      ];
                      const decided = row.tally.overturned + row.tally.stood;
                      return (
                        <div key={rowIdx} className="flex flex-col gap-1 min-w-0">
                          <div className="text-[9px] text-ipl-soft font-semibold tracking-[0.06em] uppercase leading-none">
                            {row.innings != null ? `${ordinalInn(row.innings)} inn` : ""}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {row.tally.total === 0 ? (
                              <span className="text-[10px] text-ipl-sub italic">none</span>
                            ) : (
                              cells.map((o, i) => (
                                <span
                                  key={i}
                                  className="w-4 h-5 rounded-[3px]"
                                  style={{ background: DRS_OUTCOME_COLOR[o] }}
                                  title={DRS_OUTCOME_LABEL[o]}
                                />
                              ))
                            )}
                          </div>
                          <div className="font-mono text-[10px] tabular-nums leading-none">
                            {row.tally.total > 0 ? (
                              <>
                                <span className="text-ipl-ink font-semibold">
                                  {row.tally.overturned}
                                </span>
                                <span className="text-ipl-sub">/{decided}</span>
                                {decided > 0 && (
                                  <span className="text-ipl-sub ml-1">
                                    · {Math.round((row.tally.overturned / decided) * 100)}%
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-ipl-sub">0/0</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}

/* ── Impact-player substitutions ───────────────────────────────────────── */

type ImpactSubRow = {
  team: string;
  over: number;
  player_in: string;
  player_out: string;
  role_in: string | null;
  role_out: string | null;
};

type ImpactIntent = "bat" | "bowl" | "same";

const IMPACT_COLORS: Record<ImpactIntent, string> = {
  bat: "#16a34a",
  bowl: "#f59e0b",
  same: "#9ca3af",
};

const IMPACT_LABEL: Record<ImpactIntent, string> = {
  bat: "BAT",
  bowl: "BWL",
  same: "L4L",
};

function classifyIntent(roleIn: string | null, roleOut: string | null): ImpactIntent {
  const role = (r: string | null): "bat" | "bowl" | "other" => {
    if (!r) return "other";
    const x = r.toLowerCase().trim();
    if (x === "batter" || x === "wicketkeeper" || x === "wicket-keeper") return "bat";
    if (x === "bowler") return "bowl";
    return "other";
  };
  const ri = role(roleIn);
  const ro = role(roleOut);
  if (ri === "bat" && ro === "bowl") return "bat";
  if (ri === "bowl" && ro === "bat") return "bowl";
  if (ri === "bat") return "bat";
  if (ri === "bowl") return "bowl";
  return "same";
}

function ImpactSubsCard({ m }: { m: MatchInfo }) {
  const q = useDuckQuery<ImpactSubRow>(
    `WITH roles AS (
       SELECT player, ANY_VALUE(role) AS role
       FROM players WHERE season = ${m.season}
       GROUP BY player
     )
     SELECT s.team,
            CAST(s.over AS INTEGER) AS over,
            s.player_in,
            s.player_out,
            r_in.role AS role_in,
            r_out.role AS role_out
     FROM substitutions s
     LEFT JOIN roles r_in ON r_in.player = s.player_in
     LEFT JOIN roles r_out ON r_out.player = s.player_out
     WHERE s.season = ${m.season}
       AND s.match_number = ${m.match_number}
       AND LOWER(s.reason) = 'impact_player'
     ORDER BY s.innings, s.over`
  );
  const { resolve } = usePlayerNames();

  if (q.status !== "success" || q.data.length === 0) return null;

  const subs = q.data.map((r) => ({
    ...r,
    intent: classifyIntent(r.role_in, r.role_out),
  }));

  const intentName: Record<ImpactIntent, string> = {
    bat: "Bring in batter",
    bowl: "Bring in bowler",
    same: "Like-for-like",
  };
  return (
    <Card title="Impact Player" padded className="flex-1">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 min-h-0">
        {subs.map((s, i) => {
          const color = IMPACT_COLORS[s.intent];
          const inName = resolve(s.player_in);
          const outName = resolve(s.player_out);
          return (
            <div
              key={i}
              className="flex flex-col min-w-0 border-l first:border-l-0 sm:[&:nth-child(odd)]:border-l-0 border-ipl-line2 first:pl-0 sm:[&:nth-child(odd)]:pl-0 pl-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TeamBadge team={s.team} size={24} />
                  <span className="font-bold text-[15px] tracking-[0.02em] text-ipl-ink truncate leading-none">
                    {teamShort(s.team)}
                  </span>
                </div>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-[0.06em] whitespace-nowrap"
                  style={{ background: `${color}1f`, color }}
                >
                  {intentName[s.intent]}
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 mt-3">
                <span className="text-[9px] uppercase tracking-[0.12em] text-ipl-sub font-semibold">
                  over
                </span>
                <span className="font-mono text-[26px] font-semibold tracking-[-0.02em] text-ipl-ink leading-none">
                  {s.over}
                </span>
              </div>

              <div
                className="mt-3 flex-1 flex flex-col gap-2 justify-end"
                title={`${inName}${s.role_in ? ` (${s.role_in})` : ""} replaced ${outName}${s.role_out ? ` (${s.role_out})` : ""}`}
              >
                <div className="grid grid-cols-[24px_1fr] items-baseline gap-2">
                  <span className="text-[9px] uppercase tracking-[0.12em] font-semibold text-ipl-pos">
                    in
                  </span>
                  <div className="min-w-0">
                    <PlayerLink
                      name={s.player_in}
                      className="text-[13px] font-medium text-ipl-ink hover:text-ipl-accent block truncate"
                    >
                      {inName}
                    </PlayerLink>
                    {s.role_in && (
                      <div className="text-[10px] text-ipl-sub capitalize">
                        {s.role_in}
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-[24px_1fr] items-baseline gap-2">
                  <span className="text-[9px] uppercase tracking-[0.12em] font-semibold text-ipl-soft">
                    out
                  </span>
                  <div className="min-w-0">
                    <PlayerLink
                      name={s.player_out}
                      className="text-[13px] text-ipl-sub hover:text-ipl-accent block truncate"
                    >
                      {outName}
                    </PlayerLink>
                    {s.role_out && (
                      <div className="text-[10px] text-ipl-soft capitalize">
                        {s.role_out}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ── Match info (sidebar key/value table) ──────────────────────────────── */

function MatchInfoCard({ m }: { m: MatchInfo }) {
  // Stage, match number, date, venue, and result are already shown in the
  // score header — keep this card focused on the rest (toss, officials,
  // DLS bits) so we don't repeat ourselves on the page.
  const tossLine =
    m.toss_winner && m.toss_decision
      ? `${teamShort(m.toss_winner)} won, chose to ${m.toss_decision}`
      : null;

  const umpires = [m.umpire_1, m.umpire_2].filter(Boolean) as string[];

  const rows: Array<[string, React.ReactNode]> = [];
  if (tossLine) rows.push(["Toss", tossLine]);
  if (m.method) rows.push(["Method", m.method]);
  if (m.target_overs && m.target_overs > 0 && m.target_overs < 20)
    rows.push(["Target overs", `${m.target_overs.toFixed(1)} (rain-revised)`]);
  if (umpires.length > 0) rows.push(["Umpires", umpires.join(", ")]);
  if (m.tv_umpire) rows.push(["TV umpire", m.tv_umpire]);
  if (m.match_referee) rows.push(["Referee", m.match_referee]);

  return (
    <Card title="Match Info" padded>
      {rows.length === 0 ? (
        <div className="text-ipl-sub text-sm">No additional info.</div>
      ) : (
        <table className="w-full text-[11.5px] border-collapse">
          <tbody>
            {rows.map(([label, value]) => (
              <tr
                key={label}
                className="border-b border-ipl-line2 last:border-b-0 align-top"
              >
                <td className="py-1.5 pr-2 text-ipl-sub font-semibold uppercase tracking-[0.06em] text-[10px] whitespace-nowrap w-[88px]">
                  {label}
                </td>
                <td className="py-1.5 text-ipl-ink break-words">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/* ── Scorecard (batting + bowling tables per innings) ──────────────────── */

function ScorecardSection({ m, matchKey }: { m: MatchInfo; matchKey: string }) {
  const impact = useImpactPlayers(m.season, m.match_number);
  const batQ = useDuckQuery<ScorecardBatRow>(
    `SELECT CAST(innings AS BIGINT) AS innings,
            team,
            batter,
            CAST(runs AS BIGINT) AS runs,
            CAST(balls AS BIGINT) AS balls,
            CAST(fours AS BIGINT) AS fours,
            CAST(sixes AS BIGINT) AS sixes,
            CAST(strike_rate AS DOUBLE) AS strike_rate,
            dismissal,
            CAST(batting_position AS BIGINT) AS batting_position
     FROM batting_scorecard
     WHERE ${matchKey}
     ORDER BY innings, batting_position`,
  );
  const bowlQ = useDuckQuery<ScorecardBowlRow>(
    `SELECT CAST(innings AS BIGINT) AS innings,
            team,
            bowler,
            CAST(overs AS DOUBLE) AS overs,
            CAST(maidens AS BIGINT) AS maidens,
            CAST(runs AS BIGINT) AS runs,
            CAST(wickets AS BIGINT) AS wickets,
            CAST(economy AS DOUBLE) AS economy,
            CAST(dots AS BIGINT) AS dots
     FROM bowling_scorecard
     WHERE ${matchKey}
     ORDER BY innings, wickets DESC, runs ASC`,
  );

  const innings = useMemo(() => {
    if (batQ.status !== "success" || bowlQ.status !== "success") return null;
    const innsList = Array.from(
      new Set([
        ...batQ.data.map((r) => r.innings),
        ...bowlQ.data.map((r) => r.innings),
      ]),
    ).sort((a, b) => a - b);
    return innsList.map((innNo) => {
      const batters = batQ.data.filter((r) => r.innings === innNo);
      const bowlers = bowlQ.data.filter((r) => r.innings === innNo);
      const battingTeam = batters[0]?.team ?? "";
      const bowlingTeam = bowlers[0]?.team ?? "";
      return { innNo, battingTeam, bowlingTeam, batters, bowlers };
    });
  }, [batQ, bowlQ]);

  const isLoading =
    batQ.status === "loading" || bowlQ.status === "loading";
  const errorMsg =
    batQ.status === "error"
      ? batQ.error.message
      : bowlQ.status === "error"
        ? bowlQ.error.message
        : null;

  if (isLoading) {
    return (
      <Card title="Scorecard" padded>
        <LoadingCell />
      </Card>
    );
  }
  if (errorMsg) {
    return (
      <Card title="Scorecard" padded>
        <ErrorBlock message={errorMsg} />
      </Card>
    );
  }
  if (!innings || innings.length === 0) {
    return (
      <Card title="Scorecard" padded>
        <div className="text-ipl-sub text-sm">No scorecard data.</div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div
        className="grid gap-3.5"
        style={{
          gridTemplateColumns: `repeat(${innings.length}, minmax(0, 1fr))`,
        }}
      >
        {innings.map((inn) => (
          <BattingCard
            key={`bat-${inn.innNo}`}
            team={inn.battingTeam}
            rows={inn.batters}
            impact={impact}
          />
        ))}
      </div>
      <div
        className="grid gap-3.5"
        style={{
          gridTemplateColumns: `repeat(${innings.length}, minmax(0, 1fr))`,
        }}
      >
        {innings.map((inn) => (
          <BowlingCard
            key={`bowl-${inn.innNo}`}
            team={inn.bowlingTeam}
            rows={inn.bowlers}
            impact={impact}
          />
        ))}
      </div>
    </div>
  );
}

function BattingCard({
  team,
  rows,
  impact,
}: {
  team: string;
  rows: ScorecardBatRow[];
  impact: Set<string>;
}) {
  const { resolve } = usePlayerNames();
  const color = teamColor(team);
  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <span>Batting</span>
          <span className="text-ipl-soft">—</span>
          <TeamBadge team={team} size={22} />
        </span>
      }
      padded={false}
    >
      {rows.length === 0 ? (
        <div className="p-3.5 text-ipl-sub text-sm">No batting data.</div>
      ) : (
        <div className="overflow-x-auto sleek-scroll">
          <table className="w-full text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-ipl-line text-ipl-sub">
                <th className="text-left pl-3.5 pr-2 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Batter
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Runs
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Balls
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  4s
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  6s
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  SR
                </th>
                <th className="text-right pl-2 pr-3.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Dismissal
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const notOut = isNotOut(r.dismissal);
                return (
                  <tr
                    key={`${r.batter}-${r.batting_position}`}
                    className="border-b border-ipl-line2 last:border-b-0 align-middle"
                    style={
                      notOut
                        ? {
                            background: tintFor(color, 0.07),
                            boxShadow: `inset 3px 0 0 0 ${color}`,
                          }
                        : undefined
                    }
                  >
                    <td className="pl-3.5 pr-2 py-1.5">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <TeamBadge team={team} size={14} />
                        <PlayerLink
                          name={r.batter}
                          className="text-ipl-ink hover:text-ipl-accent font-medium truncate"
                        >
                          {resolve(r.batter)}
                          {impact.has(r.batter) && <ImpactBadge />}
                        </PlayerLink>
                      </span>
                    </td>
                    <td className="text-right px-1.5 py-1.5 font-mono font-semibold text-ipl-accent">
                      {r.runs}
                    </td>
                    <td className="text-right px-1.5 py-1.5 font-mono text-ipl-ink">
                      {r.balls}
                    </td>
                    <td className="text-right px-1.5 py-1.5 font-mono text-ipl-sub">
                      {r.fours}
                    </td>
                    <td className="text-right px-1.5 py-1.5 font-mono text-ipl-sub">
                      {r.sixes}
                    </td>
                    <td className="text-right px-1.5 py-1.5 font-mono text-ipl-ink">
                      {r.balls > 0 ? r.strike_rate.toFixed(2) : "—"}
                    </td>
                    <td
                      className="text-right pl-2 pr-3.5 py-1.5 text-ipl-sub italic leading-snug"
                      style={{ wordBreak: "normal", overflowWrap: "anywhere" }}
                    >
                      {formatDismissal(r.dismissal, resolve)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function BowlingCard({
  team,
  rows,
  impact,
}: {
  team: string;
  rows: ScorecardBowlRow[];
  impact: Set<string>;
}) {
  const { resolve } = usePlayerNames();
  const color = teamColor(team);
  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <span>Bowling</span>
          <span className="text-ipl-soft">—</span>
          <TeamBadge team={team} size={22} />
        </span>
      }
      padded={false}
    >
      {rows.length === 0 ? (
        <div className="p-3.5 text-ipl-sub text-sm">No bowling data.</div>
      ) : (
        <div className="overflow-x-auto sleek-scroll">
          <table className="w-full text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-ipl-line text-ipl-sub">
                <th className="text-left pl-3.5 pr-2 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Bowler
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Overs
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Mdns
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Runs
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Wkts
                </th>
                <th className="text-right px-1.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Econ
                </th>
                <th className="text-right pl-2 pr-3.5 py-2 font-semibold tracking-[0.08em] uppercase text-[10px]">
                  Dots
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.bowler}
                  className="border-b border-ipl-line2 last:border-b-0 align-middle"
                >
                  <td className="pl-3.5 pr-2 py-1.5">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <TeamBadge team={team} size={14} />
                      <PlayerLink
                        name={r.bowler}
                        className="text-ipl-ink hover:text-ipl-accent font-medium truncate"
                      >
                        {resolve(r.bowler)}
                        {impact.has(r.bowler) && <ImpactBadge />}
                      </PlayerLink>
                    </span>
                  </td>
                  <td className="text-right px-1.5 py-1.5 font-mono text-ipl-ink">
                    {r.overs.toFixed(1)}
                  </td>
                  <td className="text-right px-1.5 py-1.5 font-mono text-ipl-sub">
                    {r.maidens}
                  </td>
                  <td className="text-right px-1.5 py-1.5 font-mono text-ipl-ink">
                    {r.runs}
                  </td>
                  <td className="text-right px-1.5 py-1.5 font-mono font-semibold text-ipl-accent">
                    {r.wickets}
                  </td>
                  <td className="text-right px-1.5 py-1.5 font-mono text-ipl-ink">
                    {r.economy.toFixed(2)}
                  </td>
                  <td className="text-right pl-2 pr-3.5 py-1.5 font-mono text-ipl-sub">
                    {r.dots}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function isNotOut(dismissal: string | null): boolean {
  if (!dismissal) return true;
  const d = dismissal.toLowerCase();
  return d === "not out" || d.startsWith("retired hurt") || d === "retired not out";
}

function formatDismissal(
  dismissal: string | null,
  resolve: (k: string) => string,
): React.ReactNode {
  if (!dismissal) return "not out";
  // Player keys in dismissal strings ("c X b Y") follow several cricsheet
  // shapes: initials + surname ("V Kohli", "MS Dhoni"), all-name ("Navdeep
  // Saini", "Washington Sundar"), names with a lowercase particle ("F du
  // Plessis", "AB de Villiers"), and multi-word names ("B Sai Sudharsan").
  // The pattern: at least two capitalised words (where a "word" is either
  // initials [A-Z]{1,3} or a name [A-Z][a-zA-Z]+) with an optional run of
  // lowercase particles ("du", "de", "van") between them.
  const re =
    /\b(?:[A-Z]{1,3}|[A-Z][a-zA-Z]+)(?:\s+(?:[a-z]{2,4}|[A-Z]{1,3}|[A-Z][a-zA-Z]+)){0,4}\s+(?:[A-Z]{1,3}|[A-Z][a-zA-Z]+)\b/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = re.exec(dismissal)) !== null) {
    if (match.index > lastIndex) {
      parts.push(dismissal.slice(lastIndex, match.index));
    }
    const token = match[0];
    parts.push(
      <PlayerLink
        key={`dis-${n++}`}
        name={token}
        className="hover:text-ipl-accent"
      >
        {resolve(token) || token}
      </PlayerLink>,
    );
    lastIndex = re.lastIndex;
  }
  if (lastIndex < dismissal.length) {
    parts.push(dismissal.slice(lastIndex));
  }
  return parts;
}

// Mix `hex` toward white by `amount` (0..1). Used for the soft team-tint band
// behind not-out rows so the highlight reads as "from this team" without
// fighting the table's neutral surface.
function tintFor(hex: string, amount: number): string {
  const h = hex.replace("#", "").trim();
  if (h.length !== 6) return "rgba(31,138,91,0.08)";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${amount})`;
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

function PageLoader() {
  return (
    <div className="p-12 text-center text-ipl-sub text-sm">Loading match…</div>
  );
}

function NotFound({ id }: { id: string }) {
  return (
    <div className="p-12 text-center">
      <h1 className="text-2xl font-bold text-ipl-ink">Match not found</h1>
      <p className="text-ipl-sub text-sm mt-2">
        No match with cricsheet ID <span className="font-mono">{id}</span> in the dataset.
        IDs are numeric — links like <span className="font-mono">/match/1422124</span> should work.
      </p>
    </div>
  );
}

function LoadingCell() {
  return <div className="p-4 text-center text-ipl-sub text-sm">Loading…</div>;
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <pre className="p-3 text-ipl-neg text-xs whitespace-pre-wrap">{message}</pre>
  );
}

function formatDate(s: string): string {
  if (!s) return "";
  try {
    // A bare "2024-05-26" parses as UTC midnight, so format it in UTC too;
    // otherwise viewers west of Greenwich see the day before.
    const d = new Date(s);
    return d.toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return s;
  }
}

function sqlEscape(s: string): string {
  return s.replace(/'/g, "''");
}

function positionLabel(pos: number): string {
  if (pos <= 3) return "top order";
  if (pos <= 6) return "middle order";
  return "lower order";
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const first = parts[0].charAt(0).toUpperCase();
  return `${first} ${last}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

