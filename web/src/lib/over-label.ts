/**
 * Standard cricket score notation for a single delivery.
 *
 * Cricket displays a position as `{overs_completed}.{balls_into_current_over}`.
 * After the 6th legal ball of over N, the overs-completed counter advances —
 * so that ball reads as just "N", not "N.6". The first ball of the innings
 * reads "0.1", the last ball of over 2 reads "2".
 *
 *   over  1-indexed over number (1..20)
 *   ball  ball-within-over (1..6)
 */
export function overLabel(over: number, ball: number): string {
  if (ball >= 6) return `${over}`;
  return `${over - 1}.${ball}`;
}
