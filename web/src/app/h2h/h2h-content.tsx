"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePlayerNames } from "@/lib/player-names";
import {
  canonicalTeam,
  teamAliases,
  teamColor,
  teamInfo,
  teamShort,
} from "@/lib/teams";
import { canonicalVenue, venueStadium } from "@/lib/venues";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/card";

const CURRENT_TEAMS = [
  "Chennai Super Kings",
  "Mumbai Indians",
  "Royal Challengers Bengaluru",
  "Kolkata Knight Riders",
  "Rajasthan Royals",
  "Sunrisers Hyderabad",
  "Delhi Capitals",
  "Punjab Kings",
  "Gujarat Titans",
  "Lucknow Super Giants",
];

const PAST_TEAMS = [
  "Deccan Chargers",
  "Pune Warriors",
  "Rising Pune Supergiant",
  "Gujarat Lions",
  "Kochi Tuskers Kerala",
];

const DEFAULT_A = "Chennai Super Kings";
const DEFAULT_B = "Mumbai Indians";

type SummaryRow = {
  meetings: number;
  a_wins: number;
  b_wins: number;
  ties: number;
  no_results: number;
  a_toss: number;
  b_toss: number;
  a_batfirst_wins: number;
  b_batfirst_wins: number;
};

type SideAgg = {
  side: "A" | "B";
  highest: number;
  avg_score: number;
  avg_boundaries: number;
  avg_sixes: number;
  total_dots: number;
  total_balls: number;
};

type VenueSeasonRow = {
  season: number;
  venue: string;
  meetings: number;
  a_wins: number;
  b_wins: number;
};

type SeasonRow = {
  season: number;
  meetings: number;
  a_wins: number;
  b_wins: number;
};

type VenueRow = {
  venue: string;
  meetings: number;
  a_wins: number;
  b_wins: number;
};

type TopBatRow = {
  batter: string;
  side: "A" | "B";
  runs: number;
  innings: number;
};

type TopBowlRow = {
  bowler: string;
  side: "A" | "B";
  wickets: number;
  innings: number;
};

type MarginRow = {
  season: number;
  venue: string | null;
  winner: string;
  loser: string;
  win_by_runs: number;
  win_by_wickets: number;
  cricsheet_match_id: number;
  balls_remaining: number | null;
};

type PhaseRow = {
  side: "A" | "B";
  phase: "powerplay" | "middle" | "death";
  runs: number;
  legal_balls: number;
  wickets: number;
  innings: number;
};

