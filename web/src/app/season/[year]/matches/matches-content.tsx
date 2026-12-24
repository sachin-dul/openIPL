"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePlayerNames } from "@/lib/player-names";
import { canonicalTeam, teamShort } from "@/lib/teams";
import { matchHref } from "@/lib/match-href";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/card";
import { PageHead } from "@/components/page-head";

type MatchRow = {
  season: number;
  match_number: number;
  cricsheet_match_id: number | null;
  date: string;
  team_1: string;
  team_2: string;
  team_1_score: string | null;
  team_2_score: string | null;
  winner: string | null;
  result: string | null;
  win_by_runs: number;
  win_by_wickets: number;
  player_of_match: string | null;
  venue: string | null;
  match_stage: string | null;
};

type StageKind =
  | "league"
  | "semi_final"
  | "qualifier_1"
  | "eliminator"
  | "qualifier_2"
  | "third_place"
  | "final"
  | "other";

// Raw match_stage values across IPL history:
//   2008-2009 → "Semi Final" × 2, "Final"
//   2010      → "Semi Final" × 2, "3rd Place Play-Off", "Final"
//   2011-2012 → "Qualifier 1", "Qualifier 2", "Elimination Final", "Final"
//   2013+     → "Qualifier 1", "Qualifier 2", "Eliminator", "Final"
// Also tolerates legacy underscore forms like "qualifier_1".
function stageKind(raw: string | null | undefined): StageKind {
  const n = (raw ?? "").trim().toLowerCase();
  if (!n || n === "league") return "league";
  if (n.startsWith("qualifier 1") || n.startsWith("qualifier_1")) return "qualifier_1";
  if (n.startsWith("qualifier 2") || n.startsWith("qualifier_2")) return "qualifier_2";
  if (n.startsWith("elimin")) return "eliminator";
  if (n.startsWith("semi")) return "semi_final";
  if (n.includes("3rd") || n.includes("third place")) return "third_place";
  if (n === "final") return "final";
  return "other";
}

// Chronological order within a season. Final lives in its own section, so its
// rank only matters as a tiebreak. Playoffs render in descending order, so
// higher numbers appear first.
const STAGE_ORDER: Record<StageKind, number> = {
  league: 0,
  semi_final: 1,
  qualifier_1: 2,
  eliminator: 3,
  qualifier_2: 4,
  third_place: 5,
  final: 6,
  other: 0,
};

const STAGE_LABEL: Record<StageKind, string> = {
  league: "",
  semi_final: "Semi Final",
  qualifier_1: "Qualifier 1",
  eliminator: "Eliminator",
  qualifier_2: "Qualifier 2",
  third_place: "3rd Place Play-Off",
  final: "Final",
  other: "",
};

