"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDuckQuery } from "@/lib/use-duck-query";
import { FRANCHISES, franchiseColor } from "@/lib/franchises";
import { matchHref } from "@/lib/match-href";
import { TeamBadge } from "./team-badge";

/**
 * Top-bar search trigger + ⌘K command palette.
 *
 * The pill itself is just a button; clicking it (or pressing ⌘K / Ctrl+K
 * anywhere on the page) opens a fixed-position dialog with three indexes:
 * players, matches, and franchises. Match data is loaded lazily on first open
 * via DuckDB-WASM and then cached for the rest of the session.
 */
export function SearchPill() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="flex items-center justify-center lg:justify-start gap-1.5 border border-ipl-line rounded-[7px] w-9 h-9 lg:w-auto lg:h-auto lg:px-2.5 lg:py-[5px] text-[12px] text-ipl-sub bg-ipl-bg lg:min-w-[220px] cursor-text hover:border-ipl-line2"
      >
        <SearchIcon />
        <span className="hidden lg:inline flex-1 min-w-0 truncate text-left">
          Search players, matches, teams…
        </span>
        <span className="hidden lg:inline-block font-mono text-[10px] text-ipl-soft border border-ipl-line px-1 rounded-[3px] leading-[1.4]">
          ⌘K
        </span>
      </button>
      {open && <Palette onClose={() => setOpen(false)} />}
    </>
  );
}

/* ── Palette ────────────────────────────────────────────────────────── */

type PlayerHit = { kind: "player"; key: string; label: string; sub: string };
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

  // Players — keyed on `unique_name` since that's what /player/[name] expects.
  const playersQ = useDuckQuery<{ unique_name: string; display_name: string; first_season: number; last_season: number }>(
    `SELECT unique_name, display_name, CAST(first_season AS BIGINT) AS first_season, CAST(last_season AS BIGINT) AS last_season
       FROM players_meta WHERE unique_name IS NOT NULL`,
  );

  // Matches — the whole index. ~1,200 rows, fine to ship to the client.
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
    // dialog can show a "what you can search" hint instead.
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
              sub: `${p.first_season}–${p.last_season}`,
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

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      const h = hits[cursor];
      if (h) {
        router.push(hrefFor(h));
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/30"
      onClick={onClose}
    >
      <div
        className="w-[640px] max-w-[92vw] rounded-[10px] bg-ipl-surface border border-ipl-line shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-ipl-line2">
          <SearchIcon />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Players · matches · teams"
            className="flex-1 bg-transparent text-[14px] text-ipl-ink placeholder-ipl-sub focus:outline-none"
          />
          <span className="font-mono text-[10px] text-ipl-soft border border-ipl-line px-1 rounded-[3px] leading-[1.4]">
            ESC
          </span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {query.trim() === "" ? (
            <EmptyHint />
          ) : hits.length === 0 ? (
            <div className="px-3.5 py-6 text-center text-[12px] text-ipl-sub">No matches.</div>
          ) : (
            hits.map((h, i) => (
              <ResultRow
                key={h.key}
                hit={h}
                selected={i === cursor}
                onHover={() => setCursor(i)}
                onClose={onClose}
              />
            ))
          )}
        </div>
        <div className="flex items-center justify-between border-t border-ipl-line2 px-3 py-1.5 text-[10px] text-ipl-sub font-mono">
          <span>↑↓ navigate · ↵ open</span>
          <span>
            {playersQ.status === "success" ? playersQ.data.length : "…"} players ·{" "}
            {matchesQ.status === "success" ? matchesQ.data.length : "…"} matches ·{" "}
            {FRANCHISES.length} teams
          </span>
        </div>
      </div>
    </div>
  );
}

