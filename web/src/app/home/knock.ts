/**
 * "Whose knock is this?": the rules of the daily game, with no React in them.
 * The same day gives everyone the same innings.
 */
import { formatDate, numberWord, ordinal, plural } from "@/lib/format";
import type { Ball } from "@/lib/palette";
import { teamCity } from "@/lib/teams";
import { venueCity } from "@/lib/venues";
import { shuffled, wrap } from "./deal";
import { dayNumber } from "./season-dates";

/**
 * The pool. An innings must be long enough to guess from, good enough to
 * remember, and by someone with enough IPL runs to be known.
 *
 * `until` is the last season used. It is fixed on purpose: moving it deals a
 * new order, so raise it on a quiet day, once a season is over.
 */
export const KNOCK_RULES = { until: 2026, balls: 30, runs: 60, careerRuns: 2000 } as const;

/** Balls shown before the first guess. */
export const OPENING_BALLS = 10;
/** The day the first innings of the order was shown. */
const FIRST_DAY = "2026-12-28";
/** The same batter never comes back within this many days. */
const SAME_BATTER_GAP = 14;

export type Knock = {
  season: number;
  match_number: number;
  innings: number;
  team: string;
  batter: string;
  runs: number;
  balls: number;
  not_out: boolean;
  cricsheet_match_id: number | null;
  date: string;
  venue: string;
  team_1: string;
  team_2: string;
  team_1_score: string | null;
  winner: string | null;
  result: string | null;
  win_by_runs: number;
  win_by_wickets: number;
  match_stage: string;
  shortened: boolean;
};

export const KNOCK_POOL_SQL = `
  WITH known AS (
    SELECT batter FROM batting_scorecard WHERE season <= ${KNOCK_RULES.until}
     GROUP BY batter HAVING SUM(runs) >= ${KNOCK_RULES.careerRuns}
  )
  SELECT CAST(b.season AS BIGINT) AS season, CAST(b.match_number AS BIGINT) AS match_number,
         CAST(b.innings AS BIGINT) AS innings, b.team, b.batter,
         CAST(b.runs AS BIGINT) AS runs, CAST(b.balls AS BIGINT) AS balls,
         COALESCE(b.dismissal, 'not out') = 'not out' OR b.dismissal LIKE 'retired hurt%' AS not_out,
         CAST(m.cricsheet_match_id AS BIGINT) AS cricsheet_match_id, m.date, m.venue,
         m.team_1, m.team_2, m.team_1_score, m.winner, m.result,
         CAST(COALESCE(m.win_by_runs, 0) AS BIGINT) AS win_by_runs,
         CAST(COALESCE(m.win_by_wickets, 0) AS BIGINT) AS win_by_wickets, m.match_stage,
         m.method IS NOT NULL OR COALESCE(m.target_overs, 20) < 20 AS shortened
    FROM batting_scorecard b
    JOIN known USING (batter)
    JOIN matches m USING (season, match_number)
   WHERE b.season <= ${KNOCK_RULES.until} AND b.balls >= ${KNOCK_RULES.balls}
     AND b.runs >= ${KNOCK_RULES.runs} AND m.match_stage <> 'league_replayed'
   ORDER BY b.season, b.match_number, b.innings, b.batter`;

export function knockKey(k: Knock): string {
  return `${k.season}-${k.match_number}-${k.innings}-${k.batter}`;
}

/**
 * The whole pool in the order it is played. Shuffled by hash, then spread out
 * so a batter doesn't return within two weeks and two innings from the same
 * match don't fall on consecutive days.
 */
export function knockOrder(pool: readonly Knock[]): Knock[] {
  const waiting = shuffled(pool, knockKey);
  const left = new Map<string, number>();
  for (const k of waiting) left.set(k.batter, (left.get(k.batter) ?? 0) + 1);
  const order: Knock[] = [];
  while (waiting.length > 0) {
    const lately = new Set(order.slice(-SAME_BATTER_GAP).map((k) => k.batter));
    const last = order[order.length - 1];
    const fits = (k: Knock) =>
      !lately.has(k.batter) &&
      !(last && last.season === k.season && last.match_number === k.match_number);
    // Someone with a lot of innings left has to go now, or they would all
    // bunch up at the end.
    const urgent = waiting.findIndex(
      (k) => fits(k) && (left.get(k.batter) ?? 0) * (SAME_BATTER_GAP + 2) > waiting.length,
    );
    const next = urgent >= 0 ? urgent : waiting.findIndex(fits);
    const [k] = waiting.splice(Math.max(0, next), 1);
    left.set(k.batter, (left.get(k.batter) ?? 1) - 1);
    order.push(k);
  }
  return order;
}

