import { apart, contrast, inkOn, kitColor, mix, PAINT, readablePaint } from "@/lib/palette";

export type SidePaint = {
  background: string;
  ray: string;
  /** Text on `background`. */
  ink: string;
  /** The lower of two figures. */
  faded: string;
  /** The team's name on white. */
  text: string;
};

/** Under this, bars in the two colours get mixed up. */
const ALIKE = 32;

function paint(background: string, ink: string): SidePaint {
  return {
    background,
    ray: mix(background, "#ffffff", 0.1),
    ink,
    faded: mix(background, "#ffffff", 0.62),
    text: contrast(background, "#ffffff") >= 4.5 ? background : PAINT.ink,
  };
}

/**
 * Colours for both sides of a page about two teams. When the two are too
 * alike, such as Mumbai's and Delhi's blues, the second team takes a pale
 * version of its own colour everywhere on the page.
 */
export function pairPaint(a: string, b: string): { a: SidePaint; b: SidePaint } {
  const own = (team: string) => {
    const { background, color } = readablePaint(team);
    return paint(background, color);
  };
  const first = own(a);
  if (apart(kitColor(a), kitColor(b)) >= ALIKE) return { a: first, b: own(b) };
  const pale = mix(kitColor(b), "#ffffff", 0.55);
  return { a: first, b: { ...paint(pale, inkOn(pale)), text: PAINT.ink } };
}
