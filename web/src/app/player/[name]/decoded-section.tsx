"use client";

import { type ReactNode } from "react";
import { useDuckQuery } from "@/lib/use-duck-query";
import { venueStadium } from "@/lib/venues";
import { Card } from "@/components/card";

/**
 * "Decoded" — measures a bowler against the average IPL bowler of the same
 * type (pace or spin) in the same seasons and phases.
 *
 * Reads three rollups from scripts/build_player_aggregates.py that hold actual
 * and expected totals per season. They are plain sums, so any team/season
 * filter is just a WHERE on `season` followed by a SUM.
 */

type Kind = "pace" | "spin" | "unknown";

type Totals = {
  key: string;
  kind: Kind;
  balls: number;
  runs: number;
  wickets: number;
  dots: number;
  boundaries: number;
  x_runs: number;
  x_wickets: number;
  x_dots: number;
  x_boundaries: number;
  score: number | null;
};

type PhaseTotals = Totals & { rank_no: number | null; pool: number | null };
type SplitTotals = Totals & { dim: "hand" | "innings" | "venue" };

type OverRow = {
  over_no: number;
  balls: number;
  runs: number;
  wickets: number;
  x_runs: number;
};

type StartsRow = {
  overs: number;
  bad_starts: number;
  leaked: number;
  x_bad_starts: number;
  x_leaked: number;
};

type Gates = {
  /** Legal balls needed before a split gets a score at all. */
  score: number;
  /** Legal balls needed to be ranked, overall and per phase. */
  rankAll: number;
  rankPhase: number;
  /** Legal balls needed before an over gets a bar. */
  over: number;
};

const CAREER_GATES: Gates = { score: 60, rankAll: 300, rankPhase: 120, over: 12 };
const SEASON_GATES: Gates = { score: 30, rankAll: 90, rankPhase: 30, over: 6 };

const SUMS = `
  CAST(SUM(balls) AS DOUBLE)        AS balls,
  CAST(SUM(runs) AS DOUBLE)         AS runs,
  CAST(SUM(wickets) AS DOUBLE)      AS wickets,
  CAST(SUM(dots) AS DOUBLE)         AS dots,
  CAST(SUM(boundaries) AS DOUBLE)   AS boundaries,
  CAST(SUM(x_runs) AS DOUBLE)       AS x_runs,
  CAST(SUM(x_wickets) AS DOUBLE)    AS x_wickets,
  CAST(SUM(x_dots) AS DOUBLE)       AS x_dots,
  CAST(SUM(x_boundaries) AS DOUBLE) AS x_boundaries`;

/* Mean of four "% better than expected" figures, each weighted equally. */
const SCORE = `25.0 * (
    (x_runs - runs) / NULLIF(x_runs, 0)
  + (wickets - x_wickets) / NULLIF(x_wickets, 0)
  + (dots - x_dots) / NULLIF(x_dots, 0)
  + (x_boundaries - boundaries) / NULLIF(x_boundaries, 0))`;

const PHASES = [
  { key: "powerplay", label: "Powerplay" },
  { key: "middle", label: "Middle overs" },
  { key: "death", label: "Death overs" },
] as const;

