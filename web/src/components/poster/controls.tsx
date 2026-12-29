"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { usePhone } from "@/lib/use-phone";
import { Arrow } from "./arrow";

function look(on: boolean, dark: boolean): string {
  if (dark) {
    return on
      ? "border-marigold bg-marigold text-ink"
      : "border-white bg-transparent text-white hover:bg-white/15";
  }
  return on
    ? "border-ink bg-ink text-white"
    : "border-ink bg-white text-ink hover:bg-pale-light";
}

const BASE =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3.5 text-[15px] leading-tight font-bold md:min-h-9 disabled:cursor-default disabled:opacity-45";

type ButtonProps = {
  /** Chosen, for a button that switches something on. Sets aria-pressed. */
  on?: boolean;
  /** Filled aubergine, for the one thing to do in an empty state. */
  solid?: boolean;
  /** For aubergine strips and dark bands. */
  dark?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ on, solid = false, dark = false, className = "", ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`${BASE} ${look(on ?? solid, dark)} ${className}`}
      {...rest}
    />
  );
}

/** Two or more choices side by side, one of them on. */
export function Switch<V extends string | number>({
  options,
  value,
  onChange,
  label,
  dark = false,
}: {
  options: readonly { value: V; label: ReactNode }[];
  value: V;
  onChange: (value: V) => void;
  /** What is being switched, for screen readers. */
  label: string;
  dark?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`${BASE} ${look(o.value === value, dark)} ${i > 0 ? "-ml-0.5" : ""}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Choice<V extends string | number> = {
  value: V;
  label: string;
  /** Usually a `<TeamBadge>`. */
  icon?: ReactNode;
  /** Quiet text on the right of the row. */
  detail?: string;
  /** Other names to find it by, such as "JJ Bumrah". Not shown. */
  also?: string;
};

/**
 * A dropdown that can show logos. Arrow keys, Home, End, Enter, Escape and
 * typing the first letters all work. Give long lists `searchable`.
 */
export function Dropdown<V extends string | number>({
  options,
  value,
  onChange,
  label,
  dark = false,
  searchable = false,
  align = "right",
  wide = false,
  className = "",
}: {
  options: readonly Choice<V>[];
  value: V;
  onChange: (value: V) => void;
  /** What is being chosen, for screen readers. */
  label: string;
  dark?: boolean;
  searchable?: boolean;
  align?: "left" | "right";
  /** Fills its container, 48px tall, with the arrow at the far end. */
  wide?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [search, setSearch] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();

  const current = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const label = o.label.toLowerCase();
      if (label.includes(q)) return true;
      const all = `${label} ${o.also?.toLowerCase() ?? ""}`;
      return o.also != null && q.split(/\s+/).every((word) => all.includes(word));
    });
  }, [options, search]);

  const show = () => {
    setSearch("");
    setCursor(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const hide = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (o: Choice<V> | undefined) => {
    if (!o) return;
    onChange(o.value);
    hide();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open && !searchable) list.current?.focus();
  }, [open, searchable]);

  useEffect(() => {
    if (open) {
      list.current
        ?.querySelector(`[data-index="${cursor}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [open, cursor]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = shown.length - 1;
    if (e.key === "ArrowDown") setCursor((c) => Math.min(c + 1, last));
    else if (e.key === "ArrowUp") setCursor((c) => Math.max(c - 1, 0));
    else if (e.key === "Home" && !searchable) setCursor(0);
    else if (e.key === "End" && !searchable) setCursor(last);
    else if (e.key === "Enter" || (e.key === " " && !searchable)) choose(shown[cursor]);
    else if (e.key === "Escape") {
      e.stopPropagation();
      hide();
    } else if (e.key === "Tab") {
      setOpen(false);
      return;
    } else {
      if (!searchable && e.key.length === 1) {
        const now = e.timeStamp;
        typed.current = {
          text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(),
          at: now,
        };
        const hit = shown.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
        if (hit >= 0) setCursor(hit);
      }
      return;
    }
    e.preventDefault();
  };

  // Two wide lists share a phone's width, which leaves room for words of up to eight letters at 17px.
  const tightFit = /[^\s-]{9,}/.test(current?.label ?? label);

  return (
    <div ref={wrap} className={`relative inline-block ${className}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? "none chosen"}`}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show();
          }
        }}
        className={`${BASE} max-w-full ${wide ? `min-h-12 w-full py-1 font-extrabold md:min-h-12 md:text-[17px] ${tightFit ? "max-md:gap-1.5 max-md:px-2.5" : "gap-2.5 max-md:text-[17px]"}` : ""} ${look(false, dark)}`}
      >
        {current?.icon && (
          <span className={dark ? "flex size-7 shrink-0 items-center justify-center rounded-full bg-white" : "shrink-0"}>
            {current.icon}
          </span>
        )}
        <span className={wide ? "min-w-0 flex-1 text-left leading-[1.15] [overflow-wrap:anywhere]" : "truncate"}>
          {current?.label ?? label}
        </span>
        <Arrow />
      </button>
      {open && (
        <div
          className={`absolute top-[calc(100%+4px)] z-30 w-max max-w-[min(340px,calc(100vw-32px))] min-w-full border-2 border-ink bg-white text-ink ${
            align === "right" ? "right-0" : "left-0"
          }`}
          onKeyDown={onKeyDown}
        >
          {searchable && (
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={`${id}-list`}
              aria-activedescendant={shown[cursor] ? `${id}-${cursor}` : undefined}
              aria-label={`Find in ${label}`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCursor(0);
              }}
              placeholder="Type to find"
              className="block min-h-11 w-full border-b-2 border-ink px-3 text-base font-semibold focus-visible:-outline-offset-4"
            />
          )}
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            aria-activedescendant={shown[cursor] ? `${id}-${cursor}` : undefined}
            className="sleek-scroll max-h-[320px] overflow-y-auto focus-visible:outline-none"
          >
            {shown.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                onClick={() => choose(o)}
                onPointerMove={() => setCursor(i)}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-[15px] leading-tight font-bold md:min-h-10 ${
                  o.value === value ? "bg-marigold" : i === cursor ? "bg-pale" : ""
                }`}
              >
                {o.icon}
                <span className="min-w-0 flex-1">{o.label}</span>
                {o.detail && (
                  <span className={`text-[13px] font-semibold ${o.value === value ? "text-ink" : "text-quiet"}`}>
                    {o.detail}
                  </span>
                )}
              </li>
            ))}
            {shown.length === 0 && (
              <li className="px-3 py-3 text-[15px] font-semibold text-quiet">Nothing found.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TextBox({
  label,
  className = "",
  ...rest
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="text"
      aria-label={label}
      className={`min-h-12 w-full border-2 border-ink bg-white px-3.5 text-[17px] font-semibold text-ink placeholder:text-quiet ${className}`}
      {...rest}
    />
  );
}

const TAGS = {
  marigold: "bg-marigold text-ink",
  ink: "bg-ink text-white",
  teal: "bg-teal text-white",
  red: "bg-red text-white",
  violet: "bg-violet-mark text-white",
};

/** A small filled label: "Final", "Champion", "Impact". */
export function Tag({
  color = "ink",
  small,
  children,
}: {
  color?: keyof typeof TAGS;
  /** Beside a name in a table row. */
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block font-extrabold whitespace-nowrap ${
        small ? "px-1.5 text-[13px]" : "px-[9px] py-0.5 text-sm leading-[1.4]"
      } ${TAGS[color]}`}
    >
      {children}
    </span>
  );
}

