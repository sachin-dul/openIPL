"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import {
  FRANCHISES,
  activeYearsLabel,
  franchiseByCode,
  franchiseColor,
  sqlNameList,
  type Franchise,
} from "@/lib/franchises";
import { teamColor, teamInk } from "@/lib/teams";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/card";
import { PlayerLink } from "@/components/player-link";

type FinalRow = {
  season: number;
  match_stage: string;
  team_1: string;
  team_2: string;
  winner: string;
  venue: string;
  cricsheet_match_id: number;
};

type SeasonRow = {
  season: number;
  position: number;
  played: number;
  won: number;
  lost: number;
  no_result: number;
  net_run_rate: number;
  points: number;
};

type Totals = {
  played: number;
  won: number;
  lost: number;
  no_result: number;
};

type BatLeader = {
  batter: string;
  runs: number;
  innings: number;
  hs: number;
  avg: number | null;
  sr: number | null;
};

type BowlLeader = {
  bowler: string;
  wickets: number;
  innings: number;
  econ: number | null;
  avg: number | null;
};

type H2HRow = {
  opponent_name: string;
  played: number;
  won: number;
};

type VenueRow = {
  venue: string;
  matches: number;
};

export function TeamContent({ code }: { code: string }) {
  const franchise = franchiseByCode(code)!;
  const nameList = sqlNameList(franchise);
  const color = franchiseColor(franchise);
  const ink = teamInk(franchise.name);

  // Every finals appearance (incl. titles + runner-ups).
  const finalsQ = useDuckQuery<FinalRow>(
    `SELECT
        CAST(season AS BIGINT)             AS season,
        match_stage,
        team_1,
        team_2,
        winner,
        venue,
        CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id
       FROM matches
       WHERE match_stage = 'Final'
         AND (team_1 IN (${nameList}) OR team_2 IN (${nameList}))
       ORDER BY season DESC`,
  );

  // Per-season standings (league finish + W/L/points/NRR).
  const seasonsQ = useDuckQuery<SeasonRow>(
    `SELECT
        CAST(season AS BIGINT)   AS season,
        CAST(position AS BIGINT) AS position,
        CAST(played AS BIGINT)   AS played,
        CAST(won AS BIGINT)      AS won,
        CAST(lost AS BIGINT)     AS lost,
        CAST(no_result AS BIGINT) AS no_result,
        net_run_rate,
        CAST(points AS BIGINT)   AS points
       FROM points_table
       WHERE team IN (${nameList})
       ORDER BY season DESC`,
  );

  // All-time totals across league + playoffs.
  const totalsQ = useDuckQuery<Totals>(
    `SELECT
        CAST(COUNT(*) AS BIGINT) AS played,
        CAST(SUM(CASE WHEN winner IN (${nameList}) THEN 1 ELSE 0 END) AS BIGINT) AS won,
        CAST(SUM(CASE WHEN winner NOT IN (${nameList}) AND winner IS NOT NULL AND winner <> '' THEN 1 ELSE 0 END) AS BIGINT) AS lost,
        CAST(SUM(CASE WHEN winner IS NULL OR winner = '' THEN 1 ELSE 0 END) AS BIGINT) AS no_result
       FROM matches
       WHERE (team_1 IN (${nameList}) OR team_2 IN (${nameList}))
         AND match_stage <> 'league_replayed'`,
  );

  // Top 5 run-scorers in this franchise's shirt (cricsheet team field).
  const batLeadersQ = useDuckQuery<BatLeader>(
    `SELECT batter,
            CAST(SUM(runs) AS BIGINT)  AS runs,
            CAST(COUNT(*) AS BIGINT)   AS innings,
            CAST(MAX(runs) AS BIGINT)  AS hs,
            CAST(SUM(runs) AS DOUBLE) /
              NULLIF(SUM(CASE WHEN dismissal IS NULL OR dismissal = 'not out' THEN 0 ELSE 1 END), 0) AS avg,
            100.0 * SUM(runs) / NULLIF(SUM(balls), 0) AS sr
       FROM batting_scorecard
       WHERE team IN (${nameList})
       GROUP BY batter
       ORDER BY runs DESC
       LIMIT 5`,
  );

  // Top 5 wicket-takers in this franchise's shirt.
  const bowlLeadersQ = useDuckQuery<BowlLeader>(
    `SELECT bowler,
            CAST(SUM(wickets) AS BIGINT) AS wickets,
            CAST(COUNT(*) AS BIGINT)     AS innings,
            CASE WHEN SUM(overs) > 0
                 THEN SUM(runs) / SUM(overs) ELSE NULL END AS econ,
            CASE WHEN SUM(wickets) > 0
                 THEN CAST(SUM(runs) AS DOUBLE) / SUM(wickets) ELSE NULL END AS avg
       FROM bowling_scorecard
       WHERE team IN (${nameList})
       GROUP BY bowler
       ORDER BY wickets DESC
       LIMIT 5`,
  );

  // H2H — one row per opposing team name, then collapsed to franchises in JS.
  const h2hQ = useDuckQuery<H2HRow>(
    `WITH us AS (
       SELECT * FROM matches
       WHERE (team_1 IN (${nameList}) OR team_2 IN (${nameList}))
         AND match_stage <> 'league_replayed'
     )
     SELECT
       CASE WHEN team_1 IN (${nameList}) THEN team_2 ELSE team_1 END AS opponent_name,
       CAST(COUNT(*) AS BIGINT) AS played,
       CAST(SUM(CASE WHEN winner IN (${nameList}) THEN 1 ELSE 0 END) AS BIGINT) AS won
     FROM us
     GROUP BY opponent_name`,
  );

  // Most-played venues (proxy for home grounds + frequented neutrals).
  const venuesQ = useDuckQuery<VenueRow>(
    `SELECT venue,
            CAST(COUNT(*) AS BIGINT) AS matches
       FROM matches
       WHERE (team_1 IN (${nameList}) OR team_2 IN (${nameList}))
         AND venue IS NOT NULL
       GROUP BY venue
       ORDER BY matches DESC
       LIMIT 6`,
  );

  // Memo so hooks below (finishBySeason, titles) don't see a new array ref on
  // every render — the alternative `success ? data : []` literal allocates fresh.
  const finals = useMemo(
    () => (finalsQ.status === "success" ? finalsQ.data : []),
    [finalsQ],
  );
  const seasons = seasonsQ.status === "success" ? seasonsQ.data : [];
  const totals = totalsQ.status === "success" ? totalsQ.data[0] : null;
  const batLeaders = batLeadersQ.status === "success" ? batLeadersQ.data : [];
  const bowlLeaders = bowlLeadersQ.status === "success" ? bowlLeadersQ.data : [];
  const venues = venuesQ.status === "success" ? venuesQ.data : [];

  // Collapse opponent names → franchises so DD + DC rows merge under DC.
  const h2hByFranchise = useMemo(() => {
    if (h2hQ.status !== "success") return [] as { code: string; name: string; played: number; won: number }[];
    const acc = new Map<string, { code: string; name: string; played: number; won: number }>();
    for (const row of h2hQ.data) {
      const opp = FRANCHISES.find((f) => f.allNames.includes(row.opponent_name));
      if (!opp || opp.code === franchise.code) continue;
      const cur = acc.get(opp.code) ?? { code: opp.code, name: opp.name, played: 0, won: 0 };
      cur.played += row.played;
      cur.won += row.won;
      acc.set(opp.code, cur);
    }
    return [...acc.values()].sort((a, b) => b.played - a.played);
  }, [h2hQ, franchise.code]);

  const titles = useMemo(
    () => finals.filter((f) => franchise.allNames.includes(f.winner)).length,
    [finals, franchise.allNames],
  );
  const runnerUps = finals.length - titles;
  const winPct =
    totals && totals.played > 0 ? (totals.won / (totals.played - totals.no_result)) * 100 : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Hero
        franchise={franchise}
        color={color}
        ink={ink}
        titles={titles}
        runnerUps={runnerUps}
        played={totals?.played ?? 0}
        won={totals?.won ?? 0}
        lost={totals?.lost ?? 0}
        winPct={winPct}
      />

      <div className="grid gap-3.5" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
        <Card kicker="SEASON-BY-SEASON" title="League finishes" padded={false}>
          <SeasonTable seasons={seasons} finals={finals} franchise={franchise} color={color} />
        </Card>
        <Card kicker="TROPHY CABINET" title={`${titles} title${titles === 1 ? "" : "s"} · ${runnerUps} runner-up${runnerUps === 1 ? "" : "s"}`} padded>
          <TrophyCabinet finals={finals} franchise={franchise} color={color} />
        </Card>
      </div>

      <div className="grid gap-3.5 grid-cols-2">
        <Card kicker="ALL-TIME LEADERS · BATTING" title="Most runs in shirt" padded={false}>
          <BatLeaderTable rows={batLeaders} color={color} />
        </Card>
        <Card kicker="ALL-TIME LEADERS · BOWLING" title="Most wickets in shirt" padded={false}>
          <BowlLeaderTable rows={bowlLeaders} color={color} />
        </Card>
      </div>

      <Card kicker="HEAD-TO-HEAD" title="Record vs every franchise" padded>
        <H2HStrip rows={h2hByFranchise} color={color} />
      </Card>

      <Card kicker="VENUES" title="Most-played grounds" padded>
        <VenueList rows={venues} color={color} />
      </Card>
    </div>
  );
}