export function DecodedSection({
  escapedName,
  seasonWhere,
  singleSeason,
  windowLabel,
  color,
}: {
  /** Player key, already escaped for SQL. */
  escapedName: string;
  /** "" or an "AND season …" fragment from the page's filter. */
  seasonWhere: string;
  /** True when one season is selected; sample-size gates drop to match. */
  singleSeason: boolean;
  windowLabel: string;
  color: string;
}) {
  const gates = singleSeason ? SEASON_GATES : CAREER_GATES;

  /* Every bowler is scored so the player can be ranked within the window. */
  const phaseQ = useDuckQuery<PhaseTotals>(
    `WITH agg AS (
       SELECT player, kind, COALESCE(key, 'all') AS key, ${SUMS}
       FROM player_bowl_decoded
       WHERE dim = 'phase' ${seasonWhere}
       GROUP BY GROUPING SETS ((player, kind, key), (player, kind))
     ),
     scored AS (SELECT *, ${SCORE} AS score FROM agg),
     ranked AS (
       SELECT player, key,
              RANK()   OVER (PARTITION BY kind, key ORDER BY score DESC) AS rank_no,
              COUNT(*) OVER (PARTITION BY kind, key) AS pool
       FROM scored
       WHERE balls >= CASE WHEN key = 'all' THEN ${gates.rankAll} ELSE ${gates.rankPhase} END
     )
     SELECT s.* EXCLUDE (player), r.rank_no, r.pool
     FROM scored s LEFT JOIN ranked r ON r.player = s.player AND r.key = s.key
     WHERE s.player = '${escapedName}'`,
  );

  const splitQ = useDuckQuery<SplitTotals>(
    `SELECT *, ${SCORE} AS score FROM (
       SELECT dim, key, kind, ${SUMS}
       FROM player_bowl_decoded
       WHERE dim <> 'phase' AND player = '${escapedName}' ${seasonWhere}
       GROUP BY dim, key, kind
     )`,
  );

  const overQ = useDuckQuery<OverRow>(
    `SELECT CAST(over_no AS INTEGER)     AS over_no,
            CAST(SUM(balls) AS DOUBLE)   AS balls,
            CAST(SUM(runs) AS DOUBLE)    AS runs,
            CAST(SUM(wickets) AS DOUBLE) AS wickets,
            CAST(SUM(x_runs) AS DOUBLE)  AS x_runs
     FROM player_bowl_overs
     WHERE player = '${escapedName}' ${seasonWhere}
     GROUP BY over_no ORDER BY over_no`,
  );

  const startsQ = useDuckQuery<StartsRow>(
    `SELECT CAST(SUM(overs) AS DOUBLE)        AS overs,
            CAST(SUM(bad_starts) AS DOUBLE)   AS bad_starts,
            CAST(SUM(leaked) AS DOUBLE)       AS leaked,
            CAST(SUM(x_bad_starts) AS DOUBLE) AS x_bad_starts,
            CAST(SUM(x_leaked) AS DOUBLE)     AS x_leaked
     FROM player_bowl_starts
     WHERE player = '${escapedName}' ${seasonWhere}`,
  );

  const kicker = `DECODED · BOWLING · ${windowLabel}`;
  const failed = [phaseQ, splitQ, overQ, startsQ].find((q) => q.status === "error");
  if (failed?.status === "error") {
    return (
      <Card kicker={kicker} title="Against the average bowler">
        <pre className="text-ipl-neg text-xs whitespace-pre-wrap">{failed.error.message}</pre>
      </Card>
    );
  }
  if (
    phaseQ.status !== "success" ||
    splitQ.status !== "success" ||
    overQ.status !== "success" ||
    startsQ.status !== "success"
  ) {
    return (
      <Card kicker={kicker} title="Against the average bowler">
        <div className="min-h-[220px] grid place-items-center text-ipl-sub text-sm">
          Loading…
        </div>
      </Card>
    );
  }

  const overall = phaseQ.data.find((r) => r.key === "all");
  if (!overall || overall.balls < gates.score) {
    return (
      <Card kicker={kicker} title="Against the average bowler">
        <div className="text-ipl-sub text-sm">
          {`Needs at least ${gates.score} balls to score. ${
            overall ? `Bowled ${overall.balls}` : "Bowled none"
          } in this selection.`}
        </div>
      </Card>
    );
  }

  const peer = peerWord(overall.kind);
  const phases = PHASES.map((p) => ({
    ...p,
    row: phaseQ.data.find((r) => r.key === p.key),
  }));
  const split = (dim: SplitTotals["dim"], key: string) =>
    splitQ.data.find((r) => r.dim === dim && r.key === key);
  const hands = [
    { label: "vs left-handers", row: split("hand", "lhb") },
    { label: "vs right-handers", row: split("hand", "rhb") },
  ];
  const innings = [
    { label: "1st innings", row: split("innings", "1") },
    { label: "2nd innings", row: split("innings", "2") },
  ];
  /* One scale for every track in the section, wide enough that no marker is
     ever clamped — so a dot twice as far out always means twice the gap. */
  const domain = trackDomain(
    [...phases, ...hands, ...innings].flatMap(({ row }): Totals[] =>
      row && row.balls >= gates.score ? [row] : [],
    ),
  );

  return (
    <>
      <Card
        kicker={kicker}
        title={`Against the average ${peer}`}
        action={<TrackKey domain={domain} peer={peer} />}
      >
        <div className="grid gap-5 xl:grid-cols-[210px_1fr]">
          <Overall row={overall} peer={peer} gates={gates} color={color} />
          <div className="grid gap-5 lg:grid-cols-3">
            {phases.map((p) => (
              <ScorePanel
                key={p.key}
                label={p.label}
                row={p.row}
                domain={domain}
                minBalls={gates.score}
                rank={rankText(p.row, peer)}
              />
            ))}
          </div>
        </div>
        <p className="text-[11px] text-ipl-sub mt-4 leading-relaxed">
          {`Combined score is how much better (+) or worse (−) the bowler is than the average IPL ${peer} in the same seasons and phases. Economy, wickets, dot balls and boundaries count equally.`}
          {overall.kind === "unknown" &&
            " This bowler’s type isn’t recorded, so the comparison is with all bowlers and there is no rank."}
        </p>
      </Card>

      <div className="grid gap-3.5 xl:grid-cols-2">
        <Card kicker="DECODED · BATTING HAND" title="Left- and right-handers">
          <PanelPair panels={hands} domain={domain} minBalls={gates.score} />
        </Card>
        <Card kicker="DECODED · INNINGS" title="1st and 2nd innings">
          <PanelPair panels={innings} domain={domain} minBalls={gates.score} />
        </Card>
      </div>

      <Card kicker="DECODED · OVER BY OVER" title="Economy in each over">
        <OverStrip rows={overQ.data} color={color} peer={peer} minBalls={gates.over} />
      </Card>

      <div className="grid gap-3.5 md:grid-cols-2">
        <Card kicker="DECODED · BAD STARTS" title="6+ runs in the first 3 balls of an over">
          <BadStarts row={startsQ.data[0]} color={color} peer={peer} />
        </Card>
        <Card kicker="DECODED · GROUNDS" title="Combined score by ground">
          <Grounds
            rows={splitQ.data.filter((r) => r.dim === "venue" && r.balls >= gates.score)}
            minBalls={gates.score}
          />
        </Card>
      </div>
    </>
  );
}