function EmptyHint() {
  const hints: { kind: "Players" | "Matches" | "Teams"; what: string; examples: string[] }[] = [
    { kind: "Players", what: "by name", examples: ["dhoni", "kohli", "bumrah"] },
    {
      kind: "Matches",
      what: "by team, season, venue, or stage",
      examples: ["csk vs mi 2010", "final 2016", "wankhede"],
    },
    { kind: "Teams", what: "by name or short code", examples: ["csk", "rcb", "deccan"] },
  ];
  return (
    <div className="px-3.5 py-4 flex flex-col gap-3">
      <div className="text-[10px] uppercase font-semibold tracking-[0.08em] text-ipl-sub">
        Start typing to search
      </div>
      {hints.map((h) => (
        <div key={h.kind} className="grid gap-2 items-baseline" style={{ gridTemplateColumns: "70px 1fr" }}>
          <div className="text-[11px] font-semibold text-ipl-ink">{h.kind}</div>
          <div className="text-[11px] text-ipl-sub">
            {h.what}
            <div className="mt-1 flex flex-wrap gap-1">
              {h.examples.map((ex) => (
                <span
                  key={ex}
                  className="font-mono text-[10px] text-ipl-sub border border-ipl-line rounded-[3px] px-1 py-[1px]"
                >
                  {ex}
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ResultRow({
  hit,
  selected,
  onHover,
  onClose,
}: {
  hit: Hit;
  selected: boolean;
  onHover: () => void;
  onClose: () => void;
}) {
  const href = hrefFor(hit);
  const base =
    "flex items-center gap-3 px-3.5 py-2 border-l-2 cursor-pointer " +
    (selected ? "bg-ipl-line2/70 border-ipl-accent" : "border-transparent hover:bg-ipl-line2/40");
  return (
    <Link href={href} className={base} onMouseEnter={onHover} onClick={onClose}>
      <Icon hit={hit} />
      <div className="flex-1 min-w-0">
        <div className="text-[13px] text-ipl-ink truncate">{primaryLabel(hit)}</div>
        <div className="text-[10px] text-ipl-sub truncate">{secondaryLabel(hit)}</div>
      </div>
      <Kind hit={hit} />
    </Link>
  );
}

function Icon({ hit }: { hit: Hit }) {
  if (hit.kind === "team") {
    return <TeamBadge team={hit.name} size={22} />;
  }
  if (hit.kind === "match") {
    return (
      <div className="flex items-center gap-0.5 shrink-0">
        <TeamBadge team={hit.team_1} size={18} season={hit.season} />
        <TeamBadge team={hit.team_2} size={18} season={hit.season} />
      </div>
    );
  }
  return (
    <div className="w-[22px] h-[22px] rounded-full bg-ipl-line2 flex items-center justify-center font-mono text-[10px] text-ipl-sub shrink-0">
      {initials(hit.label)}
    </div>
  );
}

function Kind({ hit }: { hit: Hit }) {
  if (hit.kind === "team") {
    const color = franchiseColor({ ...FRANCHISES.find((f) => f.code === hit.code)! });
    return (
      <span className="text-[10px] uppercase font-semibold tracking-[0.08em] shrink-0" style={{ color }}>
        Team
      </span>
    );
  }
  return (
    <span className="text-[10px] uppercase font-semibold tracking-[0.08em] text-ipl-sub shrink-0">
      {hit.kind}
    </span>
  );
}

function hrefFor(h: Hit): string {
  if (h.kind === "team") return `/team/${h.code}`;
  if (h.kind === "match") return matchHref(h);
  return `/player/${encodeURIComponent(h.key.replace(/^player-/, ""))}`;
}

function primaryLabel(h: Hit): string {
  if (h.kind === "team") return h.name;
  if (h.kind === "match") return `${h.team_1} vs ${h.team_2}`;
  return h.label;
}

function secondaryLabel(h: Hit): string {
  if (h.kind === "team") {
    const f = FRANCHISES.find((fr) => fr.code === h.code);
    return f ? `${f.code} · ${f.firstSeason}–${f.lastSeason}` : h.code;
  }
  if (h.kind === "match") {
    const parts = [String(h.season), h.match_stage, h.venue].filter(Boolean);
    return parts.join(" · ");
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
  const tokens = q.split(/\s+/).filter(Boolean);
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

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function SearchIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.5 10.5 L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
