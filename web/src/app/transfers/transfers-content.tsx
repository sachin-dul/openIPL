"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePlayerNames } from "@/lib/player-names";
import { canonicalTeam, teamColor, teamShort } from "@/lib/teams";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/card";
import { PageHead } from "@/components/page-head";
import { TransferSankey, NEW_NODE, LEFT_NODE } from "./sankey";

type PlayerRow = { player: string; team: string; season: number };

export type TransitionData = {
  fromYear: number;
  toYear: number;
  links: TransferLink[];
  retained: Map<string, string[]>;
  leftTeams: string[];
  rightTeams: string[];
};

type WindowClassification = {
  links: TransferLink[];
  retained: Map<string, string[]>;
  leftTeams: string[];
  rightTeams: string[];
};

/**
 * Page-local franchise collapse. `canonicalTeam()` from @/lib/teams already
 * folds RCB Bangalore↔Bengaluru and the two RPS spellings; on a transfers
 * page we additionally treat the two-name rebrands as the same franchise so
 * the 2019 (DD→DC) and 2021 (KXIP→PBKS) transition years don't show every
 * roster carryover as a "switch".
 */
const FRANCHISE_REBRANDS: Record<string, string> = {
  "Delhi Daredevils": "Delhi Capitals",
  "Kings XI Punjab": "Punjab Kings",
};

function franchise(name: string): string {
  const c = canonicalTeam(name);
  return FRANCHISE_REBRANDS[c] ?? c;
}

export type TransferLink = {
  from: string;
  to: string;
  players: string[];
};

const DEFAULT_WINDOW = 2; // default "from" sits 2 seasons before "to" → 3-year window inclusive
const FIRST_SEASON = SEASONS[0];

