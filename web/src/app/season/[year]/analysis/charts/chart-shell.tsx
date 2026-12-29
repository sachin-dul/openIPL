"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type UIEvent,
} from "react";
import { EmptyLine, ErrorStrip, LoadingStrips, Ring, Sheet, TipBox } from "@/components/poster";
import { contrast, mix, PAINT, PAPER } from "@/lib/palette";
import type { DuckQueryState } from "@/lib/use-duck-query";

/* ── Loading, broken or ready ──────────────────────────────────────────── */

export type Loaded<T> = { status: "loading" } | { status: "error" } | { status: "success"; data: T };

/** Works something out once every query it needs has arrived. */
export function derive<Q extends unknown[], T>(
  queries: { [K in keyof Q]: DuckQueryState<Q[K]> },
  build: (...rows: { [K in keyof Q]: Q[K][] }) => T,
): Loaded<T> {
  const list = queries as DuckQueryState<unknown>[];
  if (list.some((q) => q.status === "error")) return { status: "error" };
  if (list.some((q) => q.status !== "success")) return { status: "loading" };
  return {
    status: "success",
    data: build(...(list.map((q) => q.data) as { [K in keyof Q]: Q[K][] })),
  };
}

export type ChartProps<T> = { id: string; year: number; state: Loaded<T> };

/**
 * A sheet for one chart. The title is what the chart shows, or the plain name
 * when nothing stands out.
 */
export function ChartSheet<T>({
  id,
  name,
  title,
  named = true,
  state,
  empty,
  strips = 6,
  right,
  className = "",
  children,
}: {
  id: string;
  name: string;
  title: string | null;
  /** Show the plain name beside the title. Off in narrow sheets. */
  named?: boolean;
  state: Loaded<T>;
  /** Shown instead of the chart when it returns true for the figures. */
  empty?: { when: (data: T) => boolean; line: ReactNode };
  strips?: number;
  right?: ReactNode;
  className?: string;
  children: (data: T) => ReactNode;
}) {
  return (
    <Sheet
      id={id}
      title={title ?? name}
      name={title && named ? name : undefined}
      right={right}
      spread={Boolean(right)}
      className={`scroll-mt-28 md:scroll-mt-4 ${className}`}
    >
      {state.status === "loading" ? (
        <LoadingStrips rows={strips} />
      ) : state.status === "error" ? (
        <ErrorStrip />
      ) : empty?.when(state.data) ? (
        <EmptyLine>{empty.line}</EmptyLine>
      ) : (
        children(state.data)
      )}
    </Sheet>
  );
}

/* ── Drawing ───────────────────────────────────────────────────────────── */

export { useWidth } from "@/components/charts/use-width";

/**
 * On a phone a chart that needs more room keeps its shape and scrolls inside
 * its sheet. `at` is where the open mark is, so the arrow keys can't move it
 * out of sight. Draw the dark box outside the scroller, `shift` further left.
 */
export function useScroller(at: number | null) {
  const box = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (at == null || !el || el.scrollWidth <= el.clientWidth) return;
    if (at < el.scrollLeft + 12 || at > el.scrollLeft + el.clientWidth - 12) {
      el.scrollLeft = at - el.clientWidth / 2;
    }
  }, [at]);
  const scroller = {
    ref: box,
    onScroll: (e: UIEvent<HTMLDivElement>) => setShift(e.currentTarget.scrollLeft),
    className: "sleek-scroll max-md:overflow-x-auto",
  };
  return { shift, scroller };
}

/**
 * Which mark of a chart is open. Hover, tap and the arrow keys all work, and
 * Escape or a tap elsewhere closes it. Spread `frame` on the chart's wrapper.
 * For a grid, `row` is how many marks the up and down keys skip.
 */
