/** Words, dates and figures, written the same way on every page. */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen", "twenty",
];

/** "2026-05-31" gives "31 May 2026", or "31 May" without the year. */
export function formatDate(iso: string | null | undefined, withYear = true): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

/** 1 gives "one". Above twenty the figure stays a figure. */
export function numberWord(n: number, capital = false): string {
  const w = Number.isInteger(n) && n >= 0 && n <= 20 ? NUMBER_WORDS[n] : n.toLocaleString("en-US");
  return capital ? w[0].toUpperCase() + w.slice(1) : w;
}

/** plural(1, "run") gives "1 run", plural(3, "run") gives "3 runs". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** 1 gives "once", 2 "twice", 3 "three times". */
export function timesWord(n: number): string {
  return n === 1 ? "once" : n === 2 ? "twice" : `${numberWord(n)} times`;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "a, b and c" */
export function listWords(items: string[], joiner = "and"): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${joiner} ${items[items.length - 1]}`;
}

/** Net run rate with a plus or a proper minus sign: "+0.794", "−0.651". */
export function signed(n: number, digits = 3): string {
  return `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(digits)}`;
}

/** Fixed decimals, or a dash when there is no figure. */
export function fixed(n: number | null | undefined, digits = 1): string {
  return n == null || !Number.isFinite(n) ? "–" : n.toFixed(digits);
}

export function count(n: number | null | undefined): string {
  return n == null ? "–" : n.toLocaleString("en-US");
}

/**
 * Auction money, kept in lakh: 30 gives "₹30 lakh", 320 "₹3.20 crore", 2800
 * "₹28 crore". The space doesn't break, so a figure never splits over two lines.
 */
export function rupees(lakh: number): string {
  if (lakh < 100) return `₹${lakh}\u00a0lakh`;
  return `₹${lakh % 100 === 0 ? count(lakh / 100) : (lakh / 100).toFixed(2)}\u00a0crore`;
}

/** 19.4 overs written the cricket way is 118 balls. */
export function oversToBalls(overs: number): number {
  const whole = Math.floor(overs);
  return whole * 6 + Math.round((overs - whole) * 10);
}

export function ballsToOvers(balls: number): string {
  return balls % 6 === 0 ? String(balls / 6) : `${Math.floor(balls / 6)}.${balls % 6}`;
}
