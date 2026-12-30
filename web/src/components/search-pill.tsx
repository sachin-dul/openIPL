"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FRANCHISES, franchiseByName } from "@/lib/franchises";
import { formatDate, listWords, numberWord, plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { mix, PAINT, teamPaint } from "@/lib/palette";
import { useFinals } from "@/lib/results";
import { SEASONS } from "@/lib/seasons";
import { teamCity, teamColor } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { canonicalVenue, venueStadium } from "@/lib/venues";
import { Arrow } from "./poster/arrow";
import { rays } from "./poster/band";
import { Button } from "./poster/controls";
import { Disc } from "./poster/marks";
import { TeamBadge } from "./team-badge";

const noSubscribe = () => () => {};

/**
 * The search button in the header and the window it opens. Cmd K or Ctrl K
 * opens it from anywhere. It finds players, matches and teams; the lists load
 * the first time it opens and stay in memory after that.
 */
export function SearchPill() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const mac = useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="flex size-11 cursor-pointer items-center justify-center gap-2.5 text-base font-bold text-white md:size-auto md:min-h-11 md:rounded-[22px] md:bg-white md:px-3 md:text-ink lg:px-[18px]"
      >
        <SearchIcon size={20} />
        <span className="hidden lg:inline">Search</span>
        <span className="hidden text-sm font-semibold text-quiet xl:inline">
          {mac ? "Cmd K" : "Ctrl K"}
        </span>
      </button>
      {open && createPortal(<Palette onClose={close} />, document.body)}
    </>
  );
}

/* ── The window ─────────────────────────────────────────────────────── */