export function H2HContent() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const a = params.get("team1") ?? DEFAULT_A;
  const b = params.get("team2") ?? DEFAULT_B;

  function setTeam(slot: "team1" | "team2", value: string) {
    const sp = new URLSearchParams(params.toString());
    sp.set(slot, value);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  }

  function swap() {
    const sp = new URLSearchParams(params.toString());
    sp.set("team1", b);
    sp.set("team2", a);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  }

  const aAliases = sqlList(teamAliases(a));
  const bAliases = sqlList(teamAliases(b));

  // Every distinct (team_1, team_2) pair ever recorded — used to gate the
  // pickers so users can't choose a fixture that's never been played
  // (e.g. Kochi Tuskers vs Gujarat Titans never overlapped).
  const opponentsQ = useDuckQuery<{ team_1: string; team_2: string }>(
    `SELECT DISTINCT team_1, team_2 FROM matches
     WHERE team_1 IS NOT NULL AND team_2 IS NOT NULL`,
  );

  // Single summary row: total meetings, wins per side, ties/NRs, plus toss
  // counts and bat-first wins. The (team_1 IN A AND team_2 IN B) OR (mirror)
  // filter is the canonical "this match is between these two clubs" predicate
  // that gets used by almost every query on this page.
  const summaryQ = useDuckQuery<SummaryRow>(
    `WITH h AS (
        SELECT m.* FROM matches m
        WHERE (m.team_1 IN (${aAliases}) AND m.team_2 IN (${bAliases}))
           OR (m.team_1 IN (${bAliases}) AND m.team_2 IN (${aAliases}))
      )
      SELECT
        CAST(COUNT(*) AS BIGINT) AS meetings,
        CAST(SUM(CASE WHEN winner IN (${aAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS a_wins,
        CAST(SUM(CASE WHEN winner IN (${bAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS b_wins,
        CAST(SUM(CASE WHEN COALESCE(result, '') = 'tie'       THEN 1 ELSE 0 END) AS BIGINT) AS ties,
        CAST(SUM(CASE WHEN COALESCE(result, '') = 'no result' THEN 1 ELSE 0 END) AS BIGINT) AS no_results,
        CAST(SUM(CASE WHEN toss_winner IN (${aAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS a_toss,
        CAST(SUM(CASE WHEN toss_winner IN (${bAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS b_toss,
        CAST(SUM(CASE WHEN team_1 IN (${aAliases}) AND winner = team_1 THEN 1
                      WHEN team_2 IN (${aAliases}) AND winner = team_2 AND
                           COALESCE(win_by_runs, 0) > 0 THEN 1
                      ELSE 0 END) AS BIGINT) AS a_batfirst_wins,
        CAST(SUM(CASE WHEN team_1 IN (${bAliases}) AND winner = team_1 THEN 1
                      WHEN team_2 IN (${bAliases}) AND winner = team_2 AND
                           COALESCE(win_by_runs, 0) > 0 THEN 1
                      ELSE 0 END) AS BIGINT) AS b_batfirst_wins
      FROM h`,
  );

  // Per-innings aggregates over every meeting → max + averages per side. Side
  // (A vs B) collapses both canonical and aliased team names down to a single
  // bucket so "Royal Challengers Bangalore" and "…Bengaluru" don't split.
  const sideQ = useDuckQuery<SideAgg>(
    `WITH h AS (
        SELECT season, match_number FROM matches
        WHERE (team_1 IN (${aAliases}) AND team_2 IN (${bAliases}))
           OR (team_1 IN (${bAliases}) AND team_2 IN (${aAliases}))
      ),
      innings AS (
        SELECT
          CASE WHEN bbb.team IN (${aAliases}) THEN 'A' ELSE 'B' END AS side,
          bbb.season, bbb.match_number, bbb.innings,
          SUM(bbb.total_runs) AS runs,
          SUM(CASE WHEN COALESCE(bbb.wides,0)=0 AND COALESCE(bbb.noballs,0)=0 THEN 1 ELSE 0 END) AS balls,
          SUM(CASE WHEN bbb.batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
          SUM(CASE WHEN bbb.batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
          SUM(CASE WHEN bbb.total_runs = 0 AND COALESCE(bbb.wides,0)=0 AND COALESCE(bbb.noballs,0)=0
                   THEN 1 ELSE 0 END) AS dots
        FROM ball_by_ball bbb
        JOIN h ON bbb.season = h.season AND bbb.match_number = h.match_number
        WHERE bbb.team IN (${aAliases}) OR bbb.team IN (${bAliases})
        GROUP BY side, bbb.season, bbb.match_number, bbb.innings
      )
      SELECT
        side,
        CAST(MAX(runs) AS BIGINT) AS highest,
        AVG(runs) AS avg_score,
        AVG(fours + sixes) AS avg_boundaries,
        AVG(sixes) AS avg_sixes,
        CAST(SUM(dots) AS BIGINT) AS total_dots,
        CAST(SUM(balls) AS BIGINT) AS total_balls
      FROM innings
      GROUP BY side`,
  );

  // Meetings keyed by (season, venue) — single source for both per-season and
  // per-venue rollups and for the venue×season matrix that crosses them.
  const venueSeasonQ = useDuckQuery<VenueSeasonRow>(
    `SELECT
        CAST(season AS BIGINT) AS season,
        COALESCE(venue, '') AS venue,
        CAST(COUNT(*) AS BIGINT) AS meetings,
        CAST(SUM(CASE WHEN winner IN (${aAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS a_wins,
        CAST(SUM(CASE WHEN winner IN (${bAliases}) THEN 1 ELSE 0 END) AS BIGINT) AS b_wins
     FROM matches
     WHERE (team_1 IN (${aAliases}) AND team_2 IN (${bAliases}))
        OR (team_1 IN (${bAliases}) AND team_2 IN (${aAliases}))
     GROUP BY season, venue`,
  );

  // Top scorers and wicket-takers across the fixture — 4 of each, the design
  // grids them as a 2-up of 4-up tiles ("ICONS · THIS FIXTURE").
  const topBatQ = useDuckQuery<TopBatRow>(
    `SELECT
        bs.batter,
        CASE WHEN bs.team IN (${aAliases}) THEN 'A' ELSE 'B' END AS side,
        CAST(SUM(bs.runs) AS BIGINT) AS runs,
        CAST(COUNT(*) AS BIGINT) AS innings
     FROM batting_scorecard bs
     JOIN matches m ON bs.season = m.season AND bs.match_number = m.match_number
     WHERE bs.batter IS NOT NULL
       AND (bs.team IN (${aAliases}) OR bs.team IN (${bAliases}))
       AND ((m.team_1 IN (${aAliases}) AND m.team_2 IN (${bAliases}))
         OR (m.team_1 IN (${bAliases}) AND m.team_2 IN (${aAliases})))
     GROUP BY bs.batter, side
     ORDER BY runs DESC
     LIMIT 4`,
  );

  const topBowlQ = useDuckQuery<TopBowlRow>(
    `SELECT
        bs.bowler,
        CASE WHEN bs.team IN (${aAliases}) THEN 'A' ELSE 'B' END AS side,
        CAST(SUM(bs.wickets) AS BIGINT) AS wickets,
        CAST(COUNT(*) AS BIGINT) AS innings
     FROM bowling_scorecard bs
     JOIN matches m ON bs.season = m.season AND bs.match_number = m.match_number
     WHERE bs.bowler IS NOT NULL
       AND (bs.team IN (${aAliases}) OR bs.team IN (${bAliases}))
       AND ((m.team_1 IN (${aAliases}) AND m.team_2 IN (${bAliases}))
         OR (m.team_1 IN (${bAliases}) AND m.team_2 IN (${aAliases})))
     GROUP BY bs.bowler, side
     ORDER BY wickets DESC
     LIMIT 4`,
  );

  // Every decided meeting with its margin. The page partitions this into
  // "closest finishes" and "biggest wins" in JS so a single small query
  // serves both lists without re-fetching.
  // Chase margin → balls remaining = (target_overs · 6) − balls used in the
  // chase. team_2_overs is stored in cricket notation ("18.4" = 18 overs +
  // 4 balls), so we split the floor/decimal parts before converting to
  // balls. target_overs is NULL for full-length matches; default it to 20.
  const marginsQ = useDuckQuery<MarginRow>(
    `SELECT
        CAST(season AS BIGINT) AS season,
        venue,
        winner,
        CASE WHEN winner = team_1 THEN team_2 ELSE team_1 END AS loser,
        CAST(COALESCE(win_by_runs, 0) AS BIGINT) AS win_by_runs,
        CAST(COALESCE(win_by_wickets, 0) AS BIGINT) AS win_by_wickets,
        CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
        CASE WHEN COALESCE(win_by_wickets, 0) > 0 AND team_2_overs IS NOT NULL THEN
          CAST(COALESCE(target_overs, 20) * 6 AS BIGINT)
          - (CAST(FLOOR(team_2_overs) AS BIGINT) * 6
             + CAST(ROUND((team_2_overs - FLOOR(team_2_overs)) * 10) AS BIGINT))
        ELSE NULL END AS balls_remaining
     FROM matches
     WHERE winner IS NOT NULL
       AND COALESCE(result, '') NOT IN ('no result', 'tie')
       AND ((team_1 IN (${aAliases}) AND team_2 IN (${bAliases}))
         OR (team_1 IN (${bAliases}) AND team_2 IN (${aAliases})))`,
  );

  // Phase-of-innings totals per side. Inner CTE rolls deliveries up to one
  // row per (innings, phase, side); the outer query sums across meetings so
  // we can render rate-per-over and wickets-per-innings for each phase.
  const phaseQ = useDuckQuery<PhaseRow>(
    `WITH h AS (
        SELECT season, match_number FROM matches
        WHERE (team_1 IN (${aAliases}) AND team_2 IN (${bAliases}))
           OR (team_1 IN (${bAliases}) AND team_2 IN (${aAliases}))
      ),
      inn AS (
        SELECT
          CASE WHEN bbb.team IN (${aAliases}) THEN 'A' ELSE 'B' END AS side,
          bbb.phase,
          bbb.season, bbb.match_number, bbb.innings,
          SUM(bbb.total_runs) AS runs,
          SUM(CASE WHEN COALESCE(bbb.wides,0)=0 AND COALESCE(bbb.noballs,0)=0 THEN 1 ELSE 0 END) AS legal_balls,
          SUM(CASE WHEN bbb.is_wicket THEN 1 ELSE 0 END) AS wickets
        FROM ball_by_ball bbb
        JOIN h ON bbb.season = h.season AND bbb.match_number = h.match_number
        WHERE bbb.team IN (${aAliases}) OR bbb.team IN (${bAliases})
        GROUP BY side, bbb.phase, bbb.season, bbb.match_number, bbb.innings
      )
      SELECT
        side, phase,
        CAST(SUM(runs) AS BIGINT) AS runs,
        CAST(SUM(legal_balls) AS BIGINT) AS legal_balls,
        CAST(SUM(wickets) AS BIGINT) AS wickets,
        CAST(COUNT(*) AS BIGINT) AS innings
      FROM inn
      GROUP BY side, phase`,
  );

  const summary = summaryQ.status === "success" ? summaryQ.data[0] : null;
  const sides = sideQ.status === "success" ? sideQ.data : [];
  const venueSeasonRaw = venueSeasonQ.status === "success" ? venueSeasonQ.data : [];
  const margins = marginsQ.status === "success" ? marginsQ.data : [];
  const phases = phaseQ.status === "success" ? phaseQ.data : [];

  const sideAgg = useMemo(() => {
    const map: Record<"A" | "B", SideAgg | null> = { A: null, B: null };
    for (const s of sides) map[s.side] = s;
    return map;
  }, [sides]);

  // Canonical-team adjacency: every team → set of canonical opponents it has
  // actually faced. Used by the pickers to disable impossible pairings.
  const opponentsMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (opponentsQ.status !== "success") return map;
    for (const r of opponentsQ.data) {
      const t1 = canonicalTeam(r.team_1);
      const t2 = canonicalTeam(r.team_2);
      if (!map.has(t1)) map.set(t1, new Set());
      if (!map.has(t2)) map.set(t2, new Set());
      map.get(t1)!.add(t2);
      map.get(t2)!.add(t1);
    }
    return map;
  }, [opponentsQ.status, opponentsQ.data]);

  // Each picker is filtered by the OTHER pick's opponent set, so changing
  // Team A constrains Team B to teams that have actually played A, and vice
  // versa. `null` while the query is loading → no filtering yet.
  const opponentsForA =
    opponentsQ.status === "success"
      ? opponentsMap.get(canonicalTeam(b)) ?? new Set<string>()
      : null;
  const opponentsForB =
    opponentsQ.status === "success"
      ? opponentsMap.get(canonicalTeam(a)) ?? new Set<string>()
      : null;

  // Per-season totals derived from the (season, venue) query so we share one
  // round-trip with the venue rollup.
  const seasons = useMemo(() => {
    const map = new Map<number, SeasonRow>();
    for (const r of venueSeasonRaw) {
      const cur = map.get(r.season);
      if (cur) {
        cur.meetings += r.meetings;
        cur.a_wins += r.a_wins;
        cur.b_wins += r.b_wins;
      } else {
        map.set(r.season, {
          season: r.season,
          meetings: r.meetings,
          a_wins: r.a_wins,
          b_wins: r.b_wins,
        });
      }
    }
    return Array.from(map.values()).sort((p, q) => p.season - q.season);
  }, [venueSeasonRaw]);

  // Per-venue totals with alias collapse ("Wankhede" vs "Wankhede Stadium,
  // Mumbai" map to a single canonical row).
  const venues = useMemo(() => {
    const map = new Map<string, VenueRow>();
    for (const r of venueSeasonRaw) {
      const venue = canonicalVenue(r.venue ?? "");
      if (!venue) continue;
      const cur = map.get(venue);
      if (cur) {
        cur.meetings += r.meetings;
        cur.a_wins += r.a_wins;
        cur.b_wins += r.b_wins;
      } else {
        map.set(venue, {
          venue,
          meetings: r.meetings,
          a_wins: r.a_wins,
          b_wins: r.b_wins,
        });
      }
    }
    return Array.from(map.values()).sort((p, q) => q.meetings - p.meetings);
  }, [venueSeasonRaw]);

  // Closest & biggest finishes — unified "blowout" score where 0 = nail-biter
  // and large = one-sided. Run wins score = runs margin. Chase wins score by
  // balls remaining + a small wickets-in-hand factor, so a 10-wkt chase with
  // 60 balls left blows out a 1-wkt last-ball thriller. Falls back to a
  // wickets-only estimate if `balls_remaining` is missing.
  const { closest, biggest } = useMemo(() => {
    const scored = margins
      .map((m) => {
        let blowout: number;
        if (m.win_by_runs > 0) {
          blowout = m.win_by_runs;
        } else if (m.win_by_wickets > 0) {
          const balls = m.balls_remaining ?? m.win_by_wickets * 12;
          blowout = balls + m.win_by_wickets * 3;
        } else {
          blowout = NaN;
        }
        return { ...m, blowout };
      })
      .filter((m) => Number.isFinite(m.blowout));
    const byTight = [...scored].sort((p, q) => p.blowout - q.blowout);
    const byBig = [...scored].sort((p, q) => q.blowout - p.blowout);
    return {
      closest: byTight.slice(0, 3),
      biggest: byBig.slice(0, 3),
    };
  }, [margins]);

  // Reshape phase rows from [side, phase] → side-keyed lookup so the strip
  // can render A / B rows side-by-side without nested filters.
  const phaseBySide = useMemo(() => {
    const empty: Record<"powerplay" | "middle" | "death", PhaseRow | null> = {
      powerplay: null,
      middle: null,
      death: null,
    };
    const map: Record<"A" | "B", typeof empty> = {
      A: { ...empty },
      B: { ...empty },
    };
    for (const p of phases) {
      if (p.phase in map[p.side]) map[p.side][p.phase] = p;
    }
    return map;
  }, [phases]);

  return (
    <div>
      <TeamPickers
        a={a}
        b={b}
        setTeam={setTeam}
        swap={swap}
        opponentsForA={opponentsForA}
        opponentsForB={opponentsForB}
      />
      <SplitHero a={a} b={b} summary={summary} />
      <CompareCard
        a={a}
        b={b}
        summary={summary}
        aAgg={sideAgg.A}
        bAgg={sideAgg.B}
        phaseBySide={phaseBySide}
      />
      <div className="mt-3.5">
        <Card
          kicker="MEETINGS · THIS FIXTURE"
          title="Season by season · venue by venue"
          padded
        >
          {venueSeasonQ.status === "loading" && <LoadingCell />}
          {venueSeasonQ.status === "error" && <ErrorBlock message={venueSeasonQ.error.message} />}
          {venueSeasonQ.status === "success" && seasons.length === 0 && venues.length === 0 && (
            <EmptyCell />
          )}
          {venueSeasonQ.status === "success" && (seasons.length > 0 || venues.length > 0) && (
            <>
              <div
                className="grid gap-6"
                style={{ gridTemplateColumns: "1.2fr 1fr" }}
              >
                <div>
                  <SectionLabel>Season by season</SectionLabel>
                  <SeasonMeetings rows={seasons} a={a} b={b} />
                </div>
                <div className="border-l border-ipl-line pl-6">
                  <SectionLabel>By venue</SectionLabel>
                  <VenueBreakdown rows={venues} a={a} b={b} />
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[10px] text-ipl-sub mt-4 pt-3 border-t border-ipl-line">
                <Swatch color={teamColor(a)} label={teamShort(a)} />
                <Swatch color={teamColor(b)} label={teamShort(b)} />
                <Swatch color="var(--color-ipl-soft)" label="No result / tie" />
              </div>
            </>
          )}
        </Card>
      </div>
      <div
        className="grid gap-3.5 mt-3.5 items-start"
        style={{ gridTemplateColumns: "1.2fr 1fr" }}
      >
        <Card kicker="ICONS · THIS FIXTURE" title="Top scorers + wicket-takers" padded>
          <Icons
            batting={topBatQ.status === "success" ? topBatQ.data : []}
            bowling={topBowlQ.status === "success" ? topBowlQ.data : []}
            a={a}
            b={b}
            loading={topBatQ.status === "loading" || topBowlQ.status === "loading"}
          />
        </Card>
        <Card kicker="NOTABLE MARGINS" title="Closest finishes & biggest wins" padded>
          {marginsQ.status === "loading" && <LoadingCell />}
          {marginsQ.status === "error" && <ErrorBlock message={marginsQ.error.message} />}
          {marginsQ.status === "success" && closest.length === 0 && biggest.length === 0 && (
            <EmptyCell />
          )}
          {marginsQ.status === "success" && (closest.length > 0 || biggest.length > 0) && (
            <MarginsCard closest={closest} biggest={biggest} />
          )}
        </Card>
      </div>
    </div>
  );
}

