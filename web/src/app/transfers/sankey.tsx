"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { TipBox } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { plural } from "@/lib/format";
import { luminance, PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { logoForSeason, teamColor } from "@/lib/teams";
import { cityOf, fullName } from "../teams/history";
import { useWidth } from "@/components/charts/use-width";
import { ARRIVED, GONE, type Move, type Transition } from "./findings";

/* The picture is laid out on a grid 960 wide and 698 tall for three seasons,
   then drawn at whatever size fits. */
const GRID = { width: 960, height: 698, top: 64, foot: 14, side: 72.2, column: 408, node: 20.4, gap: 10, logo: 33 };
/** How far logos and labels stand off the blocks, by column. */
const OFF = { first: 11, middle: 14.6, last: 19.6 };
const PHONE_SCALE = 700 / GRID.width;
const THINNEST = 1.4;

type Place = keyof typeof OFF;

type Node = { key: string; id: string; col: number; y: number; height: number; total: number };

type Flow = {
  move: Move;
  col: number;
  kept: boolean;
  /** Top and bottom at each end. */
  from: [number, number];
  to: [number, number];
};

/** The band or block under the pointer. */
type Tip = { x: number; y: number } & ({ flow: Flow } | { node: Node });

const isTeam = (id: string) => id !== ARRIVED && id !== GONE;
const colorOf = (id: string) => (isTeam(id) ? teamColor(fullName(id)) : PAPER.faint);

function strength(f: Flow): number {
  if (!isTeam(f.move.from)) return 0.28;
  return luminance(colorOf(f.move.from)) > 0.55 ? 0.7 : 0.42;
}

/**
 * Every player between seasons: a column for each season, a block for each
 * team, and a band for each group that stayed or moved. Drawn at its real size,
 * and it scrolls sideways when there are more seasons than fit.
 */
export function TransferSankey({
  years,
  transitions,
  picked,
  onPick,
  nameIn,
}: {
  years: number[];
  transitions: Transition[];
  /** Code of the team whose bands are lit, or null for all of them. */
  picked: string | null;
  onPick: (code: string | null) => void;
  nameIn: NameIn;
}) {
  const { resolve } = usePlayerNames();
  const [measure, room] = useWidth(1216);
  const outer = useRef<HTMLDivElement>(null);
  const phone = room < 620;
  const scale = phone ? PHONE_SCALE : Math.max(0.9, room / GRID.width);
  const lastCol = years.length - 1;
  const side = GRID.side * scale;
  const step =
    lastCol === 1
      ? room - 2 * side
      : lastCol === 2
        ? GRID.column * scale
        : phone
          ? 240
          : Math.max(210, (room - 2 * side) / lastCol);
  const width = 2 * side + step * lastCol;
  const height = GRID.height * scale;
  const half = (GRID.node * scale) / 2;
  const { nodes, flows } = useMemo(() => layOut(transitions, scale), [transitions, scale]);
  const [tip, setTip] = useState<Tip | null>(null);
  const touched = useRef(false);

  const x = (col: number) => side + step * col;
  const lit = (f: Flow) => !picked || f.move.from === picked || f.move.to === picked;
  const over = tip && "flow" in tip ? tip.flow : null;

  const at = (e: MouseEvent) => {
    const box = outer.current?.getBoundingClientRect();
    return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
  };
  const pick = (id: string) => onPick(id === picked ? null : id);
  const noteTouch = (e: PointerEvent) => {
    touched.current = e.pointerType !== "mouse";
  };
  const leave = () => !touched.current && setTip(null);

  const moved = transitions.reduce(
    (n, t) => n + t.moves.reduce((a, m) => a + (isTeam(m.from) && isTeam(m.to) ? m.players.length : 0), 0),
    0,
  );
  const tipWidth = Math.min(280, room);
  // One stop for the Tab key at each team, in the first column it plays in.
  const stops = new Set([...new Map([...nodes].reverse().filter((n) => isTeam(n.id)).map((n) => [n.id, n.key])).values()]);

  return (
    <div ref={outer} className="relative" onPointerLeave={leave}>
      <div ref={measure} className="sleek-scroll overflow-x-auto" onScroll={() => setTip(null)}>
        <svg
          role="group"
          aria-label={`Where players went from ${years[0]} to ${years[lastCol]}. ${plural(moved, "move")} between teams. The lists below give every name.`}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
          onPointerDown={noteTouch}
          onClick={() => setTip(null)}
        >
          {years.map((y, col) => (
            <text
              key={y}
              x={x(col)}
              y={34 * scale}
              textAnchor="middle"
              className="font-display"
              fontSize={Math.max(20, 24 * scale)}
              fill={PAINT.ink}
            >
              {y}
            </text>
          ))}
          {[...flows]
            .sort((a, b) => Number(lit(a)) - Number(lit(b)))
            .map((f) => (
              <path
                key={`${f.col}-${f.move.from}-${f.move.to}`}
                d={band(f, x(f.col) + half, x(f.col + 1) - half)}
                fill={colorOf(f.move.from)}
                fillOpacity={over === f ? 0.9 : lit(f) ? strength(f) : 0.07}
                className="cursor-pointer"
                onMouseMove={(e) => !touched.current && setTip({ flow: f, ...at(e) })}
                onMouseLeave={leave}
                onClick={(e) => {
                  e.stopPropagation();
                  setTip({ flow: f, ...at(e) });
                }}
              />
            ))}
          {lastCol === 1 &&
            flows
              .filter((f) => f.kept && lit(f))
              .map((f) => (
                <text
                  key={f.move.from}
                  x={x(0) + half + 8}
                  y={(f.from[0] + f.from[1]) / 2 + 5}
                  fontSize={14}
                  fontWeight={700}
                  fill={PAINT.ink}
                  stroke={PAPER.white}
                  strokeWidth={3}
                  paintOrder="stroke"
                  className="pointer-events-none"
                >
                  {f.move.players.length} kept
                </text>
              ))}
          {nodes.map((n) => (
            <NodeMark
              key={n.key}
              node={n}
              x={x(n.col)}
              place={n.col === 0 ? "first" : n.col === lastCol ? "last" : "middle"}
              season={years[n.col]}
              scale={scale}
              name={isTeam(n.id) ? nameIn(n.id, years[n.col]) : null}
              dim={picked != null && picked !== n.id}
              pressed={picked === n.id}
              stop={stops.has(n.key)}
              onPick={() => pick(n.id)}
              onMove={(e) => !touched.current && setTip({ node: n, ...at(e) })}
              onLeave={leave}
              onTap={(e) => setTip({ node: n, ...at(e) })}
            />
          ))}
        </svg>
      </div>
      {tip && (
        <TipBox
          title={
            "flow" in tip ? (
              <FlowTitle flow={tip.flow} years={years} nameIn={nameIn} />
            ) : isTeam(tip.node.id) ? (
              <End id={tip.node.id} season={years[tip.node.col]} nameIn={nameIn} />
            ) : (
              `Did not play in ${years[tip.node.col]}`
            )
          }
          figure={plural("flow" in tip ? tip.flow.move.players.length : tip.node.total, "player")}
          className="pointer-events-none absolute z-20"
          style={{
            width: tipWidth,
            top: tip.y + 16,
            left:
              tip.x + tipWidth + 16 < room
                ? tip.x + 14
                : Math.max(0, Math.min(tip.x - tipWidth - 14, room - tipWidth)),
          }}
        >
          {"flow" in tip ? (
            <>
              <p className="font-semibold">
                {years[tip.flow.col]} to {years[tip.flow.col + 1]}
              </p>
              <p className="mt-1">{tip.flow.move.players.map((p) => resolve(p)).join(", ")}</p>
            </>
          ) : (
            isTeam(tip.node.id) && <p className="font-semibold">in {years[tip.node.col]}</p>
          )}
        </TipBox>
      )}
    </div>
  );
}

type NameIn = (code: string, season: number) => string;

function FlowTitle({ flow, years, nameIn }: { flow: Flow; years: number[]; nameIn: NameIn }) {
  const from = <End id={flow.move.from} season={years[flow.col]} nameIn={nameIn} />;
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      {flow.kept ? (
        <>
          <span>Stayed with</span>
          {from}
        </>
      ) : (
        <>
          {from}
          <span>to</span>
          <End id={flow.move.to} season={years[flow.col + 1]} nameIn={nameIn} />
        </>
      )}
    </span>
  );
}

