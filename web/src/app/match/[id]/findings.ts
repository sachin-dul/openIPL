/**
 * Titles and small lines that say what happened, each from a rule with a
 * minimum. When nothing qualifies a function returns null and the page uses
 * the plain name. Nothing here is written for one match.
 */
import { ballsToOvers, listWords, numberWord, ordinal, plural } from "@/lib/format";
import { canonicalTeam, teamCity } from "@/lib/teams";
import { neededInLastOver, SPOT_MINIMUM, type Chase, type LastOverHistory, type Spot } from "./chases";
import {
  isLegal,
  isOut,
  type Innings,
  type MatchInfo,
  type OverSummary,
  parseScore,
  type SeasonMatch,
  type SuperOverSide,
} from "./match-data";

const ORDINAL_WORDS = [
  "", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
];

/** "second", then "11th" once the words get long. */
export function ordinalWord(n: number): string {
  return ORDINAL_WORDS[n] ?? ordinal(n);
}

/** "20 overs", "1 over", "17.2 overs" */
export function oversText(balls: number): string {
  return `${ballsToOvers(balls)} ${balls === 6 ? "over" : "overs"}`;
}

/** Runs for each over bowled, counting 17.4 as 17 overs and 4 balls. "10.2", "7.75" */
export function runRate(runs: number, balls: number): string {
  return String(Number(((runs * 6) / balls).toFixed(2)));
}

export const sameTeam = (a: string | null, b: string) => a != null && canonicalTeam(a) === canonicalTeam(b);

/** Overs each side was given, when it was the same for both. */
export function oversASide(m: MatchInfo): number | null {
  const length = m.target_overs;
  if (length == null) return null;
  if (!m.method) return length;
  return (m.team_1_overs ?? 0) <= length ? length : null;
}

/** "11 a side" or "15 for the chase", or null for an ordinary match. */
export function shortenedTo(m: MatchInfo): string | null {
  const length = m.target_overs;
  if (length == null || length >= 20) return null;
  return oversASide(m) != null ? `${length} a side` : `${length} for the chase`;
}

/* ── The bill ──────────────────────────────────────────────────────────── */

/** One line of context under the result, or null when there's nothing to add. */
export function billLine(
  m: MatchInfo,
  innings: readonly [Innings, Innings],
  chase: Chase | null,
  rounds: readonly SuperOverSide[][],
  season: readonly SeasonMatch[],
): string | null {
  const [first, second] = innings;
  if (!m.winner) {
    if (first.balls.length === 0) return null;
    if ((m.result ?? "").toLowerCase() === "tie") {
      if (rounds.length > 1) return `It took ${numberWord(rounds.length)} super overs to settle it`;
      const [a, b] = rounds[0] ?? [];
      return a && b && a.runs === b.runs
        ? "The super over was level too, so it went to boundaries"
        : `Both teams finished on ${first.runs}`;
    }
    const replayed = (m.match_stage ?? "") === "league_replayed";
    const when =
      second.balls.length > 0
        ? `Called off ${oversText(second.legalBalls)} into ${teamCity(m.team_2)}'s chase`
        : first.legalBalls >= (m.target_overs ?? 20) * 6
          ? `Called off before ${teamCity(m.team_2)} could bat`
          : `Called off after ${oversText(first.legalBalls)}`;
    return replayed ? when : `${when}, and both teams got a point`;
  }

  const chased = sameTeam(m.winner, m.team_2);
  if (m.method) {
    if (!chased) return "The margin was worked out by the D/L method";
    return m.win_by_runs
      ? "They were ahead of the D/L target when play stopped"
      : "The D/L method changed the target";
  }
  if (m.target_overs != null && m.target_overs < 20) {
    return `Cut to ${m.target_overs} overs a side`;
  }
  if (!chase) return null;

  const loser = teamCity(chased ? m.team_1 : m.team_2);
  if (chased && chase.end.left === 0) return "off the last ball";
  if (chased && chase.end.left <= 6) return `with ${plural(chase.end.left, "ball")} left`;
  const last = chase.need.get(1);
  if (!chased && chase.end.left === 0 && last !== undefined && last > 0 && last <= 6) {
    return `${loser} needed ${last} off the last ball`;
  }
  const twin = season.find((o) => {
    if (o.match_number === m.match_number) return false;
    const [a, b] = [parseScore(o.team_1_score), parseScore(o.team_2_score)];
    return a?.runs === first.runs && b?.runs === second.runs;
  });
  if (twin) return `Match ${twin.match_number} this season had the same two totals`;
  if (chased) return `with ${chase.end.left} balls left`;
  if (second.wickets >= 10) {
    return `${loser} were all out ${chase.end.left > 0 ? `with ${plural(chase.end.left, "ball")} left` : "off the last ball"}`;
  }
  const lastTwo = chase.need.get(12);
  return lastTwo !== undefined ? `${loser} needed ${lastTwo} off the last two overs` : null;
}

