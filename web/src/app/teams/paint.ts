import { contrast, darken, luminance, mix, PAINT, PAPER, teamPaint } from "@/lib/palette";

/**
 * `teamPaint`, with text that reads on both stripes of the sunburst. Pink and
 * the brighter red go slightly deeper, and Kochi's orange takes dark text.
 */
export function teamBand(team: string): { background: string; ray: string; ink: string } {
  const paint = teamPaint(team);
  if (paint.ink !== PAPER.white || contrast(PAPER.white, paint.background) < 4) {
    return { ...paint, ink: PAINT.ink };
  }
  let { background, ray } = paint;
  while (contrast(PAPER.white, ray) < 4.5) {
    background = darken(background, 0.02);
    ray = mix(background, PAPER.white, 0.1);
  }
  return { background, ray, ink: paint.ink };
}

/** The stripe under a team's band: the same colour, darker, for white lines. */
export function deepPaint(team: string): string {
  const { background } = teamBand(team);
  if (luminance(background) > 0.55) return PAINT.ink;
  if (luminance(background) < 0.035) return mix(background, PAPER.white, 0.14);
  let deep = darken(background, 0.33);
  while (contrast(PAPER.white, deep) < 6) deep = darken(deep, 0.05);
  return deep;
}