/* ── Hero ────────────────────────────────────────────────────────────── */

function Hero({
  franchise,
  color,
  ink,
  titles,
  runnerUps,
  played,
  won,
  lost,
  winPct,
}: {
  franchise: Franchise;
  color: string;
  ink: string;
  titles: number;
  runnerUps: number;
  played: number;
  won: number;
  lost: number;
  winPct: number | null;
}) {
  // Identity + 6 promoted big stats. The stats row sits on its own line
  // beneath the name so each tile gets full breathing room — keeping them
  // inline with the team name pushed long names (Lucknow Super Giants,
  // Royal Challengers Bengaluru) up against the first stat.
  return (
    <div
      className="rounded-[10px] border border-ipl-line bg-ipl-surface px-5 py-4 flex flex-col gap-4"
      style={{
        background: `linear-gradient(90deg, ${color}18 0%, var(--color-ipl-surface) 45%)`,
      }}
    >
      <div className="flex items-center gap-5">
        <div
          className="w-[88px] h-[88px] rounded-full flex items-center justify-center shrink-0"
          style={{ background: `${color}1c`, boxShadow: `inset 0 0 0 1px ${color}33` }}
        >
          <TeamBadge team={franchise.name} size={64} />
        </div>
        <div className="flex-1 min-w-0">
          <div
            className="text-[10px] uppercase tracking-[0.1em] font-semibold"
            style={{ color }}
          >
            {franchise.isDefunct ? "Past franchise" : "Active franchise"}
          </div>
          <div className="text-[30px] font-semibold tracking-[-0.6px] leading-[1.05] text-ipl-ink mt-0.5">
            {franchise.name}
          </div>
          <div className="text-[12px] text-ipl-sub mt-1 flex items-center gap-2 font-mono">
            <span>{activeYearsLabel(franchise)}</span>
            {franchise.allNames.length > 1 && (
              <>
                <span className="text-ipl-line">·</span>
                <span>previously {franchise.allNames.slice(1).join(", ")}</span>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-6 gap-3 border-t border-ipl-line2 pt-3">
        <HeroStat label="Titles" value={titles} color={color} />
        <HeroStat label="Runner-ups" value={runnerUps} color={color} />
        <HeroStat label="Matches" value={played.toLocaleString()} color={color} />
        <HeroStat label="Won" value={won.toLocaleString()} color={color} />
        <HeroStat label="Lost" value={lost.toLocaleString()} color={color} />
        <HeroStat
          label="Win %"
          value={winPct == null ? "—" : winPct.toFixed(1)}
          sub="excl. no-results"
          color={color}
        />
      </div>
      {/* ink prop kept for parity with PlayerHeader; unused here */}
      <span className="hidden" aria-hidden>{ink}</span>
    </div>
  );
}

function HeroStat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div className="flex flex-col items-start">
      <div
        className="text-[10px] uppercase font-semibold tracking-[0.08em]"
        style={{ color }}
      >
        {label}
      </div>
      <div className="font-mono font-semibold text-[32px] text-ipl-ink leading-none mt-1 tracking-[-0.02em]">
        {value}
      </div>
      {sub && <div className="text-[10px] text-ipl-sub mt-1">{sub}</div>}
    </div>
  );
}

