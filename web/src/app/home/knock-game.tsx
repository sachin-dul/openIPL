"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BallSquare, BallTape, Disc, ErrorStrip, Lede, SectionTitle } from "@/components/poster";
import { plural } from "@/lib/format";
import { matchHref } from "@/lib/match-href";
import { PAPER, type Ball } from "@/lib/palette";
import { usePlayerNames } from "@/lib/player-names";
import { teamCity } from "@/lib/teams";
import { useDuckQuery } from "@/lib/use-duck-query";
import { usePhone } from "@/lib/use-phone";
import { saveStored, useStored, useToday } from "./browser-state";
import {
  ballsFaced,
  BATTERS_SQL,
  cluesFor,
  deliveriesOf,
  deliveriesSql,
  KNOCK_POOL_SQL,
  knockKey,
  knockOn,
  knockOrder,
  OPENING_BALLS,
  readGuess,
  resultLine,
  scoreLine,
  STARTS_SQL,
  stripText,
  suggest,
  type BatterName,
  type Delivery,
  type Knock,
  type StartRow,
} from "./knock";
import { addDays } from "./season-dates";

const PLAY = "openipl-knock";

type Play = {
  day: string;
  /** Which innings it was, so a change to the order starts a fresh game. */
  knock: number;
  shown: number;
  tried: string[];
  end: "solved" | "shown" | null;
};

function checkPlay(stored: unknown): Play | null {
  const p = stored as Partial<Play> | null;
  if (!p || typeof p !== "object") return null;
  if (typeof p.day !== "string" || typeof p.knock !== "number" || typeof p.shown !== "number") return null;
  return {
    day: p.day,
    knock: p.knock,
    shown: Math.max(OPENING_BALLS, Math.floor(p.shown)),
    tried: Array.isArray(p.tried) ? p.tried.filter((t): t is string => typeof t === "string") : [],
    end: p.end === "solved" || p.end === "shown" ? p.end : null,
  };
}

/** A number that stands for an innings without giving it away in storage. */
function stamp(k: Knock): number {
  return [...knockKey(k)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1_000_003, 7);
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Plain http on the home network has no clipboard, so use the old way.
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.append(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    return done;
  }
}

/** One real innings a day, ball by ball, until somebody names the batter. */
export function KnockGame() {
  const today = useToday();
  const phone = usePhone();
  const pool = useDuckQuery<Knock>(KNOCK_POOL_SQL);
  const names = useDuckQuery<BatterName>(BATTERS_SQL);
  const starts = useDuckQuery<StartRow>(STARTS_SQL);

  const order = useMemo(() => (pool.status === "success" ? knockOrder(pool.data) : []), [pool]);
  const knock = today ? knockOn(order, today) : null;
  const before = today ? knockOn(order, addDays(today, -1)) : null;
  const deliveries = useDuckQuery<Delivery>(
    deliveriesSql([knock, before].filter((k): k is Knock => k !== null)),
  );

  const failed = [pool, names, starts, deliveries].some((q) => q.status === "error");
  const inningsToday = knock && deliveries.status === "success" ? deliveriesOf(deliveries.data, knock) : [];
  const earlier = before && deliveries.status === "success" ? deliveriesOf(deliveries.data, before) : [];
  const ready = today && knock && inningsToday.length > 0 && names.status === "success" && starts.status === "success";

  return (
    <div className="min-w-0">
      <SectionTitle className="max-md:text-[40px] md:text-[66px]">Whose knock is this?</SectionTitle>
      <Lede>We pick an old IPL innings every day and show it to you ball by ball. Work out who was batting.</Lede>
      {failed ? (
        <div className="mt-6">
          <ErrorStrip />
        </div>
      ) : ready ? (
        <Game
          key={`${today}-${stamp(knock)}`}
          day={today}
          knock={knock}
          innings={inningsToday}
          batters={names.data}
          starts={starts.data}
          inGame={pool.status === "success" ? new Set(pool.data.map((k) => k.batter)) : new Set()}
        />
      ) : (
        <div
          role="status"
          aria-label="Loading"
          data-loading
          className="mt-[18px] flex max-w-[346px] flex-wrap gap-1 md:mt-6 md:max-w-[817px]"
        >
          {Array.from({ length: 38 }, (_, i) => (
            <BallSquare key={i} ball={null} size={phone ? 31 : 39} />
          ))}
        </div>
      )}
      {before && earlier.length > 0 && <Yesterday knock={before} balls={ballsFaced(earlier, before.batter)} />}
    </div>
  );
}

