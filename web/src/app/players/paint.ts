import { contrast, darken, kitColor, kitMark, luminance, mix, PAINT, PAPER, teamPaint } from "@/lib/palette";

/** Reds, pinks and oranges, where a red shade behind a number disappears. */
function isWarm(background: string): boolean {
  const [r, , b] = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16));
  return r > 140 && r > 1.4 * b;
}

/** Colour and shade of a big number on a painted background. */
export function loudOn(background: string): { color: string; shade: string } {
  if (contrast(PAINT.marigold, background) >= 2.2) {
    return { color: PAINT.marigold, shade: isWarm(background) ? PAINT.ink : PAINT.red };
  }
  if (contrast(PAPER.white, background) >= 2.2) return { color: PAPER.white, shade: PAINT.ink };
  return { color: PAINT.red, shade: PAINT.ink };
}

export type DeepPaint = {
  background: string;
  ink: string;
  /** Quiet text on this background. */
  quiet: string;
  /** Bars, and the one bar that stands out. */
  bar: string;
  best: string;
};

/**
 * A darker stripe of a team's colour, for a picture that fills the page. Pale
 * colours such as Chennai's yellow turn to mud when darkened, so they stay as
 * they are and the drawing goes dark instead.
 */
export function deepPaint(team: string | null | undefined): DeepPaint {
  const color = kitColor(team);
  if (luminance(color) > 0.5) {
    return { background: color, ink: PAINT.ink, quiet: PAINT.ink, bar: PAINT.ink, best: PAINT.red };
  }
  let t = 0.33;
  while (contrast(PAPER.white, darken(color, t)) < 7.5 && t < 0.8) t += 0.03;
  const background = darken(color, t);
  return {
    background,
    ink: PAPER.white,
    quiet: mix(background, PAPER.white, 0.8),
    bar: PAPER.white,
    best: PAINT.marigold,
  };
}

/**
 * The best season on a chart of team-coloured bars. Aubergine can't be told
 * from Kolkata's purple or Gujarat's black, so those get yellow.
 */
export function bestOn(team: string | null | undefined): string {
  return contrast(PAINT.ink, kitMark(team)) < 1.6 ? PAINT.marigold : PAINT.ink;
}

/** A door in a team's colour, dark enough for its small white line to be read. */
export function doorPaint(team: string): { background: string; color: string } {
  const p = teamPaint(team);
  let background = p.background;
  for (let t = 0.03; contrast(p.ink, background) < 4.6 && p.ink === PAPER.white && t < 0.5; t += 0.03) {
    background = darken(p.background, t);
  }
  return { background, color: p.ink };
}
