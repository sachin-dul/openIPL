import type { ReactNode } from "react";
import { PAINT } from "@/lib/palette";
import { Arrow } from "./arrow";
import { Triangles } from "./band";

/**
 * The container for every stat: white, square corners, and an aubergine strip
 * with the title.
 *
 * `title` can say what was found ("Three teams level on 18 points"). Then put
 * the plain name in `name` ("Points table") and it sits at the right. When no
 * finding qualifies, pass the plain name as the title and leave `name` out.
 */
export function Sheet({
  title,
  name,
  right,
  spread = false,
  lead = false,
  padded = true,
  strip = PAINT.ink,
  className = "",
  bodyClassName = "",
  id,
  children,
}: {
  title: ReactNode;
  name?: string;
  /** Switches and dropdowns, on the right of the strip. Pass them `dark`. */
  right?: ReactNode;
  /** Puts `name` halfway between the title and `right` instead of beside `right`. */
  spread?: boolean;
  /** The page's main sheet: a bigger title and a triangle edge. */
  lead?: boolean;
  padded?: boolean;
  strip?: string;
  className?: string;
  bodyClassName?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`flex min-w-0 flex-col bg-white ${className}`}>
      <div
        className={`on-dark flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 py-[7px] text-white md:gap-x-4 md:px-5 ${
          lead ? "min-h-14 md:min-h-16" : "min-h-12"
        }`}
        style={{ background: strip }}
      >
        <h2
          className={`font-display min-w-0 leading-[1.15] ${
            lead ? "text-[28px] md:text-[34px]" : "text-[22px] md:text-2xl"
          }`}
        >
          {title}
        </h2>
        {spread && name && <span className="ml-auto text-[15px] font-bold text-glow max-md:hidden">{name}</span>}
        {(name || right) && (
          <div className={`ml-auto flex flex-wrap items-center gap-x-3 gap-y-2 ${right ? "" : "max-md:hidden"}`}>
            {name && !spread && <span className="hidden text-[15px] font-bold text-glow md:inline">{name}</span>}
            {right}
          </div>
        )}
      </div>
      {lead && <Triangles color={strip} height={12} />}
      <div
        className={`min-w-0 flex-1 ${padded ? "px-3.5 pt-3.5 pb-[18px] md:px-5 md:pt-[18px] md:pb-[22px]" : ""} ${bodyClassName}`}
      >
        {children}
      </div>
    </section>
  );
}

/** Quiet text under a chart or table. */
export function Note({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`mt-3 text-sm leading-[1.45] text-quiet ${className}`}>{children}</p>;
}

/** Large title for a full-width stripe or a page section. */
export function SectionTitle({
  children,
  as: Tag = "h2",
  className = "",
}: {
  children: ReactNode;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <Tag className={`font-display text-[32px] leading-[1.06] text-balance md:text-[50px] ${className}`}>
      {children}
    </Tag>
  );
}

/** The sentence under a section title. */
export function Lede({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`mt-2 max-w-[760px] text-base leading-[1.4] font-semibold md:text-[19px] ${className}`}>
      {children}
    </p>
  );
}

/**
 * A long table folded under one line that already gives the answer. Stack a
 * few inside `<Folds>`.
 */
export function Fold({
  title,
  line,
  open = false,
  children,
}: {
  title: string;
  line?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group min-w-0 bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center gap-2.5 px-3.5 py-2.5 hover:bg-pale-light focus-visible:-outline-offset-4 md:gap-[18px] md:px-5">
        <span className="flex size-[30px] shrink-0 items-center justify-center bg-ink text-marigold">
          <Arrow size={11} className="group-open:rotate-180" />
        </span>
        <span className="min-w-0 flex-1 text-base leading-[1.3] md:text-lg">
          <strong className="font-extrabold">{title}</strong>
          {line && <span className="font-semibold text-quiet"> {line}</span>}
        </span>
      </summary>
      <div className="min-w-0 px-3.5 pt-1 pb-5 md:px-5">{children}</div>
    </details>
  );
}

export function Folds({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{children}</div>;
}