function GameButton({
  main = false,
  children,
  ...rest
}: { main?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`min-h-12 cursor-pointer border-2 px-5 text-[17px] font-extrabold disabled:cursor-default disabled:opacity-45 ${
        main
          ? "border-marigold bg-marigold text-ink"
          : "border-white text-white enabled:hover:bg-white/15"
      }`}
      {...rest}
    >
      {children}
    </button>
  );
}

function Game({
  day,
  knock,
  innings,
  batters,
  starts,
  inGame,
}: {
  day: string;
  knock: Knock;
  innings: readonly Delivery[];
  batters: readonly BatterName[];
  starts: readonly StartRow[];
  inGame: ReadonlySet<string>;
}) {
  const phone = usePhone();
  const stored = useStored(PLAY, checkPlay);
  const id = stamp(knock);
  const play: Play =
    stored && stored.day === day && stored.knock === id
      ? stored
      : { day, knock: id, shown: OPENING_BALLS, tried: [], end: null };
  const save = (change: Partial<Play>) => saveStored(PLAY, { ...play, ...change });

  const [note, setNote] = useState("");
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const answer = useRef<HTMLParagraphElement>(null);

  const balls = useMemo(() => ballsFaced(innings, knock.batter), [innings, knock]);
  const batter = batters.find((b) => b.player === knock.batter);
  const clues = useMemo(
    () => cluesFor(knock, innings, starts, batter?.hand ?? null),
    [knock, innings, starts, batter],
  );
  const total = balls.length;
  const seen = Math.min(play.shown, total);
  const visible = play.end ? total : seen;
  const given = clues.filter((c) => c.at <= seen);
  const allOut = seen >= total;

  const finish = (end: "solved" | "shown") => {
    save({ end });
    setNote("");
    // The box they typed in goes away, so take keyboard users to the answer.
    window.setTimeout(() => answer.current?.focus(), 0);
  };
  const nextBall = () => {
    save({ shown: Math.min(total, seen + 1) });
    setNote("");
  };

  const check = (text: string): boolean => {
    if (!text.trim()) {
      save({ shown: Math.min(total, seen + 1) });
      setNote(allOut ? "You need to type a name." : "You need to type a name. Have another ball anyway.");
      return false;
    }
    const guess = readGuess(text, batters, inGame);
    if (guess.kind === "nobody") {
      setNote("No IPL batter goes by that name. Check the spelling and try again.");
      return false;
    }
    if (guess.kind === "several") {
      setNote("More than one IPL batter fits that. Add a first name.");
      return false;
    }
    if (guess.player === knock.batter) {
      finish("solved");
      return true;
    }
    const name = batters.find((b) => b.player === guess.player)?.name ?? text.trim();
    if (play.tried.includes(guess.player)) {
      setNote(`You've already tried ${name}.`);
      return true;
    }
    save({ tried: [...play.tried, guess.player], shown: Math.min(total, seen + 1) });
    setNote(
      allOut
        ? `It wasn't ${name}. You've seen every ball, but you can keep guessing.`
        : `It wasn't ${name}. Have another ball.`,
    );
    return true;
  };

  const copy = async () => {
    const text = stripText(day, balls.slice(0, seen), total, play.end === "shown", window.location.origin);
    setCopied((await copyText(text)) ? "yes" : "no");
  };

  const result =
    copied === "yes"
      ? "Copied, with the name left out."
      : copied === "no"
        ? "This browser won't let us copy."
        : play.end === "shown"
          ? "There's a new one tomorrow."
          : `You got it in ${seen} balls.`;

  return (
    <>
      <div
        role="img"
        aria-label={`${plural(visible, "ball")} of ${total}: ${balls.slice(0, visible).join(" ")}`}
        className="mt-[18px] mb-4 flex max-w-[346px] flex-wrap gap-1 md:mt-6 md:max-w-[817px]"
      >
        {balls.map((b, i) => (
          <span
            key={i}
            className={`flex ${
              play.end === "solved" && i === seen - 1 ? "outline-2 -outline-offset-2 outline-white" : ""
            }`}
          >
            {/* The key swaps the blank square for a new one, as their borders are set differently. */}
            <BallSquare key={i < visible ? "ball" : "blank"} ball={i < visible ? b : null} size={phone ? 31 : 39} />
          </span>
        ))}
      </div>

      {play.end ? (
        <>
          <div className="flex flex-wrap items-center gap-x-[22px] gap-y-3.5">
            <Disc team={knock.team} size={76} season={knock.season} />
            <div className="flex-[1_1_220px]">
              <p
                ref={answer}
                tabIndex={-1}
                className="font-display text-[38px] leading-[1.02] text-white md:text-[52px]"
              >
                {batter?.name ?? knock.batter}
              </p>
              <p className="mt-1 text-[17px] leading-[1.35] font-bold text-glow md:text-xl">{resultLine(knock, balls, starts)}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <span role="status" className="pr-2 text-lg font-extrabold">
              {result}
            </span>
            <Link
              href={matchHref(knock)}
              className="flex min-h-12 items-center bg-marigold px-5 text-[17px] font-extrabold text-ink"
            >
              Open the match
            </Link>
            <GameButton onClick={copy}>Copy your strip</GameButton>
            <GameButton
              onClick={() => {
                save({ shown: OPENING_BALLS, tried: [], end: null });
                setCopied("");
              }}
            >
              Play it again
            </GameButton>
          </div>
        </>
      ) : (
        <>
          <div aria-live="polite" className="min-h-[50px] leading-[1.35] font-bold md:min-h-[30px]">
            <p className="text-[17px] text-glow md:text-xl">
              {note || `${plural(seen, "ball")} shown. ${given[given.length - 1]?.text ?? ""}`}
            </p>
          </div>
          <GuessForm batters={batters} onGuess={check} onType={() => setNote("")}>
            <GameButton onClick={nextBall} disabled={allOut}>
              Next ball
            </GameButton>
            <GameButton onClick={() => finish("shown")}>Show me</GameButton>
          </GuessForm>
        </>
      )}
    </>
  );
}

