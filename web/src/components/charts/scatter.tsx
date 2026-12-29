"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AXIS, TipBox } from "@/components/poster";
import { CHART, luminance, PAINT, PAPER } from "@/lib/palette";
import { useWidth } from "./use-width";

export type ScatterDot = {
  key: string;
  x: number;
  y: number;
  color: string;
  name: string;
  /** Used on phones. */
  shortName: string;
  /** Lines under the name in the box. */
  tip: ReactNode;
  /** The same in words, for screen readers. */
  spoken: string;
};

type Label = {
  key: string;
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  /** From a dot in a crowd to its name, when there is no room beside it. */
  line?: { x1: number; y1: number; x2: number; y2: number };
};

type Box = { left: number; right: number; top: number; bottom: number };

type Line = NonNullable<Label["line"]>;

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** How near a line comes to a point. */
function distance({ x1, y1, x2, y2 }: Line, x: number, y: number): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const f = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x1 + dx * f - x, y1 + dy * f - y);
}

function linesCross(a: Line, b: Line): boolean {
  const side = (l: Line, x: number, y: number) => (l.x2 - l.x1) * (y - l.y1) - (l.y2 - l.y1) * (x - l.x1) > 0;
  return side(a, b.x1, b.y1) !== side(a, b.x2, b.y2) && side(b, a.x1, a.y1) !== side(b, a.x2, a.y2);
}

/** Whether a line runs through a box. */
function through(l: Line, b: Box): boolean {
  return Array.from({ length: 21 }, (unused, i) => i / 20).some((f) => {
    const [x, y] = [l.x1 + (l.x2 - l.x1) * f, l.y1 + (l.y2 - l.y1) * f];
    return x > b.left && x < b.right && y > b.top && y < b.bottom;
  });
}

let ruler: CanvasRenderingContext2D | null = null;

