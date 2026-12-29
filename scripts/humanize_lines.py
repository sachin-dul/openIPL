"""
Run the /humanize skill over the small stat sentences when the site's data is updated.

aggregator.py calls this at the end of every refresh. It builds each sentence
from the data, keeps the wording it already has for any sentence whose facts
didn't change, and sends only the new and changed ones to Claude Code, which runs
the /humanize skill installed in ~/.claude/skills. Claude Code uses the sign-in
already on this computer, so there is no API key here or on the site.

A rewrite is used only if it keeps every figure, name and "never", adds no claim
and passes the voice rules. Otherwise the sentence built from the data is kept.
If Claude Code is missing or signed out, or the plan's limit is reached, the
refresh still finishes and those sentences are tried again next time.

Output: data/aggregated/lines.parquet
  kind, subject   which stat, and whose
  plain           the sentence built from the data
  text            the sentence to show
  source          humanize, plain (rewrite refused) or waiting (not tried yet)

Usage:
    python scripts/humanize_lines.py                          # new and changed lines
    python scripts/humanize_lines.py --only "V Kohli" --show  # try some, save nothing
    python scripts/humanize_lines.py --all                    # redo every line
"""

import argparse
import json
import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

import duckdb

from line_patterns import AGG_DIR, O, W, check, pattern_lines

OUT = AGG_DIR / "lines.parquet"
MODEL = "claude-opus-5-6"
BATCH = 40      # sentences in one call
AT_ONCE = 3     # calls running together
SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["lines"],
    "properties": {"lines": {"type": "array", "items": {
        "type": "object", "additionalProperties": False, "required": ["id", "text"],
        "properties": {"id": {"type": "integer"}, "text": {"type": "string"}}}}},
}
WHERE = {
    "Seasons ticket": "on a ticket, under the player's name in big letters",
    "Never made": "under a wall with a square for every score this batter has made",
    "Most common score": "under the same wall of scores",
    "Wickets by over": "above a chart with one mark for each of this bowler's wickets",
    "Average when chasing": "beside this batter's average, batting second against batting first",
    "Season results": "on a season's page, under the number of matches",
    "Toss": "on a season's page, in the box about the toss",
    "Head to head": "between two team names, on the page about their matches",
    "Finals between them": "on that same page, about the finals they played each other in",
    "Titles": "on a team's page, under its name",
}
PROMPT = """/humanize Rewrite each small stat sentence below for openIPL, a cricket stats site. Each one sits under a number or a chart on its own page.

For these sentences the following comes before the skill's own rules on rhythm and length:
- One or two full, plain sentences each, under 170 characters. Say it the way a cricket fan would tell a friend.
- No clipped fragments for effect, no punchlines, no teasing, no advice.
- Use only what the sentence says. Add no fact, reason, opinion or comparison, and no word like best, only, most or record unless it is already there.
- Keep every figure and every name, in the same order. Keep the same tense. Keep never, none and without as they are meant.
- Don't use he, she, his or her. Use the name.
- Each reader sees one page, so a sentence has to make sense with only its own page around it. Where a name is given you may use it once, which usually reads better than starting with it's, that's, there have been or here are.
- Where playing is false, that player or team is no longer in the league, so say played or won, and don't say has played or have won. Where it is true, say has played or have won. Don't go by what you remember about them.
- Many of these are fine already. If your version isn't clearly more natural, return the sentence unchanged. Don't pad it to make it longer.
- No notes about the rewrite. Return every id once.

Where each kind of sentence is shown:
""" + "\n".join(f"- {k}: {v}" for k, v in WHERE.items()) + "\n\n"

VALUE = {w: n for n, w in enumerate(W)} | {w: n for n, w in enumerate(O)} | {"twice": 2, "both": 2}
NEGATIVE = re.compile(r"\b(never|none|no|nobody|without|waiting|yet|cannot|not(?! outs?\b)|\w+n't)\b")
CLAIMS = set("best worst most least only record highest lowest fewest trail trails trailed behind lost lose losing always every rarely almost nearly".split())


STRAIGHT = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})


def figures(s):
    """Every number in the order it is said, as digits or as a word."""
    out = []
    for m in re.finditer(r"\d+(?:\.\d+)?|[a-z]+", s.lower()):
        t = m[0]
        if t[0].isdigit():
            n = float(t)
        elif t == "first" and not re.match(r"\s+over\b", s[m.end():]):
            continue            # "batting first", "a first title"
        elif t in VALUE and t != "one":     # "one" is often just a pronoun
            n = float(VALUE[t])
        else:
            continue
        if not out or out[-1] != n:         # "Two seasons, both with Delhi"
            out.append(n)
    return out


def capitals(s):
    """Capitalised words, split into those that start a sentence and the rest."""
    start, rest = set(), set()
    for m in re.finditer(r"[A-Z][\w-]*", s):
        (start if m.start() == 0 or s[:m.start()].rstrip()[-1:] in ".!?" else rest).add(m[0])
    return start, rest