/* ── The big border ────────────────────────────────────────────────────── */

const runningTotals = (overs: readonly OverSummary[]) => {
  const totals: number[] = [];
  for (const o of overs) totals[o.over] = (totals[o.over - 1] ?? 0) + o.runs;
  return totals;
};

/** A side seven down needs this many for the win to count as an escape. */
const ESCAPES: readonly [wickets: number, runs: number][] = [
  [9, 8],
  [8, 20],
  [7, 30],
  [6, 50],
  [5, 85],
];

export function borderFinding(
  m: MatchInfo,
  innings: readonly [Innings, Innings],
  chase: Chase | null,
  /** Overs the chasing side was allowed. */
  length: number,
): string | null {
  const [first, second] = innings;
  const [cityA, cityB] = [teamCity(m.team_1), teamCity(m.team_2)];
  if ((m.result ?? "").toLowerCase() === "tie" && first.runs === second.runs && length === 20) {
    return `Level on ${first.runs} after 40 overs`;
  }

  if (m.winner && chase) {
    const chased = sameTeam(m.winner, m.team_2);

    if (chased) {
      // How many they still wanted when each wicket fell.
      const at = new Map<number, number>();
      let [need, down] = [chase.target, 0];
      for (const d of second.balls) {
        need -= d.total_runs;
        if (isOut(d)) at.set(++down, need);
      }
      const escape = ESCAPES.find(([w, r]) => (at.get(w) ?? 0) >= r);
      if (escape) {
        const [w] = escape;
        return `${numberWord(w, true)} down with ${at.get(w)} to get, and ${cityB} won it`;
      }
    } else {
      // Close to home with batting in hand, and it still got away.
      let slip: { need: number; left: number; hand: number } | null = null;
      for (const [left, need] of chase.need) {
        const hand = 10 - (chase.down.get(left) ?? 10);
        if (need <= 0 || need > left || left < 6 || left > 42 || hand < 5) continue;
        if (!slip || need * slip.left < slip.need * left) slip = { need, left, hand };
      }
      if (slip) {
        return `${cityB} needed ${slip.need} off ${slip.left} with ${numberWord(slip.hand)} wickets in hand, and lost`;
      }
    }

    const [a, b] = [runningTotals(first.overs), runningTotals(second.overs)];
    const whole = (i: Innings) => Math.floor(i.legalBalls / 6);
    const shared = Math.min(whole(second), first.wickets >= 10 ? length : whole(first));
    const lead: number[] = [];
    for (let over = 1; over <= shared; over++) {
      lead[over] = (b[over] ?? second.runs) - (a[over] ?? first.runs);
    }
    if (shared >= 5 && first.legalBalls > 0) {
      const winning = (over: number) => (chased ? lead[over] > 0 : lead[over] < 0);
      let from = shared + 1;
      while (from > 1 && winning(from - 1)) from -= 1;
      const winner = chased ? cityB : cityA;
      const loser = chased ? cityA : cityB;
      if (from === 1) {
        return chased ? `${winner} were ahead from the first over` : `${loser} were behind from the first over`;
      }
      if (from <= shared) {
        const neverBefore = lead.slice(1, from).every((x) => (chased ? x <= 0 : x >= 0));
        const over = ordinalWord(from);
        if (chased) {
          if (!neverBefore) return `${winner} went ahead for good in the ${over} over`;
          return from <= 10
            ? `${winner} went ahead in the ${over} over and stayed there`
            : `${winner} were behind until the ${over} over`;
        }
        if (from > 10) {
          return `${loser} were ${lead[from - 1] > 0 ? "ahead" : "level"} after ${from - 1} overs, and lost`;
        }
        return `${loser} fell behind in the ${over} over and stayed there`;
      }
      if (chased && whole(second) >= length - 1) {
        return `${winner} were ${lead[shared] < 0 ? "still behind" : "level"} going into the last over`;
      }
    }
  }

  return biggestOver(innings);
}

