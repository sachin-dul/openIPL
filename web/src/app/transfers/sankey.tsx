"use client";

import { useMemo, useRef, useState } from "react";
import { usePlayerNames } from "@/lib/player-names";
import { teamColor, teamShort } from "@/lib/teams";
import { TeamBadge } from "@/components/team-badge";
import type { TransferLink, TransitionData } from "./transfers-content";

/** Pseudo-node IDs for new entrants (source) and departed (sink). */
export const NEW_NODE = "__new__";
export const LEFT_NODE = "__left__";

const MIN_W = 960; // matches original 2-col width so single-transition charts are unchanged
const MIN_COL_GAP = 200; // minimum horizontal space per transition in viewBox units
const H = 720;
const SIDE_PAD = 240; // outer margin reserved for first-/last-column labels
const NODE_W = 12;
const TOP_PAD = 64;
const BOT_PAD = 36;
const NODE_GAP = 10;
const PSEUDO_COLOR = "#a1a1aa"; // ipl-soft greyish for New / Departed bands
const MIN_BAND_PX = 1.4;

function chartWidth(N: number): number {
  if (N <= 1) return MIN_W;
  return Math.max(MIN_W, SIDE_PAD * 2 + (N - 1) * MIN_COL_GAP);
}

type NodeKind = "team" | "pseudo";

type PlacedNode = {
  id: string; // unique key: `${team}::${col}`
  team: string; // team name (or NEW_NODE / LEFT_NODE for pseudos)
  col: number;
  kind: NodeKind;
  y: number;
  height: number;
  total: number;
  retainedCount: number; // only used in label-only retained mode (N === 2)
};

type PlacedLink = {
  link: TransferLink;
  fromCol: number;
  toCol: number;
  sourceY0: number;
  sourceY1: number;
  sinkY0: number;
  sinkY1: number;
  color: string;
  isRetained: boolean;
};

function nodeKey(team: string, col: number): string {
  return `${team}::${col}`;
}

