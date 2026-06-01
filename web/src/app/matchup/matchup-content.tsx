"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePlayerNames } from "@/lib/player-names";
import { teamColor } from "@/lib/teams";
import { WICKET_EXCLUDE } from "@/lib/cricket-sql";
import { overLabel } from "@/lib/over-label";
import { TeamBadge } from "@/components/team-badge";
import { Card } from "@/components/card";
import { Stat } from "@/components/stat";
import { PageHead } from "@/components/page-head";
import {
  DismissalBar,
  type DismissalRow,
} from "@/components/charts/dismissal-bar";

const DEFAULT_BATTER = "V Kohli";
const DEFAULT_BOWLER = "JJ Bumrah";

type SummaryRow = {
  balls: number;
  innings: number;
  runs: number;
  dismissals: number;
  fours: number;
  sixes: number;
  dots: number;
};

type DismissalRaw = { wicket_kind: string; n: number };

type TimelineRow = {
  season: number;
  match_number: number;
  over: number;
  ball: number;
  wicket_kind: string;
};

type PhaseRow = {
  phase: string;
  balls: number;
  runs: number;
  wkts: number;
};

type PlayerInfo = { team: string | null; role: string | null };

type PlayerOption = {
  unique_name: string;
  display_name: string;
  registry_name: string | null;
  last_season: number;
};