function End({
  id,
  season,
  nameIn,
}: {
  id: string;
  season: number;
  nameIn: NameIn;
}) {
  if (!isTeam(id)) return <span>{id === ARRIVED ? "Didn't play" : "not playing"}</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex size-6 items-center justify-center rounded-full bg-white">
        <TeamBadge team={nameIn(id, season)} season={season} size={18} />
      </span>
      {cityOf(id)}
    </span>
  );
}

function NodeMark({
  node,
  x,
  place,
  season,
  scale,
  name,
  dim,
  pressed,
  stop,
  onPick,
  onMove,
  onLeave,
  onTap,
}: {
  node: Node;
  x: number;
  place: Place;
  season: number;
  scale: number;
  /** Raw team name that season, or null for the In and Out blocks. */
  name: string | null;
  dim: boolean;
  pressed: boolean;
  /** Reached with the Tab key. */
  stop: boolean;
  onPick: () => void;
  onMove: (e: MouseEvent) => void;
  onLeave: () => void;
  onTap: (e: MouseEvent) => void;
}) {
  const middle = node.y + node.height / 2;
  const color = name ? teamColor(name) : PAPER.faint;
  const logo = name ? logoForSeason(name, season) : undefined;
  const half = (GRID.node * scale) / 2;
  const size = GRID.logo * scale;
  const left = place === "first";
  const at = left ? x - half - OFF.first * scale : x + half + OFF[place] * scale;
  const gap = GRID.gap * scale;
  return (
    <g
      className="cursor-pointer"
      opacity={dim ? 0.45 : 1}
      role={stop ? "button" : undefined}
      tabIndex={stop ? 0 : undefined}
      aria-label={stop ? `${cityOf(node.id)}, ${plural(node.total, "player")} in ${season}` : undefined}
      aria-pressed={stop ? pressed : undefined}
      aria-hidden={stop ? undefined : true}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPick();
      }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onClick={(e) => {
        e.stopPropagation();
        onPick();
        onTap(e);
      }}
    >
      <rect
        x={left ? 0 : x - half}
        y={node.y - gap / 2}
        width={left ? x + half : 2 * half + (OFF[place] + GRID.logo) * scale}
        height={node.height + gap}
        fill="transparent"
      />
      <rect
        x={x - half}
        y={node.y}
        width={2 * half}
        height={Math.max(2, node.height)}
        fill={color}
        stroke={luminance(color) > 0.55 ? PAINT.ink : undefined}
      />
      {logo ? (
        <image
          href={`/${logo}`}
          x={left ? at - size : at}
          y={middle - size / 2}
          width={size}
          height={size}
        />
      ) : (
        <text
          x={left ? x - half - 8 * scale : x + half + (place === "last" ? 20.6 : 15.6) * scale}
          y={middle + 5 * scale}
          textAnchor={left ? "end" : "start"}
          fontSize={Math.max(14, 15 * scale)}
          fontWeight={800}
          fill={PAINT.ink}
        >
          {node.id === ARRIVED ? "In" : "Out"}
        </text>
      )}
    </g>
  );
}