export function TransferSankey({
  years,
  transitions,
}: {
  years: number[];
  transitions: TransitionData[];
}) {
  const { resolve } = usePlayerNames();
  const outerRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{
    pl: PlacedLink;
    xPct: number;
    yPct: number;
  } | null>(null);
  const [focusedTeam, setFocusedTeam] = useState<string | null>(null);

  const W = useMemo(() => chartWidth(years.length), [years.length]);
  const { nodes, placedLinks, colX } = useMemo(
    () => buildLayout({ years, transitions, W }),
    [years, transitions, W],
  );

  // When a team is focused, light every band touching that team across all
  // columns (and dim the rest).
  const isLinkLit = (pl: PlacedLink) => {
    if (!focusedTeam) return true;
    return pl.link.from === focusedTeam || pl.link.to === focusedTeam;
  };

  const isLastCol = years.length - 1;

  // Wider charts (more years) overflow the layout — wrap in a horizontal
  // scroll container so columns keep ≥MIN_COL_GAP of horizontal breathing room
  // instead of getting compressed into the viewport.
  const aspectRatio = `${W} / ${H}`;

  const trackBand = (e: React.MouseEvent, pl: PlacedLink) => {
    const outer = outerRef.current;
    if (!outer) return;
    const rect = outer.getBoundingClientRect();
    setTip({
      pl,
      xPct: ((e.clientX - rect.left) / rect.width) * 100,
      yPct: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };
  const clearBand = (pl: PlacedLink) => {
    // Guard against mouseLeave firing after mouseEnter on the next band.
    setTip((t) => (t?.pl === pl ? null : t));
  };

  return (
    <div ref={outerRef} className="relative">
      <div className="overflow-x-auto -mx-3.5">
        <div style={{ minWidth: W, padding: "0 14px" }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full h-auto"
            preserveAspectRatio="xMidYMid meet"
            style={{ fontFamily: "var(--font-sans)", aspectRatio }}
          >
            {/* Column headers */}
            {years.map((yr, k) => (
              <text
                key={`hdr-${k}`}
                x={colX[k]}
                y={28}
                textAnchor="middle"
                fontSize={11}
                fontWeight={700}
                fill="var(--color-ipl-sub)"
                style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
              >
                IPL {yr}
              </text>
            ))}

            {/* Bands — unlit first so focused bands sit on top */}
            {placedLinks
              .slice()
              .sort((a, b) => Number(isLinkLit(a)) - Number(isLinkLit(b)))
              .map((pl, i) => {
                const lit = isLinkLit(pl);
                const isHovered = tip?.pl === pl;
                const baseOp = pl.isRetained ? 0.16 : 0.32;
                return (
                  <path
                    key={i}
                    d={bandPath(pl, colX)}
                    fill={pl.color}
                    fillOpacity={isHovered ? 0.7 : lit ? baseOp : 0.05}
                    style={{ transition: "fill-opacity 120ms", cursor: "pointer" }}
                    onMouseEnter={(e) => trackBand(e, pl)}
                    onMouseMove={(e) => trackBand(e, pl)}
                    onMouseLeave={() => clearBand(pl)}
                  />
                );
              })}

            {/* Nodes + labels */}
            {nodes.map((n) => (
              <NodeRect
                key={n.id}
                node={n}
                x={colX[n.col] - NODE_W / 2}
                isFirstCol={n.col === 0}
                isLastCol={n.col === isLastCol}
                focused={focusedTeam === n.team}
                onFocus={() =>
                  setFocusedTeam((f) => (f === n.team ? null : n.team))
                }
              />
            ))}
          </svg>
        </div>
      </div>

      <div className="mt-2 text-[11px] text-ipl-soft italic">
        Hover a band to see the players. Click a team to focus its flows.
      </div>

      {tip && (
        <SankeyTooltip
          xPct={tip.xPct}
          yPct={tip.yPct}
          placed={tip.pl}
          years={years}
          resolve={resolve}
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   LAYOUT
   -------------------------------------------------------------------------- */

function buildLayout({
  years,
  transitions,
  W,
}: {
  years: number[];
  transitions: TransitionData[];
  W: number;
}) {
  const N = years.length;

  // Column X positions: evenly spaced inside SIDE_PAD margins.
  const colX: number[] = [];
  if (N === 1) {
    colX.push(W / 2);
  } else {
    const inner = W - 2 * SIDE_PAD;
    for (let k = 0; k < N; k++) {
      colX.push(SIDE_PAD + (inner * k) / (N - 1));
    }
  }

  // For 2-col mode (single transition) we keep the original behavior:
  // retained players are rendered as "+N retained" labels on the team node,
  // not as bands. For 3+ columns, retained becomes a horizontal band so the
  // middle columns stay roster-proportional and visually continuous.
  const retainedAsBands = transitions.length > 1;

  type EffLink = {
    link: TransferLink;
    fromCol: number;
    toCol: number;
    isRetained: boolean;
  };
  const effLinks: EffLink[] = [];
  for (let t = 0; t < transitions.length; t++) {
    const tr = transitions[t];
    for (const l of tr.links) {
      effLinks.push({ link: l, fromCol: t, toCol: t + 1, isRetained: false });
    }
    if (retainedAsBands) {
      for (const [team, players] of tr.retained) {
        effLinks.push({
          link: { from: team, to: team, players },
          fromCol: t,
          toCol: t + 1,
          isRetained: true,
        });
      }
    }
  }

  // Teams present in each column (any team that has a real-team link incident).
  const colTeams: Array<Set<string>> = Array.from(
    { length: N },
    () => new Set<string>(),
  );
  for (let t = 0; t < transitions.length; t++) {
    const tr = transitions[t];
    for (const team of tr.leftTeams) colTeams[t].add(team);
    for (const team of tr.rightTeams) colTeams[t + 1].add(team);
  }

  // Per-node in/out flow totals.
  const inFlow = new Map<string, number>();
  const outFlow = new Map<string, number>();
  for (const e of effLinks) {
    const srcKey = nodeKey(e.link.from, e.fromCol);
    const sinkKey = nodeKey(e.link.to, e.toCol);
    outFlow.set(srcKey, (outFlow.get(srcKey) ?? 0) + e.link.players.length);
    inFlow.set(sinkKey, (inFlow.get(sinkKey) ?? 0) + e.link.players.length);
  }

  // Build node specs per column. Pseudo nodes are added only where the
  // adjacent transition actually has NEW/LEFT flow.
  type NodeSpec = {
    key: string;
    team: string;
    kind: NodeKind;
    total: number;
    retainedCount: number;
  };
  const colSpecs: NodeSpec[][] = [];

  for (let k = 0; k < N; k++) {
    const list: NodeSpec[] = [];

    for (const team of colTeams[k]) {
      const key = nodeKey(team, k);
      const total = Math.max(inFlow.get(key) ?? 0, outFlow.get(key) ?? 0);
      // Label-only retained mode (N === 2): mirror the original behavior and
      // show the same retained count on both endpoints of the single transition.
      let retainedCount = 0;
      if (!retainedAsBands) {
        if (k - 1 >= 0)
          retainedCount = Math.max(
            retainedCount,
            transitions[k - 1].retained.get(team)?.length ?? 0,
          );
        if (k < transitions.length)
          retainedCount = Math.max(
            retainedCount,
            transitions[k].retained.get(team)?.length ?? 0,
          );
      }
      list.push({ key, team, kind: "team", total, retainedCount });
    }

    // NEW pseudo: source for transition k.
    if (k < transitions.length) {
      const key = nodeKey(NEW_NODE, k);
      const total = outFlow.get(key) ?? 0;
      if (total > 0)
        list.push({ key, team: NEW_NODE, kind: "pseudo", total, retainedCount: 0 });
    }
    // LEFT pseudo: sink for transition k-1.
    if (k > 0) {
      const key = nodeKey(LEFT_NODE, k);
      const total = inFlow.get(key) ?? 0;
      if (total > 0)
        list.push({ key, team: LEFT_NODE, kind: "pseudo", total, retainedCount: 0 });
    }

    // Real teams sorted by flow desc; pseudos pinned to the bottom so they
    // don't bounce around between columns.
    list.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "team" ? -1 : 1;
      return b.total - a.total;
    });

    colSpecs.push(list);
  }

  // Scale: fit the tallest column inside innerH.
  const innerH = H - TOP_PAD - BOT_PAD;
  let maxColTotal = 0;
  let maxGaps = 0;
  let denseColIdx = 0;
  for (let i = 0; i < colSpecs.length; i++) {
    const list = colSpecs[i];
    const total = list.reduce((s, n) => s + n.total, 0);
    if (total > maxColTotal) {
      maxColTotal = total;
      denseColIdx = i;
    }
    maxGaps = Math.max(maxGaps, Math.max(0, list.length - 1));
  }
  const avail = innerH - maxGaps * NODE_GAP;

  // 2-col mode shows team code + sub-line ("N  +N retained") on outer-column
  // nodes, which together span ~29 viewBox units. Enforce a minimum node
  // height so two adjacent labels can't collide when consecutive teams have
  // very few movers. Multi-col mode uses retained-as-bands, so node heights
  // are roster-proportional and don't need the floor.
  const MIN_NODE_H = retainedAsBands ? MIN_BAND_PX : 22;

  // Initial scale, then iterate to honor MIN_NODE_H without overflowing avail.
  let scale = maxColTotal > 0 ? avail / maxColTotal : 1;
  for (let iter = 0; iter < 4; iter++) {
    let total = 0;
    for (const s of colSpecs[denseColIdx]) {
      total += Math.max(MIN_NODE_H, s.total * scale);
    }
    if (total <= avail + 0.5) break;
    scale *= avail / total;
  }

  // Place nodes top-to-bottom per column.
  const allNodes: PlacedNode[] = [];
  for (let k = 0; k < N; k++) {
    let y = TOP_PAD;
    for (const s of colSpecs[k]) {
      const height = Math.max(MIN_NODE_H, s.total * scale);
      allNodes.push({
        id: s.key,
        team: s.team,
        col: k,
        kind: s.kind,
        y,
        height,
        total: s.total,
        retainedCount: s.retainedCount,
      });
      y += height + NODE_GAP;
    }
  }
  const nodesByKey = new Map(allNodes.map((n) => [n.id, n]));

  // Per-node attach cursors — track how much of the node's height is consumed.
  const srcCursor = new Map<string, number>();
  const sinkCursor = new Map<string, number>();
  const placedLinks: PlacedLink[] = [];

  // Process per transition so cursors reset cleanly between columns.
  for (let t = 0; t < transitions.length; t++) {
    const transLinks = effLinks.filter((e) => e.fromCol === t);

    const positions = (e: EffLink) => {
      const src = nodesByKey.get(nodeKey(e.link.from, e.fromCol));
      const snk = nodesByKey.get(nodeKey(e.link.to, e.toCol));
      return { srcY: src?.y ?? 0, sinkY: snk?.y ?? 0 };
    };

    // Source attach: ordered by source-Y then sink-Y (single-pass crossing
    // minimization heuristic — bands enter the source in the order they exit
    // toward the sink).
    const srcSorted = transLinks
      .map((e) => ({ e, ...positions(e) }))
      .sort((a, b) => a.srcY - b.srcY || a.sinkY - b.sinkY);
    const srcAttach = new Map<EffLink, { y0: number; y1: number }>();
    for (const { e } of srcSorted) {
      const src = nodesByKey.get(nodeKey(e.link.from, e.fromCol));
      if (!src) continue;
      const offset = srcCursor.get(src.id) ?? 0;
      const h = Math.max(MIN_BAND_PX, e.link.players.length * scale);
      srcAttach.set(e, { y0: src.y + offset, y1: src.y + offset + h });
      srcCursor.set(src.id, offset + h);
    }

    const sinkSorted = transLinks
      .map((e) => ({ e, ...positions(e) }))
      .sort((a, b) => a.sinkY - b.sinkY || a.srcY - b.srcY);
    const sinkAttach = new Map<EffLink, { y0: number; y1: number }>();
    for (const { e } of sinkSorted) {
      const snk = nodesByKey.get(nodeKey(e.link.to, e.toCol));
      if (!snk) continue;
      const offset = sinkCursor.get(snk.id) ?? 0;
      const h = Math.max(MIN_BAND_PX, e.link.players.length * scale);
      sinkAttach.set(e, { y0: snk.y + offset, y1: snk.y + offset + h });
      sinkCursor.set(snk.id, offset + h);
    }

    for (const e of transLinks) {
      const src = srcAttach.get(e)!;
      const snk = sinkAttach.get(e)!;
      const color =
        e.link.from === NEW_NODE
          ? PSEUDO_COLOR
          : teamColor(e.link.from) ?? PSEUDO_COLOR;
      placedLinks.push({
        link: e.link,
        fromCol: e.fromCol,
        toCol: e.toCol,
        sourceY0: src.y0,
        sourceY1: src.y1,
        sinkY0: snk.y0,
        sinkY1: snk.y1,
        color,
        isRetained: e.isRetained,
      });
    }
  }

  return { nodes: allNodes, placedLinks, colX };
}

function bandPath(pl: PlacedLink, colX: number[]): string {
  const sx = colX[pl.fromCol] + NODE_W / 2;
  const ex = colX[pl.toCol] - NODE_W / 2;
  const mx = (sx + ex) / 2;
  return [
    `M ${sx} ${pl.sourceY0.toFixed(2)}`,
    `C ${mx} ${pl.sourceY0.toFixed(2)} ${mx} ${pl.sinkY0.toFixed(2)} ${ex} ${pl.sinkY0.toFixed(2)}`,
    `L ${ex} ${pl.sinkY1.toFixed(2)}`,
    `C ${mx} ${pl.sinkY1.toFixed(2)} ${mx} ${pl.sourceY1.toFixed(2)} ${sx} ${pl.sourceY1.toFixed(2)}`,
    "Z",
  ].join(" ");
}

/* --------------------------------------------------------------------------
   NODES
   -------------------------------------------------------------------------- */

function NodeRect({
  node,
  x,
  isFirstCol,
  isLastCol,
  focused,
  onFocus,
}: {
  node: PlacedNode;
  x: number;
  isFirstCol: boolean;
  isLastCol: boolean;
  focused: boolean;
  onFocus: () => void;
}) {
  const isPseudo = node.kind === "pseudo";
  const label = isPseudo
    ? node.team === NEW_NODE
      ? "New entrants"
      : "Departed"
    : teamShort(node.team);
  const color = isPseudo ? PSEUDO_COLOR : teamColor(node.team) ?? PSEUDO_COLOR;

  // Label placement:
  // - First column → text sits to the LEFT of the node.
  // - Last column → text sits to the RIGHT of the node.
  // - Middle columns → compact text immediately to the right, stroked against
  //   the band background for legibility.
  let labelAnchor: "start" | "end";
  let labelX: number;
  let labelFontSize: number;
  let stroked: boolean;
  if (isFirstCol) {
    labelAnchor = "end";
    labelX = x - 8;
    labelFontSize = isPseudo ? 11 : 13;
    stroked = false;
  } else if (isLastCol) {
    labelAnchor = "start";
    labelX = x + NODE_W + 8;
    labelFontSize = isPseudo ? 11 : 13;
    stroked = false;
  } else {
    labelAnchor = "start";
    labelX = x + NODE_W + 5;
    labelFontSize = 10;
    stroked = true;
  }

  const labelY = node.y + node.height / 2;
  const showRetained = !isPseudo && node.retainedCount > 0;
  const showCount =
    !isPseudo && (isFirstCol || isLastCol) && node.total > 0;

  return (
    <g style={{ cursor: "pointer" }} onClick={onFocus}>
      <rect
        x={x}
        y={node.y}
        width={NODE_W}
        height={Math.max(2, node.height)}
        fill={color}
        fillOpacity={isPseudo ? 0.35 : 1}
        stroke={isPseudo ? color : "none"}
        strokeWidth={isPseudo ? 1 : 0}
        strokeDasharray={isPseudo ? "3 2" : undefined}
      />
      {/* Larger invisible hit region so labels are clickable too */}
      <rect
        x={Math.min(x, labelX) - 4}
        y={node.y - 6}
        width={Math.abs(labelX - x) + NODE_W + 80}
        height={node.height + 12}
        fill="transparent"
      />
      <text
        x={labelX}
        y={labelY}
        textAnchor={labelAnchor}
        dominantBaseline="central"
        fontSize={labelFontSize}
        fontWeight={focused ? 800 : 700}
        fill={focused ? color : "var(--color-ipl-ink)"}
        style={{
          fontStyle: isPseudo ? "italic" : undefined,
          paintOrder: stroked ? "stroke" : undefined,
          stroke: stroked ? "var(--color-ipl-surface)" : undefined,
          strokeWidth: stroked ? 3 : undefined,
        }}
      >
        {label}
      </text>
      {(showCount || showRetained) && (
        <text
          x={labelX}
          y={labelY + 18}
          textAnchor={labelAnchor}
          fontSize={10}
          fill="var(--color-ipl-sub)"
          style={{
            fontFamily: "var(--font-mono)",
            fontFeatureSettings: '"tnum"',
          }}
        >
          {showCount && <tspan>{node.total}</tspan>}
          {showCount && showRetained && <tspan>{"   "}</tspan>}
          {showRetained && (
            <tspan fill={color} fontWeight={700}>
              +{node.retainedCount} retained
            </tspan>
          )}
        </text>
      )}
    </g>
  );
}

/* --------------------------------------------------------------------------
   TOOLTIP — cursor-following, styled like worm-chart's HoverTip
   -------------------------------------------------------------------------- */

function SankeyTooltip({
  xPct,
  yPct,
  placed,
  years,
  resolve,
}: {
  xPct: number;
  yPct: number;
  placed: PlacedLink;
  years: number[];
  resolve: (p: string) => string;
}) {
  const flip = xPct > 65;
  const yA = years[placed.fromCol];
  const yB = years[placed.toCol];
  const { link, isRetained } = placed;
  return (
    <div
      className="absolute pointer-events-none rounded-[6px] border border-ipl-line bg-ipl-surface shadow-[0_4px_14px_rgba(0,0,0,0.32)] px-2.5 py-1.5 text-[11px] z-10 max-w-[280px]"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -50%)`,
      }}
    >
      <div className="text-[9px] uppercase tracking-[0.12em] text-ipl-sub font-semibold">
        IPL {yA} → IPL {yB}
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        {isRetained ? (
          <>
            <TipTeam team={link.from} />
            <span className="text-ipl-sub text-[11px]">· retained</span>
          </>
        ) : (
          <>
            <TipSide id={link.from} pseudoLabel="New entrants" />
            <span className="text-ipl-sub text-[11px]">→</span>
            <TipSide id={link.to} pseudoLabel="Departed" />
          </>
        )}
        <span className="ml-auto font-mono font-semibold text-ipl-ink text-[12px]">
          {link.players.length}
        </span>
      </div>
      <div className="mt-1.5 flex flex-col gap-0.5 text-[11px] text-ipl-ink/90 leading-tight">
        {link.players.map((p) => (
          <span key={p}>{resolve(p)}</span>
        ))}
      </div>
    </div>
  );
}

function TipTeam({ team }: { team: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <TeamBadge team={team} size={14} />
      <span className="font-semibold text-ipl-ink text-[11px]">
        {teamShort(team)}
      </span>
    </span>
  );
}

function TipSide({ id, pseudoLabel }: { id: string; pseudoLabel: string }) {
  if (id === NEW_NODE || id === LEFT_NODE) {
    return (
      <span className="text-[11px] font-semibold text-ipl-sub italic">
        {pseudoLabel}
      </span>
    );
  }
  return <TipTeam team={id} />;
}
