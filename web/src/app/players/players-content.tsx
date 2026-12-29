"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  Band, Button, Door, Doors, Dropdown, EmptyLine, ErrorStrip, Headline, LoadingFigure, LoadingStrips,
  PageBody, Pager, Sheet, TextBox,
} from "@/components/poster";
import { PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { LATEST_SEASON } from "@/lib/seasons";
import { useDuckQuery } from "@/lib/use-duck-query";
import { ActiveFilters, FilterPanel, readFilters, type Change, type Counts, type Filters } from "./filters";
import {
  ASKS, isAsk, questionsFrom, SORTS, tableLine, tableTitle, type Ask, type SortDir, type SortKey,
} from "./findings";
import { doorPaint } from "./paint";
import {
  batAverage, batRate, bowlAverage, economy, franchiseOf, franchisesOf, PLAYERS_SQL, type PlayerRow,
} from "./players-query";
import { PlayersTable } from "./players-table";
import { Questions } from "./questions";

const PAGE_SIZE = 50;
/** Whose page the wickets-by-over door opens. Their wickets come in almost every over. */
const OVER_BY_OVER = "JJ Bumrah";
const NO_FILTERS: Change = {
  team: null, tscope: null, status: null, nat: null, country: null, role: null, style: null, min: null, q: null,
};

const SORT_VALUE: Record<Exclude<SortKey, "player">, (r: PlayerRow) => number | null> = {
  runs: (r) => r.runs,
  bat_avg: batAverage,
  bat_sr: batRate,
  wkts: (r) => r.wkts,
  bowl_avg: bowlAverage,
  bowl_econ: economy,
  mat: (r) => r.mat,
  peak: (r) => r.peak_year,
  seasons: (r) => r.seasons,
  teams: (r) => franchisesOf(r).length,
};

/** Players without a figure go last whichever way the column runs. */
function sortRows(rows: PlayerRow[], key: SortKey, dir: SortDir, resolve: (raw: string) => string): PlayerRow[] {
  const flip = dir === "asc" ? 1 : -1;
  if (key === "player") {
    return [...rows].sort((a, b) => flip * resolve(a.player).localeCompare(resolve(b.player)));
  }
  const value = SORT_VALUE[key];
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x == null || y == null) return x == null ? (y == null ? b.runs - a.runs : 1) : -1;
    return flip * (x - y) || b.runs - a.runs || b.wkts - a.wkts;
  });
}

type Skip = "team" | "country";

function fits(r: PlayerRow, f: Filters, search: string, resolve: (raw: string) => string, skip?: Skip): boolean {
  if (skip !== "team" && f.team) {
    const teams = f.scope === "ever" ? franchisesOf(r) : r.team ? [franchiseOf(r.team)] : [];
    if (!teams.includes(f.team)) return false;
  }
  if (skip !== "country" && f.country && r.country !== f.country) return false;
  if (f.role && r.role !== f.role) return false;
  if (f.minSeasons && r.seasons < f.minSeasons) return false;
  if (f.status && (r.last_season >= LATEST_SEASON - 1) !== (f.status === "Active")) return false;
  if (f.nationality && r.nationality !== f.nationality) return false;
  if (f.style && (r.bowl_balls === 0 || r.bowling_kind !== f.style.toLowerCase())) return false;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const name = `${resolve(r.player)} ${r.player}`.toLowerCase();
  return words.every((w) => name.includes(w));
}

function tally(rows: PlayerRow[], keys: (r: PlayerRow) => string[]): [string, number][] {
  const n = new Map<string, number>();
  for (const r of rows) for (const k of keys(r)) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * The search box keeps its own text and writes it to the address once typing
 * stops. A change that comes from elsewhere (Clear all, a link) wins, unless
 * someone is in the middle of a word.
 */
function useSearchText(fromAddress: string, save: (text: string) => void) {
  const [text, setText] = useState(fromAddress);
  const [seen, setSeen] = useState(fromAddress);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (fromAddress !== seen) {
    setSeen(fromAddress);
    if (!typing) setText(fromAddress);
  }
  const type = (next: string) => {
    setText(next);
    setTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      save(next);
    }, 250);
  };
  const reset = () => {
    clearTimeout(timer.current);
    setTyping(false);
    setText("");
  };
  return { text, type, reset };
}

