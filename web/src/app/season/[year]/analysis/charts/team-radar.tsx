"use client";

import { useState } from "react";
import { AXIS, Dropdown, Note, Tag } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { CHART, contrast, darken, PAPER } from "@/lib/palette";
import { teamCity, teamColor } from "@/lib/teams";
import { PHASE_NAME, perOver, type Phase, type PhaseTallies, type Side } from "../analysis-data";
import { describeTeam, fingerprintFinding } from "../findings";
import { ChartSheet, ChartTip, pointIn, TipLine, useActive, useWidth, type ChartProps } from "./chart-shell";

/** Batting down the right side, bowling back up the left. */
const SPOKES: { side: Side; phase: Phase }[] = [
  { side: "batting", phase: "powerplay" },
  { side: "batting", phase: "middle" },
  { side: "batting", phase: "death" },
  { side: "bowling", phase: "death" },
  { side: "bowling", phase: "middle" },
  { side: "bowling", phase: "powerplay" },
];

const SHORT: Record<Phase, string> = { powerplay: "PP", middle: "Mid", death: "Death" };

/** A pale team's outline is darkened until it shows up on white. */
function edgeOf(color: string): string {
  if (contrast(color, PAPER.white) >= 3) return color;
  let c = color;
  for (let t = 0.02; contrast(c, PAPER.white) < 4.5; t += 0.02) c = darken(color, t);
  return c;
}

export function TeamRadar({ id, state }: ChartProps<PhaseTallies>) {
  const [picked, setPicked] = useState<string | null>(null);
  const teams = state.status === "success" ? state.data.teams : [];
  const team = picked && teams.includes(picked) ? picked : teams[0];
  return (
    <ChartSheet
      id={id}
      name="Team fingerprint"
      title={state.status === "success" && team ? fingerprintFinding(state.data, team) : null}
      state={state}
      empty={{ when: (p) => p.teams.length === 0, line: "There are no matches to show yet." }}
      strips={9}
      right={
        team && (
          <Dropdown
            dark
            label="Team"
            value={team}
            onChange={setPicked}
            options={teams.map((t) => ({ value: t, label: teamCity(t), icon: <TeamBadge team={t} size={22} /> }))}
          />
        )
      }
    >
      {(p) => (
        <>
          <Web phases={p} team={team} />
          <Panel phases={p} team={team} />
          <Note>Further from the centre is better. The dashed line is the league average.</Note>
        </>
      )}
    </ChartSheet>
  );
}

function Panel({ phases, team }: { phases: PhaseTallies; team: string }) {
  const { headline, tags, text } = describeTeam(phases, team);
  return (
    <div className="bg-pale-light px-3.5 py-3">
      <h3 className="text-[17px] leading-[1.3] font-extrabold md:text-lg">{headline}</h3>
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((t) => (
            <Tag key={t.label} color={t.color}>{t.label}</Tag>
          ))}
        </div>
      )}
      <p className="mt-2 text-[15px] leading-[1.4]">{text}</p>
    </div>
  );
}

