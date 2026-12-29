import type { CSSProperties, ReactNode } from "react";
import { PAINT, PAPER, RAY } from "@/lib/palette";

/** A row of painted triangles, the edge under every band. */
export function Triangles({
  color,
  height = 22,
  className = "",
}: {
  color: string;
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={className}
      style={{
        height,
        background: `conic-gradient(from 135deg at 50% 0, ${color} 90deg, transparent 0) 0 0 / ${height * 2}px 100%`,
      }}
    />
  );
}

/** Background for a two-tone sunburst. */
export function rays(color: string, ray: string, at = "82% 120%"): CSSProperties {
  return {
    background: `repeating-conic-gradient(from 0deg at ${at}, ${color} 0 7.5deg, ${ray} 7.5deg 15deg)`,
  };
}

const PAINTS = {
  marigold: { background: PAINT.marigold, ray: RAY.marigold, ink: PAINT.ink },
  ink: { background: PAINT.ink, ray: RAY.ink, ink: "#ffffff" },
  red: { background: PAINT.red, ray: RAY.red, ink: "#ffffff" },
  teal: { background: PAINT.teal, ray: RAY.teal, ink: "#ffffff" },
};

export type Paint = keyof typeof PAINTS | { background: string; ray: string; ink: string };

/**
 * The painted opening of a page: full width, a sunburst, and a triangle edge.
 * Pass one of the four paints, or `teamPaint(team)` from lib/palette.
 * `under` is the colour of whatever comes next, so the triangles sit on it.
 */
export function Band({
  paint = "marigold",
  under = PAPER.pale,
  at,
  tight = false,
  className = "",
  children,
}: {
  paint?: Paint;
  under?: string;
  /** Centre of the sunburst, as a CSS position. */
  at?: string;
  /** Less padding, for bands that hold a single line. */
  tight?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const p = typeof paint === "string" ? PAINTS[paint] : paint;
  const dark = p.ink === "#ffffff";
  return (
    <div style={{ background: under }}>
      <section
        className={`${dark ? "on-dark " : ""}px-4 md:px-8 ${
          tight ? "py-5 md:py-7" : "pt-[26px] pb-[30px] md:pt-10 md:pb-11"
        } ${className}`}
        style={{ ...rays(p.background, p.ray, at), color: p.ink }}
      >
        <div className="mx-auto max-w-[1256px]">{children}</div>
      </section>
      <Triangles color={p.background} />
    </div>
  );
}

/**
 * The big number or word of a page, in Shrikhand with a solid shade.
 * `size` is any CSS length; use clamp() so it fits a phone.
 */
export function Headline({
  children,
  size = "clamp(72px, 13vw, 166px)",
  color = "#ffffff",
  shade = PAINT.red,
  edge = PAINT.ink,
  as: Tag = "span",
  className = "",
}: {
  children: ReactNode;
  size?: string;
  color?: string;
  shade?: string;
  edge?: string;
  as?: "span" | "h1" | "h2" | "div";
  className?: string;
}) {
  return (
    <Tag
      className={`font-display shaded block leading-none ${className}`}
      style={{ fontSize: size, color, "--shade": shade, "--edge": edge } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

/** Main column under a band: 1320px wide, sheets stacked with an even gap. */
export function PageBody({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto flex w-full max-w-[1320px] flex-col gap-3.5 px-0 pt-4 pb-8 md:gap-[22px] md:px-8 md:pt-[22px] md:pb-14 ${className}`}
    >
      {children}
    </div>
  );
}

/** A full-width stripe of one colour, for a picture too wide for a sheet. */
export function Wide({
  background = "#ffffff",
  color = PAINT.ink,
  className = "",
  children,
  label,
}: {
  background?: string;
  color?: string;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className={`${color === "#ffffff" ? "on-dark " : ""}px-4 pt-7 pb-8 md:px-8 md:pt-11 md:pb-[52px] ${className}`}
      style={{ background, color }}
    >
      <div className="mx-auto max-w-[1256px]">{children}</div>
    </section>
  );
}
