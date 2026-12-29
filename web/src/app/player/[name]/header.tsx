"use client";

import { useMemo } from "react";
import { loudOn } from "@/app/players/paint";
import { teamBand } from "@/app/teams/paint";
import {
  Band, Button, Disc, Door, Doors, Dropdown, Headline, LoadingFigure, PageBody, Ticket,
} from "@/components/poster";
import { PlayerLink } from "@/components/player-link";
import { TeamBadge } from "@/components/team-badge";
import { plural } from "@/lib/format";
import { FRANCHISES } from "@/lib/franchises";
import { PAINT, PAPER } from "@/lib/palette";
import { teamCity, teamShort } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { useLine } from "@/lib/use-line";
import type { Meta, Stint } from "./player-data";
import { franchiseName, NO_FILTER, type Filter } from "./player-stats";

/* ── The band ──────────────────────────────────────────────────────────── */

const ROLES: Record<string, string> = { Batsman: "Batter", "Wicket-keeper": "Wicketkeeper" };

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1).replace(/, ([A-Z])/g, (m) => m.toLowerCase());
}

/** "Batter. Right-hand bat, right-arm medium." */
function describe(meta: Meta | null, batted: boolean, bowled: boolean): string {
  const role = meta?.role ? (ROLES[meta.role] ?? meta.role) : null;
  const bat = batted && meta?.batting_hand ? `${meta.batting_hand === "LHB" ? "Left" : "Right"}-hand bat` : null;
  const bowl = bowled ? meta?.bowling_style || null : null;
  const style = role === "Bowler" ? bowl : bat && bowl ? `${bat}, ${lowerFirst(bowl)}` : (bat ?? bowl);
  return [role, style].filter(Boolean).map((t) => `${t}.`).join(" ");
}

export function PlayerBand({
  name,
  meta,
  stints,
  batted,
  bowled,
  total,
  unit,
}: {
  name: string;
  meta: Meta | null;
  stints: readonly Stint[];
  batted: boolean;
  bowled: boolean;
  /** Null for someone who only ever fielded. */
  total: number | null;
  unit: string;
}) {
  const team = stints[stints.length - 1].team;
  const paint = teamBand(team);
  const loud = loudOn(paint.background);
  const years = [...new Set(stints.map((s) => s.season))];
  const matches = stints.reduce((n, s) => n + s.matches, 0);
  return (
    <Band paint={paint}>
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-12">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3.5 md:gap-[22px]">
            <span className="hidden md:block"><Disc team={team} size={120} /></span>
            <span className="md:hidden"><Disc team={team} size={76} /></span>
            <Headline as="h1" size="clamp(38px, 6vw, 78px)" color={paint.ink} shade={paint.ink === PAPER.white ? PAINT.ink : PAPER.white} className="min-w-0 text-balance [--edge:transparent]">
              {name}
            </Headline>
          </div>
          <p className="mt-4 text-[17px] leading-[1.35] font-bold md:text-xl">
            {describe(meta, batted, bowled)}
            {total != null && (
              <span className="block">
                {years.length === 1 ? years[0] : `${years[0]} to ${years[years.length - 1]}, ${years.length} seasons`},{" "}
                {plural(matches, "match", "matches")}.
              </span>
            )}
          </p>
        </div>
        {total != null && (
          <div className="shrink-0 md:pr-3 md:text-right">
            <Headline size="clamp(104px, 13.4vw, 178px)" color={loud.color} shade={loud.shade} className="leading-[0.9]!">
              {total.toLocaleString("en-US")}
            </Headline>
            <span className="font-display block text-[34px] leading-[1.2] md:text-[46px]">{unit}</span>
          </div>
        )}
      </div>
    </Band>
  );
}

export function WaitingBand() {
  return (
    <Band paint="ink">
      <div className="flex min-h-[176px] items-center justify-between gap-10">
        <Headline size="clamp(38px, 6vw, 78px)"><LoadingFigure width="6ch" /></Headline>
        <Headline size="clamp(104px, 13.4vw, 178px)" className="max-md:hidden"><LoadingFigure width="2ch" /></Headline>
      </div>
    </Band>
  );
}

/* ── Ticket and filters ────────────────────────────────────────────────── */