export function knockOn(order: readonly Knock[], iso: string): Knock | null {
  if (order.length === 0) return null;
  return order[wrap(dayNumber(iso) - dayNumber(FIRST_DAY), order.length)];
}

/* ── Ball by ball ──────────────────────────────────────────────────────── */

export type Delivery = {
  season: number;
  match_number: number;
  innings: number;
  over: number;
  batter: string;
  non_striker: string;
  batter_runs: number;
  total_runs: number;
  is_wide: boolean;
  wicket_kind: string | null;
  player_out: string | null;
};

/** Every ball of the innings the given knocks belong to, in order. */
export function deliveriesSql(knocks: readonly Knock[]): string {
  const where = knocks
    .map((k) => `(season = ${k.season} AND match_number = ${k.match_number} AND innings = ${k.innings})`)
    .join(" OR ");
  // An extra carries the number of the ball that is then bowled again, so it
  // sorts just before it.
  return `
    SELECT CAST(season AS BIGINT) AS season, CAST(match_number AS BIGINT) AS match_number,
           CAST(innings AS BIGINT) AS innings, CAST(over AS BIGINT) AS over, batter, non_striker,
           CAST(batter_runs AS BIGINT) AS batter_runs, CAST(total_runs AS BIGINT) AS total_runs,
           COALESCE(wides, 0) > 0 AS is_wide, wicket_kind, player_out
      FROM ball_by_ball
     WHERE ${where || "FALSE"}
     ORDER BY season, match_number, innings, over, CAST(SPLIT_PART(ball, '.', 1) AS INTEGER),
              CASE WHEN COALESCE(wides, 0) > 0 OR COALESCE(noballs, 0) > 0 THEN 0 ELSE 1 END`;
}

export function deliveriesOf(all: readonly Delivery[], k: Knock): Delivery[] {
  return all.filter(
    (d) => d.season === k.season && d.match_number === k.match_number && d.innings === k.innings,
  );
}

/** The balls the batter faced. Wides aren't faced, no-balls are. */
export function ballsFaced(innings: readonly Delivery[], batter: string): Ball[] {
  return innings
    .filter((d) => d.batter === batter && !d.is_wide)
    .map((d) =>
      d.player_out === batter && d.wicket_kind !== "retired hurt"
        ? "W"
        : (String(d.batter_runs) as Ball),
    );
}

/** The score when the batter came in, and the over it happened in. */
export function arrival(innings: readonly Delivery[], batter: string) {
  let runs = 0;
  let wickets = 0;
  const seen = new Set<string>();
  for (const d of innings) {
    seen.add(d.batter).add(d.non_striker);
    if (d.batter === batter || d.non_striker === batter) {
      return { runs, wickets, over: d.over, position: seen.size <= 2 ? 1 : seen.size };
    }
    runs += d.total_runs;
    if (d.wicket_kind && d.wicket_kind !== "retired hurt") wickets += 1;
  }
  return null;
}

/* ── Clues ─────────────────────────────────────────────────────────────── */

/**
 * Every innings that had `runs` after ten balls: how many there were, how many
 * batters played them, who went on to make the most, and the most by anybody else.
 */
export type StartRow = {
  runs: number;
  innings: number;
  batters: number;
  best_by: string;
  best: number;
  next_best: number | null;
};

export const STARTS_SQL = `
  WITH starts AS (
    SELECT batter, SUM(batter_runs) AS made,
           LIST_SUM(ARG_MIN(
             batter_runs,
             over * 100 + CAST(SPLIT_PART(ball, '.', 1) AS INTEGER) * 10 + CASE WHEN COALESCE(noballs, 0) > 0 THEN 0 ELSE 1 END,
             ${OPENING_BALLS}
           )) AS runs
      FROM ball_by_ball WHERE COALESCE(wides, 0) = 0
     GROUP BY season, match_number, innings, batter HAVING COUNT(*) >= ${OPENING_BALLS}
  ), by_batter AS (
    SELECT runs, batter, COUNT(*) AS innings, MAX(made) AS made,
           ROW_NUMBER() OVER (PARTITION BY runs ORDER BY MAX(made) DESC, batter) AS seat
      FROM starts GROUP BY runs, batter
  )
  SELECT CAST(runs AS BIGINT) AS runs, CAST(SUM(innings) AS BIGINT) AS innings, CAST(COUNT(*) AS BIGINT) AS batters,
         MAX(batter) FILTER (WHERE seat = 1) AS best_by,
         CAST(MAX(made) FILTER (WHERE seat = 1) AS BIGINT) AS best,
         CAST(MAX(made) FILTER (WHERE seat = 2) AS BIGINT) AS next_best
    FROM by_batter GROUP BY runs ORDER BY runs`;