/* ── Overall score ───────────────────────────────────────────────────── */

function Overall({
  row,
  peer,
  gates,
  color,
}: {
  row: PhaseTotals;
  peer: string;
  gates: Gates;
  color: string;
}) {
  const rank = rankText(row, peer);
  return (
    <div>
      <div className="text-[10px] uppercase font-semibold tracking-[0.08em] text-ipl-sub">
        Combined score
      </div>
      <div className="font-mono font-bold leading-none mt-1.5 text-ipl-ink tracking-[-0.025em] text-[44px]">
        {signed(row.score)}
      </div>
      <Verdict score={row.score} className="mt-2" />
      {rank ? (
        <>
          <div className="text-[12px] text-ipl-ink mt-3">{rank}</div>
          <RankStrip rank={row.rank_no!} pool={row.pool!} color={color} />
          <div className="text-[10px] text-ipl-sub mt-1">
            {`Minimum ${gates.rankAll} balls`}
          </div>
        </>
      ) : (
        row.kind !== "unknown" && (
          <div className="text-[11px] text-ipl-sub mt-3">
            {`Not ranked: needs ${gates.rankAll} balls, bowled ${row.balls}`}
          </div>
        )
      )}
    </div>
  );
}

/* One tick per ranked bowler, best on the left; the player's tick is tall. */
function RankStrip({ rank, pool, color }: { rank: number; pool: number; color: string }) {
  return (
    <svg
      viewBox={`0 0 ${pool * 3 - 1} 18`}
      preserveAspectRatio="none"
      className="block w-full h-[18px] mt-1.5"
      role="img"
      aria-label={`Ranked ${rank} of ${pool}`}
    >
      {Array.from({ length: pool }, (unused, i) => {
        const own = i === rank - 1;
        return (
          <rect
            key={i}
            x={i * 3}
            y={own ? 0 : 5}
            width={2}
            height={own ? 18 : 8}
            fill={own ? color : "var(--color-ipl-line)"}
          />
        );
      })}
    </svg>
  );
}

