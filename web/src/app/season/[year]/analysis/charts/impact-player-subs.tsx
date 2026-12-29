"use client";

import { useMemo } from "react";
import { AXIS, Key, Note } from "@/components/poster";
import { plural } from "@/lib/format";
import { CHART, inkOn, mix, PAINT, PAPER, PHASE } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { logoForSeason, teamCity, teamShort } from "@/lib/teams";
import { INTENTS, PHASE_NAME, PHASES, roleKind, type Intent, type Phase, type Sub, type Subs } from "../analysis-data";
import { overWord, subsFinding } from "../findings";
import { ChartSheet, ChartTip, TipLine, useActive, useScroller, useWidth, type ChartProps } from "./chart-shell";

const COLOR: Record<Intent, string> = { batting: CHART.teal, bowling: CHART.amber, even: PAPER.faint };
const LABEL: Record<Intent, string> = {
  batting: "Batter brought in",
  bowling: "Bowler brought in",
  even: "Like for like",
};
const OVERS = Array.from({ length: 20 }, (_, i) => i + 1);
/** Each phase as [first over, last over]. */
const SPAN: Record<Phase, [number, number]> = { powerplay: [1, 6], middle: [7, 15], death: [16, 20] };
/** This many in one over become a circle with a number in it. */
const CLUSTER = 3;

type Group = { team: string; over: number; subs: Sub[] };

export function ImpactPlayerSubs({ id, year, state }: ChartProps<Subs>) {
  return (
    <ChartSheet
      id={id}
      name="When the impact player came on"
      title={state.status === "success" ? subsFinding(state.data) : null}
      state={state}
      empty={{
        when: (s) => s.total === 0,
        line: `There were no impact players in ${year}. The rule came in for 2023.`,
      }}
      strips={12}
    >
      {(s) => (
        <>
          <Timeline subs={s} year={year} />
          <Key className="mt-3" items={INTENTS.map((i) => ({ label: LABEL[i], color: COLOR[i] }))} />
          <Note>
            Impact players came on {plural(s.total, "time")} in {year}. A circle means their team was batting,
            and a square means it was bowling. If three or more came on in the same over, the circle has a
            number in it.
          </Note>
        </>
      )}
    </ChartSheet>
  );
}

/** The chart is drawn 1050 units wide and grows with the sheet. */
const WIDE = 1050;
const LEFT = 132;
const SLOT = 44.95;
const ROW = 30;
/** Top of the first team's row, under the bars for the whole league. */
const FIRST = 134;
const BAR = { top: 20, height: 80 };
/** Pale tints behind the three parts of an innings. */
const TINT: Record<Phase, string> = {
  powerplay: mix(PHASE.powerplay, PAPER.white, 0.957),
  middle: mix(PAINT.marigold, PAPER.white, 0.92),
  death: mix(PHASE.death, PAPER.white, 0.935),
};