const OVER_WORDS = [
  "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
  "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth",
  "eighteenth", "nineteenth", "last",
];
const overWord = (over: number) => OVER_WORDS[over - 1] ?? ordinal(over);

/** A start is worth a sentence when this few have gone further. */
const RARE_START = 60;

/** Knockout matches: how a clue names them, and how the answer does. */
const STAGES: Record<string, { clue: string; answer: (season: number) => string }> = {
  final: { clue: "a final", answer: (y) => `in the ${y} final` },
  "semi final": { clue: "a semi-final", answer: (y) => `in a ${y} semi-final` },
  "qualifier 1": { clue: "a playoff", answer: (y) => `in Qualifier 1 in ${y}` },
  "qualifier 2": { clue: "a playoff", answer: (y) => `in Qualifier 2 in ${y}` },
  eliminator: { clue: "a playoff", answer: (y) => `in the ${y} Eliminator` },
  "elimination final": { clue: "a playoff", answer: (y) => `in the ${y} Eliminator` },
  "3rd place play-off": { clue: "a match for third place", answer: (y) => `in the ${y} third-place match` },
};

export type Clue = { at: number; text: string };

/** Runs off the first ten balls. */
const startOf = (balls: readonly Ball[]) =>
  balls.slice(0, OPENING_BALLS).reduce((sum, b) => sum + (b === "W" ? 0 : Number(b)), 0);

function rareStart(balls: readonly Ball[], starts: readonly StartRow[]): string {
  const total = startOf(balls);
  if (starts.length === 0) return "";
  const slower = starts.filter((s) => s.runs < total).reduce((n, s) => n + s.innings, 0);
  const faster = starts.filter((s) => s.runs > total).reduce((n, s) => n + s.innings, 0);
  if (total === 0) {
    const batters = starts.find((s) => s.runs === 0)?.batters ?? 0;
    return batters > 1 && batters <= RARE_START
      ? `Only ${numberWord(batters)} batters have ever started an IPL innings with ten dots.`
      : "";
  }
  if (faster === 0) return "Nobody has ever had more runs after ten balls of an IPL innings.";
  if (faster === 1) return "Only one IPL innings has ever had more runs after ten balls.";
  if (faster <= RARE_START) return `Only ${numberWord(faster)} IPL innings have had more runs after ten balls.`;
  if (slower > 1 && slower <= RARE_START) {
    return `Only ${numberWord(slower)} IPL innings have had fewer runs after ten balls.`;
  }
  return "";
}

/** True hints that get easier. None of them holds a player's name. */
export function cluesFor(
  k: Knock,
  innings: readonly Delivery[],
  starts: readonly StartRow[],
  hand: string | null,
): Clue[] {
  const balls = ballsFaced(innings, k.batter);
  const came = arrival(innings, k.batter);
  const handed = hand === "LHB" ? "left-handed" : hand === "RHB" ? "right-handed" : null;

  const who = handed ? `They bat ${handed} and` : "They";
  const entrance =
    !came || came.position <= 2
      ? `${who} opened the innings.`
      : `${who} came in at number ${numberWord(came.position)}, with the score on ${came.runs} for ${came.wickets} in the ${overWord(came.over)} over.`;

  const stage = STAGES[k.match_stage.toLowerCase()];
  const city = venueCity(k.venue);
  const won = k.winner === k.team;
  const occasion = stage
    ? `It was ${stage.clue}.`
    : `It was a league match${city ? ` in ${city}` : ""}, and ${
        k.winner
          ? `their team ${won ? "won" : "lost"}`
          : (k.result ?? "").toLowerCase() === "tie"
            ? "it finished level"
            : "there was no result"
      }.`;

  const opponent = teamCity(k.team === k.team_1 ? k.team_2 : k.team_1);
  const target = Number((k.team_1_score ?? "").split("/")[0]) + 1;
  const sides =
    k.innings === 1
      ? `${teamCity(k.team)} were batting first against ${opponent}.`
      : k.shortened || !(target > 1)
        ? `${teamCity(k.team)} were batting second against ${opponent}.`
        : `${teamCity(k.team)} were chasing ${target}.`;

  const list: Clue[] = [
    { at: 10, text: rareStart(balls, starts) || entrance },
    { at: 20, text: occasion },
    { at: 30, text: sides },
    { at: 40, text: `The season was ${k.season}.` },
  ];
  // A clue that would come after the last ball arrives with it instead.
  const due = new Map<number, string>();
  for (const c of list) {
    const at = Math.min(c.at, balls.length);
    due.set(at, [due.get(at), c.text].filter(Boolean).join(" "));
  }
  return [...due].map(([at, text]) => ({ at, text }));
}