/* ── Pickers ─────────────────────────────────────────────────────────── */

function TeamPickers({
  a,
  b,
  setTeam,
  swap,
  opponentsForA,
  opponentsForB,
}: {
  a: string;
  b: string;
  setTeam: (slot: "team1" | "team2", value: string) => void;
  swap: () => void;
  opponentsForA: Set<string> | null;
  opponentsForB: Set<string> | null;
}) {
  return (
    <div className="flex items-center gap-2.5 mb-3.5 text-[12px]">
      <PickerSelect
        label="Team A"
        value={a}
        onChange={(v) => setTeam("team1", v)}
        exclude={b}
        playable={opponentsForA}
      />
      <button
        type="button"
        onClick={swap}
        title="Swap teams"
        className="text-[11px] font-semibold px-2.5 py-[5px] rounded-md border border-ipl-line bg-ipl-surface text-ipl-ink hover:border-ipl-soft"
      >
        ⇄ Swap
      </button>
      <PickerSelect
        label="Team B"
        value={b}
        onChange={(v) => setTeam("team2", v)}
        exclude={a}
        playable={opponentsForB}
      />
    </div>
  );
}

function PickerSelect({
  label,
  value,
  onChange,
  exclude,
  playable,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  exclude: string;
  /** Canonical-team set this picker is allowed to land on — null while the
   *  has-played query is still loading (no filtering applied). */
  playable: Set<string> | null;
}) {
  const excludeCanon = canonicalTeam(exclude);
  const isDisabled = (team: string) => {
    const canon = canonicalTeam(team);
    if (canon === excludeCanon) return true;
    if (playable && !playable.has(canon)) return true;
    return false;
  };

  const renderOption = (t: string) => (
    <option key={t} value={t} disabled={isDisabled(t)}>
      {teamShort(t)} · {t}
      {playable && !playable.has(canonicalTeam(t)) ? " — no meetings" : ""}
    </option>
  );

  return (
    <label className="flex items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-[0.08em] text-ipl-sub font-semibold">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono border border-ipl-line rounded-md px-2 py-[5px] bg-ipl-surface text-ipl-ink text-[12px] focus:outline-none focus:border-ipl-accent"
      >
        <optgroup label="Current franchises">
          {CURRENT_TEAMS.map(renderOption)}
        </optgroup>
        <optgroup label="Past franchises">
          {PAST_TEAMS.map(renderOption)}
        </optgroup>
      </select>
    </label>
  );
}