export function useActive(count: number, row = 1) {
  const [chosen, setActive] = useState<number | null>(null);
  const active = chosen != null && chosen < count ? chosen : null;

  useEffect(() => {
    if (active == null) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("[data-chart-open]")) setActive(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [active]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: row, ArrowLeft: -1, ArrowUp: -row }[e.key];
    if (step) {
      const next = active == null ? (step > 0 ? 0 : count - 1) : active + step;
      if (next >= 0 && next < count) setActive(next);
    }
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(count - 1);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };
  const frame = {
    tabIndex: 0,
    role: "group",
    "data-chart-open": active != null ? "" : undefined,
    onKeyDown,
    onBlur: () => setActive(null),
    // A finger always "leaves" when it lifts, so only a mouse closes the box.
    onPointerLeave: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse") setActive(null);
    },
  } as const;
  return { active, setActive, frame };
}

/** Where a pointer is inside an element, in its own pixels. */
export function pointIn(e: ReactPointerEvent<Element>): { x: number; y: number } {
  const box = e.currentTarget.getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top };
}

/**
 * The dark box for the mark at `x`, `y`. It sits above or below the mark, on
 * whichever side has room, and never leaves the chart.
 */
export function ChartTip({
  x,
  y,
  width,
  height,
  wide = 210,
  gap = 14,
  title,
  figure,
  children,
}: {
  x: number;
  y: number;
  /** Size of the chart the box floats over. */
  width: number;
  height: number;
  wide?: number;
  gap?: number;
  title: ReactNode;
  figure?: ReactNode;
  children?: ReactNode;
}) {
  const left = Math.max(0, Math.min(width - wide, x - wide / 2));
  const place = y < height / 2 ? { top: y + gap } : { bottom: height - y + gap };
  return (
    <div aria-live="polite">
      <TipBox
        title={title}
        figure={figure}
        className="pointer-events-none absolute z-20"
        style={{ left, width: wide, ...place }}
      >
        {children}
      </TipBox>
    </div>
  );
}

/** A line inside the dark box: what it is, and the figure on the right. */
export function TipLine({ label, children, on = false }: { label: ReactNode; children: ReactNode; on?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${on ? "font-extrabold text-marigold" : ""}`}>
      <span className="min-w-0">{label}</span>
      <span className="font-bold whitespace-nowrap tabular-nums">{children}</span>
    </div>
  );
}

/** A mark's colour, darkened just enough to be read as text on `background`. */
export function asText(color: string, background: string = PAPER.white, least = 4.5): string {
  let c = color;
  for (let t = 0.05; t <= 1 && contrast(c, background) < least; t += 0.05) c = mix(color, PAINT.ink, t);
  return c;
}

/* ── Rings ─────────────────────────────────────────────────────────────── */

/** A ring with its two shares listed beside it. */
export function RingRow({
  label,
  total,
  under,
  parts,
}: {
  label: string;
  total: number;
  under: string;
  parts: { label: string; value: number; color: string }[];
}) {
  // The last share is what is left, so the two always add up to 100.
  const shares = parts.map((p) => Math.round((100 * p.value) / total));
  shares[shares.length - 1] = 100 - shares.slice(0, -1).reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative mx-auto max-w-[170px] flex-[0_1_132px] md:flex-[0_1_170px]">
        <Ring
          label={`${label}: ${parts.map((p, i) => `${p.label} ${p.value}, ${shares[i]}%`).join(". ")}`}
          centre=""
          size={170}
          parts={parts}
        />
        {/* Written over the ring, not in it, so the words don't shrink with it. */}
        <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[26px] leading-none md:text-[32px]">{total}</span>
          <span className="text-[13px] leading-[1.1] font-semibold text-quiet">{under}</span>
        </div>
      </div>
      <ul className="grid flex-[1_1_170px] gap-3">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2.5">
            <span aria-hidden className="size-4 shrink-0" style={{ background: p.color }} />
            <span className="text-[15px] leading-[1.25] font-bold">{p.label}</span>
            <span className="ml-auto text-right">
              <span className="font-display text-[26px] leading-none">{p.value}</span>
              <span className="text-sm text-quiet"> {shares[i]}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
