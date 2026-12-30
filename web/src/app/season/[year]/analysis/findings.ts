/**
 * The titles on the Analysis page. Each one says what a chart shows, and each
 * returns null when nothing stands out, so the sheet uses its plain name.
 */
import { listWords, numberWord } from "@/lib/format";
import { teamCity } from "@/lib/teams";
import {
  perOver,
  phaseValue,
  type BowlerPoint,
  type Grounds,
  type Homes,
  type Metric,
  type OverRuns,
  type Phase,
  type PhaseFilter,
  type PhaseTallies,
  type Reviews,
  type Rhythm,
  type Side,
  type Standings,
  type Subs,
  type Toss,
} from "./analysis-data";

const ORDINALS = [
  "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
  "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth",
  "eighteenth", "nineteenth",
];
export const overWord = (over: number) => (over === 20 ? "last" : ORDINALS[over - 1]);

/** "in the powerplay", "in the middle", "at the death". */
export const WHEN: Record<Phase, string> = {
  powerplay: "in the powerplay",
  middle: "in the middle",
  death: "at the death",
};

/** The one item with the highest score, or null when two share it. */
function clearBest<T>(list: T[], score: (item: T) => number, margin = 0.005): T | null {
  const [a, b] = [...list].sort((x, y) => score(y) - score(x));
  return a && (!b || score(a) - score(b) >= margin) ? a : null;
}

/** Who led the table at the end of the league, and since when. */
export function standingsFinding({ tables }: Standings): string | null {
  const last = tables[tables.length - 1];
  if (!last) return null;
  const leader = last.ranking[0].team;
  let from = tables.length - 1;
  while (from > 0 && tables[from - 1].ranking[0].team === leader) from--;
  if (from === 0) return `${teamCity(leader)} led from start to finish`;
  if (from === tables.length - 1) return `${teamCity(leader)} went top in the last league match`;
  return `${teamCity(leader)} went top in match ${tables[from].number} and stayed there`;
}

/** Runs an over between a team and the league before it is worth a title. */
const EDGE = 0.25;

/** Where one team was first, second, last or next to last. */
export function fingerprintFinding(p: PhaseTallies, team: string): string | null {
  const found: { size: number; text: string }[] = [];
  for (const side of ["batting", "bowling"] as const) {
    for (const phase of ["powerplay", "middle", "death"] as const) {
      const rate = (t: string) => {
        const x = p.tally(t, side, phase);
        return perOver(x.runs, x.balls);
      };
      // Best first: fastest with the bat, cheapest with the ball.
      const order = [...p.teams].sort((a, b) => (side === "batting" ? rate(b) - rate(a) : rate(a) - rate(b)));
      const at = order.indexOf(team);
      const last = order.length - 1;
      const size = Math.abs(rate(team) - p.league(side, phase));
      if (at < 0 || size < EDGE || !(at <= 1 || at >= last - 1)) continue;
      const near = [order[at - 1], order[at + 1]].filter(Boolean);
      if (near.some((t) => Math.abs(rate(t) - rate(team)) < 0.005)) continue;
      const me = teamCity(team);
      const good = side === "batting" ? "scored faster" : "bowled tighter";
      const bad = side === "batting" ? "slower" : "more expensive";
      const text =
        at === 0
          ? `Nobody ${good} than ${me} ${WHEN[phase]}`
          : at === 1
            ? `Only ${teamCity(order[0])} ${good} than ${me} ${WHEN[phase]}`
            : at === last
              ? `Nobody was ${bad} than ${me} ${WHEN[phase]}`
              : `Only ${teamCity(order[last])} were ${bad} than ${me} ${WHEN[phase]}`;
      found.push({ size, text });
    }
  }
  return clearBest(found, (f) => f.size, 0)?.text ?? null;
}

