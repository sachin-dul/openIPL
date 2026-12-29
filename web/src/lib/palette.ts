/**
 * Every colour on the site, in one place. CSS reads the same values from the
 * tokens in `app/globals.css`, and SVG charts import them from here. Don't type
 * a hex anywhere else: team colours come from `teams.ts`, the rest from here.
 *
 * Colours keep one meaning. Team colours only ever mean teams. Red is wickets,
 * worse, and the death overs. White text on `CHART.teal` is too faint, so use
 * `PAINT.teal` behind white, or `inkOn()` to pick the text colour.
 */
import { teamColor, teamInfo } from "./teams";

export const PAINT = {
  marigold: "#ffb400",
  ink: "#2a0a3c",
  red: "#c41c08",
  teal: "#00695c",
} as const;

/** The second stripe of the sunburst behind each paint colour. */
export const RAY = {
  marigold: "#ffc640",
  ink: "#371250",
  red: "#cf2a14",
  teal: "#0a7466",
} as const;

export const PAPER = {
  pale: "#ffe9b3",
  light: "#fff4d8",
  white: "#ffffff",
  /** Light yellow, for small text on dark paint. */
  glow: "#ffcf4d",
  hairline: "#e6dbec",
  track: "#f0e8f4",
  quiet: "#6a5676",
  /** Lines and empty squares on dark paint. */
  rule: "#6d4a86",
  /** Dashed outline of something that hasn't happened yet. */
  faint: "#a795b3",
} as const;

export const CHART = {
  /** First innings, batting first, side A when there are no team colours. */
  violet: "#6b3fa0",
  /** Second innings, chasing, middle overs. */
  amber: "#c77700",
  /** Amber dark enough to be read as text on white. */
  amberText: "#9a5b00",
  /** Better, powerplay. */
  teal: "#00917f",
  /** Worse, death overs, wickets. */
  red: "#c41c08",
  grid: "#e6dbec",
  axis: "#6a5676",
  label: "#2a0a3c",
  /** Both ends of the low-to-high scale. */
  low: "#d6eeea",
  high: "#00695c",
  /** Past chases that were lost, and seasons that ended in the playoffs. */
  lost: "#b9a6c6",
  /** Result tints in the home-and-away grid. */
  homeWin: "#cfe9e5",
  awayWin: "#ffe2a6",
  noResult: "#e4dbe9",
} as const;

export const PHASE = {
  powerplay: CHART.teal,
  middle: CHART.amber,
  death: CHART.red,
} as const;

/** One ball: what the batter got from it, or how it ended. */
export type Ball = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "W" | "w" | "n";

export const BALL: Record<Ball, { background: string; color: string }> = {
  "0": { background: "#d8cbe0", color: PAINT.ink },
  "1": { background: "#a9d8d1", color: PAINT.ink },
  "2": { background: "#a9d8d1", color: PAINT.ink },
  "3": { background: "#a9d8d1", color: PAINT.ink },
  "4": { background: CHART.teal, color: "#16021f" },
  "5": { background: "#a9d8d1", color: PAINT.ink },
  "6": { background: PAINT.marigold, color: PAINT.ink },
  W: { background: CHART.red, color: "#ffffff" },
  w: { background: "#ffffff", color: PAINT.ink },
  n: { background: "#ffffff", color: PAINT.ink },
};

/** Legend rows for a ball-by-ball strip. */
export const BALL_KEY = [
  { label: "Dot", color: BALL["0"].background },
  { label: "1 to 3", color: BALL["1"].background },
  { label: "Four", color: BALL["4"].background },
  { label: "Six", color: BALL["6"].background },
  { label: "Out", color: BALL.W.background },
];

export const RESULT = { W: PAINT.teal, L: PAINT.red, N: "#7d6b88" } as const;

/* ── Working with colours ──────────────────────────────────────────────── */

