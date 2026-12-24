/**
 * Link to a match page. Washouts have no Cricsheet id because no ball was
 * bowled, so they are addressed by season and match number: /match/2024-70.
 */
export function matchHref(m: {
  cricsheet_match_id: number | null;
  season: number;
  match_number: number;
}): string {
  return `/match/${m.cricsheet_match_id ?? `${m.season}-${m.match_number}`}`;
}