export function MatchupContent() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const batter = params.get("batter") ?? DEFAULT_BATTER;
  const bowler = params.get("bowler") ?? DEFAULT_BOWLER;

  function setPlayers(next: { batter?: string; bowler?: string }) {
    const sp = new URLSearchParams(params.toString());
    if (next.batter !== undefined) {
      if (next.batter) sp.set("batter", next.batter);
      else sp.delete("batter");
    }
    if (next.bowler !== undefined) {
      if (next.bowler) sp.set("bowler", next.bowler);
      else sp.delete("bowler");
    }
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  }

  // Combobox source — loaded once and cached at the runQuery layer, so the
  // second picker reuses the result with no extra request.
  const playersQ = useDuckQuery<PlayerOption>(
    `SELECT unique_name, display_name, registry_name,
            CAST(last_season AS BIGINT) AS last_season
       FROM players_meta
      WHERE unique_name IS NOT NULL
      ORDER BY last_season DESC NULLS LAST, display_name`,
  );

  // ball_by_ball.batter / .bowler is usually the player's unique_name, but for
  // a few hundred rows (mostly newer players where the registry differs from
  // the canonical key) it's the registry_name instead. We accept either form
  // in the WHERE clause so picking a name from the dropdown never silently
  // shows zero. When playersQ hasn't loaded yet the list collapses to just the
  // URL param — same behavior as the old single-equality fixture.
  const batterKeys = useMemo(
    () => alternateKeys(batter, playersQ.status === "success" ? playersQ.data : []),
    [batter, playersQ],
  );
  const bowlerKeys = useMemo(
    () => alternateKeys(bowler, playersQ.status === "success" ? playersQ.data : []),
    [bowler, playersQ],
  );
  const batterList = sqlList(batterKeys);
  const bowlerList = sqlList(bowlerKeys);
  const fixture = `batter IN (${batterList}) AND bowler IN (${bowlerList})`;

  // Career-deliveries summary: balls, runs, dismissals, dots, boundaries. Wides
  // and no-balls are excluded from the legal-ball count so SR/dot% stay clean.
  const summaryQ = useDuckQuery<SummaryRow>(
    `SELECT
        CAST(SUM(CASE WHEN COALESCE(wides,0)=0 AND COALESCE(noballs,0)=0 THEN 1 ELSE 0 END) AS BIGINT) AS balls,
        CAST(COUNT(DISTINCT (season, match_number)) AS BIGINT) AS innings,
        CAST(SUM(batter_runs) AS BIGINT) AS runs,
        CAST(SUM(CASE WHEN is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS BIGINT) AS dismissals,
        CAST(SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS BIGINT) AS fours,
        CAST(SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS BIGINT) AS sixes,
        CAST(SUM(CASE WHEN batter_runs = 0 AND COALESCE(wides,0)=0 AND COALESCE(noballs,0)=0
                      THEN 1 ELSE 0 END) AS BIGINT) AS dots
     FROM ball_by_ball
     WHERE ${fixture}`,
  );

  const dismissalsQ = useDuckQuery<DismissalRaw>(
    `SELECT wicket_kind,
            CAST(COUNT(*) AS BIGINT) AS n
     FROM ball_by_ball
     WHERE ${fixture}
       AND is_wicket AND ${WICKET_EXCLUDE}
     GROUP BY wicket_kind
     ORDER BY n DESC`,
  );

  const timelineQ = useDuckQuery<TimelineRow>(
    `SELECT CAST(season AS BIGINT) AS season,
            CAST(match_number AS BIGINT) AS match_number,
            CAST(over AS BIGINT) AS over,
            CAST(CASE WHEN ball ~ '^[0-9]+$' THEN CAST(ball AS BIGINT) ELSE 0 END AS BIGINT) AS ball,
            wicket_kind
     FROM ball_by_ball
     WHERE ${fixture}
       AND is_wicket AND ${WICKET_EXCLUDE}
     ORDER BY season DESC, over DESC`,
  );

  const phaseQ = useDuckQuery<PhaseRow>(
    `SELECT phase,
            CAST(SUM(CASE WHEN COALESCE(wides,0)=0 AND COALESCE(noballs,0)=0 THEN 1 ELSE 0 END) AS BIGINT) AS balls,
            CAST(SUM(batter_runs) AS BIGINT) AS runs,
            CAST(SUM(CASE WHEN is_wicket AND ${WICKET_EXCLUDE} THEN 1 ELSE 0 END) AS BIGINT) AS wkts
     FROM ball_by_ball
     WHERE ${fixture} AND phase IS NOT NULL
     GROUP BY phase`,
  );

  // Latest team + role for each player — fed into PlayerPicker chips. Same
  // alternate-keys trick: a player whose unique_name differs from the
  // registry-style string in `players.player` still gets the right chip.
  const batterInfoQ = useDuckQuery<PlayerInfo>(
    `SELECT
        (SELECT team FROM (
            SELECT team, ROW_NUMBER() OVER (PARTITION BY 1 ORDER BY season DESC) AS rk
            FROM players WHERE player IN (${batterList}) AND team IS NOT NULL
          ) WHERE rk = 1) AS team,
        (SELECT ANY_VALUE(role) FROM players WHERE player IN (${batterList})) AS role`,
  );
  const bowlerInfoQ = useDuckQuery<PlayerInfo>(
    `SELECT
        (SELECT team FROM (
            SELECT team, ROW_NUMBER() OVER (PARTITION BY 1 ORDER BY season DESC) AS rk
            FROM players WHERE player IN (${bowlerList}) AND team IS NOT NULL
          ) WHERE rk = 1) AS team,
        (SELECT ANY_VALUE(role) FROM players WHERE player IN (${bowlerList})) AS role`,
  );

  const summary = summaryQ.status === "success" ? summaryQ.data[0] : null;
  const batterInfo = batterInfoQ.status === "success" ? batterInfoQ.data[0] : null;
  const bowlerInfo = bowlerInfoQ.status === "success" ? bowlerInfoQ.data[0] : null;

  // "Empty" = both queries resolved and there's zero shared deliveries.
  const summaryReady = summaryQ.status === "success";
  const hasData = (summary?.balls ?? 0) > 0;
  // A name with no team and no role (after info resolves) didn't match
  // anything in `players` — useful to flag a typo distinct from "real
  // players who happen to have never faced each other".
  const batterUnknown =
    batterInfoQ.status === "success" && !batterInfo?.team && !batterInfo?.role;
  const bowlerUnknown =
    bowlerInfoQ.status === "success" && !bowlerInfo?.team && !bowlerInfo?.role;

  const playerOptions = playersQ.status === "success" ? playersQ.data : [];

  function swap() {
    setPlayers({ batter: bowler, bowler: batter });
  }

  return (
    <div>
      <PageHead
        title="Matchup · Batter vs Bowler"
        sub="Every legal delivery they've shared, broken into shape."
      />

      {/* Hero */}
      <div className="bg-ipl-surface border border-ipl-line rounded-[14px] p-5 relative">
        <ShareButton />
        <div
          className="grid items-center gap-4"
          style={{ gridTemplateColumns: "1fr auto 1fr" }}
        >
          <PlayerPicker
            label="Batter"
            value={batter}
            info={batterInfo}
            options={playerOptions}
            unknown={batterUnknown}
            excludeKey={bowler}
            onChange={(v) => setPlayers({ batter: v })}
          />
          <div className="flex flex-col items-center gap-2 px-3">
            <div
              className="font-mono font-semibold leading-[0.9] tracking-[-0.05em]"
              style={{
                fontSize: 64,
                color: "var(--color-ipl-accent)",
              }}
            >
              {summary && summaryReady ? summary.balls : "—"}
            </div>
            <div className="text-[11px] text-ipl-sub font-semibold tracking-[0.08em] uppercase">
              Balls · {summary?.innings ?? 0} innings
            </div>
            <button
              type="button"
              onClick={swap}
              title="Swap batter and bowler"
              aria-label="Swap batter and bowler"
              className="mt-1 w-7 h-7 rounded-full border border-ipl-line bg-ipl-bg text-ipl-sub hover:text-ipl-accent hover:border-ipl-accent flex items-center justify-center transition-colors"
            >
              <SwapIcon />
            </button>
          </div>
          <PlayerPicker
            label="Bowler"
            value={bowler}
            info={bowlerInfo}
            options={playerOptions}
            unknown={bowlerUnknown}
            excludeKey={batter}
            onChange={(v) => setPlayers({ bowler: v })}
            right
          />
        </div>
      </div>

      {summaryReady && !hasData ? (
        <EmptyMatchupBanner
          batter={batter}
          bowler={bowler}
          batterUnknown={batterUnknown}
          bowlerUnknown={bowlerUnknown}
        />
      ) : null}

      {/* 5 stat tiles */}
      <div className="grid grid-cols-5 gap-2.5 mt-3.5">
        <Card padded>
          <Stat label="Runs" value={summary?.runs ?? "—"} />
        </Card>
        <Card padded>
          <Stat
            label="SR"
            value={
              summary && summary.balls > 0
                ? ((summary.runs / summary.balls) * 100).toFixed(1)
                : "—"
            }
          />
        </Card>
        <Card padded>
          <Stat
            label="Dismissed"
            value={summary?.dismissals != null ? `${summary.dismissals}×` : "—"}
          />
        </Card>
        <Card padded>
          <Stat
            label="Dot %"
            value={
              summary && summary.balls > 0
                ? Math.round((summary.dots / summary.balls) * 100)
                : "—"
            }
            unit="%"
          />
        </Card>
        <Card padded>
          <Stat
            label="Boundaries"
            value={summary ? summary.fours + summary.sixes : "—"}
            sub={
              summary
                ? `${summary.fours}×4 · ${summary.sixes}×6`
                : undefined
            }
          />
        </Card>
      </div>

      {/* Phase breakdown + dismissals timeline */}
      <div
        className="grid gap-3.5 mt-3.5"
        style={{ gridTemplateColumns: "1.3fr 1fr" }}
      >
        <Card kicker="PHASE BREAKDOWN" title="When they meet" padded>
          <PhaseBoxes
            rows={phaseQ.status === "success" ? phaseQ.data : []}
            loading={phaseQ.status === "loading"}
          />
        </Card>
        <Card
          kicker="DISMISSALS"
          title={`How ${shortName(bowler)} got ${shortName(batter)}`}
          padded
        >
          <Timeline
            rows={timelineQ.status === "success" ? timelineQ.data : []}
            loading={timelineQ.status === "loading"}
          />
        </Card>
      </div>

      {/* Dismissal mix */}
      <div className="mt-3.5">
        <Card
          kicker={`HOW ${shortName(bowler).toUpperCase()} GETS ${shortName(batter).toUpperCase()}`}
          title={`Dismissal mix · ${summary?.dismissals ?? 0} dismissals`}
          padded
        >
          <DismissalsCard
            rows={dismissalsQ.status === "success" ? dismissalsQ.data : []}
            loading={dismissalsQ.status === "loading"}
            color={teamColor(bowlerInfo?.team ?? "")}
          />
        </Card>
      </div>
    </div>
  );
}

