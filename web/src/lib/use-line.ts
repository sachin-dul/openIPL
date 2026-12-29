"use client";

import { useMemo } from "react";
import { useDuckQuery } from "./use-duck-query";

/** The groups written by scripts/line_patterns.py. */
export type LineKind =
  | "Seasons ticket"
  | "Never made"
  | "Most common score"
  | "Wickets by over"
  | "Average when chasing"
  | "Season results"
  | "Toss"
  | "Head to head"
  | "Finals between them"
  | "Titles";

/**
 * Reads the small captions written when the data is rebuilt. Subjects are a
 * player's cricsheet name, a season as text ("2026"), a team's city from
 * `teamCity()`, or two cities in alphabetical order ("Chennai v Mumbai", see
 * `pairSubject`).
 *
 * Returns null while loading and when nobody wrote a line for that subject, so
 * leave the caption out rather than filling the gap.
 */
export function useLines(): (kind: LineKind, subject: string | number) => string | null {
  const q = useDuckQuery<{ kind: string; subject: string; text: string }>(
    "SELECT kind, subject, text FROM lines",
  );
  return useMemo(() => {
    const map = new Map<string, string>();
    if (q.status === "success") {
      for (const r of q.data) map.set(`${r.kind}|${r.subject}`, r.text);
    }
    return (kind, subject) => map.get(`${kind}|${subject}`) ?? null;
  }, [q]);
}

export function useLine(kind: LineKind, subject: string | number): string | null {
  return useLines()(kind, subject);
}

export function pairSubject(cityA: string, cityB: string): string {
  return [cityA, cityB].sort().join(" v ");
}