export function PlayersContent() {
  const params = useSearchParams();
  const pathname = usePathname();
  const { resolve, short } = usePlayerNames();
  const query = useDuckQuery<PlayerRow>(PLAYERS_SQL);
  const rows = useMemo(() => (query.status === "success" ? query.data : []), [query]);
  const sheet = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  /** Any change other than the page itself goes back to page 1. */
  const update = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in change)) next.delete("page");
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const text = next.toString();
    window.history.replaceState(null, "", text ? `${pathname}?${text}` : pathname);
  };

  const filters = readFilters(params);
  const search = useSearchText(filters.search, (q) => update({ q }));
  const typed = useDeferredValue(search.text);
  const askParam = params.get("ask");
  const ask: Ask | null = isAsk(askParam) ? askParam : null;
  const sortParam = params.get("sort");
  const sortKey: SortKey =
    sortParam && Object.hasOwn(SORTS, sortParam) ? (sortParam as SortKey) : ask ? ASKS[ask].sort : "runs";
  const dirParam = params.get("dir");
  const sortDir: SortDir = dirParam === "asc" || dirParam === "desc" ? dirParam : SORTS[sortKey].first;

  const change = (c: Change) => {
    if ("q" in c) search.reset();
    update(c);
  };
  const clear = () => {
    search.reset();
    update({ ...NO_FILTERS, ask: null });
  };
  const choose = (key: Ask) => {
    search.reset();
    update({ ...NO_FILTERS, ask: key === ask ? null : key, sort: null, dir: null });
  };

  const pool = ask ? rows.filter(ASKS[ask].fits) : rows;
  const keep = (skip?: Skip) => pool.filter((r) => fits(r, filters, typed, resolve, skip));
  const shown = sortRows(keep(), sortKey, sortDir, resolve);
  const byTeam = keep("team");
  const counts: Counts = {
    all: byTeam.length,
    teams: tally(byTeam, (r) => (filters.scope === "ever" ? franchisesOf(r) : r.team ? [franchiseOf(r.team)] : [])),
    countries: tally(keep("country"), (r) => (r.country ? [r.country] : [])),
  };

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(Number(params.get("page"))) || 1), pages);
  const turn = (n: number) => {
    update({ page: n === 1 ? null : String(n) });
    sheet.current?.scrollIntoView();
  };

  const ready = query.status === "success";
  const questions = useMemo(() => (ready ? questionsFrom(rows, resolve) : null), [ready, rows, resolve]);
  const bowler = rows.find((r) => r.player === OVER_BY_OVER);
  const topBatter = useMemo(() => [...rows].sort((a, b) => b.runs - a.runs)[0], [rows]);

  const openFilters = () => {
    setFiltersOpen(true);
    dialog.current?.showModal();
  };
  const active = (
    <ActiveFilters
      filters={{ ...filters, search: search.text }}
      ask={ask && ASKS[ask].chip ? { label: ASKS[ask].chip, onDrop: () => update({ ask: null }) } : null}
      onChange={change}
      onClear={clear}
    />
  );

  return (
    <>
      <Band paint="red" at="88% 118%">
        <div className="flex items-center justify-between gap-10">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-end gap-x-[22px]">
              <Headline size="clamp(110px, 16vw, 210px)" color={PAPER.glow} shade={PAINT.ink} className="leading-[0.9]!">
                {ready ? rows.length : <LoadingFigure width="2.2ch" />}
              </Headline>
              <span className="font-display text-[46px] leading-[1.1] md:text-[72px]">players</span>
            </h1>
            <p className="mt-3.5 text-lg leading-[1.3] font-bold md:text-[21px]">
              Everyone who has batted or bowled in an IPL match since 2008.
            </p>
          </div>
          <label className="hidden w-[440px] shrink-0 md:block">
            <span className="font-display mb-2 block text-[28px] leading-tight">Find a player</span>
            <span className="relative block">
              <svg
                aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={PAINT.ink} strokeWidth="3.2"
                className="absolute top-1/2 left-5 -translate-y-1/2"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 7 7" />
              </svg>
              <TextBox
                label="Find a player"
                type="search"
                value={search.text}
                onChange={(e) => search.type(e.target.value)}
                placeholder="Type a name"
                className="h-[66px] border-4 pl-[52px]! text-[21px]!"
              />
            </span>
          </label>
        </div>
      </Band>

      <PageBody>
        {query.status !== "error" && <Questions questions={questions} chosen={ask} onAsk={choose} />}

        <div className="grid gap-2.5 px-4 md:hidden">
          <TextBox
            label="Find a player"
            type="search"
            value={search.text}
            onChange={(e) => search.type(e.target.value)}
            placeholder="Find a player"
          />
          <div className="flex gap-2.5">
            <Button solid className="min-w-0 flex-1 justify-center" onClick={openFilters}>
              Filters
            </Button>
            <Dropdown
              label="Sort by"
              value={sortKey}
              onChange={(key) => update({ sort: key, dir: null })}
              options={(Object.keys(SORTS) as SortKey[])
                .filter((k) => (k !== "seasons" && k !== "teams") || k === sortKey)
                .map((k) => ({ value: k, label: SORTS[k].label }))}
            />
          </div>
        </div>

        <div className="grid items-start gap-3.5 md:gap-[22px] lg:grid-cols-[262px_minmax(0,1fr)]">
          <aside className="hidden bg-white lg:block">
            <h2 className="font-display flex min-h-12 items-center bg-ink px-5 text-2xl text-white">Filters</h2>
            {ready ? (
              <FilterPanel filters={filters} counts={counts} onChange={change} />
            ) : (
              <LoadingStrips rows={12} className="p-5" />
            )}
          </aside>
          <div ref={sheet} className="min-w-0 scroll-mt-4">
            <Sheet
              title={ready ? tableTitle(shown, sortKey, sortDir, ask, { resolve, short }) : "Players"}
              right={
                <span className="hidden md:block lg:hidden">
                  <Button dark onClick={openFilters}>Filters</Button>
                </span>
              }
            >
              {query.status === "loading" && <LoadingStrips rows={14} />}
              {query.status === "error" && <ErrorStrip />}
              {ready && shown.length > 0 && (
                <>
                  <p className="text-[15px] leading-[1.4] font-bold">
                    {tableLine(shown.length, rows.length, sortKey, sortDir)} Pick a column heading or one of the
                    questions above to change the order.
                  </p>
                  {active}
                  <div className="mt-2.5">
                    <PlayersTable
                      rows={shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                      sort={{ key: sortKey, direction: sortDir }}
                      onSort={(s) =>
                        update({
                          sort: s.key,
                          dir: s.direction === SORTS[s.key as SortKey].first ? null : s.direction,
                        })
                      }
                      resolve={resolve}
                    />
                  </div>
                </>
              )}
              {ready && shown.length === 0 && (
                <EmptyLine action={<Button solid onClick={clear}>Clear all filters</Button>}>
                  No player fits all of these.
                </EmptyLine>
              )}
              {ready && shown.length === 0 && active}
            </Sheet>
            {ready && pages > 1 && (
              <div className="mt-[18px] flex justify-center px-4">
                <Pager page={page} pages={pages} onChange={turn} />
              </div>
            )}
          </div>
        </div>

        <Doors>
          {bowler?.team && (
            <Door
              title={`${short(bowler.player)}, over by over`}
              line={`Which overs all ${bowler.wkts} wickets came in.`}
              href={`/player/${encodeURIComponent(bowler.player)}`}
              {...doorPaint(bowler.team)}
            />
          )}
          {topBatter?.team && (
            <Door
              title={`${short(topBatter.player)}, every score`}
              line={`All ${topBatter.bat_innings} innings, and the scores ${short(topBatter.player)} hasn't made yet.`}
              href={`/player/${encodeURIComponent(topBatter.player)}`}
              {...doorPaint(topBatter.team)}
            />
          )}
          <Door
            title="Whose knock is this?"
            line="Guess the batter from the balls they faced."
            href="/"
            background={PAINT.marigold}
            color={PAINT.ink}
          />
        </Doors>
      </PageBody>

      <dialog
        ref={dialog}
        aria-label="Filters"
        onClose={() => setFiltersOpen(false)}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-white text-ink lg:hidden"
      >
        <div className="on-dark sticky top-0 z-10 flex min-h-[60px] items-center justify-between bg-ink px-4 text-white">
          <h2 className="font-display text-[28px]">Filters</h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="min-h-11 cursor-pointer bg-marigold px-4 text-base font-extrabold text-ink"
          >
            Show {shown.length.toLocaleString("en-US")}
          </button>
        </div>
        {filtersOpen && ready && (
          <>
            <div className="px-4">{active}</div>
            <FilterPanel filters={filters} counts={counts} onChange={change} />
          </>
        )}
      </dialog>
    </>
  );
}
