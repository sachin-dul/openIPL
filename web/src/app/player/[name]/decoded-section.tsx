"use client";

import { useMemo } from "react";
import { EmptyLine, ErrorStrip, Fold, Key, LoadingStrips, Note } from "@/components/poster";
import { count, fixed, numberWord, ordinal, plural } from "@/lib/format";
import { BALL, CHART, PAINT, kitMark } from "@/lib/palette";
import { useDuckQuery } from "@/lib/use-duck-query";
import {
  CAREER_GATES, metricsOf, overPoints, oversSql, peerWord, phaseSql, SEASON_GATES, seasonWhere, splitSql, startsSql,
  trackDomain, type Gates, type Metric, type OverRow, type PhaseTotals, type SplitTotals, type StartsRow, type Totals,
} from "./decoded-data";
import { badStartsTitle, cheapOversTitle, groundsTitle, handsTitle, inningsTitle, possessive } from "./findings";
import { groundLabel, sentence } from "./grounds";
import { OverBars, paler } from "./over-bars";
import { Part } from "./shared";
import type { Subject } from "./subject";

const PHASES = [
  { key: "powerplay", label: "Powerplay" },
  { key: "middle", label: "Middle overs" },
  { key: "death", label: "Death overs" },
] as const;

/** Above zero is better than the average bowler. */
function score(v: number | null): string {
  if (v == null) return fixed(null);
  const text = Math.abs(v).toFixed(1);
  return text === "0.0" ? text : `${v > 0 ? "+" : "−"}${text}`;
}

/** Within two points of zero is too close to call either way. */
function verdict(v: number | null): { text: string; color: string } {
  const shown = v == null ? 0 : Number(v.toFixed(1));
  if (shown >= 2) return { text: "above average", color: PAINT.teal };
  if (shown <= -2) return { text: "below average", color: PAINT.red };
  return { text: "about average", color: PAINT.ink };
}

function useDecoded(s: Subject) {
  const gates = s.filter.year != null ? SEASON_GATES : CAREER_GATES;
  const seasons = useMemo(() => [...new Set(s.spells.map((x) => x.season))], [s.spells]);
  const where = seasonWhere(s.filter, seasons);
  const phases = useDuckQuery<PhaseTotals>(phaseSql(s.names, where, gates));
  const splits = useDuckQuery<SplitTotals>(splitSql(s.names, where));
  const overs = useDuckQuery<OverRow>(oversSql(s.names, where));
  const starts = useDuckQuery<StartsRow>(startsSql(s.names, where));
  return { gates, phases, splits, overs, starts };
}