/* ── Score panels (phase / hand / innings) ───────────────────────────── */

function PanelPair({
  panels,
  domain,
  minBalls,
}: {
  panels: { label: string; row: Totals | undefined }[];
  domain: number;
  minBalls: number;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {panels.map((p) => (
        <ScorePanel
          key={p.label}
          label={p.label}
          row={p.row}
          domain={domain}
          minBalls={minBalls}
        />
      ))}
    </div>
  );
}

function ScorePanel({
  label,
  row,
  domain,
  minBalls,
  rank,
}: {
  label: string;
  row: Totals | undefined;
  domain: number;
  minBalls: number;
  rank?: string | null;
}) {
  const scored = !!row && row.balls >= minBalls;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-ipl-ink">{label}</span>
        <span className="text-[10px] font-mono text-ipl-sub whitespace-nowrap">
          {row ? `${row.balls} ball${row.balls === 1 ? "" : "s"} · ${row.wickets} wkt${row.wickets === 1 ? "" : "s"}` : "0 balls"}
        </span>
      </div>
      {scored ? (
        <>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="font-mono font-semibold text-[24px] leading-none text-ipl-ink tracking-[-0.02em]">
              {signed(row.score)}
            </span>
            <Verdict score={row.score} />
          </div>
          {rank && <div className="text-[11px] text-ipl-sub mt-1">{rank}</div>}
          <div className="mt-2.5 flex flex-col gap-1.5">
            {metricsOf(row).map((m) => (
              <MetricTrack key={m.label} metric={m} domain={domain} />
            ))}
          </div>
        </>
      ) : (
        <div className="text-[11px] text-ipl-sub mt-2">
          {`Too few balls to score (needs ${minBalls})`}
        </div>
      )}
    </div>
  );
}

type Metric = {
  label: string;
  value: string;
  average: string;
  /** % better (+) or worse (−) than expected. */
  better: number;
};

function MetricTrack({ metric, domain }: { metric: Metric; domain: number }) {
  const at = 50 + (metric.better / domain) * 50;
  const good = metric.better >= 0;
  const tint = good ? "var(--color-ipl-pos)" : "var(--color-ipl-neg)";
  return (
    <div
      className="grid grid-cols-[76px_1fr_42px_42px] items-center gap-2 text-[11px]"
      title={`${metric.label}: ${metric.value}, average ${metric.average} (${Math.abs(metric.better).toFixed(0)}% ${good ? "better" : "worse"})`}
    >
      <span className="text-ipl-sub truncate">{metric.label}</span>
      <span className="relative h-4 mx-1" aria-hidden>
        <span className="absolute inset-x-0 top-1/2 h-px bg-ipl-line" />
        <span className="absolute left-1/2 top-0.5 bottom-0.5 w-px bg-ipl-sub" />
        <span
          className="absolute top-1/2 h-[2px] -translate-y-1/2"
          style={{
            left: `${Math.min(50, at)}%`,
            width: `${Math.abs(at - 50)}%`,
            background: tint,
          }}
        />
        <span
          className="absolute top-1/2 w-2 h-2 rounded-full -translate-x-1/2 -translate-y-1/2 ring-2 ring-ipl-surface"
          style={{ left: `${at}%`, background: tint }}
        />
      </span>
      <span className="font-mono font-semibold text-right text-ipl-ink">{metric.value}</span>
      <span className="font-mono text-right text-ipl-sub">{metric.average}</span>
    </div>
  );
}

