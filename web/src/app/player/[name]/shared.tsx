"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  Bar, Button, DataTable, Figure, Note, Sheet, StatTile, type Column,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { ballsToOvers, count, fixed, formatDate, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { teamShort } from "@/lib/teams";
import type { RivalRow } from "./findings";
import { groundLabel } from "./grounds";
import type { Innings, MatchBits, Spell } from "./player-data";
import { isOut } from "./player-stats";

/** A sheet of its own, or a piece inside a fold, which goes by its plain name. */
export function Part({
  inside = false,
  title,
  name,
  children,
}: {
  inside?: boolean;
  title: string | null;
  /** The plain name, which is also the title when there's no finding. */
  name: string;
  children: ReactNode;
}) {
  if (!inside) {
    return <Sheet title={title ?? name} name={title ? name : undefined}>{children}</Sheet>;
  }
  return (
    <section className="min-w-0">
      <h3 className="font-display pt-3.5 pb-2 text-[22px] leading-[1.15]">{name}</h3>
      {children}
    </section>
  );
}

export type Stat = { label: string; value: ReactNode; sub?: ReactNode };

/** One big red total, three figures under it, and three quieter ones on a pale strip. */
export function CareerBlock({ total, sub, main, more }: { total: string; sub: string; main: Stat[]; more: Stat[] }) {
  return (
    <div>
      <p>
        <span className="font-display block text-[60px] leading-none text-red md:text-[72px]">{total}</span>
        <span className="text-base font-bold">{sub}</span>
      </p>
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(120px,1fr))] md:gap-3.5">
        {main.map((m) => <StatTile key={m.label} {...m} />)}
      </div>
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-3 bg-pale-light px-3.5 py-3">
        {more.map((m) => <StatTile key={m.label} size={25} {...m} />)}
      </div>
    </div>
  );
}

/** Two shares side by side, with their names at the ends. `share` is out of 100. */
export function SplitBar({
  share, left, right, colors,
}: {
  share: number; left: string; right: string; colors: [string, string];
}) {
  return (
    <>
      <div aria-hidden className="mt-3.5 flex h-[22px] gap-0.5">
        <span style={{ width: `${share}%`, background: colors[0] }} />
        <span style={{ width: `${100 - share}%`, background: colors[1] }} />
      </div>
      <p className="mt-1 flex justify-between text-[15px] font-bold">
        <span>{left} {share}%</span>
        <span>{right} {Number((100 - share).toFixed(1))}%</span>
      </p>
    </>
  );
}

/* ── Rivals ────────────────────────────────────────────────────────────── */

export function matchupHref(batter: string, bowler: string): string {
  return `/matchup?batter=${encodeURIComponent(batter)}&bowler=${encodeURIComponent(bowler)}`;
}

const DOTS = 9;