/* ── The answer ────────────────────────────────────────────────────────── */

export function scoreLine(k: Knock): string {
  return `${k.runs}${k.not_out ? " not out" : ""} off ${k.balls}`;
}

/**
 * "Made 117 not out off 57 and won Chennai the 2018 final. Nobody else who
 * started with ten dots got past 30." Other matches name the opponent:
 * "Made 62 off 32 for Chennai, who beat Bengaluru by 27 runs on 22 April 2015."
 */
export function resultLine(k: Knock, balls: readonly Ball[], starts: readonly StartRow[]): string {
  const dots = startOf(balls) === 0 ? starts.find((s) => s.runs === 0) : undefined;
  const alone =
    dots && dots.best_by === k.batter && dots.best === k.runs && dots.next_best !== null
      ? ` Nobody else who started with ten dots got past ${dots.next_best}.`
      : "";
  return `${matchLine(k)}${alone}`;
}

function matchLine(k: Knock): string {
  const opponent = teamCity(k.team === k.team_1 ? k.team_2 : k.team_1);
  const margin = k.win_by_runs
    ? ` by ${plural(k.win_by_runs, "run")}`
    : k.win_by_wickets
      ? ` by ${plural(k.win_by_wickets, "wicket")}`
      : "";
  const when = STAGES[k.match_stage.toLowerCase()]?.answer(k.season) ?? `on ${formatDate(k.date)}`;
  if (k.match_stage.toLowerCase() === "final" && k.winner === k.team) {
    return `Made ${scoreLine(k)} and won ${teamCity(k.team)} the ${k.season} final.`;
  }
  const made = `Made ${scoreLine(k)} for ${teamCity(k.team)}`;
  if (k.winner) {
    return `${made}, who ${k.winner === k.team ? "beat" : "lost to"} ${opponent}${margin} ${when}.`;
  }
  return (k.result ?? "").toLowerCase() === "tie"
    ? `${made}, who tied with ${opponent} ${when}.`
    : `${made} against ${opponent} ${when}. There was no result.`;
}

const EMOJI: Record<Ball, string> = {
  "0": "⬜", "1": "🟦", "2": "🟦", "3": "🟦", "5": "🟦",
  "4": "🟩", "6": "🟨", W: "🟥", w: "⬜", n: "⬜",
};

/** What "Copy your strip" copies. The name is left out so others can play. */
export function stripText(iso: string, seen: readonly Ball[], total: number, shown: boolean, site: string): string {
  const rows: string[] = [];
  for (let i = 0; i < seen.length; i += 10) {
    rows.push(seen.slice(i, i + 10).map((b) => EMOJI[b]).join(""));
  }
  const how = shown
    ? "This one beat me."
    : seen.length === total
      ? `I needed all ${total} balls.`
      : `I got it in ${seen.length} balls.`;
  return [`Whose knock is this? ${formatDate(iso)}`, how, ...rows, site].join("\n");
}

/* ── Guesses ───────────────────────────────────────────────────────────── */

export type BatterName = {
  /** The name used in the data and in addresses. */
  player: string;
  name: string;
  full_name: string | null;
  hand: string | null;
  runs: number;
};

export const BATTERS_SQL = `
  SELECT c.player, COALESCE(m.display_name, c.player) AS name, m.full_name, m.batting_hand AS hand,
         CAST(c.runs AS BIGINT) AS runs
    FROM player_career_bat c
    LEFT JOIN (
      SELECT COALESCE(registry_name, unique_name) AS player, ANY_VALUE(display_name) AS display_name,
             ANY_VALUE(full_name) AS full_name, ANY_VALUE(batting_hand) AS batting_hand
        FROM players_meta GROUP BY 1
    ) m USING (player)
   ORDER BY c.runs DESC, c.player`;

