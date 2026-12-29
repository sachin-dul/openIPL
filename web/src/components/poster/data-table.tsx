"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { PAPER } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import { Arrow } from "./arrow";

export type SortDirection = "asc" | "desc";

export type Column<T> = {
  key: string;
  label: string;
  /** Longer explanation, shown on hover and read out. */
  hint?: string;
  align?: "left" | "right" | "center";
  /** CSS width, such as "34%". Widths should add up to about 100%. */
  width?: string;
  cell: (row: T, index: number) => ReactNode;
  /** Makes the heading a button that sorts by this value. Blanks go last. */
  sort?: (row: T) => number | string | null | undefined;
  /** Direction on the first press. Numbers default to "desc", such as runs. */
  first?: SortDirection;
  cellStyle?: (row: T, index: number) => CSSProperties | undefined;
};

/**
 * Every table on the site. The sorted column is red with an arrow. On phones
 * the `pin` column stays put while the rest scrolls, and the sorted column
 * moves next to it.
 *
 * Without `onSort` the table sorts its own rows. With `sort` and `onSort` the
 * page owns the order, for sorting in SQL or keeping it in the address.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  caption,
  pin,
  defaultSort,
  sort: controlled,
  onSort,
  highlight,
  minWidth = 0,
  dense = false,
  groups,
}: {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T, index: number) => string | number;
  /** What the table lists, for screen readers. */
  caption: string;
  /** Key of the column that names the row. It becomes the row heading. */
  pin: string;
  defaultSort?: { key: string; direction: SortDirection };
  sort?: { key: string; direction: SortDirection };
  onSort?: (sort: { key: string; direction: SortDirection }) => void;
  /** Pale marigold rows, such as the four playoff places. */
  highlight?: (row: T, index: number) => boolean;
  /** Pixels below which the table scrolls sideways. */
  minWidth?: number;
  dense?: boolean;
  /**
   * Titles over neighbouring columns, such as "Batting" over runs and average.
   * Left out on phones, where the sorted column moves out of its group.
   */
  groups?: readonly { label: string; keys: readonly string[]; color: string }[];
}) {
  const phone = usePhone();
  const [own, setOwn] = useState(defaultSort);
  const sort = controlled ?? own;

  const ordered = useMemo(() => {
    const by = columns.find((c) => c.key === sort?.key)?.sort;
    if (!by || !sort || onSort) return rows;
    const flip = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const [x, y] = [by(a), by(b)];
      if (x == null || (typeof x === "number" && Number.isNaN(x))) return y == null ? 0 : 1;
      if (y == null || (typeof y === "number" && Number.isNaN(y))) return -1;
      const order = typeof x === "string" || typeof y === "string"
        ? String(x).localeCompare(String(y))
        : x - y;
      return order * flip;
    });
  }, [rows, columns, sort, onSort]);

  const shown = useMemo(() => {
    if (!phone || !sort) return columns;
    const at = columns.findIndex((c) => c.key === pin);
    const sorted = columns.findIndex((c) => c.key === sort.key);
    if (sorted <= at + 1) return columns;
    const rest = columns.filter((_, i) => i !== sorted);
    return [...rest.slice(0, at + 1), columns[sorted], ...rest.slice(at + 1)];
  }, [phone, sort, columns, pin]);

  const press = (c: Column<T>) => {
    const next: { key: string; direction: SortDirection } =
      sort?.key === c.key
        ? { key: c.key, direction: sort.direction === "asc" ? "desc" : "asc" }
        : { key: c.key, direction: c.first ?? "desc" };
    if (onSort) onSort(next);
    else setOwn(next);
  };

  const pad = dense ? "px-2 py-[5px]" : "px-2 py-[7px]";
  return (
    <div className="sleek-scroll w-full min-w-0 overflow-x-auto">
      <table
        className="w-full border-separate border-spacing-0 text-[15px]"
        style={{ minWidth: minWidth || undefined }}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          {groups && !phone && (
            <tr>
              {shown.map((c) => {
                const g = groups.find((x) => x.keys.includes(c.key));
                if (!g) return <td key={c.key} />;
                if (g.keys[0] !== c.key) return null;
                return (
                  <th key={c.key} colSpan={g.keys.length} scope="colgroup" className="px-1 pb-1.5">
                    <span
                      className="font-display block border-b-4 text-xl leading-[1.3]"
                      style={{ borderColor: g.color }}
                    >
                      {g.label}
                    </span>
                  </th>
                );
              })}
            </tr>
          )}
          <tr>
            {shown.map((c) => {
              const active = c.sort != null && sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  title={c.hint}
                  aria-sort={active ? (sort?.direction === "asc" ? "ascending" : "descending") : undefined}
                  className={`bg-pale text-sm leading-[1.2] font-extrabold ${c.sort ? "p-0" : "p-2"} ${
                    c.key === pin ? "sticky left-0 z-10" : ""
                  }`}
                  style={{ width: c.width, textAlign: c.align ?? "left" }}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => press(c)}
                      className={`inline-flex min-h-11 w-full cursor-pointer items-center gap-1 p-2 leading-[1.2] font-extrabold hover:text-red focus-visible:-outline-offset-4 md:min-h-9 ${
                        c.align === "right" ? "justify-end text-right" : c.align === "center" ? "justify-center" : "text-left"
                      } ${active ? "text-red" : ""}`}
                    >
                      {c.label}
                      {active && <Arrow to={sort?.direction === "asc" ? "up" : "down"} size={8} />}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {ordered.map((row, i) => {
            const background = highlight?.(row, i) ? PAPER.light : "#ffffff";
            const last = i === ordered.length - 1;
            return (
              <tr key={rowKey(row, i)}>
                {shown.map((c) => {
                  const Cell = c.key === pin ? "th" : "td";
                  return (
                    <Cell
                      key={c.key}
                      scope={c.key === pin ? "row" : undefined}
                      className={`font-medium tabular-nums ${pad} ${last ? "" : "border-b border-hairline"} ${
                        c.key === pin ? "sticky left-0 z-10" : ""
                      }`}
                      style={{ background, textAlign: c.align ?? "left", ...c.cellStyle?.(row, i) }}
                    >
                      {c.cell(row, i)}
                    </Cell>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The one figure in a row set in Shrikhand, such as points. */
export function Figure({
  children,
  size = 23,
  className = "text-red",
}: {
  children: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span className={`font-display leading-none ${className}`} style={{ fontSize: size }}>
      {children}
    </span>
  );
}