/** In a batter's page Decoded is one fold, with the rank in its line. */
export function DecodedFold({ subject: s }: { subject: Subject }) {
  const { phases } = useDecoded(s);
  const all = phases.status === "success" ? phases.data.find((r) => r.key === "all") : undefined;
  return (
    <Fold
      title="Decoded"
      line={
        all?.rank_no != null && all.kind !== "unknown"
          ? `${ordinal(all.rank_no)} of ${all.pool} ${peerWord(all.kind)}s`
          : "their bowling against the average"
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
        <Decoded subject={s} inside />
      </div>
    </Fold>
  );
}

export function Decoded({ subject: s, inside = false }: { subject: Subject; inside?: boolean }) {
  const { gates, phases, splits, overs, starts } = useDecoded(s);
  const color = kitMark(s.team);
  const states = [phases.status, splits.status, overs.status, starts.status];
  if (states.includes("error")) return <ErrorStrip />;
  if (phases.status !== "success" || splits.status !== "success" || overs.status !== "success" || starts.status !== "success") {
    return <LoadingStrips rows={10} className="bg-white p-5" />;
  }

  const all = phases.data.find((r) => r.key === "all");
  if (!all || all.balls < gates.score) {
    return (
      <Part inside={inside} title={null} name="Decoded: against the average bowler">
        <EmptyLine>
          {sentence(s.who.short)} bowled {plural(all?.balls ?? 0, "ball")}{s.scope}, and a comparison needs at least {gates.score}.
        </EmptyLine>
      </Part>
    );
  }

  const peer = peerWord(all.kind);
  const ranked = all.rank_no != null && all.kind !== "unknown";
  const rows = PHASES.map((p) => ({ ...p, row: phases.data.find((r) => r.key === p.key) }));
  const split = (dim: SplitTotals["dim"], key: string) => splits.data.find((r) => r.dim === dim && r.key === key);
  const [left, right] = [split("hand", "lhb"), split("hand", "rhb")];
  const [first, second] = [split("innings", "1"), split("innings", "2")];
  const domain = trackDomain(
    [...rows.map((p) => p.row), left, right, first, second].filter((r): r is PhaseTotals => r != null && r.balls >= gates.score),
  );
  const points = overPoints(overs.data, gates.over);
  const start = starts.data[0];
  const grounds = splits.data
    .filter((r) => r.dim === "venue" && r.balls >= gates.score && r.score != null)
    .sort((a, b) => b.score! - a.score!);
  const name = `Decoded: against the average ${peer}`;
  return (
    <>
      <Part inside={inside} title={ranked ? `${ordinal(all.rank_no!)} of ${all.pool} ${peer}s` : null} name={name}>
        <div className="grid gap-7 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Overall row={all} peer={peer} gates={gates} />
          <div className="grid gap-7 md:grid-cols-3">
            {rows.map((p) => (
              <Panel
                key={p.key}
                label={p.label}
                row={p.row}
                domain={domain}
                minBalls={gates.score}
                beside={p.row?.rank_no != null && p.row.kind !== "unknown" ? `${ordinal(p.row.rank_no)} of ${p.row.pool}` : undefined}
              />
            ))}
          </div>
        </div>
        <Key items={[{ label: "Better than average", color: CHART.teal }, { label: "Worse", color: CHART.red }]} />
        <Note>
          The second number in each row is the average {peer}. For the score, we compare economy, wickets, dot balls and
          boundaries with other IPL {peer}s in the same seasons and phases, and give all four the same weight.
          {all.kind === "unknown" && ` We don't know how ${s.who.short} bowls. They're compared with every bowler here, and there's no rank.`}
        </Note>
      </Part>

      <div className={`grid gap-3.5 md:gap-[22px] ${inside ? "gap-8 md:gap-8" : ""} lg:grid-cols-2`}>
        <Part inside={inside} title={handsTitle(left, right, 2 * gates.score)} name="Left and right-handers">
          <div className="grid gap-7 md:grid-cols-2">
            <Panel label="To left-handers" row={left} domain={domain} minBalls={gates.score} />
            <Panel label="To right-handers" row={right} domain={domain} minBalls={gates.score} />
          </div>
        </Part>
        <Part inside={inside} title={inningsTitle(first, second, 2 * gates.score)} name="First and second innings">
          <div className="grid gap-7 md:grid-cols-2">
            <Panel label="First innings" row={first} domain={domain} minBalls={gates.score} />
            <Panel label="Second innings" row={second} domain={domain} minBalls={gates.score} />
          </div>
        </Part>
      </div>

      <Part inside={inside} title={cheapOversTitle(points)} name="Economy in each over">
        {points.length === 0 ? (
          <EmptyLine>They haven&apos;t bowled {gates.over} balls in any one over{s.scope}.</EmptyLine>
        ) : (
          <>
            <OverBars
              points={points}
              color={color}
              better="low"
              digits={1}
              figures="under"
              label={`Economy for ${s.who.short} in each over, against the average ${peer}`}
              tip={(p) => {
                const o = overs.data.find((r) => r.over_no === p.over);
                return `${plural(p.balls, "ball")}, ${plural(o?.wickets ?? 0, "wicket")}. The average is ${p.average.toFixed(1)}.`;
              }}
            />
            <Key
              items={[
                { label: "Economy", color },
                ...(points.some((p) => p.value > p.average)
                  ? [{ label: "Economy, dearer than average", color: paler(color) }]
                  : []),
                { label: `Average ${peer} in that over`, color: PAINT.ink },
              ]}
            />
            <Note>
              Below each bar you&apos;ll find the over and its economy.
              {points.length < overs.data.length && ` Overs with fewer than ${gates.over} balls don't get a bar.`}
            </Note>
          </>
        )}
      </Part>

      <div className={`grid gap-3.5 md:gap-[22px] ${inside ? "gap-8 md:gap-8" : ""} lg:grid-cols-2`}>
        <Part inside={inside} title={start ? badStartsTitle(start.bad_starts, start.overs) : null} name="Bad starts">
          <BadStarts row={start} color={color} peer={peer} inside={inside} />
        </Part>
        <Part inside={inside} title={groundsTitle(grounds, s.who)} name="Best and worst grounds">
          <Grounds rows={grounds} minBalls={gates.score} subject={s} />
        </Part>
      </div>
    </>
  );
}

/* ── The score ─────────────────────────────────────────────────────────── */

function Overall({ row, peer, gates }: { row: PhaseTotals; peer: string; gates: Gates }) {
  const v = verdict(row.score);
  const ranked = row.rank_no != null && row.pool != null && row.kind !== "unknown";
  return (
    <div className="min-w-0 bg-pale-light px-4 py-3.5">
      <p className="text-lg leading-[1.4] font-extrabold">Combined score</p>
      <p className="font-display text-[64px] leading-none" style={{ color: v.color }}>{score(row.score)}</p>
      {ranked ? (
        <>
          <p className="text-[17px] leading-[1.4] font-bold">{ordinal(row.rank_no!)} of {row.pool} {peer}s</p>
          <RankStrip rank={row.rank_no!} pool={row.pool!} />
          <p className="mt-1 text-sm text-quiet">At least {gates.rankAll} balls</p>
        </>
      ) : (
        <p className="mt-1 text-base leading-[1.35] font-bold">
          {sentence(v.text)}.
          {row.kind !== "unknown" && (
            <span className="mt-1 block text-[15px] font-medium text-quiet">
              A rank needs {gates.rankAll} balls. This is {count(row.balls)}.
            </span>
          )}
        </p>
      )}
    </div>
  );
}

/** One tick for every ranked bowler, best on the left, with this one in red. */
function RankStrip({ rank, pool }: { rank: number; pool: number }) {
  return (
    <svg
      viewBox={`0 0 ${pool * 3} 24`}
      preserveAspectRatio="none"
      className="mt-2 block h-3.5 w-full md:h-3"
      role="img"
      aria-label={`Ranked ${rank} of ${pool}`}
    >
      {Array.from({ length: pool }, (n, i) => {
        const own = i === rank - 1;
        return (
          <rect
            key={i}
            x={i * 3} y={own ? 0 : 5} width={2} height={own ? 24 : 14}
            fill={own ? PAINT.red : BALL["0"].background}
          />
        );
      })}
    </svg>
  );
}

function Panel({
  label,
  row,
  domain,
  minBalls,
  beside,
}: {
  label: string;
  row: Totals | undefined;
  domain: number;
  minBalls: number;
  /** Beside the score, instead of "above average". */
  beside?: string;
}) {
  const v = verdict(row?.score ?? null);
  return (
    <div className="min-w-0">
      <h3 className="text-lg leading-[1.2] font-extrabold">{label}</h3>
      <p className="text-sm leading-[1.4] text-quiet">
        {plural(row?.balls ?? 0, "ball")}{row ? `, ${plural(row.wickets, "wicket")}` : ""}
      </p>
      {row && row.balls >= minBalls ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2.5 pt-0.5 pb-2">
            <span className="font-display text-[38px] leading-none" style={{ color: v.color }}>{score(row.score)}</span>
            <span className="text-[15px] font-bold">{beside ?? v.text}</span>
          </p>
          <ul className="grid gap-[7px]">
            {metricsOf(row).map((m) => (
              <Track key={m.label} metric={m} domain={domain} />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1.5 text-[15px] font-semibold">That&apos;s too few balls to compare. It takes {minBalls}.</p>
      )}
    </div>
  );
}

function Track({ metric: m, domain }: { metric: Metric; domain: number }) {
  const at = 50 + (m.better / domain) * 50;
  const good = m.better >= 0;
  const color = good ? CHART.teal : CHART.red;
  return (
    <li
      className="grid grid-cols-[104px_minmax(0,1fr)_44px_44px] items-center gap-2 text-[15px] leading-[1.2]"
      title={`${m.label}: ${m.value}, average ${m.average} (${Math.abs(m.better).toFixed(0)}% ${good ? "better" : "worse"})`}
    >
      <span className="font-semibold whitespace-nowrap">{m.label}</span>
      <span className="relative h-3.5" aria-hidden>
        <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-hairline" />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2"
          style={{ left: `${Math.min(50, at)}%`, width: `${Math.abs(at - 50)}%`, background: color }}
        />
        <span className="absolute inset-y-0 left-1/2 w-0.5 bg-ink" />
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: `${at}%`, background: color }}
        />
      </span>
      <span className="text-right font-extrabold tabular-nums">{m.value}</span>
      <span className="text-right text-quiet tabular-nums">
        <span className="sr-only">average </span>
        {m.average}
      </span>
    </li>
  );
}

/* ── Bad starts ────────────────────────────────────────────────────────── */

const MIN_BAD_STARTS = 10;

function BadStarts({
  row, color, peer, inside,
}: {
  row: StartsRow | undefined; color: string; peer: string; inside: boolean;
}) {
  if (!row?.overs) return <EmptyLine>There aren&apos;t enough full overs to judge.</EmptyLine>;
  return (
    <div className={`grid gap-3.5 ${inside ? "" : "h-full grid-rows-[auto_1fr]"}`}>
      <p className="text-[15px]">A bad start is 6 or more runs off the first 3 balls of an over.</p>
      <div className="grid content-center gap-[22px] md:gap-[38px]">
        <ShareBar
          label="Overs that started badly"
          detail={`${row.bad_starts} of ${plural(row.overs, "over")}`}
          share={row.bad_starts / row.overs}
          average={row.x_bad_starts / row.overs}
          color={color}
          peer={peer}
        />
        {row.bad_starts >= MIN_BAD_STARTS ? (
          <ShareBar
            label="Bad starts that leaked another boundary"
            detail={`${row.leaked} of ${row.bad_starts} bad starts`}
            share={row.leaked / row.bad_starts}
            average={row.x_leaked / row.bad_starts}
            color={color}
            peer={peer}
          />
        ) : (
          <p className="text-[15px] text-quiet">
            There were fewer than {MIN_BAD_STARTS} bad starts, too few to say what usually follows one.
          </p>
        )}
      </div>
    </div>
  );
}

function ShareBar({
  label, detail, share, average, color, peer,
}: {
  label: string; detail: string; share: number; average: number; color: string; peer: string;
}) {
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="text-[17px] leading-[1.25] font-extrabold">
          {label}
          <span className="block text-sm leading-[1.4] font-normal text-quiet">{detail}</span>
        </p>
        <p className="font-display text-[48px] leading-none md:text-[68px]">{Math.round(100 * share)}%</p>
      </div>
      <div className="relative mt-2 h-5 bg-track md:h-7" aria-hidden>
        <div className="animate-bar-x h-full" style={{ width: `${100 * share}%`, background: color }} />
        <div
          className="absolute -inset-y-1 w-1 bg-ink"
          style={{ left: `${100 * average}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-quiet">
        The black mark is the average {peer}, {Math.round(100 * average)}%. Lower is better.
      </p>
    </div>
  );
}

/* ── Grounds ───────────────────────────────────────────────────────────── */

const EACH_END = 4;

function Grounds({ rows, minBalls, subject: s }: { rows: SplitTotals[]; minBalls: number; subject: Subject }) {
  if (rows.length === 0) {
    return <EmptyLine>They haven&apos;t bowled {minBalls} balls at any one ground{s.scope}.</EmptyLine>;
  }
  const cut = rows.length > EACH_END * 2;
  const shown = cut ? [...rows.slice(0, EACH_END), ...rows.slice(-EACH_END)] : rows;
  const max = Math.max(...shown.map((r) => Math.abs(r.score!)), 1);
  const several = `with at least ${minBalls} balls bowled`;
  return (
    <>
      <ul className="grid gap-2.5">
        {shown.map((r) => {
          const width = Math.max(0.8, (Math.abs(r.score!) / max) * 50);
          const good = r.score! >= 0;
          return (
            <li key={r.key} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_58px] items-center gap-2.5">
              <span className="min-w-0 text-[15px] leading-[1.2] font-bold" title={r.key}>
                {groundLabel(r.key)}
                <span className="block text-[13px] font-normal text-quiet">
                  {plural(r.wickets, "wicket")}, {plural(r.balls, "ball")}
                </span>
              </span>
              <span className="relative h-[18px]" aria-hidden>
                <span
                  className="absolute inset-y-0"
                  style={{ left: good ? "50%" : `${50 - width}%`, width: `${width}%`, background: good ? CHART.teal : CHART.red }}
                />
                <span className="absolute -inset-y-[3px] left-1/2 w-0.5 bg-ink" />
              </span>
              <span className="text-right text-base font-extrabold tabular-nums" style={{ color: good ? PAINT.teal : PAINT.red }}>
                {score(r.score)}
              </span>
            </li>
          );
        })}
      </ul>
      <Note>
        {cut
          ? `${sentence(possessive(s.who.short))} four best and four worst grounds, out of ${rows.length} ${several}.`
          : rows.length === 1
            ? `The only ground ${several}.`
            : `The ${numberWord(rows.length)} grounds ${several}, best first.`}{" "}
        Some grounds are easier to score on than others, and this doesn&apos;t allow for that.
      </Note>
    </>
  );
}