function TrackKey({ domain, peer }: { domain: number; peer: string }) {
  return (
    <span>
      {`Dots right of centre beat the average ${peer}; the edge is ${domain}%. Grey figures are the average.`}
    </span>
  );
}

/* ── Over by over ────────────────────────────────────────────────────── */

const PLOT_HEIGHT = 120;

function OverStrip({
  rows,
  color,
  peer,
  minBalls,
}: {
  rows: OverRow[];
  color: string;
  peer: string;
  minBalls: number;
}) {
  const overs = Array.from({ length: 20 }, (unused, i) => {
    const row = rows.find((r) => r.over_no === i + 1);
    if (!row || row.balls < minBalls) return { over: i + 1, row, econ: null, average: null };
    return {
      over: i + 1,
      row,
      econ: (6 * row.runs) / row.balls,
      average: (6 * row.x_runs) / row.balls,
    };
  });
  const max = Math.max(1, ...overs.map((o) => Math.max(o.econ ?? 0, o.average ?? 0)));
  const height = (v: number) => (v / max) * PLOT_HEIGHT;
  return (
    <>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ipl-sub mb-3">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: color }} />
          Cheaper than average
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: color, opacity: 0.35 }} />
          More expensive
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-[2px] bg-ipl-ink" />
          {`Average ${peer} in that over`}
        </span>
      </div>
      <div className="overflow-x-auto sleek-scroll">
        <div className="min-w-[680px] pt-1 grid grid-cols-[44px_repeat(20,minmax(0,1fr))] text-center font-mono text-[11px]">
          <span />
          {overs.map((o) => (
            <div
              key={o.over}
              className="relative border-b border-ipl-line"
              style={{ height: PLOT_HEIGHT }}
              title={
                o.econ !== null && o.average !== null
                  ? `Over ${o.over}: economy ${o.econ.toFixed(2)}, average ${o.average.toFixed(2)}, ${o.row!.wickets} wickets in ${o.row!.balls} balls`
                  : `Over ${o.over}: ${o.row?.balls ?? 0} balls, needs ${minBalls}`
              }
            >
              {o.econ !== null && o.average !== null && (
                <>
                  <div
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[60%] max-w-6 rounded-t-[4px]"
                    style={{
                      height: height(o.econ),
                      background: color,
                      opacity: o.econ <= o.average ? 1 : 0.35,
                    }}
                  />
                  <div
                    className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-[86%] max-w-9 h-[2px] bg-ipl-ink"
                    style={{ bottom: height(o.average) }}
                  />
                </>
              )}
            </div>
          ))}
          <OverLabel>Over</OverLabel>
          {overs.map((o) => (
            <span key={o.over} className="pt-1.5 text-ipl-sub">{o.over}</span>
          ))}
          <OverLabel>Econ</OverLabel>
          {overs.map((o) => (
            <span key={o.over} className="pt-1 font-semibold text-ipl-ink">
              {o.econ !== null ? o.econ.toFixed(1) : "–"}
            </span>
          ))}
          <OverLabel>Wkts</OverLabel>
          {overs.map((o) => (
            <span key={o.over} className="pt-1 text-ipl-ink">{o.row?.wickets ?? "–"}</span>
          ))}
          <OverLabel>Balls</OverLabel>
          {overs.map((o) => (
            <span key={o.over} className="pt-1 text-ipl-sub">{o.row?.balls ?? "–"}</span>
          ))}
        </div>
      </div>
    </>
  );
}

function OverLabel({ children }: { children: ReactNode }) {
  return <span className="pt-1 text-left font-sans text-[10px] text-ipl-sub self-end">{children}</span>;
}

/* ── Bad starts ──────────────────────────────────────────────────────── */

const MIN_BAD_STARTS = 10;