/** Page numbers with the ends always reachable. */
export function Pager({
  page,
  pages,
  onChange,
  label = "Pages",
}: {
  /** Counted from 1. */
  page: number;
  pages: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  const phone = usePhone();
  if (pages <= 1) return null;
  // The pages around this one, always three on a phone and five elsewhere, with the first and last.
  const across = Math.min(pages, phone ? 3 : 5);
  const from = Math.max(1, Math.min(page - Math.floor(across / 2), pages - across + 1));
  const near = new Set([1, ...Array.from({ length: across }, (_, i) => from + i), pages]);
  const list = [...near].sort((a, b) => a - b);
  const cls = "min-h-11 min-w-11 cursor-pointer border-2 border-ink px-3 text-base font-extrabold";
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 && (
        <button type="button" className={`${cls} bg-white`} onClick={() => onChange(page - 1)}>
          Back
        </button>
      )}
      {list.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - list[i - 1] > 1 && <span aria-hidden className="px-1 font-extrabold">…</span>}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            aria-label={`Page ${n}`}
            onClick={() => onChange(n)}
            className={`${cls} ${n === page ? "border-red bg-red text-white" : "bg-white"}`}
          >
            {n}
          </button>
        </span>
      ))}
      {page < pages && (
        <button type="button" className={`${cls} bg-white`} onClick={() => onChange(page + 1)}>
          Next
        </button>
      )}
    </nav>
  );
}
