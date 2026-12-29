"use client";

import type { CSSProperties } from "react";
import { LoadingStrips, tiltOf } from "@/components/poster";
import { PAPER } from "@/lib/palette";
import type { Ask, Question } from "./findings";

/** Six posters that each put the table in the order that answers them. */
export function Questions({
  questions,
  chosen,
  onAsk,
}: {
  /** Null while the figures load. */
  questions: Question[] | null;
  chosen: Ask | null;
  onAsk: (ask: Ask) => void;
}) {
  return (
    <section className="px-4 md:px-0">
      <h2 className="font-display mb-3 text-[28px] leading-[1.1] md:mb-[18px] md:text-[38px]">Start with a question</h2>
      {questions ? (
        <div className="sleek-scroll -mx-4 grid snap-x scroll-px-4 auto-cols-[214px] grid-flow-col gap-4 overflow-x-auto px-4 pt-1.5 pb-3 md:mx-0 md:grid-flow-row md:auto-cols-auto md:grid-cols-3 md:overflow-visible md:p-0 lg:grid-cols-6">
          {questions.map((q, i) => (
            <button
              key={q.key}
              type="button"
              aria-pressed={q.key === chosen}
              onClick={() => onAsk(q.key)}
              className={`bill flex min-h-[168px] cursor-pointer snap-start flex-col px-4 pt-3.5 pb-4 text-left md:min-h-[196px] ${
                q.paint.ink === PAPER.white ? "on-dark" : ""
              } ${q.key === chosen ? "outline-4 outline-offset-2 outline-ink" : ""}`}
              style={
                {
                  background: q.paint.background,
                  color: q.paint.ink,
                  "--tilt": q.key === chosen ? tiltOf(i + 3) : "0deg",
                } as CSSProperties
              }
            >
              <span
                className="font-display text-[50px] leading-none md:text-[56px]"
                style={{ color: q.paint.loud }}
              >
                {q.figure}
              </span>
              <span className="font-display block pt-1 pb-2 text-[22px] leading-[1.15]">{q.phrase}</span>
              <span className="mt-auto block text-base leading-[1.3] font-bold">{q.line}</span>
            </button>
          ))}
        </div>
      ) : (
        <LoadingStrips rows={4} className="min-h-[168px] md:min-h-[196px]" />
      )}
    </section>
  );
}