/* ── Hero: split-screen ──────────────────────────────────────────────── */

function SplitHero({
  a,
  b,
  summary,
}: {
  a: string;
  b: string;
  summary: SummaryRow | null;
}) {
  const aInfo = teamInfo(a);
  const bInfo = teamInfo(b);
  const meetings = summary?.meetings ?? 0;
  const aPct =
    meetings > 0 && summary
      ? (summary.a_wins / meetings) * 100
      : null;
  const bPct =
    meetings > 0 && summary
      ? (summary.b_wins / meetings) * 100
      : null;
  return (
    <div
      className="grid border border-ipl-line rounded-[14px] overflow-hidden mb-3.5"
      style={{ gridTemplateColumns: "1fr 1fr" }}
    >
      <SplitSide team={a} info={aInfo} wins={summary?.a_wins} pct={aPct} />
      <SplitSide
        team={b}
        info={bInfo}
        wins={summary?.b_wins}
        pct={bPct}
        right
      />
    </div>
  );
}

function SplitSide({
  team,
  info,
  wins,
  pct,
  right,
}: {
  team: string;
  info: ReturnType<typeof teamInfo>;
  wins: number | undefined;
  pct: number | null;
  right?: boolean;
}) {
  return (
    <div
      className="relative p-6 overflow-hidden"
      style={{
        background: info.color,
        color: info.ink,
        textAlign: right ? "right" : "left",
      }}
    >
      <div className="font-mono font-bold text-[88px] leading-[0.85] tracking-[-0.04em] opacity-95">
        {wins != null ? wins : "—"}
      </div>
      <div
        className="text-[13px] mt-1 font-semibold tracking-[0.08em]"
        style={{ opacity: 0.7 }}
      >
        WINS{pct != null ? ` · ${pct.toFixed(1)}%` : ""}
      </div>
      <div className="mt-4">
        <div
          className="flex items-center gap-2 mb-1"
          style={{
            justifyContent: right ? "flex-end" : "flex-start",
          }}
        >
          <TeamBadge team={team} size={28} />
          <div
            className="text-[11px] font-semibold tracking-[0.08em]"
            style={{ opacity: 0.7 }}
          >
            {teamShort(team)}
          </div>
        </div>
        <div className="text-[26px] font-bold leading-none tracking-[-0.4px]">
          {team}
        </div>
      </div>
    </div>
  );
}