/** The number of runs an over most often went for, both innings together. */
export function overRunsFinding(rows: OverRuns[], team: string | null, over: boolean): string | null {
  if (rows.length < 100) return null;
  const counts = new Map<number, number>();
  for (const r of rows) counts.set(r.runs, (counts.get(r.runs) ?? 0) + 1);
  const most = Math.max(...counts.values());
  const top = [...counts.keys()].filter((k) => counts.get(k) === most).sort((a, b) => a - b);
  if (top.length > 2) return null;
  const be = over ? "was" : "is";
  const runs = listWords(top.map((n) => numberWord(n)));
  const cap = runs[0].toUpperCase() + runs.slice(1);
  const city = teamCity(team);
  const whose = team ? `${city}'${city.endsWith("s") ? "" : "s"}` : "the";
  if (top.length === 2) return `${cap} runs ${over ? "were" : "are"} ${whose} most common overs`;
  return `${cap} ${top[0] === 1 ? "run" : "runs"} ${be} ${whose} most common over`;
}

/** The fastest over any team averaged, from at least five innings. */
export function rhythmFinding(r: Rhythm): string | null {
  let best: { team: string; over: number; average: number } | null = null;
  for (const team of r.teams) {
    for (let over = 1; over <= 20; over++) {
      const c = r.cell(team, over);
      if (c && c.matches >= 5 && (!best || c.average > best.average)) {
        best = { team, over, average: c.average };
      }
    }
  }
  return best
    ? `${teamCity(best.team)} averaged ${best.average.toFixed(1)} in the ${overWord(best.over)} over`
    : null;
}

export function phaseFinding(p: PhaseTallies, side: Side, metric: Metric): string | null {
  if (metric === "rate") {
    const flip = side === "batting" ? 1 : -1;
    const best = (phase: Phase) => clearBest(p.teams, (t) => flip * phaseValue(p.tally(t, side, phase), "rate"));
    const [start, end] = [best("powerplay"), best("death")];
    const word = side === "batting" ? "quickest" : "tightest";
    if (!start || !end) return null;
    return start === end
      ? `${teamCity(start)} were ${word} early on and at the end`
      : `${teamCity(start)} were ${word} early on, ${teamCity(end)} at the end`;
  }
  const total = (t: string) =>
    (["powerplay", "middle", "death"] as const).reduce((n, ph) => n + phaseValue(p.tally(t, side, ph), metric), 0);
  const most = clearBest(p.teams, total, 1);
  if (!most) return null;
  const what = {
    batting: { wickets: "lost the most wickets", boundaries: "hit the most boundaries", dots: "faced the most dot balls" },
    bowling: { wickets: "took the most wickets", boundaries: "gave away the most boundaries", dots: "bowled the most dot balls" },
  }[side][metric];
  return `${teamCity(most)} ${what}, ${total(most).toLocaleString("en-US")}`;
}

/**
 * The round economy that splits the bowlers in half: a whole number if one
 * does, then a half such as 8.5.
 */
export function bowlersFinding(points: BowlerPoint[], phase: PhaseFilter): string | null {
  if (points.length < 20) return null;
  const share = (n: number) => points.filter((p) => p.economy > n).length / points.length;
  const middle = points[points.length >> 1].economy;
  const [low, high] = [Math.floor(middle), Math.ceil(middle)];
  const when = phase === "all" ? "" : ` ${WHEN[phase]}`;
  const half = [low, high, low + 0.5].find((n) => Math.abs(share(n) - 0.5) <= 0.03);
  if (half != null) {
    return `Half the bowlers went for over ${Number.isInteger(half) ? numberWord(half) : half} an over${when}`;
  }
  return share(low) > 0.5 && share(low) <= 0.65
    ? `More than half the bowlers went for over ${numberWord(low)} an over${when}`
    : null;
}

/** The most lopsided ground, from at least five matches with a winner. */
export function groundsFinding({ grounds }: Grounds): string | null {
  const list = grounds
    .map((g) => {
      const played = g.chased + g.defended;
      const won = Math.max(g.chased, g.defended);
      return { g, played, won, share: played ? won / played : 0 };
    })
    .filter((x) => x.played >= 5 && x.share >= 0.7);
  const best = clearBest(list, (x) => x.share * 1000 + x.played, 0.5);
  if (!best) return null;
  const { g, played, won } = best;
  const who = g.chased > g.defended ? "Teams chasing" : "Teams batting first";
  const alone = grounds.filter((x) => x.city === g.city).length === 1;
  const where = alone && g.city ? `in ${g.city}` : `at ${g.name}`;
  return `${who} won ${won === played ? `all ${numberWord(won)}` : `${numberWord(won)} of ${numberWord(played)}`} ${where}`;
}