/* ── Season-by-season table ─────────────────────────────────────────── */

function SeasonTable({
  seasons,
  finals,
  franchise,
  color,
}: {
  seasons: SeasonRow[];
  finals: FinalRow[];
  franchise: Franchise;
  color: string;
}) {
  // season → playoff finish derived from finals presence.
  const finishBySeason = useMemo(() => {
    const m = new Map<number, "champion" | "runner-up">();
    for (const f of finals) {
      const wonIt = franchise.allNames.includes(f.winner);
      m.set(f.season, wonIt ? "champion" : "runner-up");
    }
    return m;
  }, [finals, franchise.allNames]);

  if (seasons.length === 0) {
    return <Empty>No season data yet.</Empty>;
  }
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="text-ipl-sub text-[10px] uppercase tracking-[0.08em]">
          <th className="text-left font-semibold px-3.5 py-2">Season</th>
          <th className="text-left font-semibold px-2 py-2">Finish</th>
          <th className="text-right font-semibold px-2 py-2">P</th>
          <th className="text-right font-semibold px-2 py-2">W</th>
          <th className="text-right font-semibold px-2 py-2">L</th>
          <th className="text-right font-semibold px-2 py-2">NR</th>
          <th className="text-right font-semibold px-2 py-2">Pts</th>
          <th className="text-right font-semibold px-3.5 py-2">NRR</th>
        </tr>
      </thead>
      <tbody>
        {seasons.map((s) => {
          const trophy = finishBySeason.get(s.season);
          return (
            <tr
              key={s.season}
              className="border-t border-ipl-line2 hover:bg-ipl-line2/40"
            >
              <td className="px-3.5 py-2">
                <Link
                  href={`/season/${s.season}/overview`}
                  className="font-mono font-semibold text-ipl-ink hover:text-ipl-accent"
                >
                  {s.season}
                </Link>
              </td>
              <td className="px-2 py-2">
                <FinishBadge position={s.position} trophy={trophy} color={color} />
              </td>
              <td className="px-2 py-2 text-right font-mono">{s.played}</td>
              <td className="px-2 py-2 text-right font-mono">{s.won}</td>
              <td className="px-2 py-2 text-right font-mono">{s.lost}</td>
              <td className="px-2 py-2 text-right font-mono text-ipl-sub">{s.no_result || ""}</td>
              <td className="px-2 py-2 text-right font-mono font-semibold">{s.points}</td>
              <td className="px-3.5 py-2 text-right font-mono">
                {s.net_run_rate >= 0 ? `+${s.net_run_rate.toFixed(3)}` : s.net_run_rate.toFixed(3)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function FinishBadge({
  position,
  trophy,
  color,
}: {
  position: number;
  trophy: "champion" | "runner-up" | undefined;
}  & { color: string }) {
  if (trophy === "champion") {
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded"
        style={{ background: `${color}22`, color }}
      >
        🏆 Champion
      </span>
    );
  }
  if (trophy === "runner-up") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded text-ipl-sub bg-ipl-line2">
        Finalist
      </span>
    );
  }
  if (position <= 4) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded text-ipl-sub bg-ipl-line2">
        Playoffs
      </span>
    );
  }
  return (
    <span className="text-[11px] text-ipl-sub font-mono">League · #{position}</span>
  );
}

/* ── Trophy cabinet ─────────────────────────────────────────────────── */

function TrophyCabinet({
  finals,
  franchise,
  color,
}: {
  finals: FinalRow[];
  franchise: Franchise;
  color: string;
}) {
  if (finals.length === 0) {
    return <Empty>No finals appearances yet.</Empty>;
  }
  return (
    <div className="flex flex-col gap-2">
      {finals.map((f) => {
        const wonIt = franchise.allNames.includes(f.winner);
        const opponent = franchise.allNames.includes(f.team_1) ? f.team_2 : f.team_1;
        return (
          <Link
            key={`${f.season}-${f.cricsheet_match_id}`}
            href={`/match/${f.cricsheet_match_id}`}
            className="flex items-center gap-3 rounded-[7px] px-3 py-2 hover:bg-ipl-line2/60"
            style={{
              background: wonIt ? `${color}10` : undefined,
              border: wonIt ? `1px solid ${color}33` : "1px solid var(--color-ipl-line)",
            }}
          >
            <div
              className="font-mono font-semibold text-[14px] text-ipl-ink w-12 shrink-0"
            >
              {f.season}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] text-ipl-ink truncate">
                {wonIt ? "Beat " : "Lost to "}
                <span className="font-semibold">{opponent}</span>
              </div>
              <div className="text-[10px] text-ipl-sub truncate">{f.venue}</div>
            </div>
            <span
              className="text-[10px] font-semibold uppercase tracking-[0.08em] shrink-0"
              style={{ color: wonIt ? color : "var(--color-ipl-sub)" }}
            >
              {wonIt ? "🏆 Won" : "Runner-up"}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/* ── All-time leader tables ─────────────────────────────────────────── */

function BatLeaderTable({ rows, color }: { rows: BatLeader[]; color: string }) {
  if (rows.length === 0) return <Empty>No batting data yet.</Empty>;
  const max = rows[0].runs;
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="text-ipl-sub text-[10px] uppercase tracking-[0.08em]">
          <th className="text-left font-semibold px-3.5 py-2">Batter</th>
          <th className="text-right font-semibold px-2 py-2">Runs</th>
          <th className="text-right font-semibold px-2 py-2">Inn</th>
          <th className="text-right font-semibold px-2 py-2">HS</th>
          <th className="text-right font-semibold px-2 py-2">Avg</th>
          <th className="text-right font-semibold px-3.5 py-2">SR</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.batter} className="border-t border-ipl-line2 hover:bg-ipl-line2/40">
            <td className="px-3.5 py-2 truncate">
              <PlayerLink name={r.batter} className="text-ipl-ink hover:text-ipl-accent font-medium" />
            </td>
            <td className="px-2 py-2 text-right font-mono font-semibold relative">
              <div
                className="absolute inset-y-1 right-2 -z-10 rounded"
                style={{ width: `${(r.runs / max) * 60}%`, background: `${color}18` }}
              />
              {r.runs.toLocaleString()}
            </td>
            <td className="px-2 py-2 text-right font-mono">{r.innings}</td>
            <td className="px-2 py-2 text-right font-mono">{r.hs}</td>
            <td className="px-2 py-2 text-right font-mono">{r.avg != null ? r.avg.toFixed(1) : "—"}</td>
            <td className="px-3.5 py-2 text-right font-mono">{r.sr != null ? r.sr.toFixed(1) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BowlLeaderTable({ rows, color }: { rows: BowlLeader[]; color: string }) {
  if (rows.length === 0) return <Empty>No bowling data yet.</Empty>;
  const max = rows[0].wickets;
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="text-ipl-sub text-[10px] uppercase tracking-[0.08em]">
          <th className="text-left font-semibold px-3.5 py-2">Bowler</th>
          <th className="text-right font-semibold px-2 py-2">Wkts</th>
          <th className="text-right font-semibold px-2 py-2">Inn</th>
          <th className="text-right font-semibold px-2 py-2">Avg</th>
          <th className="text-right font-semibold px-3.5 py-2">Econ</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.bowler} className="border-t border-ipl-line2 hover:bg-ipl-line2/40">
            <td className="px-3.5 py-2 truncate">
              <PlayerLink name={r.bowler} className="text-ipl-ink hover:text-ipl-accent font-medium" />
            </td>
            <td className="px-2 py-2 text-right font-mono font-semibold relative">
              <div
                className="absolute inset-y-1 right-2 -z-10 rounded"
                style={{ width: `${(r.wickets / max) * 60}%`, background: `${color}18` }}
              />
              {r.wickets}
            </td>
            <td className="px-2 py-2 text-right font-mono">{r.innings}</td>
            <td className="px-2 py-2 text-right font-mono">{r.avg != null ? r.avg.toFixed(1) : "—"}</td>
            <td className="px-3.5 py-2 text-right font-mono">{r.econ != null ? r.econ.toFixed(2) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── H2H strip — one row per opponent ───────────────────────────────── */

function H2HStrip({
  rows,
  color,
}: {
  rows: { code: string; name: string; played: number; won: number }[];
  color: string;
}) {
  if (rows.length === 0) return <Empty>No head-to-head data yet.</Empty>;
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((r) => {
        const lost = r.played - r.won;
        const winPct = r.played > 0 ? (r.won / r.played) * 100 : 0;
        const oppColor = teamColor(r.name);
        return (
          <Link
            key={r.code}
            href={`/team/${r.code}`}
            className="grid items-center gap-3 rounded-[6px] px-2 py-1.5 hover:bg-ipl-line2/40"
            style={{ gridTemplateColumns: "26px 130px 1fr 90px" }}
          >
            <TeamBadge team={r.name} size={22} />
            <span className="text-[12px] text-ipl-ink truncate">{r.name}</span>
            <div className="h-2 rounded-full overflow-hidden flex" style={{ background: "var(--color-ipl-line2)" }}>
              <div
                className="h-full"
                style={{ width: `${winPct}%`, background: color }}
                title={`${r.won} won`}
              />
              <div
                className="h-full"
                style={{ width: `${100 - winPct}%`, background: `${oppColor}88` }}
                title={`${lost} lost`}
              />
            </div>
            <div className="font-mono text-[11px] text-ipl-sub text-right">
              <span className="text-ipl-ink font-semibold">{r.won}</span>
              <span className="mx-0.5">/</span>
              <span>{r.played}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/* ── Venues ─────────────────────────────────────────────────────────── */

function VenueList({ rows, color }: { rows: VenueRow[]; color: string }) {
  if (rows.length === 0) return <Empty>No venue data yet.</Empty>;
  const max = rows[0].matches;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.venue} className="grid gap-3 items-center" style={{ gridTemplateColumns: "1fr 60px" }}>
          <div className="min-w-0">
            <div className="text-[12px] text-ipl-ink truncate">{r.venue}</div>
            <div className="h-1.5 rounded-full overflow-hidden mt-1" style={{ background: "var(--color-ipl-line2)" }}>
              <div className="h-full" style={{ width: `${(r.matches / max) * 100}%`, background: color }} />
            </div>
          </div>
          <div className="text-right font-mono text-[12px] text-ipl-ink">
            {r.matches}
            <span className="text-ipl-sub text-[10px] ml-0.5">m</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Shared ─────────────────────────────────────────────────────────── */

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-ipl-sub text-[12px] py-4 text-center">{children}</div>;
}