/* ── Compare bars ────────────────────────────────────────────────────── */

function CompareCard({
  a,
  b,
  summary,
  aAgg,
  bAgg,
  phaseBySide,
}: {
  a: string;
  b: string;
  summary: SummaryRow | null;
  aAgg: SideAgg | null;
  bAgg: SideAgg | null;
  phaseBySide: Record<"A" | "B", Record<(typeof PHASE_KEYS)[number], PhaseRow | null>>;
}) {
  const aColor = teamColor(a);
  const bColor = teamColor(b);
  const dotPct = (agg: SideAgg | null) =>
    agg && agg.total_balls > 0 ? (agg.total_dots / agg.total_balls) * 100 : null;
  const rpoFor = (side: "A" | "B", phase: (typeof PHASE_KEYS)[number]) => {
    const p = phaseBySide[side][phase];
    if (!p || p.legal_balls === 0) return null;
    return round2((p.runs / p.legal_balls) * 6);
  };

  const rows: CompareRowData[] = [
    {
      label: "Wins",
      av: summary?.a_wins ?? null,
      bv: summary?.b_wins ?? null,
    },
    {
      label: "Highest total",
      av: aAgg?.highest ?? null,
      bv: bAgg?.highest ?? null,
    },
    {
      label: "Avg score",
      av: round1(aAgg?.avg_score),
      bv: round1(bAgg?.avg_score),
    },
    {
      label: "Boundaries / inn",
      av: round1(aAgg?.avg_boundaries),
      bv: round1(bAgg?.avg_boundaries),
    },
    {
      label: "Sixes / inn",
      av: round1(aAgg?.avg_sixes),
      bv: round1(bAgg?.avg_sixes),
    },
    {
      label: "Dot-ball",
      av: round1(dotPct(aAgg)),
      bv: round1(dotPct(bAgg)),
      unit: "%",
    },
    {
      label: "Toss won",
      av: summary?.a_toss ?? null,
      bv: summary?.b_toss ?? null,
    },
    {
      label: "Bat-first wins",
      av: summary?.a_batfirst_wins ?? null,
      bv: summary?.b_batfirst_wins ?? null,
    },
    {
      label: "Powerplay RPO",
      av: rpoFor("A", "powerplay"),
      bv: rpoFor("B", "powerplay"),
    },
    {
      label: "Middle RPO",
      av: rpoFor("A", "middle"),
      bv: rpoFor("B", "middle"),
    },
    {
      label: "Death RPO",
      av: rpoFor("A", "death"),
      bv: rpoFor("B", "death"),
    },
  ];

  return (
    <Card
      kicker={`HEAD-TO-HEAD · ${summary?.meetings ?? 0} MATCHES`}
      title="Stat-by-stat"
      padded
    >
      <div className="flex flex-col gap-3">
        {rows.map((r) => (
          <CompareRow
            key={r.label}
            row={r}
            aColor={aColor}
            bColor={bColor}
          />
        ))}
      </div>
    </Card>
  );
}