function Timeline({ subs, year }: { subs: Subs; year: number }) {
  const [frameRef, view] = useWidth();
  const [ref, width] = useWidth();
  const { teams, byTeam, byOver } = subs;
  const totals = byOver.map((o) => o.batting + o.bowling + o.even);
  const most = Math.max(...totals, 1);
  /** The bars first, then every mark, a team at a time. */
  const bars = OVERS.filter((o) => totals[o - 1] > 0);
  const groups = useMemo<Group[]>(
    () =>
      teams.flatMap((team) =>
        OVERS.map((over) => ({ team, over, subs: byTeam.get(team)!.filter((s) => s.over === over) })).filter(
          (g) => g.subs.length > 0,
        ),
      ),
    [teams, byTeam],
  );
  const { active, setActive, frame } = useActive(bars.length + groups.length);
  const bar = active != null && active < bars.length ? bars[active] : null;
  const open = active != null && active >= bars.length ? groups[active - bars.length] : null;

  const k = width / WIDE;
  const x = (over: number) => (LEFT + (over - 0.5) * SLOT) * k;
  const edge = (over: number) => (LEFT + over * SLOT) * k;
  const y = (team: string) => (FIRST + (teams.indexOf(team) + 0.5) * ROW) * k;
  const floor = (BAR.top + BAR.height) * k;
  const end = FIRST + ROW * teams.length;
  const height = (end + 50) * k;
  const text = (size: number) => Math.max(13, Math.round(size * k));
  /** Square roots, so an over with two substitutes still shows beside one with 56. */
  const tall = (n: number) => Math.sqrt(n / most) * BAR.height * k;
  const at = open ? x(open.over) : bar ? x(bar) : null;
  const { shift, scroller } = useScroller(at);
  const quiet = { ...AXIS, fontSize: text(13) };

  return (
    <div
      {...frame}
      ref={frameRef}
      aria-label="When each team brought on its impact player. Use the arrow keys to read each over."
      className="relative"
    >
      <div {...scroller}>
        <div ref={ref} className="max-md:w-[980px]" style={{ minHeight: height }}>
          {width > 0 && (
            <svg aria-hidden width={width} height={height} className="block">
              {PHASES.map((p) => {
                const [a, b] = [edge(SPAN[p][0] - 1), edge(SPAN[p][1])];
                return (
                  <g key={p}>
                    <rect x={a} y={BAR.top * k} width={b - a} height={BAR.height * k} fill={TINT[p]} />
                    <rect x={a} y={FIRST * k} width={b - a} height={(end - FIRST) * k} fill={TINT[p]} />
                    <text {...quiet} x={(a + b) / 2} y={125 * k} textAnchor="middle">{PHASE_NAME[p]}</text>
                  </g>
                );
              })}

              {/* How many came on in each over, for the whole league. */}
              <line x1={edge(0)} x2={edge(20)} y1={BAR.top * k} y2={BAR.top * k} stroke={CHART.grid} />
              <text {...quiet} x={124 * k} y={24 * k} textAnchor="end" fontWeight={500}>{most}</text>
              <text {...quiet} x={16 * k} y={60 * k} textAnchor="middle" transform={`rotate(-90 ${16 * k} ${60 * k})`}>
                Substitutes
              </text>
              <line x1={edge(0)} x2={edge(20)} y1={floor} y2={floor} stroke={CHART.grid} />
              {bars.map((o, i) => {
                const n = totals[o - 1];
                let used = 0;
                return (
                  <g key={o} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                    <rect x={edge(o - 1)} y={BAR.top * k} width={SLOT * k} height={BAR.height * k} fill="transparent" />
                    {INTENTS.map((intent) => {
                      const long = (byOver[o - 1][intent] / n) * tall(n);
                      used += long;
                      return (
                        <rect
                          key={intent}
                          x={x(o) - 16.63 * k}
                          y={floor - used}
                          width={33.26 * k}
                          height={long}
                          fill={COLOR[intent]}
                          fillOpacity={0.88}
                        />
                      );
                    })}
                    {bar === o && (
                      <rect
                        x={x(o) - 16.63 * k}
                        y={floor - used}
                        width={33.26 * k}
                        height={used}
                        fill="none"
                        stroke={PAINT.ink}
                        strokeWidth={2.5}
                      />
                    )}
                  </g>
                );
              })}

              <text {...quiet} x={70 * k} y={125 * k} textAnchor="middle">Team</text>
              {teams.map((t) => (
                <g key={t}>
                  <image
                    href={`/${logoForSeason(t, year)}`}
                    x={6 * k}
                    y={y(t) - 11 * k}
                    width={22 * k}
                    height={22 * k}
                  >
                    <title>{teamCity(t)}</title>
                  </image>
                  <text {...AXIS} x={34 * k} y={y(t) + 4 * k} fontSize={text(14)} fontWeight={700} fill={CHART.label}>
                    {teamShort(t)}
                  </text>
                  <text {...quiet} x={118 * k} y={y(t) + 4 * k} textAnchor="end" fontWeight={500}>
                    {byTeam.get(t)!.length}
                  </text>
                  <line x1={edge(0)} x2={edge(20)} y1={y(t)} y2={y(t)} stroke={CHART.grid} />
                </g>
              ))}

              <line x1={edge(0)} x2={edge(20)} y1={(end + 4) * k} y2={(end + 4) * k} stroke={CHART.grid} />
              {[0, 5, 10, 15, 20].map((o) => (
                <g key={o}>
                  <line x1={edge(o)} x2={edge(o)} y1={(end + 4) * k} y2={(end + 8) * k} stroke={PAPER.faint} />
                  <text {...quiet} x={edge(o)} y={(end + 20) * k} textAnchor="middle" fontWeight={500}>{o}</text>
                </g>
              ))}
              <text {...quiet} x={edge(10)} y={(end + 36) * k} textAnchor="middle">Over</text>

              {groups.map((g, i) => (
                <g
                  key={`${g.team}${g.over}`}
                  onPointerEnter={() => setActive(bars.length + i)}
                  onPointerDown={() => setActive(bars.length + i)}
                >
                  <rect
                    x={edge(g.over - 1)}
                    y={y(g.team) - (ROW / 2) * k}
                    width={SLOT * k}
                    height={ROW * k}
                    fill="transparent"
                  />
                  <Marks group={g} x={x(g.over)} y={y(g.team)} k={k} on={g === open} />
                </g>
              ))}
            </svg>
          )}
        </div>
      </div>
      {open && <SubTip group={open} x={x(open.over) - shift} y={y(open.team)} width={view} height={height} />}
      {bar && (
        <ChartTip
          x={x(bar) - shift}
          y={floor - tall(totals[bar - 1])}
          width={view}
          height={height}
          title={`All teams, ${overWord(bar)} over`}
          figure={totals[bar - 1]}
        >
          {INTENTS.map((i) => (
            <TipLine key={i} label={LABEL[i]}>{byOver[bar - 1][i]}</TipLine>
          ))}
        </ChartTip>
      )}
    </div>
  );
}

