"use client";

import type { ReactNode } from "react";
import { retryFailedQueries, type DuckQueryState } from "@/lib/use-duck-query";

const WIDTHS = [96, 88, 93, 80, 90, 85, 94, 78];

/** Pale blank strips while figures load. Never show zeros in their place. */
export function LoadingStrips({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" data-loading className={`grid gap-[13px] ${className}`}>
      <span className="block h-[34px] w-full bg-pale-light" />
      {Array.from({ length: rows }, (_, i) => (
        <span
          key={i}
          className="block h-[22px] bg-pale-light"
          style={{ width: `${WIDTHS[i % WIDTHS.length]}%` }}
        />
      ))}
    </div>
  );
}

/** A blank strip the size of one figure, for headline numbers still loading. */
export function LoadingFigure({
  width = "3ch",
  className = "",
}: {
  width?: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-label="Loading"
      data-loading
      className={`inline-block h-[0.8em] bg-current opacity-20 ${className}`}
      style={{ width }}
    />
  );
}

/** One plain sentence when there is nothing to show. */
export function EmptyLine({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div>
      <p className="text-lg leading-[1.4] font-bold">{children}</p>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  );
}

/** Red strip with "Try again", which re-runs every failed query on the page. */
export function ErrorStrip() {
  return (
    <div
      role="alert"
      className="on-dark flex flex-wrap items-center gap-x-[18px] gap-y-3 bg-red px-4 py-3.5 text-white"
    >
      <p className="flex-[1_1_200px] text-[17px] leading-[1.35] font-bold">
        These figures didn&apos;t load. Check your connection.
      </p>
      <button
        type="button"
        onClick={retryFailedQueries}
        className="min-h-11 cursor-pointer bg-white px-[18px] text-base font-extrabold text-ink"
      >
        Try again
      </button>
    </div>
  );
}

/**
 * Handles waiting, broken and empty for one query, then hands the rows to
 * `children`.
 *
 *   <QueryView query={q} empty="Nobody has done that yet.">
 *     {(rows) => <DataTable rows={rows} ... />}
 *   </QueryView>
 */
export function QueryView<T>({
  query,
  empty,
  rows = 5,
  children,
}: {
  query: DuckQueryState<T>;
  empty: ReactNode;
  /** How many blank strips to show while waiting. */
  rows?: number;
  children: (rows: T[]) => ReactNode;
}) {
  if (query.status === "loading") return <LoadingStrips rows={rows} />;
  if (query.status === "error") return <ErrorStrip />;
  if (query.data.length === 0) return <EmptyLine>{empty}</EmptyLine>;
  return <>{children(query.data)}</>;
}