export function MatchesContent({ year }: { year: number }) {
  const q = useDuckQuery<MatchRow>(
    `SELECT
        CAST(season AS BIGINT)              AS season,
        CAST(match_number AS BIGINT)        AS match_number,
        CAST(cricsheet_match_id AS BIGINT)  AS cricsheet_match_id,
        CAST(date AS VARCHAR)               AS date,
        team_1, team_2,
        team_1_score, team_2_score,
        winner, result,
        CAST(COALESCE(win_by_runs, 0)    AS BIGINT) AS win_by_runs,
        CAST(COALESCE(win_by_wickets, 0) AS BIGINT) AS win_by_wickets,
        player_of_match, venue, match_stage
     FROM matches
     WHERE season = ${year}
     ORDER BY match_number DESC`,
  );

  const rows = q.status === "success" ? q.data : [];

  // Team + venue lists for the filter dropdowns — teams are canonicalised + sorted
  // by short code, venues are unique + alpha-sorted.
  const teams = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      set.add(canonicalTeam(r.team_1));
      set.add(canonicalTeam(r.team_2));
    }
    return Array.from(set).sort((a, b) => teamShort(a).localeCompare(teamShort(b)));
  }, [rows]);

  const venues = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) if (r.venue) set.add(r.venue);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const [teamFilter, setTeamFilter] = useState<string>("");
  const [venueFilter, setVenueFilter] = useState<string>("");

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (
        teamFilter &&
        canonicalTeam(r.team_1) !== teamFilter &&
        canonicalTeam(r.team_2) !== teamFilter
      )
        return false;
      if (venueFilter && r.venue !== venueFilter) return false;
      return true;
    });
  }, [rows, teamFilter, venueFilter]);

  // Buckets:
  //   Final           — its own section at the top
  //   Playoffs        — Q1/Eliminator/Q2 in tournament-descending order
  //   League by date  — Map<date, rows[]>, dates descending, rows within a date
  //                     ordered by match_number descending
  // This gives the page a reverse-chronological read: Final → Playoffs → today's
  // league fixtures → earlier ones.
  const sections = useMemo(() => {
    const finalRows: MatchRow[] = [];
    const playoffRows: MatchRow[] = [];
    const leagueByDate = new Map<string, MatchRow[]>();
    for (const r of filtered) {
      const k = stageKind(r.match_stage);
      if (k === "final") {
        finalRows.push(r);
      } else if (k === "league" || k === "other") {
        const arr = leagueByDate.get(r.date) ?? [];
        arr.push(r);
        leagueByDate.set(r.date, arr);
      } else {
        // semi_final | qualifier_1 | eliminator | qualifier_2 | third_place
        playoffRows.push(r);
      }
    }
    // Descending stage order, then descending match_number to disambiguate
    // duplicates (e.g. the two Semi Finals in 2008-2010 share a stage value).
    playoffRows.sort((a, b) => {
      const diff =
        STAGE_ORDER[stageKind(b.match_stage)] - STAGE_ORDER[stageKind(a.match_stage)];
      return diff !== 0 ? diff : b.match_number - a.match_number;
    });
    const leagueDates = Array.from(leagueByDate.keys()).sort((a, b) =>
      b.localeCompare(a),
    );
    for (const d of leagueDates) {
      leagueByDate.get(d)!.sort((a, b) => b.match_number - a.match_number);
    }
    return { finalRows, playoffRows, leagueDates, leagueByDate };
  }, [filtered]);

  const hasPlayoffsAbove =
    sections.finalRows.length > 0 || sections.playoffRows.length > 0;

  return (
    <div>
      <PageHead title={`IPL ${year} — Matches`} />

      <Card
        kicker={`${filtered.length} match${filtered.length === 1 ? "" : "es"}`}
        title="Season schedule"
        padded={false}
        action={
          teams.length > 0 || venues.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 w-full sm:w-auto">
              {teams.length > 0 && (
                <TeamFilter
                  teams={teams}
                  value={teamFilter}
                  onChange={setTeamFilter}
                />
              )}
              {venues.length > 0 && (
                <VenueFilter
                  venues={venues}
                  value={venueFilter}
                  onChange={setVenueFilter}
                />
              )}
            </div>
          ) : null
        }
      >
        {q.status === "loading" && <LoadingCell />}
        {q.status === "error" && <ErrorCell message={q.error.message} />}
        {q.status === "success" && filtered.length === 0 && (
          <div className="p-6 text-center text-ipl-sub text-sm">
            No matches{teamFilter ? " for this team" : ""} yet.
          </div>
        )}
        {q.status === "success" && filtered.length > 0 && (
          <div>
            <ColumnHeader />
            {sections.finalRows.length > 0 && (
              <>
                <SectionHeader label="Final" tone="accent" />
                {sections.finalRows.map((m) => (
                  <Fragment key={m.match_number}>
                    <DateHeader date={m.date} />
                    <MatchRowItem m={m} />
                  </Fragment>
                ))}
              </>
            )}
            {sections.playoffRows.length > 0 && (
              <>
                <SectionHeader label="Playoffs" tone="accent" />
                {sections.playoffRows.map((m) => (
                  <Fragment key={m.match_number}>
                    <StageHeader kind={stageKind(m.match_stage)} date={m.date} />
                    <MatchRowItem m={m} />
                  </Fragment>
                ))}
              </>
            )}
            {hasPlayoffsAbove && sections.leagueDates.length > 0 && (
              <SectionHeader label="League" tone="muted" />
            )}
            {sections.leagueDates.map((d) => (
              <Fragment key={d}>
                <DateHeader date={d} />
                {sections.leagueByDate.get(d)!.map((m) => (
                  <MatchRowItem key={m.match_number} m={m} />
                ))}
              </Fragment>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// Single source of truth for the row grid template — ColumnHeader and
// MatchRowItem must stay in lockstep, so they share this string.
const ROW_GRID =
  "grid grid-cols-[28px_minmax(0,1fr)_18px_minmax(0,1.1fr)] sm:grid-cols-[34px_150px_24px_minmax(150px,1.2fr)_minmax(170px,1fr)_minmax(140px,1.6fr)] items-center gap-2.5 px-3.5";

/* --------------------------------------------------------------------------
   COLUMN HEADER
   -------------------------------------------------------------------------- */

function ColumnHeader() {
  return (
    <div
      className={
        ROW_GRID +
        " py-1.5 border-b border-ipl-line bg-ipl-bg/40 text-[10px] uppercase tracking-[0.08em] font-semibold text-ipl-sub"
      }
    >
      <span />
      <span>Score</span>
      <span />
      <span>Result</span>
      <span className="hidden sm:block">Player of the match</span>
      <span className="hidden sm:block">Venue</span>
    </div>
  );
}

/* --------------------------------------------------------------------------
   SECTION HEADERS
   -------------------------------------------------------------------------- */

function SectionHeader({
  label,
  tone,
}: {
  label: string;
  tone: "accent" | "muted";
}) {
  const color = tone === "accent" ? "text-ipl-accent" : "text-ipl-sub";
  return (
    <div
      className={
        "px-3.5 pt-2.5 pb-1.5 border-t border-ipl-line bg-ipl-bg/60 text-[10px] uppercase tracking-[0.1em] font-bold " +
        color
      }
    >
      {label}
    </div>
  );
}

function DateHeader({ date }: { date: string }) {
  // "2026-03-21" → "Sat · Mar 21, 2026" — keeps the day-of-week as a quick scan
  // anchor so matchdays and rest days are visually obvious.
  return (
    <div className="px-3.5 py-1 border-t border-ipl-line2 bg-ipl-bg/30 text-[11px] font-mono text-ipl-sub">
      {formatLongDate(date)}
    </div>
  );
}

function StageHeader({ kind, date }: { kind: StageKind; date?: string }) {
  const label = STAGE_LABEL[kind];
  if (!label) return null;
  return (
    <div className="px-3.5 py-1 border-t border-ipl-line2 bg-ipl-bg/30 text-[11px] uppercase tracking-[0.08em] font-semibold text-ipl-accent">
      {label}
      {date && (
        <span className="ml-2 font-mono normal-case tracking-normal text-ipl-sub">
          · {formatLongDate(date)}
        </span>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   ROW
   -------------------------------------------------------------------------- */

function MatchRowItem({ m }: { m: MatchRow }) {
  const { resolve } = usePlayerNames();
  const winnerCanon = m.winner ? canonicalTeam(m.winner) : null;
  const t1Canon = canonicalTeam(m.team_1);
  const t2Canon = canonicalTeam(m.team_2);

  const isNoResult = (m.result ?? "").toLowerCase() === "no result";
  const hasResult = !isNoResult && !!m.winner;

  const margin = hasResult
    ? m.win_by_runs > 0
      ? `${m.win_by_runs} run${m.win_by_runs === 1 ? "" : "s"}`
      : `${m.win_by_wickets} wkt${m.win_by_wickets === 1 ? "" : "s"}`
    : null;

  const inner = (
    <div
      className={
        ROW_GRID +
        " py-2.5 border-b border-ipl-line2 last:border-b-0 hover:bg-ipl-bg/60 transition-colors"
      }
    >
      <span className="font-mono text-[11px] text-ipl-sub">M{m.match_number}</span>
      <div className="flex flex-col gap-1 min-w-0">
        <TeamScoreCell
          team={m.team_1}
          score={m.team_1_score}
          winner={winnerCanon === t1Canon}
        />
        <TeamScoreCell
          team={m.team_2}
          score={m.team_2_score}
          winner={winnerCanon === t2Canon}
        />
      </div>
      <span />
      <span className="text-[12px]">
        {hasResult && m.winner ? (
          <>
            <span className="font-semibold text-ipl-ink">{teamShort(m.winner)}</span>
            <span className="text-ipl-sub"> won by {margin}</span>
          </>
        ) : isNoResult ? (
          <span className="text-ipl-sub italic">No result</span>
        ) : (
          <span className="text-ipl-soft">—</span>
        )}
      </span>
      <span className="hidden sm:block text-[12px] font-medium text-ipl-ink/90 truncate">
        {m.player_of_match ? resolve(m.player_of_match) : (
          <span className="text-ipl-soft">—</span>
        )}
      </span>
      <span className="hidden sm:block text-[11px] text-ipl-sub truncate" title={m.venue ?? ""}>
        {m.venue ?? "—"}
      </span>
    </div>
  );

  return (
    <Link href={matchHref(m)} className="block">
      {inner}
    </Link>
  );
}

function TeamScoreCell({
  team,
  score,
  winner,
}: {
  team: string;
  score: string | null;
  winner: boolean;
}) {
  return (
    <span className="flex items-center gap-2 min-w-0">
      <TeamBadge team={team} size={20} />
      <span
        className={
          "text-[12px] truncate " +
          (winner ? "font-bold text-ipl-ink" : "font-semibold text-ipl-sub")
        }
      >
        {teamShort(team)}
      </span>
      <span
        className={
          "ml-auto font-mono text-[12px] " +
          (winner ? "text-ipl-ink font-semibold" : "text-ipl-sub")
        }
      >
        {score ?? "—"}
      </span>
    </span>
  );
}

/* --------------------------------------------------------------------------
   TEAM FILTER
   -------------------------------------------------------------------------- */

function TeamFilter({
  teams,
  value,
  onChange,
}: {
  teams: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-[0.08em] text-ipl-sub font-semibold">
        Team
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-ipl-surface border border-ipl-line rounded-md px-2 py-1 text-[11px] text-ipl-ink font-medium focus:outline-none focus:border-ipl-accent"
      >
        <option value="">All</option>
        {teams.map((t) => (
          <option key={t} value={t}>
            {teamShort(t)}
          </option>
        ))}
      </select>
    </label>
  );
}

function VenueFilter({
  venues,
  value,
  onChange,
}: {
  venues: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-1 sm:inline-flex sm:flex-initial items-center gap-1.5 min-w-0">
      <span className="text-[10px] uppercase tracking-[0.08em] text-ipl-sub font-semibold shrink-0">
        Venue
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-ipl-surface border border-ipl-line rounded-md px-2 py-1 text-[11px] text-ipl-ink font-medium focus:outline-none focus:border-ipl-accent min-w-0 flex-1 sm:flex-initial sm:max-w-[240px]"
      >
        <option value="">All</option>
        {venues.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

/* --------------------------------------------------------------------------
   HELPERS
   -------------------------------------------------------------------------- */

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatLongDate(iso: string): string {
  // "2026-03-21" → "Sat · Mar 21, 2026" for the date-group header.
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  // Date.UTC avoids local-tz drift that could shift the weekday.
  const dow = DAYS_SHORT[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${dow} · ${MONTHS_SHORT[month - 1]} ${day}, ${year}`;
}

function LoadingCell() {
  return <div className="p-6 text-center text-ipl-sub text-sm">Loading…</div>;
}

function ErrorCell({ message }: { message: string }) {
  return (
    <pre className="p-4 text-ipl-neg text-xs whitespace-pre-wrap">{message}</pre>
  );
}