/** Lower case, no accents, no full stops: "A.B. de Villiérs" is "ab de villiers". */
export function plainName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(\d\)/g, "")
    .replace(/[.'\u2019`]/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim();
}

/** Letters to add, drop, change or swap to turn one word into the other. */
function slips(a: string, b: string): number {
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        next[j] = Math.min(next[j], before[j - 2] + 1);
      }
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

const allowed = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

type Known = BatterName & { forms: { words: string[]; joined: string }[] };

function withForms(b: BatterName): Known {
  const forms = [...new Set([b.name, b.player, b.full_name ?? ""].map(plainName))]
    .filter(Boolean)
    .map((f) => ({ words: f.split(" "), joined: f.replaceAll(" ", "") }));
  return { ...b, forms };
}

const isSurname = (b: Known, words: string[]) =>
  b.forms.some((f) => f.words.slice(-words.length).join(" ") === words.join(" "));

export type Guess =
  | { kind: "one"; player: string }
  /** Several well-known batters fit, so ask for a first name. */
  | { kind: "several" }
  | { kind: "nobody" };

/**
 * Works out who a typed name means. A surname or first name is enough when
 * only one batter in the game fits it, and small slips in spelling are fine.
 */
export function readGuess(text: string, batters: readonly BatterName[], inGame: ReadonlySet<string>): Guess {
  const typed = plainName(text);
  if (!typed) return { kind: "nobody" };
  const words = typed.split(" ");
  const joined = words.join("");
  const known = batters.map(withForms);

  const wordFits = (word: string, target: string) =>
    word === target || (word.length === 1 && target.startsWith(word));
  const tests: ((b: Known) => number | null)[] = [
    // The whole name, with or without its spaces.
    (b) => ([b.name, b.full_name ?? ""].some((n) => plainName(n).replaceAll(" ", "") === joined) ? 0 : null),
    // Part of the name: "Kohli", "V Kohli", "Virat".
    (b) => (b.forms.some((f) => words.every((w) => f.words.some((t) => wordFits(w, t)))) ? 0 : null),
    // The start of a name: "Surya".
    (b) =>
      b.forms.some((f) => words.every((w) => w.length > 2 && f.words.some((t) => t.startsWith(w)))) ? 0 : null,
    // The whole name or part of it, with a slip or two.
    (b) => {
      let best: number | null = null;
      for (const f of b.forms) {
        const whole = slips(joined, f.joined);
        if (whole <= allowed(f.joined.length)) best = Math.min(best ?? 99, whole);
        // A surname typed as one word: "deviliers".
        for (let i = 1; i < f.words.length; i++) {
          const tail = f.words.slice(i).join("");
          const d = slips(joined, tail);
          if (d <= allowed(tail.length)) best = Math.min(best ?? 99, d);
        }
        let sum = 0;
        for (const w of words) {
          const d = Math.min(
            ...f.words.map((t) => (wordFits(w, t) ? 0 : slips(w, t) <= allowed(t.length) ? slips(w, t) : 99)),
          );
          sum += d;
        }
        if (sum < 99) best = Math.min(best ?? 99, sum);
      }
      return best;
    },
  ];

  for (const test of tests) {
    const hits = known.map((b) => ({ b, score: test(b) })).filter((h) => h.score !== null);
    if (hits.length === 0) continue;
    const least = Math.min(...hits.map((h) => h.score as number));
    const near = hits.filter((h) => h.score === least).map((h) => h.b);
    if (near.length === 1) return { kind: "one", player: near[0].player };
    // The answer is always one of the well-known batters, so they go first,
    // and a surname beats a first name: "Rahul" is KL Rahul, not Rahul Dravid.
    const famous = near.filter((b) => inGame.has(b.player));
    if (famous.length === 1) return { kind: "one", player: famous[0].player };
    const bySurname = famous.filter((b) => isSurname(b, words));
    if (bySurname.length === 1) return { kind: "one", player: bySurname[0].player };
    return { kind: "several" };
  }
  return { kind: "nobody" };
}

/** Names to offer while typing, the biggest run-scorers first. */
export function suggest(text: string, batters: readonly BatterName[], limit = 6): BatterName[] {
  const words = plainName(text).split(" ").filter(Boolean);
  if (words.join("").length < 2) return [];
  return batters
    .filter((b) =>
      [b.name, b.player].some((n) => {
        const parts = plainName(n).split(" ");
        return words.every((w) => parts.some((p) => p.startsWith(w)));
      }),
    )
    .slice(0, limit);
}
