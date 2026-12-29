/**
 * The dates the countdown on Home runs on. Change them here and nowhere else.
 *
 * Reported by Indian newspapers in December 2026. The full schedule isn't out
 * yet, so check both when it is, and put the next season's dates in once they
 * are known.
 */
export const NEXT_IPL = {
  year: 2027,
  start: "2027-03-27",
  final: "2027-05-30",
} as const;

/** Whole days since 1 January 1970, for a date written "2026-12-28". */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * 86_400_000).toISOString().slice(0, 10);
}

export type Countdown = {
  /** Never below zero. */
  number: number;
  /** What the number counts. */
  top: string;
  /** 0 before the season, 1 during it, 2 after the final. */
  stage: 0 | 1 | 2;
};

/**
 * What the matchbox counts on a given day. Before the season it counts down to
 * the first match, then to the final, and after that it counts up from it.
 */
export function countdownOn(iso: string): Countdown {
  const today = dayNumber(iso);
  const toStart = dayNumber(NEXT_IPL.start) - today;
  const toFinal = dayNumber(NEXT_IPL.final) - today;
  if (toStart > 0) {
    return { number: toStart, top: `${toStart === 1 ? "Day" : "Days"} until IPL ${NEXT_IPL.year}`, stage: 0 };
  }
  if (toStart === 0) return { number: 0, top: `IPL ${NEXT_IPL.year} starts today`, stage: 0 };
  if (toFinal > 0) {
    return { number: toFinal, top: `${toFinal === 1 ? "Day" : "Days"} until the ${NEXT_IPL.year} final`, stage: 1 };
  }
  if (toFinal === 0) return { number: 0, top: `The ${NEXT_IPL.year} final is today`, stage: 1 };
  return { number: -toFinal, top: `${toFinal === -1 ? "Day" : "Days"} since the ${NEXT_IPL.year} final`, stage: 2 };
}