def refuse(plain, text, names, name=""):
    """Why this rewrite can't be used, or an empty string."""
    if check(text):
        return ", ".join(check(text))
    if figures(plain) != figures(text):
        return "a figure changed"
    (ps, pr), (ts, tr) = capitals(plain), capitals(text)
    own = set(re.findall(r"[A-Z][\w-]*", name))     # the page's own player or team may be named
    if not (pr | (ps & names)) <= (ts | tr) or not (tr | (ts & names)) <= (ps | pr | own):
        return "a name changed"
    if bool(NEGATIVE.search(plain.lower())) != bool(NEGATIVE.search(text.lower())):
        return "a never or none changed"
    added = CLAIMS & (set(re.findall(r"[a-z]+", text.lower())) - set(re.findall(r"[a-z]+", plain.lower())))
    return f"added a claim ({', '.join(sorted(added))})" if added else ""


def run_skill(batch):
    """One Claude Code call. Returns ({id: text}, cost, problem)."""
    ask = PROMPT + json.dumps([{"id": i, "kind": k, "sentence": s} | ({"name": n, "playing": now} if n else {}) for i, (k, _, n, now, s) in batch], ensure_ascii=False, indent=0)
    cmd = ["claude", "-p", "--model", MODEL, "--effort", "medium", "--output-format", "json",
           "--json-schema", json.dumps(SCHEMA), "--tools", "", "--strict-mcp-config",
           "--setting-sources", "user", "--no-session-persistence"]
    try:
        # an empty folder, so no project files or settings are loaded
        with tempfile.TemporaryDirectory() as folder:
            p = subprocess.run(cmd, input=ask, capture_output=True, text=True, timeout=600, cwd=folder)
        r = json.loads(p.stdout)
    except subprocess.TimeoutExpired:
        return {}, 0, "Claude Code took over 10 minutes"
    except ValueError:
        return {}, 0, (p.stderr or p.stdout).strip()[:200] or "no answer from Claude Code"
    cost = r.get("total_cost_usd") or 0
    if r.get("is_error") or "structured_output" not in r:
        return {}, cost, str(r.get("result") or r.get("subtype"))[:200]
    return {x["id"]: x["text"].strip().translate(STRAIGHT) for x in r["structured_output"]["lines"]}, cost, ""


def humanize(todo, names):
    """{id: (text, source)} for the lines Claude answered, plus what was refused."""
    jobs = [todo[i:i + BATCH] for i in range(0, len(todo), BATCH)]
    done, refused, spent = {}, [], 0
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for job, (got, cost, problem) in zip(jobs, pool.map(run_skill, jobs)):
            spent += cost
            if problem:
                print(f"  {len(job)} lines left for next time: {problem}")
            for i, (kind, subject, name, _, plain) in job:
                if i not in got:
                    continue
                why = refuse(plain, got[i], names, name)
                done[i] = (plain, "plain") if why else (got[i], "humanize")
                if why:
                    refused.append((subject, plain, got[i], why))
    return done, refused, spent


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    ap.add_argument("--only", help="Comma list of subjects, e.g. 'V Kohli,Chennai v Mumbai,2026'")
    ap.add_argument("--all", action="store_true", help="Redo lines that already have wording")
    ap.add_argument("--limit", type=int, help="Send at most this many lines")
    ap.add_argument("--show", action="store_true", help="Print the result and save nothing")
    args = ap.parse_args(argv)

    lines = []
    for line in pattern_lines():
        if check(line[-1]):
            print(f"  left out, fix the pattern: {line} {check(line[-1])}")
        else:
            lines.append(line)
    old = {}
    if OUT.exists():
        for k, s, p, t, src in duckdb.sql(f"select kind, subject, plain, text, source from '{OUT}'").fetchall():
            old[k, s, p] = (t, src)
    now = {i: old.get((line[0], line[1], line[-1]), (line[-1], "waiting")) for i, line in enumerate(lines)}
    only = {x.strip() for x in args.only.split(",")} if args.only else None
    todo = [(i, line) for i, line in enumerate(lines)
            if (args.all or now[i][1] == "waiting") and (not only or line[1] in only)][:args.limit]

    names = set()
    for _, _, name, _, plain in lines:
        names |= capitals(plain)[1] | set(re.findall(r"[A-Z][\w-]*", name))
    print(f"{len(lines):,} lines, {len(todo):,} to humanize")
    refused = []
    if todo and not shutil.which("claude"):
        print("  Claude Code isn't on this computer, so the new lines keep their plain wording for now.")
    elif todo:
        done, refused, spent = humanize(todo, names)
        now.update(done)
        used = sum(src == "humanize" for _, src in done.values())
        print(f"  {used} humanized, {len(refused)} refused, about ${spent:.2f} at API prices")
    for subject, plain, text, why in refused:
        print(f"  refused, {why}: {subject}\n    data  {plain}\n    skill {text}")
    if args.show:
        for i, (kind, subject, _, _, plain) in todo:
            print(f"\n{subject}, {kind.lower()} [{now[i][1]}]\n  data  {plain}\n  site  {now[i][0]}")
        return
    con = duckdb.connect()
    con.execute("create table lines (kind varchar, subject varchar, plain varchar, text varchar, source varchar)")
    con.executemany("insert into lines values (?, ?, ?, ?, ?)", [(k, s, p, *now[i]) for i, (k, s, _, _, p) in enumerate(lines)])
    fresh = OUT.with_suffix(".new")
    con.execute(f"copy lines to '{fresh}' (format parquet, compression zstd)")
    fresh.replace(OUT)


if __name__ == "__main__":
    main()
