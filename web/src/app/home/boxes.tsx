"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Button, ErrorStrip, Matchbox, SectionTitle, tiltOf } from "@/components/poster";
import { formatDate } from "@/lib/format";
import { PAINT, PAPER } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { SEASONS } from "@/lib/seasons";
import { useDuckQuery } from "@/lib/use-duck-query";
import { saveStored, useStored, useToday } from "./browser-state";
import { factsSql, NUMBERS_SQL, sayingFor, type NumberRow, type Saying } from "./facts";
import { shelfLine } from "./findings";
import { addDays, countdownOn, dayNumber } from "./season-dates";

/** The sentence for each of these days, and the page behind it. Null until the figures are in. */
function useSayings(days: readonly string[]) {
  const { resolve, ready } = usePlayerNames();
  const numbers = useDuckQuery<NumberRow>(NUMBERS_SQL);
  const holds = useDuckQuery<{ number: number; ok: boolean }>(
    factsSql([...new Set(days.map((d) => countdownOn(d).number))]),
  );
  const failed = numbers.status === "error" || holds.status === "error";
  const sayingOn = useMemo(() => {
    if (!ready || numbers.status !== "success" || holds.status !== "success") return () => null;
    const known = new Set(holds.data.filter((h) => h.ok).map((h) => h.number));
    return (day: string) => sayingFor(countdownOn(day), numbers.data, known, resolve);
    // `resolve` is a new function on every render, but only `ready` changes what it returns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, numbers, holds]);
  return { sayingOn, failed };
}

function LineBlank() {
  return (
    <span role="status" aria-label="Loading" data-loading className="block">
      {[92, 100, 70].map((w) => (
        <span key={w} className="mx-auto mb-2 block h-3.5 bg-current opacity-20" style={{ width: `${w}%` }} />
      ))}
    </span>
  );
}

/** Days until the season, or until the final once it has started. */
export function Countdown() {
  const today = useToday();
  const days = useMemo(() => (today ? [today] : []), [today]);
  const { sayingOn, failed } = useSayings(days);
  if (failed) return <ErrorStrip />;
  const now = today ? countdownOn(today) : null;
  const next = today ? countdownOn(addDays(today, 1)) : null;
  const line = today ? sayingOn(today)?.line : null;
  return (
    <Matchbox
      top={now ? now.top : <span className="invisible">Days until the season</span>}
      number={now ? now.number : <span className="invisible">00</span>}
      line={line ?? <LineBlank />}
      left={today ? formatDate(today, false) : ""}
      right={`${SEASONS[0]} to ${SEASONS[SEASONS.length - 1]}`}
      numberSize="clamp(104px, 10vw, 124px)"
      foot={next ? `Tomorrow: ${next.number}` : <span className="invisible">Tomorrow</span>}
    />
  );
}

/* ── The shelf ─────────────────────────────────────────────────────────── */

const SHELF = "openipl-matchboxes";
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function visitedDays(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  return [...new Set(stored.filter((d): d is string => typeof d === "string" && ISO.test(d)))].sort();
}

/** Room for this many before the older ones are put away. */
const SPACES = 6;

/** Label colours in turn, so boxes side by side never match. */
const LABELS = [
  { edge: PAINT.red, face: PAINT.marigold, number: PAINT.red },
  { edge: PAINT.ink, face: PAINT.marigold, number: PAINT.red },
  { edge: PAINT.teal, face: PAPER.glow, number: PAINT.ink },
  { edge: PAINT.red, face: PAPER.pale, number: PAINT.red },
  { edge: PAINT.ink, face: PAPER.glow, number: PAINT.ink },
  { edge: PAINT.teal, face: PAINT.marigold, number: PAINT.red },
];

export function Shelf() {
  const today = useToday();
  const stored = useStored(SHELF, visitedDays);
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (today && !stored.includes(today)) saveStored(SHELF, [...stored, today]);
  }, [today, stored]);

  const boxes = useMemo(() => (today ? [...stored.filter((d) => d < today), today] : []), [stored, today]);
  const shown = useMemo(() => (all ? boxes : boxes.slice(-SPACES)), [all, boxes]);
  const ahead = today
    ? Array.from({ length: Math.max(0, SPACES - shown.length) }, (_, i) => addDays(today, i + 1))
    : [];
  const { sayingOn, failed } = useSayings(shown);

  return (
    <section className="bg-pale px-4 pt-6 pb-[30px] md:px-8 md:pt-10 md:pb-[46px]">
      <div className="mx-auto max-w-[1256px]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-[18px]">
          <SectionTitle>Your matchbox shelf</SectionTitle>
          <p className="text-base leading-[1.35] font-bold md:text-[19px]">
            {today
              ? shelfLine(boxes.length, dayNumber(today) - dayNumber(boxes[0]) + 1)
              : "There's a new one each day you visit."}
          </p>
        </div>
        {failed && <ErrorStrip />}
        <ul className="grid grid-cols-2 gap-3.5 md:grid-cols-3 md:gap-[18px] lg:grid-cols-6">
          {!today &&
            Array.from({ length: SPACES }, (_, i) => (
              <li key={i} data-loading className="min-h-[210px] border-2 border-dashed border-faint" />
            ))}
          {shown.map((d, i) => (
            <Box key={d} day={d} place={boxes.length - shown.length + i} saying={sayingOn(d)} />
          ))}
          {ahead.map((d, i) => (
            <li
              key={d}
              className="flex min-h-[210px] flex-col items-center justify-center gap-2 border-2 border-dashed border-quiet px-3 py-4 text-center text-quiet"
            >
              <span className="font-display text-[52px] leading-[1.05] md:text-[60px]">{countdownOn(d).number}</span>
              <span className="text-[15px] leading-[1.3] font-bold md:text-base">
                {i === 0 ? "Tomorrow" : formatDate(d, false)}
              </span>
            </li>
          ))}
        </ul>
        {boxes.length > SPACES && (
          <div className="mt-5">
            <Button aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show the newest boxes" : `Show all ${boxes.length} boxes`}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** `place` is where the box stands on the whole shelf, which never changes once it's there. */
function Box({ day, place, saying }: { day: string; place: number; saying: Saying | null }) {
  const { number } = countdownOn(day);
  const label = LABELS[place % LABELS.length];
  return (
    <li className="flex">
      <Link
        href={saying?.href ?? "/players"}
        className="bill flex w-full border-2 border-ink bg-pale-light p-[5px] text-ink no-underline"
        style={{ "--tilt": `calc(${tiltOf(number)} / 2)` } as CSSProperties}
      >
        <span className="flex w-full p-3.5" style={{ background: label.edge }}>
          <span
            className="flex min-h-[168px] w-full min-w-0 flex-col rounded-[10px] px-2.5 pt-2.5 pb-3 text-center md:min-h-[186px]"
            style={{ background: label.face }}
          >
            <span
              className="font-display text-[52px] leading-[1.05] md:text-[60px]"
              style={{ color: label.number }}
            >
              {number}
            </span>
            <span className="flex flex-1 items-center justify-center text-[15px] leading-[1.3] font-bold md:text-base">
              <span className="w-full">{saying?.line ?? <LineBlank />}</span>
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}