function Marks({ group, x, y, k, on }: { group: Group; x: number; y: number; k: number; on: boolean }) {
  const { subs } = group;
  const edge = { stroke: on ? PAINT.ink : PAPER.white, strokeWidth: on ? 2.5 : 1.3 };
  if (subs.length >= CLUSTER) {
    const main = [...INTENTS].sort(
      (a, b) => subs.filter((s) => s.intent === b).length - subs.filter((s) => s.intent === a).length,
    )[0];
    return (
      <>
        <circle cx={x} cy={y} r={Math.max(9.5, 9 * k)} fill={COLOR[main]} {...edge} />
        <text {...AXIS} x={x} y={y + 4.5} textAnchor="middle" fontSize={Math.max(13, Math.round(13 * k))} fontWeight={700} fill={inkOn(COLOR[main])}>
          {subs.length}
        </text>
      </>
    );
  }
  const r = (subs.length === 1 ? 5 : 4.4) * k;
  return subs.map((s, i) => {
    const cx = x + (i - (subs.length - 1) / 2) * 10.4 * k;
    return s.batting ? (
      <circle key={i} cx={cx} cy={y} r={r} fill={COLOR[s.intent]} {...edge} />
    ) : (
      <rect key={i} x={cx - r} y={y - r} width={r * 2} height={r * 2} fill={COLOR[s.intent]} {...edge} />
    );
  });
}

function roleWord(role: string | null): string {
  const kind = roleKind(role);
  if (kind === "all") return ", all-rounder";
  if (kind === "bowl") return ", bowler";
  if (kind === "bat") return /keeper/i.test(role ?? "") ? ", wicketkeeper" : ", batter";
  return "";
}

function SubTip({
  group: { team, over, subs },
  x,
  y,
  width,
  height,
}: {
  group: Group;
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const { resolve } = usePlayerNames();
  const many = subs.length >= CLUSTER;
  return (
    <ChartTip
      x={x}
      y={y}
      width={width}
      height={height}
      wide={Math.min(width, many ? 330 : 270)}
      gap={18}
      title={`${teamCity(team)}, ${overWord(over)} over`}
      figure={many ? subs.length : undefined}
    >
      <ul className={many ? "grid gap-0.5 text-sm" : "mt-1 grid gap-2"}>
        {subs.map((s) => (
          <li key={s.match_number} className="flex gap-2">
            <span
              aria-hidden
              className={`mt-1 size-3 shrink-0 ${s.batting ? "rounded-full" : ""}`}
              style={{ background: COLOR[s.intent] }}
            />
            {many ? (
              <span>
                <strong className="font-bold">{resolve(s.player_in)}</strong> for {resolve(s.player_out)}, match{" "}
                {s.match_number}
              </span>
            ) : (
              <span className="min-w-0">
                <span className="block text-sm text-glow">
                  {LABEL[s.intent]} while {s.batting ? "batting" : "bowling"} in match {s.match_number}
                </span>
                <span className="block">
                  On: <strong className="font-bold">{resolve(s.player_in)}</strong>
                  {roleWord(s.role_in)}
                </span>
                <span className="block">
                  Off: <strong className="font-bold">{resolve(s.player_out)}</strong>
                  {roleWord(s.role_out)}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </ChartTip>
  );
}