/** "Mumbai took 27 off the 18th over", when one over stands clear. */
function biggestOver(innings: readonly [Innings, Innings]): string | null {
  const all = innings.flatMap((i) => i.overs.map((o) => ({ team: i.team, over: o.over, runs: o.runs })));
  const [top, next] = [...all].sort((x, y) => y.runs - x.runs);
  if (!top || top.runs < 18 || next?.runs === top.runs) return null;
  return `${teamCity(top.team)} took ${top.runs} off the ${ordinalWord(top.over)} over`;
}

/* ── Been here before ──────────────────────────────────────────────────── */

/** The title and the spot to open on, or null when no spot has enough chases. */
export function beenFinding(
  city: string,
  won: boolean,
  spots: readonly Spot[],
): { title: string; left: number } | null {
  const counted = spots.filter((s) => s.similar.length >= SPOT_MINIMUM);
  if (counted.length === 0) return null;
  const share = (s: Spot) => s.won / s.similar.length;
  const only = (s: Spot) => (share(s) <= 0.2 ? "only " : "");
  // "Every spot" has to mean every one, so none may be too rare to count.
  const everywhere = counted.length === spots.length;
  const middle = counted.reduce((a, s) => (Math.abs(s.left - 60) < Math.abs(a.left - 60) ? s : a));

  if (won) {
    if (counted.length >= 5 && counted.every((s) => share(s) > 0.5)) {
      return {
        title: everywhere ? "From every spot in this chase, most sides won" : "Most sides in these spots went on to win",
        left: middle.left,
      };
    }
    const low = counted.reduce((a, s) =>
      share(s) < share(a) || (share(s) === share(a) && s.similar.length > a.similar.length) ? s : a,
    );
    const n = low.similar.length;
    if (low.won === 0) return { title: `${n} other chases have stood here. None were won.`, left: low.left };
    return {
      title: `From ${city}'s hardest spot, ${only(low)}${low.won} of ${n} other sides won`,
      left: low.left,
    };
  }

  if (counted.length >= 5 && counted.every((s) => share(s) < 0.5)) {
    return {
      title: everywhere ? "From every spot in this chase, most sides lost" : "Most sides in these spots went on to lose",
      left: middle.left,
    };
  }
  const high = counted.reduce((a, s) =>
    share(s) > share(a) || (share(s) === share(a) && s.similar.length > a.similar.length) ? s : a,
  );
  const n = high.similar.length;
  if (high.won === 0) return { title: `${n} other chases have stood here. None were won.`, left: high.left };
  if (high.won === n) return { title: `${n} other chases have stood here. All of them were won.`, left: high.left };
  return { title: `From ${city}'s best spot, ${only(high)}${high.won} of ${n} other sides won`, left: high.left };
}

/* ── The last over ─────────────────────────────────────────────────────── */

/** Won with a real job still to do, won off the end of the over, or lost by one hit. */
export function decidedInLastOver(m: MatchInfo, chase: Chase | null): number | null {
  if (!chase || !m.winner) return null;
  const need = neededInLastOver(chase);
  if (need == null) return null;
  const close = sameTeam(m.winner, m.team_2)
    ? need >= 8 || chase.end.left <= 1
    : (m.win_by_runs ?? 99) <= 6;
  return close ? need : null;
}