export function tossFinding(t: Toss): string | null {
  const all = t.bat + t.field;
  if (!all) return null;
  if (t.bat === t.field) return "As many captains chose to bat as to field";
  return `${Math.max(t.bat, t.field)} of ${all} captains chose to ${t.bat > t.field ? "bat" : "field"}`;
}

export function tossResultFinding(t: Toss): string | null {
  const all = t.won + t.lost;
  return all ? `Toss winners won ${t.won} of ${all} matches` : null;
}

export function homeFinding(h: Homes): string | null {
  if (h.neutral || h.homeWins + h.awayWins === 0) return null;
  return h.homeWins === h.awayWins
    ? `Home and away teams won ${h.homeWins} each`
    : h.homeWins > h.awayWins
      ? `Home teams won ${h.homeWins}, away teams won ${h.awayWins}`
      : `Away teams won ${h.awayWins}, home teams won ${h.homeWins}`;
}

/** A team that travelled better than it hosted, or the best record at home. */
export function teamHomeFinding(h: Homes): string | null {
  if (h.neutral) return null;
  const roamer = clearBest(h.teams, (t) => t.away.won - t.home.won, 1);
  if (roamer && roamer.away.won - roamer.home.won >= 3) {
    return `${teamCity(roamer.team)} won more away than at home`;
  }
  const most = Math.max(...h.teams.map((t) => t.home.won));
  const best = h.teams.filter((t) => t.home.won === most);
  if (most < 4 || best.length > 2 || best.some((t) => t.home.played !== best[0].home.played)) return null;
  const { won, played } = best[0].home;
  return `${listWords(best.map((t) => teamCity(t.team)))} won ${won === played ? `all ${numberWord(won)}` : `${numberWord(won)} of ${numberWord(played)}`} at home`;
}

/** The side whose reviews paid off most often, from at least eight. */
export function reviewsFinding({ teams }: Reviews): string | null {
  const list = teams.filter((t) => t.total >= 8 && t.counts.Overturned > 0);
  const top = Math.max(...list.map((t) => t.share));
  const best = list.filter((t) => t.share === top);
  if (!best.length || best.length > 2) return null;
  const { counts, total } = best[0];
  if (best.length === 2 && best[1].total !== total) return null;
  const n = counts.Overturned;
  const share =
    n * 2 === total ? "half of" : n * 3 === total ? "a third of" : n * 4 === total ? "a quarter of" : null;
  const who = listWords(best.map((t) => teamCity(t.name)));
  const each = best.length === 2 ? " each" : "";
  return share ? `${who}${each} got ${share} their reviews right` : `${who}${each} got ${n} of ${total} reviews right`;
}

export function subsFinding(s: Subs): string | null {
  return s.firstBallOfChase >= 10
    ? `${s.firstBallOfChase} of ${s.total} came on for the first ball of the chase`
    : null;
}

/* ── What a team is like, for the panel under the fingerprint ──────────── */

export type Portrait = {
  headline: string;
  tags: { label: string; color: "teal" | "red" | "ink" }[];
  text: string;
};

/** A quarter of a run an over from the league average is worth a mention. */
const EDGE_TO_MENTION = 0.25;
/** The best phase has to beat the next one by this to be a team's calling card. */
const CLEAR_OF_NEXT = 0.3;

const PHASE_LABEL: Record<Phase, string> = {
  powerplay: "Powerplay",
  middle: "Middle-overs",
  death: "Death-overs",
};
const PHASE_WHEN: Record<Phase, string> = { ...WHEN, middle: "in the middle overs" };

/** How one side of a team's game compares with the league, phase by phase. */
function look(p: PhaseTallies, team: string, side: Side) {
  const list = (["powerplay", "middle", "death"] as const)
    .map((phase) => {
      const { runs, balls } = p.tally(team, side, phase);
      const rate = perOver(runs, balls);
      const gap = rate - p.league(side, phase);
      // Above zero is good: more runs with the bat, fewer with the ball.
      return { phase, rate, edge: side === "batting" ? gap : -gap };
    })
    .sort((a, b) => b.edge - a.edge);
  const mean = (list[0].edge + list[1].edge + list[2].edge) / 3;
  const [best, next, worst] = list;
  const weak = mean < -EDGE_TO_MENTION;
  const card = best.edge > EDGE_TO_MENTION && best.edge - next.edge > CLEAR_OF_NEXT;
  // The sentence backs up the headline, so a weak side is told by its worst
  // phase unless one phase really was its strength.
  const good = card || (!weak && best.edge > EDGE_TO_MENTION);
  return {
    best,
    strong: mean > EDGE_TO_MENTION,
    throughout: worst.edge > 0,
    weak,
    card,
    good,
    told: good ? best : weak ? worst : null,
    furthest: -worst.edge > best.edge ? worst : best,
  };
}