type PlayerHit = { kind: "player"; key: string; label: string; sub: string; team: string };
type MatchHit = {
  kind: "match";
  key: string;
  cricsheet_match_id: number | null;
  season: number;
  match_number: number;
  date: string;
  team_1: string;
  team_2: string;
  match_stage: string;
  venue: string;
};
type TeamHit = { kind: "team"; key: string; code: string; name: string };
type Hit = PlayerHit | MatchHit | TeamHit;

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [lastQuery, setLastQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // Reset the cursor when the query changes. React's blessed pattern for
  // "reset state when a prop/state changes" — setting state during render
  // is fine, React just re-runs the render with the new state.
  if (lastQuery !== query) {
    setLastQuery(query);
    if (cursor !== 0) setCursor(0);
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Keyed on `unique_name`, which is what /player/[name] expects. The badge is
  // the last team they were with. Substitutes who never played have no page.
  const playersQ = useDuckQuery<{
    unique_name: string;
    display_name: string;
    first_season: number;
    last_season: number;
    team: string | null;
  }>(
    `SELECT m.unique_name, m.display_name, CAST(m.first_season AS BIGINT) AS first_season,
            CAST(m.last_season AS BIGINT) AS last_season, p.team
       FROM players_meta m
       JOIN (SELECT player, arg_max(team, season) AS team FROM players GROUP BY player) p
         ON p.player = m.cricsheet_name
      WHERE m.unique_name IS NOT NULL`,
  );

  // The whole list, about 1,250 rows, so typing never waits on a query.
  const matchesQ = useDuckQuery<{
    cricsheet_match_id: number | null;
    season: number;
    match_number: number;
    date: string;
    team_1: string;
    team_2: string;
    match_stage: string;
    venue: string;
  }>(
    `SELECT CAST(cricsheet_match_id AS BIGINT) AS cricsheet_match_id,
            CAST(season AS BIGINT) AS season,
            CAST(match_number AS BIGINT) AS match_number,
            date, team_1, team_2, match_stage, venue
       FROM matches`,
  );

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Empty query is handled at the render layer — return no rows so the
    // window can show questions and examples instead.
    if (!q) return [] as Hit[];

    const out: { hit: Hit; score: number }[] = [];

    // Teams — match against name, allNames, code
    for (const f of FRANCHISES) {
      const haystacks = [f.name, f.code, ...f.allNames];
      const score = bestScore(haystacks, q);
      if (score > 0) {
        out.push({
          hit: { kind: "team", key: `team-${f.code}`, code: f.code, name: f.name },
          // Teams ranked slightly above players/matches so "csk" returns the franchise first.
          score: score + 0.4,
        });
      }
    }

    // Players
    if (playersQ.status === "success") {
      for (const p of playersQ.data) {
        const score = bestScore([p.display_name, p.unique_name], q);
        if (score > 0) {
          out.push({
            hit: {
              kind: "player",
              key: `player-${p.unique_name}`,
              label: p.display_name,
              sub: yearsText(p.first_season, p.last_season),
              team: p.team ?? "",
            },
            score,
          });
        }
      }
    }

    // Matches
    if (matchesQ.status === "success") {
      for (const m of matchesQ.data) {
        const hay = [
          m.team_1,
          m.team_2,
          String(m.season),
          m.venue ?? "",
          m.match_stage ?? "",
          // Also tokenize team shorts so "csk mi" matches Chennai vs Mumbai
          franchiseShortFor(m.team_1) ?? "",
          franchiseShortFor(m.team_2) ?? "",
        ];
        const score = bestScore(hay, q);
        if (score > 0) {
          out.push({
            hit: {
              kind: "match",
              key: `match-${m.season}-${m.match_number}`,
              cricsheet_match_id: m.cricsheet_match_id,
              season: m.season,
              match_number: m.match_number,
              date: m.date,
              team_1: m.team_1,
              team_2: m.team_2,
              match_stage: m.match_stage,
              venue: m.venue,
            },
            // Recency bias — newer matches surface first on ties.
            score: score + m.season / 100000,
          });
        }
      }
    }

    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 40).map((x) => x.hit);
  }, [query, playersQ, matchesQ]);

  const go = (h: Hit | undefined) => {
    if (!h) return;
    router.push(hrefFor(h));
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      go(hits[cursor]);
    }
  };

  // Keep the row picked with the arrow keys in view.
  useEffect(() => {
    list.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  // Keep the page behind still, close on Escape, and keep Tab inside.
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>("a, button, input")];
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const asked = query.trim();
  const waiting = playersQ.status === "loading" || matchesQ.status === "loading";
  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/70 p-1 md:pt-[102px]"
      onClick={onClose}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal
        aria-label="Search"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-8px)] w-full max-w-[768px] flex-col border-4 border-ink bg-white text-ink md:max-h-[calc(100dvh-140px)]"
      >
        <div className="flex shrink-0 items-center gap-3 border-b-4 border-ink px-3.5 md:px-5">
          <SearchIcon size={24} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls="search-results"
            aria-activedescendant={hits[cursor] ? `search-hit-${cursor}` : undefined}
            aria-label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Players, matches or teams"
            className="min-h-[60px] min-w-0 flex-1 text-xl font-bold placeholder:font-semibold placeholder:text-quiet focus-visible:-outline-offset-4"
          />
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 cursor-pointer text-base font-extrabold text-red hover:underline"
          >
            Close
          </button>
        </div>
        <div ref={list} className="sleek-scroll min-h-0 flex-1 overflow-y-auto">
          {asked === "" ? (
            <>
              <Questions onClose={onClose} />
              <Hints onPick={setQuery} />
            </>
          ) : hits.length === 0 ? (
            waiting ? (
              <p role="status" className="px-3.5 py-5 text-lg font-bold md:px-5">
                Loading the players and matches.
              </p>
            ) : (
              <>
                <div className="px-3.5 pt-5 md:px-5">
                  <p className="text-lg font-extrabold">Nothing found for &quot;{asked}&quot;.</p>
                  <p className="mt-0.5">Check the spelling, or try one of these.</p>
                </div>
                <Hints onPick={setQuery} />
              </>
            )
          ) : (
            <ul id="search-results" role="listbox" aria-label="Results" className="pb-2">
              {hits.map((h, i) => (
                <li
                  key={h.key}
                  id={`search-hit-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === cursor}
                  onPointerMove={() => setCursor(i)}
                >
                  {h.kind === "team" && i === 0 ? (
                    <TeamAnswer hit={h} selected={i === cursor} onClose={onClose} />
                  ) : (
                    <ResultRow hit={h} selected={i === cursor} onClose={onClose} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="hidden shrink-0 flex-wrap gap-x-[22px] gap-y-1.5 bg-ink px-5 py-[11px] text-[15px] font-semibold text-white md:flex">
          <span className="inline-flex items-center gap-[7px]">
            <Arrow to="up" />
            <Arrow to="down" /> to move
          </span>
          <span>Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}

const QUESTIONS = [
  { text: "Who has never made 26?", href: "/player/V%20Kohli", background: teamColor("Royal Challengers Bengaluru") },
  { text: "Which chase had nobody won before?", href: "/match/1359487", background: teamColor("Kolkata Knight Riders") },
  { text: "Who has played for the most teams?", href: "/players?ask=most-teams", background: PAINT.ink },
  { text: "Which teams have never won it?", href: "/teams", background: PAINT.teal },
];

function Questions({ onClose }: { onClose: () => void }) {
  return (
    <div className="px-3.5 pt-3.5 md:px-5 md:pt-5">
      <p className="mb-2.5 text-lg font-extrabold">Try a question</p>
      <div className="on-dark grid grid-cols-2 gap-2.5">
        {QUESTIONS.map((q) => (
          <Link
            key={q.text}
            href={q.href}
            onClick={onClose}
            className="bill font-display flex min-h-[76px] items-end px-4 pt-3.5 pb-4 text-xl leading-[1.12] text-white md:min-h-24 md:text-[25px]"
            style={{ background: q.background }}
          >
            {q.text}
          </Link>
        ))}
      </div>
    </div>
  );
}

const HINTS = [
  { title: "Players", how: "By name", examples: ["Dhoni", "Kohli", "Bumrah"] },
  {
    title: "Matches",
    how: "By team, season, ground or stage",
    examples: ["CSK v MI 2010", "Final 2016", "Wankhede"],
  },
  { title: "Teams", how: "By name or short code", examples: ["CSK", "RCB", "Deccan"] },
];

function Hints({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="grid gap-[18px] px-3.5 pt-4 pb-5 md:px-5 md:pt-5 md:pb-6">
      {HINTS.map((h) => (
        <div key={h.title} className="grid items-center gap-x-[18px] gap-y-1.5 md:grid-cols-[190px_1fr]">
          <span className="leading-tight">
            <span className="block text-lg font-extrabold">{h.title}</span>
            <span className="text-sm text-quiet">{h.how}</span>
          </span>
          <span className="flex flex-wrap gap-2">
            {h.examples.map((ex) => (
              <Button key={ex} onClick={() => onPick(ex)}>
                {ex}
              </Button>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/** When the best answer is a team, it gets a poster with its titles. */
function TeamAnswer({
  hit,
  selected,
  onClose,
}: {
  hit: TeamHit;
  selected: boolean;
  onClose: () => void;
}) {
  const finals = useFinals();
  const paint = teamPaint(hit.name);
  const won = SEASONS.filter((y) => {
    const winner = finals.get(y)?.winner;
    return winner != null && franchiseByName(winner)?.code === hit.code;
  });
  const f = FRANCHISES.find((x) => x.code === hit.code);
  const played = (y: number) => f != null && y >= f.firstSeason && y <= f.lastSeason && !f.gaps?.includes(y);
  const line =
    finals.size === 0
      ? ""
      : won.length === 0
        ? `No titles in ${plural(SEASONS.filter(played).length, "season")}`
        : won.length <= 3
          ? `${numberWord(won.length, true)} ${won.length === 1 ? "title" : "titles"}, in ${listWords(won.map(String))}`
          : `${numberWord(won.length, true)} titles, between ${won[0]} and ${won[won.length - 1]}`;
  const box = mix(paint.background, paint.ink, 0.35);
  return (
    <Link
      href={`/team/${hit.code}`}
      onClick={onClose}
      tabIndex={-1}
      className={`block border-4 px-3.5 pt-3.5 pb-4 md:px-4 md:pt-[18px] ${selected ? "border-marigold" : "border-transparent"}`}
      style={{ ...rays(paint.background, paint.ray, "88% 120%"), color: paint.ink }}
    >
      <span className="flex items-center gap-4">
        <span className="hidden md:block">
          <Disc team={hit.name} size={104} />
        </span>
        <span className="md:hidden">
          <Disc team={hit.name} size={72} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-display block text-[30px] leading-[1.02] md:text-[46px]">{hit.name}</span>
          <span className="mt-1.5 block text-base font-bold md:text-[19px]">{line}</span>
        </span>
      </span>
      <span className="mt-4 flex gap-[3px]" role="img" aria-label={line}>
        {SEASONS.map((y) => (
          <span
            key={y}
            className="h-[26px] flex-1"
            style={{
              background: won.includes(y) ? PAINT.marigold : played(y) ? box : "transparent",
              boxShadow: won.includes(y) ? `inset 0 0 0 1.5px ${PAINT.ink}` : `inset 0 0 0 1.5px ${box}`,
            }}
          />
        ))}
      </span>
      <span className="mt-1 flex justify-between text-sm font-bold">
        <span>{SEASONS[0]}</span>
        {won.length > 0 && <span>Yellow means they won the title</span>}
        <span>{SEASONS[SEASONS.length - 1]}</span>
      </span>
    </Link>
  );
}

function ResultRow({
  hit,
  selected,
  onClose,
}: {
  hit: Hit;
  selected: boolean;
  onClose: () => void;
}) {
  return (
    <Link
      href={hrefFor(hit)}
      onClick={onClose}
      tabIndex={-1}
      className={`flex min-h-14 items-center gap-3.5 px-3.5 py-[7px] md:px-5 ${selected ? "bg-pale" : ""}`}
    >
      <span className="flex w-[60px] shrink-0 items-center gap-0.5">
        {hit.kind === "match" ? (
          <>
            <TeamBadge team={hit.team_1} size={28} season={hit.season} />
            <TeamBadge team={hit.team_2} size={28} season={hit.season} />
          </>
        ) : (
          <TeamBadge team={hit.kind === "team" ? hit.name : hit.team} size={38} />
        )}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[17px] font-extrabold">{primaryLabel(hit)}</span>
        <span className="block text-sm text-quiet">{secondaryLabel(hit)}</span>
      </span>
      <span className="text-sm font-bold">{{ player: "Player", match: "Match", team: "Team" }[hit.kind]}</span>
    </Link>
  );
}

function hrefFor(h: Hit): string {
  if (h.kind === "team") return `/team/${h.code}`;
  if (h.kind === "match") return matchHref(h);
  return `/player/${encodeURIComponent(h.key.replace(/^player-/, ""))}`;
}

function primaryLabel(h: Hit): string {
  if (h.kind === "team") return h.name;
  if (h.kind === "match") return `${teamCity(h.team_1)} v ${teamCity(h.team_2)}`;
  return h.label;
}

function yearsText(first: number, last: number): string {
  return first === last ? String(first) : `${first} to ${last}`;
}

function secondaryLabel(h: Hit): string {
  if (h.kind === "team") {
    const f = FRANCHISES.find((fr) => fr.code === h.code);
    return f ? `${f.code}, ${yearsText(f.firstSeason, f.lastSeason)}` : h.code;
  }
  if (h.kind === "match") {
    const stage = h.match_stage?.toLowerCase().startsWith("league")
      ? `Match ${h.match_number}`
      : h.match_stage;
    return [stage, formatDate(h.date), h.venue ? venueStadium(canonicalVenue(h.venue)) : ""]
      .filter(Boolean)
      .join(", ");
  }
  return h.sub;
}

/* ── Scoring ────────────────────────────────────────────────────────── */

/**
 * Simple substring score: 1.0 for whole-word match, 0.7 for prefix, 0.5 for
 * contains. Returns the best score across `haystacks`. Supports multi-word
 * queries — every token must match somewhere.
 */
function bestScore(haystacks: string[], q: string): number {
  // "CSK v MI" and "CSK vs MI" mean the same two teams.
  const tokens = q.split(/\s+/).filter((t) => t && t !== "v" && t !== "vs");
  if (tokens.length === 0) return 0;
  let total = 0;
  for (const tok of tokens) {
    let best = 0;
    for (const h of haystacks) {
      const hl = h.toLowerCase();
      if (hl === tok) best = Math.max(best, 1);
      else if (hl.startsWith(tok)) best = Math.max(best, 0.7);
      else if (hl.includes(` ${tok}`)) best = Math.max(best, 0.65);
      else if (hl.includes(tok)) best = Math.max(best, 0.5);
    }
    if (best === 0) return 0; // every token must match
    total += best;
  }
  return total / tokens.length;
}

function franchiseShortFor(name: string): string | null {
  for (const f of FRANCHISES) if (f.allNames.includes(name)) return f.code;
  return null;
}

function SearchIcon({ size }: { size: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      className="shrink-0"
    >
      <circle cx="8.5" cy="8.5" r="6" />
      <path d="M13 13 L18.5 18.5" />
    </svg>
  );
}