/* ── Player picker ───────────────────────────────────────────────────── */

function PlayerPicker({
  label,
  value,
  info,
  options,
  unknown,
  excludeKey,
  onChange,
  right,
}: {
  label: string;
  value: string;
  info: PlayerInfo | null;
  options: PlayerOption[];
  unknown: boolean;
  excludeKey: string;
  onChange: (v: string) => void;
  right?: boolean;
}) {
  const { resolve } = usePlayerNames();
  const teamName = info?.team ?? null;
  const color = teamName ? teamColor(teamName) : "var(--color-ipl-accent)";
  const displayName = resolve(value);
  return (
    <div
      className={
        "flex items-center gap-3.5 " + (right ? "flex-row-reverse" : "flex-row")
      }
    >
      <Link
        href={`/player/${encodeURIComponent(value)}`}
        title="Open profile"
        className="w-[60px] h-[60px] rounded-full flex items-center justify-center font-mono font-bold text-[20px] shrink-0 hover:opacity-90"
        style={{ background: `${color}22`, color }}
      >
        {initials(displayName)}
      </Link>
      <div className={"flex-1 min-w-0 " + (right ? "text-right" : "text-left")}>
        <div className="text-[10px] tracking-[0.08em] text-ipl-sub font-semibold uppercase">
          {label}
        </div>
        <PlayerCombobox
          displayName={displayName}
          options={options}
          excludeKey={excludeKey}
          onChange={onChange}
          alignRight={right}
        />
        <div
          className={
            "text-[11px] flex items-center gap-1.5 mt-0.5 " +
            (right ? "justify-end" : "justify-start") +
            " " +
            (unknown ? "text-ipl-neg" : "text-ipl-sub")
          }
        >
          {unknown ? (
            <span title="No appearances in players table">Name not found</span>
          ) : (
            <>
              {teamName && <TeamBadge team={teamName} size={14} />}
              {teamName && <span>{teamName}</span>}
              {!teamName && <span className="text-ipl-soft">—</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PlayerCombobox({
  displayName,
  options,
  excludeKey,
  onChange,
  alignRight,
}: {
  displayName: string;
  options: PlayerOption[];
  excludeKey: string;
  onChange: (v: string) => void;
  alignRight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close the popup when focus leaves the combobox subtree. Using mousedown so
  // a click on a result row doesn't close before its handler runs.
  useEffect(() => {
    if (!open) return;
    function onDocDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = options.filter((p) => p.unique_name !== excludeKey);
    if (!q) return pool.slice(0, 8);
    const scored: { p: PlayerOption; score: number }[] = [];
    for (const p of pool) {
      const hay = [p.display_name, p.unique_name, p.registry_name ?? ""];
      const score = bestScore(hay, q);
      if (score > 0) {
        // Recency tiebreak: more recent players surface first.
        scored.push({ p, score: score + (p.last_season ?? 0) / 100000 });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 8).map((s) => s.p);
  }, [query, options, excludeKey]);

  // Clamp the cursor when the result list shrinks. Render-time guard so we
  // don't trigger a cascading effect → setState → re-render cycle.
  if (matches.length > 0 && cursor >= matches.length) {
    setCursor(matches.length - 1);
  }

  function commit(opt: PlayerOption) {
    onChange(opt.unique_name);
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setCursor((c) => Math.min(c + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = matches[cursor];
      if (hit) commit(hit);
      else if (query.trim()) {
        // Fall back to raw name — keeps the old free-text affordance alive
        // for shorthand keys we don't yet display.
        onChange(query.trim());
        setQuery("");
        setOpen(false);
        inputRef.current?.blur();
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  const shown = open && matches.length > 0;

  return (
    <div ref={rootRef} className="relative">
      <div
        onClick={() => inputRef.current?.focus()}
        className={
          // Persistent pill so first-time visitors see this is interactive,
          // not just bold text. Hover lifts the border; focus turns it accent.
          // Chevron always sits at the end of the row — for the bowler that
          // ends up tucked next to its avatar, which reads naturally.
          "flex flex-row items-center gap-1.5 -mx-2 px-2 py-0.5 rounded-md border cursor-text transition-colors " +
          (open
            ? "border-ipl-accent bg-ipl-bg"
            : "border-ipl-line2 hover:border-ipl-sub hover:bg-ipl-bg")
        }
      >
        <input
          ref={inputRef}
          type="text"
          value={open ? query : displayName}
          placeholder={open ? "Search players…" : displayName}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
            if (!open) setOpen(true);
          }}
          onFocus={() => {
            setQuery("");
            setCursor(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          title="Search for a player by name"
          className={
            "bg-transparent border-0 focus:outline-none text-[22px] font-bold tracking-[-0.4px] text-ipl-ink min-w-0 flex-1 placeholder:font-medium placeholder:text-ipl-soft " +
            (alignRight ? "text-right" : "text-left")
          }
        />
        <ChevronIcon
          className={
            "shrink-0 text-ipl-sub transition-transform " +
            (open ? "rotate-180 text-ipl-accent" : "")
          }
        />
      </div>
      {shown && (
        <div
          role="listbox"
          className={
            "absolute z-30 top-full mt-1 w-[280px] max-w-[min(280px,90vw)] rounded-[8px] border border-ipl-line bg-ipl-surface shadow-xl overflow-hidden " +
            (alignRight ? "right-0" : "left-0")
          }
        >
          {matches.map((m, i) => {
            const selected = i === cursor;
            return (
              <button
                key={m.unique_name}
                type="button"
                onMouseEnter={() => setCursor(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  commit(m);
                }}
                role="option"
                aria-selected={selected}
                className={
                  "w-full px-2.5 py-1.5 text-left flex items-baseline gap-2 border-l-2 " +
                  (selected
                    ? "bg-ipl-line2/70 border-ipl-accent"
                    : "border-transparent hover:bg-ipl-line2/40")
                }
              >
                <span className="text-[13px] text-ipl-ink truncate flex-1">
                  {m.display_name}
                </span>
                <span className="font-mono text-[10px] text-ipl-sub shrink-0">
                  {m.unique_name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Share button ────────────────────────────────────────────────────── */

function ShareButton() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard API may be unavailable (insecure context, denied permission).
      // Silently fall through — the URL is still in the address bar.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy link to this matchup"
      aria-label="Copy link to this matchup"
      className="absolute top-3 right-3 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] font-semibold text-ipl-sub hover:text-ipl-accent transition-colors"
    >
      <LinkIcon />
      <span>{copied ? "Copied" : "Copy link"}</span>
    </button>
  );
}

/* ── Empty-matchup banner ────────────────────────────────────────────── */

function EmptyMatchupBanner({
  batter,
  bowler,
  batterUnknown,
  bowlerUnknown,
}: {
  batter: string;
  bowler: string;
  batterUnknown: boolean;
  bowlerUnknown: boolean;
}) {
  const { resolve } = usePlayerNames();
  const missing: string[] = [];
  if (batterUnknown) missing.push(`batter "${batter}"`);
  if (bowlerUnknown) missing.push(`bowler "${bowler}"`);
  return (
    <div className="mt-3.5 rounded-[10px] border border-ipl-line bg-ipl-bg px-4 py-3 text-[12px] text-ipl-sub">
      {missing.length > 0 ? (
        <>
          Couldn&apos;t find {missing.join(" or ")} in players. Try the dropdown
          — it matches on full name, scorecard key, or registry name.
        </>
      ) : (
        <>
          {resolve(batter)} and {resolve(bowler)} have no recorded deliveries
          against each other.
        </>
      )}
    </div>
  );
}

/* ── Dismissals timeline ─────────────────────────────────────────────── */

function Timeline({ rows, loading }: { rows: TimelineRow[]; loading: boolean }) {
  if (loading) return <LoadingCell />;
  if (rows.length === 0)
    return (
      <div className="text-ipl-sub text-sm p-2">No dismissals on record.</div>
    );
  return (
    <div className="flex flex-col">
      {rows.slice(0, 6).map((r, i) => (
        <div
          key={i}
          className="grid items-center gap-2 text-[12px] py-2 border-b border-ipl-line2 last:border-b-0"
          style={{ gridTemplateColumns: "36px 50px 1fr" }}
        >
          <span className="font-mono text-ipl-sub font-semibold">{`'${String(r.season).slice(2)}`}</span>
          <span className="font-mono text-ipl-sub">
            {overLabel(r.over, r.ball)} ov
          </span>
          <span className="text-ipl-ink truncate">{titleCase(r.wicket_kind)}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Dismissals card ─────────────────────────────────────────────────── */

function DismissalsCard({
  rows,
  loading,
  color,
}: {
  rows: DismissalRaw[];
  loading: boolean;
  color: string;
}) {
  if (loading) return <LoadingCell />;
  if (rows.length === 0)
    return <div className="text-ipl-sub text-sm">No dismissals.</div>;
  const total = rows.reduce((s, r) => s + r.n, 0);
  const top = rows[0];
  const data: DismissalRow[] = rows.map((r) => ({
    kind: titleCase(r.wicket_kind),
    n: r.n,
  }));
  return (
    <>
      <DismissalBar rows={data} color={color || "var(--color-ipl-accent)"} />
      <div
        className="text-[11px] text-ipl-sub mt-3 p-2.5 rounded-md"
        style={{ background: "var(--color-ipl-bg)" }}
      >
        Most common:{" "}
        <span className="font-mono text-ipl-ink font-semibold">
          {titleCase(top.wicket_kind).toLowerCase()} ({top.n} of {total})
        </span>
      </div>
    </>
  );
}

/* ── Phase boxes ─────────────────────────────────────────────────────── */

function PhaseBoxes({ rows, loading }: { rows: PhaseRow[]; loading: boolean }) {
  if (loading) return <LoadingCell />;
  if (rows.length === 0) return <EmptyCell />;
  const ordered: Array<{ key: string; label: string }> = [
    { key: "powerplay", label: "PP" },
    { key: "middle", label: "MID" },
    { key: "death", label: "DEATH" },
  ];
  const byPhase = new Map(rows.map((r) => [r.phase, r]));
  // Highlight the phase where the bowler has the best concede-rate (smallest
  // runs per ball, with at least 6 balls so noise doesn't flip the call).
  let bestKey: string | null = null;
  let bestRpb = Infinity;
  for (const o of ordered) {
    const r = byPhase.get(o.key);
    if (!r || r.balls < 6) continue;
    const rpb = r.runs / r.balls;
    if (rpb < bestRpb) {
      bestRpb = rpb;
      bestKey = o.key;
    }
  }
  return (
    <div className="grid grid-cols-3 gap-3.5">
      {ordered.map((o) => {
        const r = byPhase.get(o.key);
        const balls = r?.balls ?? 0;
        const runs = r?.runs ?? 0;
        const wkts = r?.wkts ?? 0;
        const sr = balls > 0 ? (runs / balls) * 100 : null;
        const highlight = o.key === bestKey;
        return (
          <div
            key={o.key}
            className={
              "rounded-lg p-3 border " +
              (highlight
                ? "border-ipl-accent bg-ipl-bg"
                : "border-ipl-line bg-ipl-surface")
            }
          >
            <div
              className={
                "text-[10px] tracking-[0.1em] font-bold " +
                (highlight ? "text-ipl-accent" : "text-ipl-sub")
              }
            >
              {o.label}
            </div>
            <div className="font-mono font-semibold text-[26px] tracking-[-0.6px] mt-1">
              {runs}
              <span className="text-[12px] text-ipl-sub">/{balls}</span>
            </div>
            <div className="flex justify-between font-mono text-[10px] text-ipl-sub mt-1.5">
              <span>SR {sr != null ? sr.toFixed(0) : "—"}</span>
              <span className="text-ipl-neg">W {wkts}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── icons + helpers ─────────────────────────────────────────────────── */

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className={className}
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SwapIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M3 5h9M9 2l3 3-3 3M13 11H4M7 14l-3-3 3-3"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M6.5 9.5 L9.5 6.5 M6 4l1-1a3 3 0 0 1 4.2 4.2L10 8.5 M10 12l-1 1a3 3 0 0 1-4.2-4.2L6 7.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LoadingCell() {
  return <div className="p-4 text-center text-ipl-sub text-sm">Loading…</div>;
}

function ErrorBlock({ message }: { message: string }) {
  return <pre className="p-3 text-ipl-neg text-xs whitespace-pre-wrap">{message}</pre>;
}

function EmptyCell() {
  return <div className="p-4 text-center text-ipl-sub text-sm">No data yet.</div>;
}

function sqlEscape(s: string): string {
  return s.replace(/'/g, "''");
}


/**
 * Return both the URL-param name and the alternate form (unique_name ↔
 * registry_name) so SQL WHERE clauses tolerate the registry/unique split that
 * shows up for a handful of players in ball_by_ball + players.
 */
function alternateKeys(name: string, players: PlayerOption[]): string[] {
  const out = new Set<string>([name]);
  for (const p of players) {
    if (p.unique_name === name && p.registry_name) out.add(p.registry_name);
    else if (p.registry_name === name) out.add(p.unique_name);
  }
  return Array.from(out);
}

function sqlList(keys: string[]): string {
  return keys.map((k) => `'${sqlEscape(k)}'`).join(",");
}

function titleCase(s: string): string {
  if (!s) return s;
  return s
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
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

/**
 * Simple substring score: 1.0 whole-word, 0.7 prefix, 0.5 contains. Every
 * token in the query must match somewhere — mirrors the ⌘K palette so the
 * matchup combobox feels familiar.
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
    if (best === 0) return 0;
    total += best;
  }
  return total / tokens.length;
}