function BadStarts({
  row,
  color,
  peer,
}: {
  row: StartsRow | undefined;
  color: string;
  peer: string;
}) {
  if (!row || !row.overs) return <div className="text-ipl-sub text-sm">Not enough data.</div>;
  return (
    <div className="flex flex-col gap-5">
      <ShareBar
        label="Overs that started badly"
        detail={`${row.bad_starts} of ${row.overs} overs`}
        share={(100 * row.bad_starts) / row.overs}
        average={(100 * row.x_bad_starts) / row.overs}
        color={color}
        peer={peer}
      />
      {row.bad_starts >= MIN_BAD_STARTS ? (
        <ShareBar
          label="Bad starts that leaked another boundary"
          detail={`${row.leaked} of ${row.bad_starts} bad starts`}
          share={(100 * row.leaked) / row.bad_starts}
          average={(100 * row.x_leaked) / row.bad_starts}
          color={color}
          peer={peer}
        />
      ) : (
        <div className="text-[11px] text-ipl-sub">
          {`Too few bad starts to show what happens next (needs ${MIN_BAD_STARTS})`}
        </div>
      )}
    </div>
  );
}

function ShareBar({
  label,
  detail,
  share,
  average,
  color,
  peer,
}: {
  label: string;
  detail: string;
  share: number;
  average: number;
  color: string;
  peer: string;
}) {
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold text-ipl-ink">{label}</div>
          <div className="text-[11px] text-ipl-sub font-mono mt-0.5">{detail}</div>
        </div>
        <div className="font-mono font-semibold text-[24px] leading-none text-ipl-ink tracking-[-0.02em]">
          {`${share.toFixed(0)}%`}
        </div>
      </div>
      <div className="relative h-3 mt-2 rounded-[4px] bg-ipl-line2">
        <div
          className="absolute inset-y-0 left-0 rounded-r-[4px]"
          style={{ width: `${share}%`, background: color }}
        />
        <div
          className="absolute -inset-y-1 w-[2px] -translate-x-1/2 bg-ipl-ink ring-1 ring-ipl-surface"
          style={{ left: `${average}%` }}
        />
      </div>
      <div className="text-[11px] text-ipl-sub mt-2">
        {`Black line: average ${peer}, ${average.toFixed(0)}%. Lower is better.`}
      </div>
    </div>
  );
}

/* ── Grounds ─────────────────────────────────────────────────────────── */

const GROUNDS_EACH_END = 4;

function Grounds({ rows, minBalls }: { rows: SplitTotals[]; minBalls: number }) {
  const sorted = rows
    .filter((r) => r.score !== null)
    .sort((a, b) => b.score! - a.score!);
  if (sorted.length === 0) {
    return (
      <div className="text-ipl-sub text-sm">{`No ground with ${minBalls} or more balls.`}</div>
    );
  }
  const trimmed = sorted.length > GROUNDS_EACH_END * 2;
  const top = trimmed ? sorted.slice(0, GROUNDS_EACH_END) : sorted;
  const bottom = trimmed ? sorted.slice(-GROUNDS_EACH_END) : [];
  const max = Math.max(...[...top, ...bottom].map((r) => Math.abs(r.score!)), 1);
  return (
    <>
      <div className="flex flex-col gap-2">
        {top.map((r) => (
          <GroundRow key={r.key} row={r} max={max} />
        ))}
        {trimmed && (
          <div className="text-[10px] text-ipl-sub border-t border-ipl-line2 pt-2">
            {`${GROUNDS_EACH_END} best above, ${GROUNDS_EACH_END} worst below, of ${sorted.length} grounds`}
          </div>
        )}
        {bottom.map((r) => (
          <GroundRow key={r.key} row={r} max={max} />
        ))}
      </div>
      <p className="text-[11px] text-ipl-sub mt-3">
        {`Minimum ${minBalls} balls. Not adjusted for how high-scoring the ground is.`}
      </p>
    </>
  );
}