function Web({ phases, team }: { phases: PhaseTallies; team: string }) {
  const [ref, width] = useWidth();
  const { active, setActive, frame } = useActive(SPOKES.length);

  const rate = (side: Side, phase: Phase) => {
    const t = phases.tally(team, side, phase);
    return perOver(t.runs, t.balls);
  };
  // One scale for every team, so the shape is comparable when the team changes.
  const outer = Math.max(
    12,
    ...phases.teams.flatMap((t) =>
      SPOKES.map((s) => {
        const x = phases.tally(t, s.side, s.phase);
        return Math.ceil(perOver(x.runs, x.balls));
      }),
    ),
  );
  // Drawn 411 units wide, and no bigger than 440 pixels.
  const k = Math.min(440, width) / 411;
  const reach = 126 * k;
  const height = 360 * k;
  const centre = { x: width / 2, y: height / 2 };
  // Cheap bowling is good, so bowling is measured in from the outer ring.
  const out = (side: Side, value: number) => (side === "batting" ? value : outer - value);
  const at = (i: number, value: number) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const r = (Math.max(0, value) / outer) * reach;
    return { x: centre.x + r * Math.cos(a), y: centre.y + r * Math.sin(a) };
  };
  const shape = (value: (s: (typeof SPOKES)[number]) => number) =>
    SPOKES.map((s, i) => {
      const q = at(i, out(s.side, value(s)));
      return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    }).join(" ");
  const ring = (value: number) =>
    SPOKES.map((_, i) => {
      const q = at(i, value);
      return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    }).join(" ");
  const rings = [...new Set([0, 4, 8, 12, outer])];
  const color = teamColor(team);
  const line = edgeOf(color);
  const open = active == null ? null : SPOKES[active];
  const spot = open && at(active!, out(open.side, rate(open.side, open.phase)));

  /** The spoke whose direction is closest to the pointer. */
  const aim = (p: { x: number; y: number }) => {
    const a = Math.atan2(p.y - centre.y, p.x - centre.x) + Math.PI / 2;
    setActive(((Math.round(a / (Math.PI / 3)) % 6) + 6) % 6);
  };
  return (
    <div
      {...frame}
      ref={ref}
      aria-label={`${teamCity(team)} in each phase, against the league average. Use the arrow keys to read the six points.`}
      className="relative"
      style={{ minHeight: height }}
    >
      {width > 0 && (
        <svg
          aria-hidden
          width={width}
          height={height}
          className="block"
          onPointerMove={(e) => aim(pointIn(e))}
          onPointerDown={(e) => aim(pointIn(e))}
        >
          <rect width={width} height={height} fill="transparent" />
          {rings.map((v) => (
            <polygon key={v} points={ring(v)} fill="none" stroke={CHART.grid} />
          ))}
          {SPOKES.map((_, i) => {
            const q = at(i, outer);
            return <line key={i} x1={centre.x} y1={centre.y} x2={q.x} y2={q.y} stroke={CHART.grid} />;
          })}
          <polygon
            points={shape((s) => phases.league(s.side, s.phase))}
            fill={PAPER.faint}
            fillOpacity={0.08}
            stroke={PAPER.faint}
            strokeWidth={1.5 * k}
            strokeDasharray={`${4 * k} ${3 * k}`}
          />
          <polygon
            points={shape((s) => rate(s.side, s.phase))}
            fill={color}
            fillOpacity={0.3}
            stroke={line}
            strokeWidth={2.5 * k}
          />
          {[0, 4, 8, 12].map((v) => (
            <text key={v} {...AXIS} x={centre.x} y={at(0, v).y} fontWeight={500}>{v}</text>
          ))}
          {SPOKES.map((s, i) => {
            const q = at(i, outer + (8 / 126) * outer);
            const side = i === 0 || i === 3 ? "middle" : i < 3 ? "start" : "end";
            return (
              <text
                key={i}
                {...AXIS}
                x={q.x}
                // Clear of the number when 12 is the outer ring.
                y={q.y + (i === 0 ? (outer === 12 ? -7 * k : 0) : i === 3 ? 10 * k : 5 * k)}
                textAnchor={side}
                fontSize={Math.max(13, Math.round(14 * k))}
                fontWeight={active === i ? 800 : 500}
              >
                {SHORT[s.phase]} {s.side === "batting" ? "Bat" : "Bowl"}
              </text>
            );
          })}
          {spot && <circle cx={spot.x} cy={spot.y} r={6} fill={line} stroke={PAPER.white} strokeWidth={2} />}
        </svg>
      )}
      {open && spot && (
        <ChartTip
          x={spot.x}
          y={spot.y}
          width={width}
          height={height}
          wide={230}
          title={`${PHASE_NAME[open.phase]} ${open.side}`}
          figure={rate(open.side, open.phase).toFixed(2)}
        >
          <TipLine label="League average">{phases.league(open.side, open.phase).toFixed(2)}</TipLine>
          <div className="text-sm text-glow">
            {open.side === "batting" ? "Runs an over scored" : "Runs an over given away"}
          </div>
        </ChartTip>
      )}
    </div>
  );
}