function band(f: Flow, x1: number, x2: number): string {
  const mid = (x1 + x2) / 2;
  const n = (v: number) => v.toFixed(2);
  return (
    `M${x1} ${n(f.from[0])}C${mid} ${n(f.from[0])} ${mid} ${n(f.to[0])} ${x2} ${n(f.to[0])}` +
    `L${x2} ${n(f.to[1])}C${mid} ${n(f.to[1])} ${mid} ${n(f.from[1])} ${x1} ${n(f.from[1])}Z`
  );
}

/** Teams by size, then players who came from nowhere or went, on one scale. */
function layOut(transitions: Transition[], scale: number): { nodes: Node[]; flows: Flow[] } {
  const groups = transitions.flatMap((t, col) => [
    ...t.moves.map((move) => ({ move, col, kept: false })),
    ...[...t.kept].map(([code, players]) => ({ move: { from: code, to: code, players }, col, kept: true })),
  ]);

  const into = new Map<string, number>();
  const out = new Map<string, number>();
  const add = (to: Map<string, number>, key: string, n: number) => to.set(key, (to.get(key) ?? 0) + n);
  for (const g of groups) {
    add(out, `${g.move.from}-${g.col}`, g.move.players.length);
    add(into, `${g.move.to}-${g.col + 1}`, g.move.players.length);
  }

  const columns = Array.from({ length: transitions.length + 1 }, (_, col) => {
    const sized = (ids: Iterable<string>) =>
      [...ids]
        .map((id) => ({ id, key: `${id}-${col}` }))
        .map((n) => ({ ...n, total: Math.max(into.get(n.key) ?? 0, out.get(n.key) ?? 0) }))
        .filter((n) => n.total > 0)
        .sort((a, b) => b.total - a.total);
    const teams = new Set([...(transitions[col - 1]?.rightTeams ?? []), ...(transitions[col]?.leftTeams ?? [])]);
    return [...sized(teams), ...sized([ARRIVED, GONE])];
  });

  const gap = GRID.gap * scale;
  const room = (GRID.height - GRID.top - GRID.foot) * scale;
  const each = Math.min(
    ...columns.map((c) => (room - gap * (c.length - 1)) / Math.max(1, c.reduce((a, n) => a + n.total, 0))),
  );

  const nodes: Node[] = [];
  columns.forEach((c, col) => {
    let y = GRID.top * scale;
    for (const n of c) {
      const height = n.total * each;
      nodes.push({ ...n, col, y, height });
      y += height + gap;
    }
  });
  const at = new Map(nodes.map((n) => [n.key, n]));

  // Bands leave and arrive in the order of the blocks at the other end, which
  // keeps crossings down.
  const flows: Flow[] = groups.map((g) => ({ ...g, from: [0, 0], to: [0, 0] }));
  const stack = (end: "from" | "to") => {
    const used = new Map<string, number>();
    const near = (f: Flow) => at.get(`${f.move[end]}-${end === "from" ? f.col : f.col + 1}`)!;
    const far = (f: Flow) => at.get(end === "from" ? `${f.move.to}-${f.col + 1}` : `${f.move.from}-${f.col}`)!;
    for (const f of [...flows].sort((a, b) => far(a).y - far(b).y)) {
      const node = near(f);
      const from = node.y + (used.get(node.key) ?? 0);
      const height = f.move.players.length * each;
      f[end] = [from, from + Math.max(THINNEST, height)];
      used.set(node.key, (used.get(node.key) ?? 0) + height);
    }
  };
  stack("from");
  stack("to");
  return { nodes, flows };
}