/** The name box, offering names while they type. */
function GuessForm({
  batters,
  onGuess,
  onType,
  children,
}: {
  batters: readonly BatterName[];
  /** Returns true when the guess counted, which empties the box. */
  onGuess: (text: string) => boolean;
  onType: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const offers = open ? suggest(text, batters) : [];

  const choose = (name: string) => {
    setText(name);
    setOpen(false);
    setCursor(-1);
    input.current?.focus();
  };
  const send = () => {
    setOpen(false);
    setCursor(-1);
    if (onGuess(text)) setText("");
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (offers.length === 0) return;
    if (e.key === "ArrowDown") setCursor((c) => (c + 1) % offers.length);
    else if (e.key === "ArrowUp") setCursor((c) => (c <= 0 ? offers.length - 1 : c - 1));
    else if (e.key === "Enter" && cursor >= 0) choose(offers[cursor].name);
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
  };

  return (
    <form
      className="mt-4 flex flex-wrap gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div
        className="relative min-w-0 flex-[1_1_200px] md:flex-[1_1_280px]"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Name the batter"
          aria-autocomplete="list"
          aria-expanded={offers.length > 0}
          aria-controls={`${id}-names`}
          aria-activedescendant={cursor >= 0 && offers[cursor] ? `${id}-${cursor}` : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Name the batter"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setCursor(-1);
            onType();
          }}
          onKeyDown={onKeyDown}
          className="min-h-12 w-full border-2 border-white bg-white px-3.5 text-lg font-semibold text-ink placeholder:text-quiet focus-visible:outline-marigold"
        />
        <ul
          id={`${id}-names`}
          role="listbox"
          aria-label="Names that fit"
          hidden={offers.length === 0}
          className="absolute top-full right-0 left-0 z-30 border-2 border-t-0 border-white bg-white text-ink"
        >
          {offers.map((b, i) => (
            <li
              key={b.player}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === cursor}
              // Keeps the box focused, so the list doesn't close before the click lands.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(b.name)}
              onPointerMove={() => setCursor(i)}
              className={`flex min-h-11 cursor-pointer items-center px-3.5 text-[17px] font-bold ${
                i === cursor ? "bg-pale" : ""
              }`}
            >
              {b.name}
            </li>
          ))}
        </ul>
      </div>
      <button
        type="submit"
        className="min-h-12 cursor-pointer border-2 border-marigold bg-marigold px-5 text-[17px] font-extrabold text-ink"
      >
        That&apos;s the one
      </button>
      {children}
    </form>
  );
}

function Yesterday({ knock, balls }: { knock: Knock; balls: readonly Ball[] }) {
  const { resolve } = usePlayerNames();
  const phone = usePhone();
  const name = resolve(knock.batter);
  return (
    <div className="mt-[26px] flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 pt-4 md:mt-[34px]" style={{ borderColor: PAPER.rule }}>
      <Link href={matchHref(knock)} className="link flex items-center gap-2.5 text-white">
        <Disc team={knock.team} size={40} season={knock.season} />
        <span className="text-[17px] leading-[1.3] font-bold">
          Yesterday: {name},
          <br />
          {scoreLine(knock)}
        </span>
      </Link>
      <div className="max-w-full min-w-0">
        <BallTape balls={balls} size={phone ? 18 : 17} gap={2} label={`${name} for ${teamCity(knock.team)}, ball by ball`} />
      </div>
    </div>
  );
}