type CompareRowData = {
  label: string;
  av: number | null;
  bv: number | null;
  unit?: string;
};

function CompareRow({
  row,
  aColor,
  bColor,
}: {
  row: CompareRowData;
  aColor: string;
  bColor: string;
}) {
  const av = row.av ?? 0;
  const bv = row.bv ?? 0;
  // Leader always renders at the cap (BAR_MAX); trailer shrinks relative to
  // the leader. The ^1.6 curve amplifies small gaps so 20 vs 21 reads as a
  // visible shortfall instead of "identical bars". Pixel widths keep the cards
  // compact regardless of viewport width.
  const BAR_MAX = 200;
  const max = Math.max(av, bv);
  const curve = (r: number) => Math.pow(r, 1.6);
  const aPx = max > 0 ? curve(av / max) * BAR_MAX : BAR_MAX;
  const bPx = max > 0 ? curve(bv / max) * BAR_MAX : BAR_MAX;

  const hasBoth = row.av != null && row.bv != null;
  const aLeads = hasBoth && row.av! > row.bv!;
  const bLeads = hasBoth && row.bv! > row.av!;

  const aBarOpacity = bLeads ? 0.32 : 1;
  const bBarOpacity = aLeads ? 0.32 : 1;
  const aTextClass = bLeads ? "text-ipl-sub" : "text-ipl-ink";
  const bTextClass = aLeads ? "text-ipl-sub" : "text-ipl-ink";

  return (
    <div
      className="grid items-center gap-3 text-[12px]"
      style={{ gridTemplateColumns: "1fr 120px 1fr" }}
    >
      {/* Left = team A: number then bar, anchored to right edge */}
      <div className="flex items-center justify-end gap-2">
        <span className={`font-mono font-bold text-[14px] ${aTextClass}`}>
          {row.av != null ? `${row.av}${row.unit ?? ""}` : "—"}
        </span>
        <div
          className="h-2.5 rounded-sm transition-opacity"
          style={{
            width: `${aPx}px`,
            background: aColor,
            opacity: aBarOpacity,
            boxShadow: aLeads ? `0 0 0 1px ${aColor}` : undefined,
          }}
        />
      </div>
      <div className="text-center text-[10px] tracking-[0.08em] text-ipl-sub font-semibold uppercase">
        {row.label}
      </div>
      {/* Right = team B: bar then number */}
      <div className="flex items-center gap-2">
        <div
          className="h-2.5 rounded-sm transition-opacity"
          style={{
            width: `${bPx}px`,
            background: bColor,
            opacity: bBarOpacity,
            boxShadow: bLeads ? `0 0 0 1px ${bColor}` : undefined,
          }}
        />
        <span className={`font-mono font-bold text-[14px] ${bTextClass}`}>
          {row.bv != null ? `${row.bv}${row.unit ?? ""}` : "—"}
        </span>
      </div>
    </div>
  );
}