function channels(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** `t` of the way from `a` to `b`. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return (
    "#" +
    x
      .map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** `t` of the way from a colour to black. */
export function darken(hex: string, t: number): string {
  return mix(hex, "#000000", t);
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** White or aubergine, whichever reads better on `background`. */
export function inkOn(background: string): string {
  return contrast("#ffffff", background) >= 4.5 ||
    contrast("#ffffff", background) >= contrast(PAINT.ink, background)
    ? "#ffffff"
    : PAINT.ink;
}

/**
 * Background and text for a value on a low-to-high scale. When neither text
 * colour reads well on the exact shade, the shade goes a touch darker.
 */
export function heat(
  value: number,
  min: number,
  max: number,
  high: string = CHART.high,
  low: string = CHART.low,
): { background: string; color: string } {
  let t = max === min ? 0.5 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  let background = mix(low, high, t);
  while (
    t < 1 &&
    contrast("#ffffff", background) < 4.6 &&
    contrast(PAINT.ink, background) < 4.6
  ) {
    t = Math.min(1, t + 0.01);
    background = mix(low, high, t);
  }
  return {
    background,
    color: contrast("#ffffff", background) >= 4.6 ? "#ffffff" : PAINT.ink,
  };
}

/**
 * What teams that are gone, and Delhi as the Daredevils, look like on posters,
 * tickets and their own pages. Season charts use `teamColor` instead, because
 * there these would be mixed up with Kolkata, Bengaluru or Punjab.
 */
const PAST_KITS: Record<string, string> = {
  "Delhi Daredevils": "#c02826",
  "Kochi Tuskers Kerala": "#5b2c83",
  "Pune Warriors": "#1f6fa8",
  "Gujarat Lions": "#c1440e",
  "Rising Pune Supergiant": "#8e2a8b",
  "Rising Pune Supergiants": "#8e2a8b",
};

export function kitColor(team: string | null | undefined): string {
  return PAST_KITS[team ?? ""] ?? teamColor(team);
}

/** `teamMark` for a page about one team or one match. */
export function kitMark(team: string | null | undefined): string {
  return PAST_KITS[team ?? ""] ?? teamMark(team);
}

/** The three colours a band needs when it is painted for a team. */
export function teamPaint(team: string | null | undefined): {
  background: string;
  ray: string;
  ink: string;
} {
  const background = kitColor(team);
  const isWhite = background !== teamColor(team) || teamInfo(team).ink === "#ffffff";
  return {
    background,
    ray: mix(background, "#ffffff", 0.1),
    ink: isWhite ? "#ffffff" : PAINT.ink,
  };
}

/**
 * A team's paint for a block with small text on it. White on Rajasthan's pink
 * is a little too faint, so a paint like that goes darker until it can be read.
 */
export function readablePaint(team: string | null | undefined): { background: string; color: string } {
  const { background, ink } = teamPaint(team);
  let shade = background;
  for (let t = 0.03; contrast(ink, shade) < 4.6 && t <= 0.4; t += 0.03) shade = darken(background, t);
  return { background: shade, color: ink };
}

/**
 * A team colour that shows up on white. Chennai's yellow and Gujarat Lions'
 * gold are too pale for thin lines and small marks.
 */
export function teamMark(team: string | null | undefined): string {
  const c = teamColor(team);
  return luminance(c) > 0.6 ? mix(c, "#7a5a00", 0.28) : c;
}

/** How different two colours look, roughly 0 (same) to 100 (black and white). */
export function apart(a: string, b: string): number {
  const lab = (hex: string) => {
    const [r, g, u] = channels(hex).map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const [x, y, z] = [
      (0.4124 * r + 0.3576 * g + 0.1805 * u) / 0.95047,
      0.2126 * r + 0.7152 * g + 0.0722 * u,
      (0.0193 * r + 0.1192 * g + 0.9505 * u) / 1.08883,
    ].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

type PairPaint = ReturnType<typeof teamPaint> & {
  /** For thin lines and small shapes on white. */
  mark: string;
};

/**
 * Paint for two teams shown against each other. Mumbai and Delhi are nearly the
 * same blue, and Bengaluru and Punjab nearly the same red, so the second team
 * then gets a deeper or lighter shade of its own colour. Backgrounds go a touch
 * darker when white text on them would be hard to read.
 */
export function pairPaint(first: string, second: string): [PairPaint, PairPaint] {
  const own = (team: string): PairPaint => {
    const p = teamPaint(team);
    let background = p.background;
    while (p.ink === "#ffffff" && contrast(p.ink, background) < 4.55) background = mix(background, "#000000", 0.02);
    return { ...p, background, ray: mix(background, "#ffffff", 0.1), mark: kitMark(team) };
  };
  const [a, b] = [own(first), own(second)];
  if (apart(a.background, b.background) >= 20) return [a, b];
  const [background] = [mix(b.background, "#000000", 0.45), mix(b.background, "#ffffff", 0.22)]
    .filter((c) => contrast(b.ink, c) >= 4.5)
    .sort((x, y) => apart(y, a.background) - apart(x, a.background));
  if (!background) return [a, b];
  return [a, { background, ray: mix(background, "#ffffff", 0.1), ink: b.ink, mark: background }];
}