type Look = ReturnType<typeof look>;

function headlineOf(bat: Look, bowl: Look): string {
  const batWhen = PHASE_WHEN[bat.best.phase];
  const bowlWhen = PHASE_WHEN[bowl.best.phase];
  const span = (all: boolean) => (all ? "all the way through" : "overall");
  if (bat.good && bowl.good && bat.best.phase === bowl.best.phase) return `Good with bat and ball ${batWhen}`;
  if (bat.card && bowl.card) return `Good with the bat ${batWhen} and the ball ${bowlWhen}`;
  if (bat.card) return `Good with the bat ${batWhen}${bowl.weak ? ", expensive with the ball" : ""}`;
  if (bowl.card) return `Good with the ball ${bowlWhen}${bat.weak ? ", short of runs" : ""}`;
  if (bat.strong && bowl.strong) return `Good with bat and ball ${span(bat.throughout && bowl.throughout)}`;
  if (bat.weak && bowl.weak) return "Below average with bat and ball";
  if (bat.strong) return `Good with the bat ${span(bat.throughout)}`;
  if (bowl.strong) return `Good with the ball ${span(bowl.throughout)}`;
  if (bat.weak) return "Short of runs";
  if (bowl.weak) return "Expensive with the ball";
  return "Close to average in most phases";
}

export function describeTeam(p: PhaseTallies, team: string): Portrait {
  const [bat, bowl] = [look(p, team, "batting"), look(p, team, "bowling")];
  const city = teamCity(team);

  const tags: Portrait["tags"] = [];
  if (bat.card) tags.push({ label: `${PHASE_LABEL[bat.best.phase]} batting threat`, color: "teal" });
  else if (bat.strong) tags.push({ label: "Strong batting", color: "teal" });
  else if (bat.weak) tags.push({ label: "Weak batting", color: "red" });
  if (bowl.card) tags.push({ label: `${PHASE_LABEL[bowl.best.phase]} bowling threat`, color: "teal" });
  else if (bowl.strong) tags.push({ label: "Strong bowling", color: "teal" });
  else if (bowl.weak) tags.push({ label: "Expensive bowling", color: "red" });
  if (bat.strong && bowl.strong) tags.push({ label: "Good at both", color: "ink" });
  else if (bat.strong && bowl.weak) tags.push({ label: "Relied on the batting", color: "ink" });
  else if (bowl.strong && bat.weak) tags.push({ label: "Relied on the bowling", color: "ink" });

  const headline = headlineOf(bat, bowl);
  const said: string[] = [];
  let [b, w] = [bat.told, bowl.told];
  if (!b && !w) {
    // Nothing to praise or blame, so give the one figure furthest from average.
    if (Math.abs(bat.furthest.edge) >= Math.abs(bowl.furthest.edge)) b = bat.furthest;
    else w = bowl.furthest;
  }
  if (b) {
    said.push(
      `${city} scored ${b.rate.toFixed(2)} an over ${WHEN[b.phase]}, ${Math.abs(b.edge).toFixed(2)} ${b.edge > 0 ? "above" : "below"} the league average.`,
    );
  }
  if (w) {
    const gap = `${Math.abs(w.edge).toFixed(2)} ${w.edge > 0 ? "better" : "worse"} than average`;
    said.push(
      !b
        ? `${city} gave away ${w.rate.toFixed(2)} an over ${WHEN[w.phase]}, which is ${gap}.`
        : b.phase === w.phase
          ? `They gave away ${w.rate.toFixed(2)}, which is ${gap}.`
          : `They gave away ${w.rate.toFixed(2)} ${WHEN[w.phase]}, which is ${gap}.`,
    );
  }
  return { headline, tags, text: said.join(" ") };
}