/** Six rivals with a red dot for every wicket between them. */
export function Rivals({
  title,
  rows,
  teams,
  hrefOf,
  resolve,
}: {
  title: string;
  rows: readonly RivalRow[];
  teams: Map<string, string>;
  hrefOf: (rival: string) => string;
  resolve: (raw: string) => string;
}) {
  return (
    <Sheet title={title}>
      <ul>
        {rows.map((r) => {
          const team = teams.get(r.raw);
          return (
            <li key={r.raw} className="border-b border-hairline">
              <Link href={hrefOf(r.raw)} className="group flex items-center gap-3 py-[9px] hover:bg-pale-light">
                <span className="w-9 shrink-0">{team && <TeamBadge team={team} size={34} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[19px] leading-[1.2] font-extrabold group-hover:text-red group-hover:underline">{resolve(r.raw)}</span>
                  <span className="block text-[15px] font-semibold text-quiet">
                    {plural(r.runs, "run")} off {plural(r.balls, "ball")}
                  </span>
                </span>
                <span aria-hidden className="flex shrink-0 gap-1">
                  {Array.from({ length: Math.min(DOTS, r.outs) }, (n, i) => (
                    <span key={i} className="size-3 rounded-full bg-red md:size-4" />
                  ))}
                </span>
                <span className="min-w-6 shrink-0 text-right">
                  <Figure size={26} className="text-ink">{r.outs}</Figure>
                  <span className="sr-only">{r.outs === 1 ? "wicket" : "wickets"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Note>Each red dot is a wicket.</Note>
    </Sheet>
  );
}

/* ── Grounds ───────────────────────────────────────────────────────────── */

export function GroundBars({
  rows,
  color,
  figure,
}: {
  rows: readonly { venue: string; value: number; beside?: string }[];
  color: string;
  figure: (value: number) => string;
}) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  const wide = rows.some((r) => r.beside);
  return (
    <ul className="grid gap-[9px]">
      {rows.map((r) => (
        <li
          key={r.venue}
          className={`grid items-center gap-2.5 text-[15px] leading-[1.2] ${
            wide ? "grid-cols-[minmax(0,150fr)_minmax(0,200fr)_84px]" : "grid-cols-[minmax(0,150fr)_minmax(0,200fr)_54px]"
          }`}
        >
          <span className="min-w-0 font-bold" title={r.venue}>{groundLabel(r.venue)}</span>
          <Bar share={r.value / top} color={color} />
          <span className="text-right font-extrabold tabular-nums">
            {figure(r.value)}
            {r.beside && <span className="font-semibold text-quiet"> {r.beside}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── Every rival ───────────────────────────────────────────────────────── */

export type Matchup = {
  raw: string;
  balls: number;
  runs: number;
  outs: number;
  /** Strike rate for a batter, economy for a bowler. */
  rate: number | null;
};

/**
 * The best three, the worst three and the three with most wickets. Rates need
 * 18 balls, or 6 inside a single season, so one good over doesn't win.
 */
export function Matchups({
  rows,
  as,
  oneSeason,
  resolve,
  hrefOf,
}: {
  rows: readonly Matchup[];
  /** Which side of the match-up this page's player is on. */
  as: "batter" | "bowler";
  oneSeason: boolean;
  resolve: (raw: string) => string;
  hrefOf: (rival: string) => string;
}) {
  const batter = as === "batter";
  const columns: Column<Matchup>[] = [
    {
      key: "rival",
      label: batter ? "Bowler" : "Batter",
      width: "42%",
      cell: (r) => <Link href={hrefOf(r.raw)} className="link font-bold">{resolve(r.raw)}</Link>,
    },
    { key: "balls", label: "Balls", align: "right", cell: (r) => count(r.balls) },
    { key: "runs", label: "Runs", align: "right", cell: (r) => count(r.runs) },
    batter
      ? { key: "rate", label: "Strike rate", align: "right", cell: (r) => fixed(r.rate) }
      : { key: "rate", label: "Economy", align: "right", cell: (r) => fixed(r.rate, 2) },
    {
      key: "outs", label: batter ? "Out" : "Wickets", align: "right",
      cell: (r) => <strong className="font-extrabold">{r.outs}</strong>,
    },
  ];
  return (
    <div className="grid gap-x-8 gap-y-4 md:grid-cols-[repeat(auto-fit,minmax(330px,1fr))]">
      {matchupLists(rows, batter, oneSeason).map((l) => (
        <div key={l.title} className="min-w-0">
          <h3 className="pb-1.5 text-[17px] font-extrabold">{l.title}</h3>
          <DataTable rows={l.rows} columns={columns} rowKey={(r) => r.raw} caption={l.title} pin="rival" dense />
        </div>
      ))}
    </div>
  );
}

/** Lists with nobody in them are left out. */
export function matchupLists(rows: readonly Matchup[], batter: boolean, oneSeason: boolean) {
  const rated = rows.filter((r) => r.balls >= (oneSeason ? 6 : 18) && r.rate != null);
  const byRate = [...rated].sort((a, b) => (batter ? b.rate! - a.rate! : a.rate! - b.rate!));
  return [
    { title: batter ? "Best strike rate" : "Best economy", rows: byRate.slice(0, 3) },
    { title: batter ? "Worst strike rate" : "Worst economy", rows: byRate.length >= 6 ? byRate.slice(-3).reverse() : [] },
    {
      title: batter ? "Out to most often" : "Most wickets",
      rows: rows.filter((r) => r.outs > 0).sort((a, b) => b.outs - a.outs || a.balls - b.balls).slice(0, 3),
    },
  ].filter((l) => l.rows.length > 0);
}

/* ── Recent matches ────────────────────────────────────────────────────── */

type Game = { bits: MatchBits; bat?: Innings; bowl?: Spell };

export function gamesOf(innings: readonly Innings[], spells: readonly Spell[]): Game[] {
  const games = new Map<string, Game>();
  const at = (m: MatchBits) => {
    const key = `${m.season}-${m.match_number}`;
    const g = games.get(key) ?? { bits: m };
    games.set(key, g);
    return g;
  };
  for (const i of innings) at(i).bat = i;
  for (const s of spells) at(s).bowl = s;
  return [...games.values()].sort(
    (a, b) => b.bits.date.localeCompare(a.bits.date) || b.bits.match_number - a.bits.match_number,
  );
}

export function RecentMatches({ games }: { games: readonly Game[] }) {
  const [all, setAll] = useState(false);
  const columns: Column<Game>[] = [
    {
      key: "date",
      label: "Date",
      cell: (g) => (
        <Link href={matchHref(g.bits)} className="link font-bold whitespace-nowrap">{formatDate(g.bits.date)}</Link>
      ),
    },
    {
      key: "against",
      label: "Against",
      cell: (g) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <TeamBadge team={g.bits.against} size={24} season={g.bits.season} />
          {teamShort(g.bits.against)}
        </span>
      ),
    },
    {
      key: "batting",
      label: "Batting",
      align: "right",
      hint: "Runs, with balls faced after",
      cell: (g) => g.bat ? (
        <span className="whitespace-nowrap">
          <strong className="font-extrabold">{g.bat.runs}{isOut(g.bat) ? "" : "*"}</strong> off {g.bat.balls}
        </span>
      ) : <span className="text-quiet">{fixed(null)}</span>,
    },
    {
      key: "bowling",
      label: "Bowling",
      align: "right",
      hint: "Wickets for runs, with overs after",
      cell: (g) => g.bowl ? (
        <span className="whitespace-nowrap">
          <strong className="font-extrabold">{g.bowl.wickets}/{g.bowl.runs}</strong> in {ballsToOvers(g.bowl.balls)}
        </span>
      ) : <span className="text-quiet">{fixed(null)}</span>,
    },
    { key: "ground", label: "Ground", cell: (g) => <span className="whitespace-nowrap">{groundLabel(g.bits.venue)}</span> },
  ];
  const shown = all ? games : games.slice(0, 10);
  return (
    <div>
      <DataTable
        rows={shown}
        columns={columns}
        rowKey={(g) => `${g.bits.season}-${g.bits.match_number}`}
        caption="Matches, latest first"
        pin="date"
        minWidth={560}
      />
      {games.length > 10 && (
        <Button className="mt-4" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Only the last ten" : `All ${games.length} matches`}
        </Button>
      )}
    </div>
  );
}