/** What was needed and what happened, from the balls of the over. */
export function lastOverStory(innings: Innings, need: number, name: (key: string) => string): string {
  const needed = `${teamCity(innings.team)} needed ${need} off the last over.`;
  const over = innings.overs[innings.overs.length - 1];
  const bowler = listWords(over.bowlers.map(name));
  const inOver = innings.balls.filter((d) => d.over === over.over);
  // Three or more boundaries in a row by one batter tell the story themselves.
  let best = { batter: "", hit: 0, times: 0 };
  let run = best;
  for (const d of inOver) {
    const hit = d.batter_runs === 4 || d.batter_runs === 6 ? d.batter_runs : 0;
    run =
      hit > 0 && run.batter === d.batter && run.hit === hit
        ? { ...run, times: run.times + 1 }
        : { batter: d.batter, hit, times: hit > 0 ? 1 : 0 };
    if (run.times > best.times) best = run;
  }
  if (best.times >= 3) {
    const shots = `${numberWord(best.times)} ${best.hit === 6 ? "sixes" : "fours"} in a row`;
    const at = inOver.findIndex((d) => d.batter === best.batter && d.batter_runs === best.hit);
    const single = at === 1 && isLegal(inOver[0]) && inOver[0].batter_runs === 1 && !isOut(inOver[0]);
    return `${needed} ${single ? `${name(inOver[0].batter)} took a single, then ` : ""}${name(best.batter)} hit ${bowler} for ${shots}.`;
  }
  const lost =
    over.wickets === 0 ? "" : ` and lost ${over.wickets === 1 ? "a wicket" : `${numberWord(over.wickets)} wickets`}`;
  return `${needed} ${bowler} bowled it, and they got ${over.runs === 0 ? "nothing" : plural(over.runs, "run")}${lost}.`;
}

/** How often that many has been got before. */
export function lastOverRecord(need: number, won: boolean, h: LastOverHistory): string | null {
  if (won && h.harder === 0) {
    return h.bestOther === need
      ? `No team has needed more than ${need} off the last over and got them.`
      : `The most any other team has needed off the last over and got is ${h.bestOther}.`;
  }
  if (won && h.harder <= 5) {
    return `Only ${plural(h.harder, "team has", "teams have").replace(/^\d+/, numberWord(h.harder))} needed more off the last over and got them.`;
  }
  if (h.same < SPOT_MINIMUM) return null;
  const got = h.sameWon === 0 ? "none" : h.sameWon === h.same ? "all" : h.sameWon === 1 ? "one" : h.sameWon;
  return `${h.same} other teams have needed ${need} off the last over, and ${got} of them got there.`;
}

/* ── Partnerships ──────────────────────────────────────────────────────── */

export type Stand = {
  wicket_number: number;
  batter_1: string;
  batter_2: string;
  total_runs: number;
};

export function partnershipFinding(
  stands: readonly Stand[],
  innings: Innings,
  short: (key: string) => string,
): string | null {
  const city = teamCity(innings.team);
  if (stands.length >= 4) {
    const throughout = [stands[0].batter_1, stands[0].batter_2].filter((p) =>
      stands.every((s) => s.batter_1 === p || s.batter_2 === p),
    );
    if (throughout.length === 1) return `${short(throughout[0])} was in for every ${city} stand`;
  }
  const big = stands.reduce<Stand | null>((a, s) => (!a || s.total_runs > a.total_runs ? s : a), null);
  if (!big || big.total_runs < 50) return null;
  if (stands.some((s) => s !== big && s.total_runs === big.total_runs)) return null;
  if (big.total_runs === innings.runs) {
    return `${short(big.batter_1)} and ${short(big.batter_2)} put on all ${innings.runs}`;
  }
  if (big.total_runs * 2 >= innings.runs || big.total_runs >= 100) {
    return `${short(big.batter_1)} and ${short(big.batter_2)} put on ${big.total_runs} of ${innings.runs}`;
  }
  return null;
}