function GroundRow({ row, max }: { row: SplitTotals; max: number }) {
  const score = row.score!;
  const width = (Math.abs(score) / max) * 50;
  const good = score >= 0;
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_70px_40px] sm:grid-cols-[minmax(0,1fr)_110px_44px_74px] items-center gap-2 text-[11px]"
      title={`${row.key}: ${signed(score)}, economy ${((6 * row.runs) / row.balls).toFixed(2)}, ${row.wickets} wickets in ${row.balls} balls`}
    >
      <span className="truncate text-ipl-ink">{venueStadium(row.key)}</span>
      <span className="relative h-3" aria-hidden>
        <span
          className={"absolute inset-y-0 " + (good ? "rounded-r-[4px]" : "rounded-l-[4px]")}
          style={{
            left: good ? "50%" : `${50 - width}%`,
            width: `${width}%`,
            background: good ? "var(--color-ipl-pos)" : "var(--color-ipl-neg)",
          }}
        />
        <span className="absolute left-1/2 -inset-y-0.5 w-px bg-ipl-sub" />
      </span>
      <span className="font-mono font-semibold text-right text-ipl-ink">{signed(score)}</span>
      <span className="hidden sm:block font-mono text-right text-ipl-sub">
        {`${row.wickets}w · ${row.balls}b`}
      </span>
    </div>
  );
}

/* ── Helpers ─────────────────────────────────────────────────────────── */

function Verdict({ score, className }: { score: number | null; className?: string }) {
  const shown = score === null ? 0 : Number(score.toFixed(1));
  const [text, tint] =
    shown >= 2
      ? ["Above par", "text-ipl-pos"]
      : shown <= -2
        ? ["Below par", "text-ipl-neg"]
        : ["On par", "text-ipl-sub"];
  return (
    <span
      className={`block text-[10px] uppercase font-bold tracking-[0.08em] ${tint} ${className ?? ""}`}
    >
      {text}
    </span>
  );
}

function metricsOf(r: Totals): Metric[] {
  const per = (n: number, d: number, digits: number, suffix = "") =>
    d > 0 ? `${(n / d).toFixed(digits)}${suffix}` : "–";
  const pct = (gain: number, expected: number) =>
    expected > 0 ? (100 * gain) / expected : 0;
  return [
    {
      label: "Economy",
      value: per(6 * r.runs, r.balls, 2),
      average: per(6 * r.x_runs, r.balls, 2),
      better: pct(r.x_runs - r.runs, r.x_runs),
    },
    {
      label: "Balls per wkt",
      value: per(r.balls, r.wickets, 1),
      average: per(r.balls, r.x_wickets, 1),
      better: pct(r.wickets - r.x_wickets, r.x_wickets),
    },
    {
      label: "Dot balls",
      value: per(100 * r.dots, r.balls, 0, "%"),
      average: per(100 * r.x_dots, r.balls, 0, "%"),
      better: pct(r.dots - r.x_dots, r.x_dots),
    },
    {
      label: "Boundaries",
      value: per(100 * r.boundaries, r.balls, 0, "%"),
      average: per(100 * r.x_boundaries, r.balls, 0, "%"),
      better: pct(r.x_boundaries - r.boundaries, r.x_boundaries),
    },
  ];
}

function trackDomain(rows: Totals[]): number {
  const widest = Math.max(
    0,
    ...rows.flatMap((r) => metricsOf(r).map((m) => Math.abs(m.better))),
  );
  return Math.max(20, Math.ceil(widest / 10) * 10);
}

function peerWord(kind: Kind): string {
  if (kind === "pace") return "pacer";
  if (kind === "spin") return "spinner";
  return "bowler";
}

function rankText(row: PhaseTotals | undefined, peer: string): string | null {
  if (!row || row.kind === "unknown" || row.rank_no === null || row.pool === null) return null;
  return `${ordinal(row.rank_no)} of ${row.pool} ${peer}s`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function signed(v: number | null): string {
  if (v === null) return "–";
  const text = Math.abs(v).toFixed(1);
  if (text === "0.0") return text;
  return `${v > 0 ? "+" : "−"}${text}`;
}