export function TicketAndFilters({
  names,
  stints,
  filter,
  onFilter,
  fielded,
}: {
  names: readonly string[];
  stints: readonly Stint[];
  /** Set for someone who only ever fielded, so there's nothing to filter. */
  fielded?: string;
  filter: Filter;
  onFilter: (f: Filter) => void;
}) {
  const line = useLine("Seasons ticket", names[0]);
  const teams = useMemo(() => [...new Set(stints.map((s) => franchiseName(s.team)))], [stints]);
  const bySeason = useMemo(() => {
    const m = new Map<number, string>();
    for (const s of stints) if (!m.has(s.season)) m.set(s.season, s.team);
    return m;
  }, [stints]);
  const yearsOf = (team: string | null) =>
    [...new Set(stints.filter((s) => !team || franchiseName(s.team) === team).map((s) => s.season))].reverse();
  const years = yearsOf(filter.team);
  const filtered = filter.team != null || filter.year != null;
  return (
    <div className="px-4 md:px-0">
      <Ticket
        teams={bySeason}
        serial={teams.length === 1 ? teamCity(teams[0]) : `${teams.length} teams`}
        text={fielded ?? line}
      />
      {!fielded && <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <Dropdown
          label="Team"
          align="left"
          value={filter.team ?? ""}
          onChange={(v) => {
            const team = v || null;
            const year = filter.year != null && yearsOf(team).includes(filter.year) ? filter.year : null;
            onFilter({ team, year });
          }}
          options={[
            { value: "", label: "All teams" },
            ...teams.map((t) => ({
              value: t,
              label: t,
              icon: <TeamBadge team={t} size={22} />,
              detail: plural(stints.filter((s) => franchiseName(s.team) === t).reduce((n, s) => n + s.matches, 0), "match", "matches"),
            })),
          ]}
        />
        <Dropdown
          label="Year"
          align="left"
          value={filter.year ?? 0}
          onChange={(v) => {
            if (!v) return onFilter({ ...filter, year: null });
            const at = [...new Set(stints.filter((s) => s.season === v).map((s) => franchiseName(s.team)))];
            onFilter({ year: v, team: filter.team ?? (teams.length > 1 && at.length === 1 ? at[0] : null) });
          }}
          options={[
            { value: 0, label: "All years" },
            ...years.map((y) => ({
              value: y,
              label: String(y),
              detail: teams.length > 1 ? teamShort(bySeason.get(y) ?? "") : undefined,
            })),
          ]}
        />
        {filtered && <Button onClick={() => onFilter(NO_FILTER)}>Show the whole career</Button>}
      </div>}
    </div>
  );
}

/* ── Nobody by that name ───────────────────────────────────────────────── */

type Near = { player: string; display_name: string };

/** Players whose name shares a word with what was asked for. */
function nearSql(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/'/g, "''")
    .split(/[^a-z'-]+/)
    .filter((w) => w.length > 2)
    .slice(0, 4);
  const test = words.length
    ? words.map((w) => `CONTAINS(LOWER(m.display_name || ' ' || m.unique_name), '${w}')`).join(" OR ")
    : "FALSE";
  return `SELECT p.player, ANY_VALUE(m.display_name) AS display_name, SUM(p.matches) AS n
    FROM players p JOIN players_meta m ON p.player IN (m.unique_name, m.cricsheet_name)
    WHERE ${test}
    GROUP BY p.player ORDER BY n DESC LIMIT 6`;
}

/**
 * For a name with nobody behind it. The register also lists umpires and
 * referees, so their pages say so rather than showing an empty career.
 */
export function NoPlayer({ name, inRegister }: { name: string; inRegister: string | null }) {
  const near = useDuckQuery<Near>(nearSql(name));
  const people = near.status === "success" ? near.data.filter((p) => p.player !== name) : [];
  return (
    <>
      <Band paint="marigold">
        <Headline as="h1" size="clamp(44px, 8vw, 104px)" className="text-balance">
          {inRegister ? "No innings, no overs" : "No such player"}
        </Headline>
        <p className="mt-5 max-w-[720px] text-lg leading-[1.4] font-bold md:text-xl">
          {inRegister
            ? `${inRegister} hasn't batted or bowled in an IPL match. Umpires, referees and scorers are listed in the same records as the players.`
            : `Nobody called ${name} has batted or bowled in an IPL match.`}
        </p>
      </Band>
      <PageBody>
        {people.length > 0 && !inRegister && (
          <section className="bg-white px-4 py-5 md:px-6">
            <h2 className="text-lg font-extrabold">Did you mean one of these?</h2>
            <ul className="mt-3 flex flex-wrap gap-2.5">
              {people.map((p) => (
                <li key={p.player}>
                  <PlayerLink
                    name={p.player}
                    className="inline-flex min-h-11 items-center border-2 border-ink bg-white px-4 text-base font-bold hover:bg-marigold"
                  >
                    {p.display_name}
                  </PlayerLink>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Doors>
          <Door
            title="Every player"
            line="Search for a name, or sort them all by runs, wickets or economy."
            href="/players"
            background={PAINT.red}
          />
          <Door
            title="Every team"
            line={`All ${FRANCHISES.length} of them, past and present.`}
            href="/teams"
            background={PAINT.teal}
          />
        </Doors>
      </PageBody>
    </>
  );
}