/* ── Reviews ───────────────────────────────────────────────────────────── */

export type ReviewTally = { overturned: number; umpiresCall: number; stood: number };

export function reviewFinding(tallies: readonly { team: string; tally: ReviewTally }[]): string | null {
  const total = (t: ReviewTally) => t.overturned + t.umpiresCall + t.stood;
  const used = tallies.filter((t) => total(t.tally) > 0);
  const all = used.reduce((a, t) => a + total(t.tally), 0);
  const right = used.reduce((a, t) => a + t.tally.overturned, 0);
  const howMany = (n: number) => (n === 2 ? "both" : `all ${numberWord(n)}`);
  if (used.length === 2 && all >= 3 && right === all) return `All ${numberWord(all)} reviews were right`;
  const perfect = used.filter((t) => t.tally.overturned >= 2 && t.tally.overturned === total(t.tally));
  if (perfect.length === 1) {
    return `${teamCity(perfect[0].team)} got ${howMany(total(perfect[0].tally))} reviews right`;
  }
  if (all >= 3 && right === 0) return `None of the ${numberWord(all)} reviews worked`;
  return null;
}

/* ── Impact players ────────────────────────────────────────────────────── */

export function impactFinding(
  subs: readonly { player_in: string }[],
  bat: readonly { batter: string; runs: number }[],
  bowl: readonly { bowler: string; runs: number; wickets: number }[],
  short: (key: string) => string,
): string | null {
  const names = new Set(subs.map((s) => s.player_in));
  const wickets = bowl
    .filter((b) => names.has(b.bowler) && b.wickets >= 3)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const runs = bat.filter((b) => names.has(b.batter) && b.runs >= 40).sort((a, b) => b.runs - a.runs)[0];
  if (runs && (!wickets || runs.runs >= 75 || wickets.wickets < 4)) {
    return `${short(runs.batter)} came on and made ${runs.runs}`;
  }
  return wickets ? `${short(wickets.bowler)} came on and took ${numberWord(wickets.wickets)} wickets` : null;
}

/* ── Player of the match ───────────────────────────────────────────────── */

export function playerFinding(
  m: MatchInfo,
  player: string,
  short: (key: string) => string,
  innings: readonly [Innings, Innings],
  bat: { runs: number; team: string } | null,
  /** Other batters whose six ended a final, with the season. */
  finalSixes: readonly { batter: string; season: number }[] | null,
  full: (key: string) => string,
): string | null {
  const name = short(player);
  const second = innings[1];
  const last = second.balls[second.balls.length - 1];
  const chasedDown = sameTeam(m.winner, m.team_2) && !!m.win_by_wickets && last;
  if (chasedDown && last.batter === player && last.batter_runs > 0) {
    if (last.batter_runs === 6 && (m.match_stage ?? "").toLowerCase() === "final" && finalSixes) {
      if (finalSixes.length === 0) return `${name} won the final with a six, which nobody else has done.`;
      if (finalSixes.length === 1) {
        const [o] = finalSixes;
        return `${name} won the final with a six. ${full(o.batter)} did the same in ${o.season}, and nobody else has.`;
      }
      return `${name} won the final with a six, as ${listWords(finalSixes.map((o) => `${full(o.batter)} did in ${o.season}`))}.`;
    }
    const shot = last.batter_runs === 6 ? ", a six" : last.batter_runs === 4 ? ", a four" : "";
    return `${name} hit the winning runs${shot}.`;
  }
  if (bat) {
    const side = innings.find((i) => i.team === bat.team);
    if (side && side.runs >= 60) {
      const share = bat.runs / side.runs;
      if (share > 0.5) return `More than half of ${teamCity(bat.team)}'s runs came from ${name}.`;
      if (share >= 0.4) return `${name} scored ${Math.round(share * 100)}% of ${teamCity(bat.team)}'s runs.`;
    }
  }
  return null;
}