/* ── Phase keys (consumed by CompareCard) ────────────────────────────── */

const PHASE_KEYS = ["powerplay", "middle", "death"] as const;

/* ── Season meetings ─────────────────────────────────────────────────── */

function SeasonMeetings({
  rows,
  a,
  b,
}: {
  rows: SeasonRow[];
  a: string;
  b: string;
}) {
  const aColor = teamColor(a);
  const bColor = teamColor(b);
  const maxMeetings = Math.max(...rows.map((r) => r.meetings), 1);
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((r) => {
        const aShare = r.meetings > 0 ? (r.a_wins / r.meetings) * 100 : 0;
        const bShare = r.meetings > 0 ? (r.b_wins / r.meetings) * 100 : 0;
        const draws = 100 - aShare - bShare;
        return (
          <div
            key={r.season}
            className="grid items-center gap-2 text-[11px]"
            style={{ gridTemplateColumns: "44px 1fr 56px" }}
          >
            <span className="font-mono text-ipl-sub">{r.season}</span>
            <div
              className="h-3 rounded-sm overflow-hidden bg-ipl-line2 flex"
              style={{ width: `${(r.meetings / maxMeetings) * 100}%`, minWidth: 40 }}
            >
              <div style={{ width: `${aShare}%`, background: aColor }} />
              <div
                style={{ width: `${draws}%`, background: "var(--color-ipl-soft)" }}
              />
              <div style={{ width: `${bShare}%`, background: bColor }} />
            </div>
            <span className="font-mono text-right text-ipl-sub">
              {r.a_wins}–{r.b_wins}
              {r.meetings > r.a_wins + r.b_wins
                ? ` (${r.meetings - r.a_wins - r.b_wins})`
                : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ── Venue breakdown ─────────────────────────────────────────────────── */

function VenueBreakdown({
  rows,
  a,
  b,
}: {
  rows: VenueRow[];
  a: string;
  b: string;
}) {
  const aColor = teamColor(a);
  const bColor = teamColor(b);
  const top = rows.slice(0, 8);
  const maxMeetings = Math.max(...top.map((r) => r.meetings), 1);
  return (
    <div className="flex flex-col gap-1.5">
      {top.map((r) => {
        const aShare = r.meetings > 0 ? (r.a_wins / r.meetings) * 100 : 0;
        const bShare = r.meetings > 0 ? (r.b_wins / r.meetings) * 100 : 0;
        const draws = 100 - aShare - bShare;
        return (
          <div
            key={r.venue}
            className="grid items-center gap-2 text-[11px]"
            style={{ gridTemplateColumns: "1fr 70px 60px" }}
          >
            <span className="truncate text-ipl-ink" title={r.venue}>
              {venueStadium(r.venue)}
            </span>
            <div
              className="h-3 rounded-sm overflow-hidden bg-ipl-line2 flex"
              style={{ width: `${(r.meetings / maxMeetings) * 100}%`, minWidth: 30 }}
              title={`${r.a_wins}–${r.b_wins} (${r.meetings} mts)`}
            >
              <div style={{ width: `${aShare}%`, background: aColor }} />
              <div
                style={{ width: `${draws}%`, background: "var(--color-ipl-soft)" }}
              />
              <div style={{ width: `${bShare}%`, background: bColor }} />
            </div>
            <span className="font-mono text-right text-ipl-sub">
              {r.a_wins}–{r.b_wins}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}

/* ── Notable margins: closest finishes + biggest wins ────────────────── */

function MarginsCard({
  closest,
  biggest,
}: {
  closest: MarginRow[];
  biggest: MarginRow[];
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <MarginsSection label="Closest finishes" rows={closest} />
      <MarginsSection label="Biggest wins" rows={biggest} />
    </div>
  );
}

function MarginsSection({ label, rows }: { label: string; rows: MarginRow[] }) {
  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      <div className="flex flex-col gap-[2px]">
        {rows.map((r, i) => (
          <Link
            key={`${label}-${i}-${r.season}-${r.winner}`}
            href={`/match/${r.cricsheet_match_id}`}
            className="grid items-center gap-2 text-[11px] rounded-md px-1.5 py-1 -mx-1.5 hover:bg-ipl-line2 transition-colors"
            style={{ gridTemplateColumns: "44px 16px minmax(0, 1fr) minmax(0, auto)" }}
          >
            <span className="font-mono text-ipl-sub">{r.season}</span>
            <TeamBadge team={canonicalTeam(r.winner)} size={16} season={r.season} />
            <span className="truncate text-ipl-ink">
              <span className="font-semibold">{teamShort(canonicalTeam(r.winner))}</span>
              <span className="text-ipl-sub"> beat </span>
              <span>{teamShort(canonicalTeam(r.loser))}</span>
              <span className="text-ipl-sub"> by </span>
              <span className="font-mono font-semibold text-ipl-ink">
                {r.win_by_runs > 0
                  ? `${r.win_by_runs} runs`
                  : `${r.win_by_wickets} wickets${
                      r.balls_remaining != null
                        ? ` (${r.balls_remaining} ${r.balls_remaining === 1 ? "ball" : "balls"} left)`
                        : ""
                    }`}
              </span>
            </span>
            {r.venue ? (
              <span
                className="text-ipl-sub text-right truncate"
                title={r.venue}
                style={{ maxWidth: 220 }}
              >
                {venueStadium(r.venue)}
              </span>
            ) : (
              <span />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

/* ── Icons: top scorers + wicket-takers ──────────────────────────────── */

function Icons({
  batting,
  bowling,
  a,
  b,
  loading,
}: {
  batting: TopBatRow[];
  bowling: TopBowlRow[];
  a: string;
  b: string;
  loading: boolean;
}) {
  const { resolve } = usePlayerNames();
  if (loading) return <LoadingCell />;
  if (batting.length === 0 && bowling.length === 0) return <EmptyCell />;
  const teamFor = (side: "A" | "B") => (side === "A" ? a : b);
  return (
    <div>
      <SectionLabel>Top scorers</SectionLabel>
      <div className="grid grid-cols-2 gap-2">
        {batting.map((r) => (
          <IconTile
            key={`bat-${r.batter}`}
            playerKey={r.batter}
            displayName={resolve(r.batter)}
            team={teamFor(r.side)}
            value={r.runs.toLocaleString()}
            valueLabel={`runs · ${r.innings} mts`}
          />
        ))}
      </div>
      <div className="mt-3">
        <SectionLabel>Top wicket-takers</SectionLabel>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {bowling.map((r) => (
          <IconTile
            key={`bowl-${r.bowler}`}
            playerKey={r.bowler}
            displayName={resolve(r.bowler)}
            team={teamFor(r.side)}
            value={r.wickets.toString()}
            valueLabel={`wkts · ${r.innings} mts`}
          />
        ))}
      </div>
    </div>
  );
}

function IconTile({
  playerKey,
  displayName,
  team,
  value,
  valueLabel,
}: {
  playerKey: string;
  displayName: string;
  team: string;
  value: string;
  valueLabel: string;
}) {
  return (
    <Link
      href={`/player/${encodeURIComponent(playerKey)}`}
      className="rounded-[7px] p-2.5 hover:bg-ipl-line2 transition-colors block"
      style={{ background: "var(--color-ipl-bg)" }}
    >
      <div className="flex items-center gap-1.5 mb-1.5">
        <TeamBadge team={team} size={16} />
        <span className="text-[12px] font-semibold text-ipl-ink truncate">{displayName}</span>
      </div>
      <div className="font-mono font-semibold text-[18px] tracking-[-0.02em]">{value}</div>
      <div className="text-[10px] text-ipl-sub">{valueLabel}</div>
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] uppercase tracking-[0.08em] text-ipl-sub font-semibold mb-1.5">
      {children}
    </div>
  );
}

/* ── helpers ─────────────────────────────────────────────────────────── */

function LoadingCell() {
  return <div className="p-6 text-center text-ipl-sub text-sm">Loading…</div>;
}

function ErrorBlock({ message }: { message: string }) {
  return <pre className="p-3 text-ipl-neg text-xs whitespace-pre-wrap">{message}</pre>;
}

function EmptyCell() {
  return <div className="p-6 text-center text-ipl-sub text-sm">No meetings yet.</div>;
}

function round1(v: number | null | undefined): number | null {
  if (v == null) return null;
  return Math.round(v * 10) / 10;
}

function round2(v: number | null | undefined): number | null {
  if (v == null) return null;
  return Math.round(v * 100) / 100;
}

function sqlList(xs: string[]): string {
  return xs.map((s) => `'${s.replace(/'/g, "''")}'`).join(",");
}