/** How wide a name is when drawn. */
function nameWidth(text: string, size: number): number {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return text.length * size * 0.5;
  ruler.font = `800 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  return ruler.measureText(text).width;
}

/** Up to four round figures inside a range, for the gridlines. */
function ticks(min: number, max: number): number[] {
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => (max - min) / s <= 4) ?? 500;
  const list: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) list.push(Number(v.toFixed(2)));
  return list;
}

/** From a little under the smallest figure to a little over the largest. */
function spread(values: readonly number[]): [number, number] {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  return max > 0 ? [min * 0.95, max * 1.05] : [0, 1];
}

/**
 * Two figures for every player, one dot each, on the Batting and Bowling
 * pages. Dots sit exactly on their figures. Only the players in `standouts`
 * are named, in that order. A name with no clear space beside its dot gets a
 * line to the nearest clear space, and is left out when there is none. Hover,
 * tap or the arrow keys give the name and figures of any dot.
 */
export function Scatter({
  dots,
  standouts,
  mostNames = 7,
  mostOnPhone = mostNames,
  xLabel,
  yLabel,
  label,
}: {
  dots: readonly ScatterDot[];
  /** Keys of the dots worth naming, the most important first. */
  standouts: readonly string[];
  mostNames?: number;
  mostOnPhone?: number;
  xLabel: string;
  yLabel: string;
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<string | null>(null);

  /* Drawn for 620 by 400, or 330 by 330 on phones, then scaled up whole. */
  const small = width < 620;
  const k = small ? Math.min(1.25, width / 330) : Math.min(2, width / 620);
  const height = Math.round((small ? 330 : 400) * k);
  const axisSize = Math.max(13, 14 * k);
  const nameSize = 14.5 * k;
  const r = 6 * k;
  const most = small ? mostOnPhone : mostNames;
  const big = 8 * k;

  const drawn = useMemo(() => {
    if (width === 0 || dots.length === 0) return null;
    const plot: Box = { left: 44 * k, right: width - 16 * k, top: 12 * k, bottom: height - 54 * k };
    const [x0, x1] = spread(dots.map((d) => d.x));
    const [y0, y1] = spread(dots.map((d) => d.y));
    const x = (v: number) => plot.left + ((v - x0) / (x1 - x0)) * (plot.right - plot.left);
    const y = (v: number) => plot.bottom - ((v - y0) / (y1 - y0)) * (plot.bottom - plot.top);
    const placed = dots.map((d) => ({ ...d, cx: x(d.x), cy: y(d.y) }));

    const names: Label[] = [];
    const taken: Box[] = [];
    const h = nameSize;
    const boxAt = (x: number, y: number, w: number, anchor: Label["anchor"]): Box => {
      const left = x - (anchor === "end" ? w : anchor === "middle" ? w / 2 : 0);
      return { left: left - 2, right: left + w + 2, top: y - h * 0.8, bottom: y + h * 0.22 };
    };
    const inside = (b: Box) => b.left >= plot.left && b.right <= width && b.top >= 0 && b.bottom <= plot.bottom;
    for (const key of standouts) {
      if (names.length >= most) break;
      const d = placed.find((p) => p.key === key);
      if (!d) continue;
      const text = small ? d.shortName : d.name;
      const w = nameWidth(text, nameSize);
      const free = (b: Box, mayCover = 0) =>
        inside(b) &&
        !taken.some((t) => overlaps(b, t)) &&
        !names.some((n) => n.line && through(n.line, b)) &&
        placed.filter(
          (p) => p.key !== key && overlaps(b, { left: p.cx - r, right: p.cx + r, top: p.cy - r, bottom: p.cy + r }),
        ).length <= mayCover;
      const beside: [number, number, Label["anchor"]][] = [
        [12, 5, "start"],
        [-12, 5, "end"],
        [12, -2, "start"],
        [12, 14, "start"],
        [-12, -2, "end"],
        [-12, 14, "end"],
        [10, 24, "start"],
        [0, -13, "middle"],
        [0, 24, "middle"],
      ];
      /* The first name goes to the left if it fits there. */
      if (key === standouts[0]) beside.unshift([-12, 5, "end"]);
      let label: Label | null = null;
      /* Clear of every dot if it can be, or else over the edge of one. */
      for (const mayCover of [0, 1]) {
        for (const [dx, dy, anchor] of beside) {
          const at = { x: d.cx + dx * k, y: d.cy + dy * k };
          if (label || !free(boxAt(at.x, at.y, w, anchor), mayCover)) continue;
          label = { key, text, anchor, ...at };
        }
      }
      /* Out of the crowd: a short line to clear space that runs over few other dots. */
      if (!label) {
        let least = Infinity;
        for (let far = 40; far <= (small ? 130 : 200); far += 10) {
          for (const turn of [0, -20, 20, -35, 35, -55, 55]) {
            for (const side of [1, -1]) {
              const [dx, dy] = [
                side * far * Math.cos((turn * Math.PI) / 180) * k,
                far * Math.sin((turn * Math.PI) / 180) * k,
              ];
              const anchor = side === 1 ? "start" : "end";
              const at = { x: d.cx + dx, y: d.cy + dy + 5 * k };
              const line = { x1: d.cx, y1: d.cy, x2: d.cx + dx - side * 4 * k, y2: d.cy + dy };
              const over = placed.filter((p) => p.key !== key && distance(line, p.cx, p.cy) < r).length;
              const cost = far + over * 20;
              if (cost >= least || !free(boxAt(at.x, at.y, w, anchor))) continue;
              if (taken.some((t) => through(line, t))) continue;
              if (names.some((n) => n.line && linesCross(n.line, line))) continue;
              label = { key, text, anchor, ...at, line };
              least = cost;
            }
          }
        }
      }
      if (!label) continue;
      names.push(label);
      taken.push(boxAt(label.x, label.y, w, label.anchor), {
        left: d.cx - big,
        right: d.cx + big,
        top: d.cy - big,
        bottom: d.cy + big,
      });
    }
    return { plot, placed, names, x, y, across: ticks(x0, x1), up: ticks(y0, y1) };
  }, [dots, standouts, most, width, height, small, k, nameSize, r, big]);

  /* Left to right, the order the arrow keys go through the dots. */
  const order = useMemo(() => [...dots].sort((a, b) => a.x - b.x || a.y - b.y).map((d) => d.key), [dots]);

  if (dots.length === 0) return null;

  const current = drawn?.placed.find((p) => p.key === active);
  const named = new Set(drawn?.names.map((n) => n.key));

  const find = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawn) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - rect.left, e.clientY - rect.top];
    let hit: string | null = null;
    let closest = e.pointerType === "mouse" ? r + 8 : 30;
    for (const p of drawn.placed) {
      const away = Math.hypot(p.cx - px, p.cy - py);
      if (away < closest) [hit, closest] = [p.key, away];
    }
    setActive(hit);
  };
  const move = (e: KeyboardEvent) => {
    const at = active ? order.indexOf(active) : -1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") setActive(order[Math.min(order.length - 1, at + 1)]);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setActive(order[Math.max(0, at - 1)]);
    else if (e.key === "Home") setActive(order[0]);
    else if (e.key === "End") setActive(order[order.length - 1]);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const boxWidth = Math.min(260, width);
  /* A figure such as 150 halfway up the axis needs the label moved out a little. */
  const tight = drawn?.up.some((t) => String(t).length > 2 && Math.abs(drawn.y(t) - height / 2 + 18 * k) < 46 * k);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      aria-roledescription="Chart. Use the arrow keys to go through the players."
      tabIndex={0}
      onKeyDown={move}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) setActive((a) => a ?? standouts[0] ?? order[0]);
      }}
      onBlur={() => setActive(null)}
      className="relative w-full"
      style={{ height }}
    >
      {drawn && (
        <svg
          aria-hidden
          width={width}
          height={height}
          className="block"
          onPointerMove={find}
          onPointerDown={find}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
        >
          <path
            d={`M${drawn.plot.left} ${drawn.plot.top}V${drawn.plot.bottom}H${drawn.plot.right}`}
            fill="none"
            stroke={CHART.grid}
            strokeWidth={k}
          />
          {drawn.up.map((t) => (
            <g key={t}>
              <line
                x1={drawn.plot.left}
                x2={drawn.plot.right}
                y1={drawn.y(t)}
                y2={drawn.y(t)}
                stroke={CHART.grid}
                strokeWidth={k}
              />
              <text {...AXIS} fontSize={axisSize} x={38 * k} y={drawn.y(t) + 4 * k} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {drawn.across.map((t) => (
            <g key={t}>
              <line
                x1={drawn.x(t)}
                x2={drawn.x(t)}
                y1={drawn.plot.top}
                y2={drawn.plot.bottom}
                stroke={CHART.grid}
                strokeWidth={k}
              />
              <text {...AXIS} fontSize={axisSize} x={drawn.x(t)} y={height - 36 * k} textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
          <text
            {...AXIS}
            fontSize={axisSize}
            fontWeight={700}
            fill={PAINT.ink}
            x={width / 2 + 14 * k}
            y={height - 10 * k}
            textAnchor="middle"
          >
            {xLabel}
          </text>
          <text
            {...AXIS}
            fontSize={axisSize}
            fontWeight={700}
            fill={PAINT.ink}
            transform={`translate(${(tight ? 10.5 : 17) * k} ${height / 2 - 18 * k}) rotate(-90)`}
            textAnchor="middle"
          >
            {yLabel}
          </text>

          {drawn.names.map((n) =>
            n.line ? <line key={n.key} {...n.line} stroke={PAINT.ink} strokeWidth={1.5 * k} /> : null,
          )}
          {/* Named dots last, so nothing hides them, and the chosen one on top. */}
          {[...drawn.placed]
            .sort((a, b) => Number(named.has(a.key)) - Number(named.has(b.key)) || Number(a.key === active) - Number(b.key === active))
            .map((d) => {
              const strong = named.has(d.key) || d.key === active;
              return (
                <circle
                  key={d.key}
                  cx={d.cx}
                  cy={d.cy}
                  r={strong ? big : r}
                  fill={d.color}
                  stroke={strong || luminance(d.color) > 0.6 ? PAINT.ink : PAPER.white}
                  strokeWidth={(strong ? 2 : 1.2) * k}
                />
              );
            })}
          {drawn.names.map((n) => (
            <text
              key={n.key}
              {...AXIS}
              x={n.x}
              y={n.y}
              fontSize={nameSize}
              fontWeight={800}
              fill={PAINT.ink}
              textAnchor={n.anchor}
              stroke={PAPER.white}
              strokeWidth={4 * k}
              paintOrder="stroke"
            >
              {n.text}
            </text>
          ))}
          {current && (
            <circle cx={current.cx} cy={current.cy} r={big + 3 * k} fill="none" stroke={PAINT.red} strokeWidth={3} />
          )}
        </svg>
      )}
      {current && (
        <TipBox
          title={current.name}
          className="pointer-events-none absolute z-10"
          style={{
            width: boxWidth,
            left: Math.max(0, Math.min(width - boxWidth, current.cx - boxWidth / 2)),
            ...(current.cy > height / 2 ? { bottom: height - current.cy + big + 10 } : { top: current.cy + big + 10 }),
          }}
        >
          {current.tip}
        </TipBox>
      )}
      <span className="sr-only" aria-live="polite">
        {current?.spoken}
      </span>
    </div>
  );
}