export function TransfersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const defaultTo = LATEST_SEASON;
  const defaultFrom = Math.max(FIRST_SEASON, LATEST_SEASON - DEFAULT_WINDOW);

  const rawTo = Number(searchParams.get("to") ?? defaultTo);
  const rawFrom = Number(searchParams.get("from") ?? defaultFrom);

  const toYear =
    Number.isFinite(rawTo) && rawTo > FIRST_SEASON && rawTo <= LATEST_SEASON
      ? rawTo
      : defaultTo;
  const fromYear =
    Number.isFinite(rawFrom) && rawFrom >= FIRST_SEASON && rawFrom < toYear
      ? rawFrom
      : Math.max(FIRST_SEASON, toYear - DEFAULT_WINDOW);

  function setRange(nextFrom: number, nextTo: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("from", String(nextFrom));
    params.set("to", String(nextTo));
    router.push(`/transfers?${params.toString()}`, { scroll: false });
  }

  function setFrom(f: number) {
    const t = f >= toYear ? Math.min(LATEST_SEASON, f + 1) : toYear;
    setRange(f, t);
  }

  function setTo(t: number) {
    const f = t <= fromYear ? Math.max(FIRST_SEASON, t - 1) : fromYear;
    setRange(f, t);
  }

  const years = useMemo(() => {
    const ys: number[] = [];
    for (let y = fromYear; y <= toYear; y++) ys.push(y);
    return ys;
  }, [fromYear, toYear]);

  const q = useDuckQuery<PlayerRow>(
    `SELECT player, team, CAST(season AS BIGINT) AS season
     FROM players
     WHERE season IN (${years.join(",")})`,
  );

  const transitions = useMemo(() => {
    // player → year → team (canonical franchise)
    const byPlayer = new Map<string, Map<number, string>>();
    if (q.status === "success") {
      for (const r of q.data) {
        let m = byPlayer.get(r.player);
        if (!m) {
          m = new Map();
          byPlayer.set(r.player, m);
        }
        m.set(r.season, franchise(r.team));
      }
    }

    const classifyPair = (yA: number, yB: number): WindowClassification => {
      const linkMap = new Map<string, TransferLink>();
      const retained = new Map<string, string[]>();
      const leftSet = new Set<string>();
      const rightSet = new Set<string>();

      const pushLink = (from: string, to: string, player: string) => {
        const key = `${from}::${to}`;
        const existing = linkMap.get(key);
        if (existing) existing.players.push(player);
        else linkMap.set(key, { from, to, players: [player] });
        if (from !== NEW_NODE) leftSet.add(from);
        if (to !== LEFT_NODE) rightSet.add(to);
      };

      for (const [player, yearMap] of byPlayer) {
        const prev = yearMap.get(yA);
        const curr = yearMap.get(yB);
        if (!prev && curr) {
          pushLink(NEW_NODE, curr, player);
        } else if (prev && !curr) {
          pushLink(prev, LEFT_NODE, player);
        } else if (prev && curr && prev === curr) {
          const list = retained.get(prev) ?? [];
          list.push(player);
          retained.set(prev, list);
          leftSet.add(prev);
          rightSet.add(curr);
        } else if (prev && curr) {
          pushLink(prev, curr, player);
        }
      }

      return {
        links: [...linkMap.values()],
        retained,
        leftTeams: [...leftSet],
        rightTeams: [...rightSet],
      };
    };

    const result: TransitionData[] = [];
    for (let i = 0; i < years.length - 1; i++) {
      const yA = years[i];
      const yB = years[i + 1];
      const c = classifyPair(yA, yB);
      result.push({ fromYear: yA, toYear: yB, ...c });
    }
    return result;
  }, [q, years]);

  const hasAnyMovement = transitions.some((t) => t.links.length > 0);

  return (
    <div>
      <PageHead
        title={`Transfers — IPL ${fromYear} → ${toYear}`}
        sub={`Movement from IPL ${fromYear} → IPL ${toYear} (appearance-based)`}
        right={
          <RangePicker
            from={fromYear}
            to={toYear}
            onFromChange={setFrom}
            onToChange={setTo}
          />
        }
      />

      <Card kicker="PLAYER FLOW" title={`${fromYear} → ${toYear}`} padded>
        {q.status === "loading" && <LoadingCell />}
        {q.status === "error" && <ErrorCell message={q.error.message} />}
        {q.status === "success" && !hasAnyMovement && (
          <div className="p-6 text-center text-ipl-sub text-sm">
            No movement data for this window.
          </div>
        )}
        {q.status === "success" && hasAnyMovement && (
          <TransferSankey years={years} transitions={transitions} />
        )}
      </Card>

      {q.status === "success" && hasAnyMovement && (
        <div className="mt-3.5">
          <PerTeamBreakdown transitions={transitions} />
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   RANGE PICKER — From/To season selectors (window: start → end)
   -------------------------------------------------------------------------- */

function RangePicker({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: number;
  to: number;
  onFromChange: (y: number) => void;
  onToChange: (y: number) => void;
}) {
  // "from" can be any season strictly before LATEST; "to" any season strictly
  // after FIRST. The setters re-clamp the partner value if the user picks an
  // overlapping pair (e.g. from === to).
  const fromOptions = SEASONS.filter((y) => y < LATEST_SEASON).slice().reverse();
  const toOptions = SEASONS.filter((y) => y > FIRST_SEASON).slice().reverse();

  const labelCls =
    "text-[10px] uppercase tracking-[0.08em] text-ipl-sub font-semibold";
  const selectCls =
    "bg-ipl-surface border border-ipl-line rounded-md px-2 py-1 text-[12px] text-ipl-ink font-medium focus:outline-none focus:border-ipl-accent";

  return (
    <div className="inline-flex items-center gap-2.5">
      <label className="inline-flex items-center gap-1.5">
        <span className={labelCls}>From</span>
        <select
          value={from}
          onChange={(e) => onFromChange(Number(e.target.value))}
          className={selectCls}
        >
          {fromOptions.map((y) => (
            <option key={y} value={y}>
              IPL {y}
            </option>
          ))}
        </select>
      </label>
      <label className="inline-flex items-center gap-1.5">
        <span className={labelCls}>To</span>
        <select
          value={to}
          onChange={(e) => onToChange(Number(e.target.value))}
          className={selectCls}
        >
          {toOptions.map((y) => (
            <option key={y} value={y} disabled={y <= from}>
              IPL {y}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/* --------------------------------------------------------------------------
   PER-TEAM BREAKDOWN
   -------------------------------------------------------------------------- */

function PerTeamBreakdown({
  transitions,
}: {
  transitions: TransitionData[];
}) {
  const teams = useMemo(() => {
    const set = new Set<string>();
    for (const t of transitions) {
      for (const team of t.leftTeams) set.add(team);
      for (const team of t.rightTeams) set.add(team);
    }
    return [...set].sort((a, b) => teamShort(a).localeCompare(teamShort(b)));
  }, [transitions]);

  return (
    <Card kicker="BREAKDOWN" title="Per-team movement" padded={false}>
      <div className="grid grid-cols-2 gap-px bg-ipl-line">
        {teams.map((t) => (
          <TeamCard key={t} team={t} transitions={transitions} />
        ))}
      </div>
    </Card>
  );
}

function TeamCard({
  team,
  transitions,
}: {
  team: string;
  transitions: TransitionData[];
}) {
  const color = teamColor(team);
  const rows = transitions.filter(
    (t) => t.leftTeams.includes(team) || t.rightTeams.includes(team),
  );
  return (
    <div className="bg-ipl-surface p-3.5">
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-ipl-line2">
        <TeamBadge team={team} size={26} />
        <span className="font-semibold text-ipl-ink text-[14px]">
          {teamShort(team)}
        </span>
        <span className="text-ipl-sub text-[12px]">{team}</span>
      </div>
      <div className="flex flex-col">
        {rows.map((t, i) => {
          const ins = t.links.filter((l) => l.to === team);
          const outs = t.links.filter((l) => l.from === team);
          const retainedList = t.retained.get(team) ?? [];
          const totalIn = ins.reduce((a, l) => a + l.players.length, 0);
          const totalOut = outs.reduce((a, l) => a + l.players.length, 0);
          return (
            <div
              key={`${t.fromYear}-${t.toYear}`}
              className={
                i > 0 ? "pt-3 mt-3 border-t border-ipl-line2" : undefined
              }
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[11px] font-semibold text-ipl-ink uppercase tracking-[0.05em]">
                  {t.fromYear} → {t.toYear}
                </span>
                <span className="ml-auto text-[10px] text-ipl-sub uppercase tracking-[0.08em]">
                  <span
                    style={{ color: "var(--color-ipl-pos)" }}
                    className="font-semibold"
                  >
                    In {totalIn}
                  </span>
                  <span className="text-ipl-soft mx-1">·</span>
                  <span
                    style={{ color: "var(--color-ipl-neg)" }}
                    className="font-semibold"
                  >
                    Out {totalOut}
                  </span>
                  <span className="text-ipl-soft mx-1">·</span>
                  <span style={{ color }} className="font-semibold">
                    Ret {retainedList.length}
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <MovementColumn
                  heading={`In · ${totalIn}`}
                  tone="var(--color-ipl-pos)"
                  links={ins}
                  direction="from"
                />
                <MovementColumn
                  heading={`Out · ${totalOut}`}
                  tone="var(--color-ipl-neg)"
                  links={outs}
                  direction="to"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MovementColumn({
  heading,
  tone,
  links,
  direction,
}: {
  heading: string;
  tone: string;
  links: TransferLink[];
  direction: "from" | "to";
}) {
  const { resolve } = usePlayerNames();
  const sorted = [...links].sort((a, b) => b.players.length - a.players.length);
  return (
    <div>
      <div
        className="text-[10px] uppercase tracking-[0.08em] font-bold mb-1.5"
        style={{ color: tone }}
      >
        {heading}
      </div>
      {sorted.length === 0 ? (
        <div className="text-ipl-soft text-[11px]">—</div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {sorted.map((l) => {
            const otherTeam = direction === "from" ? l.from : l.to;
            return (
              <li key={l.from + "->" + l.to} className="text-[11px]">
                <CounterpartyLabel id={otherTeam} />
                <ul className="mt-0.5 ml-2 flex flex-wrap gap-x-1.5 gap-y-0.5">
                  {l.players.map((p) => (
                    <li key={p}>
                      <Link
                        href={`/player/${encodeURIComponent(p)}`}
                        className="text-ipl-ink/90 hover:text-ipl-accent hover:underline transition-colors"
                      >
                        {resolve(p)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CounterpartyLabel({ id }: { id: string }) {
  if (id === NEW_NODE) {
    return (
      <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-ipl-sub">
        New entrants
      </span>
    );
  }
  if (id === LEFT_NODE) {
    return (
      <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-ipl-sub">
        Departed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <TeamBadge team={id} size={16} />
      <span className="font-semibold text-ipl-ink text-[11px]">
        {teamShort(id)}
      </span>
    </span>
  );
}

/* --------------------------------------------------------------------------
   SHARED CELLS
   -------------------------------------------------------------------------- */

function LoadingCell() {
  return <div className="p-6 text-center text-ipl-sub text-sm">Loading…</div>;
}

function ErrorCell({ message }: { message: string }) {
  return (
    <pre className="p-4 text-ipl-neg text-xs whitespace-pre-wrap">{message}</pre>
  );
}
