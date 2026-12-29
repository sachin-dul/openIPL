# openIPL Backlog

Open items deferred from prior sessions. Each entry: what + why it's deferred + where to start.

---

## Tie matches: super-over winner not captured

**Closed, 2026-12-29.** Every season's `points_table.csv` now gives the winner of
a super over the win and the two points, and the loser a defeat. Teams level on
points are ordered by wins and then net run rate.

- `scripts/regen_points_table.py` is the only place the table is built.
  `scripts/orchestrator.py` calls it, so a refresh and a rebuild can't differ.
- `matches.csv` still has `result='tie'` and an empty `winner`, because the match
  itself was tied. The super over's own runs decide who won it. The 2014 one was
  level too, and Rajasthan won it on boundaries.
- Places changed in 2009, 2015, 2019, 2020, 2025 and 2026.

---

## Rain rule missing from net run rate

**What.** When rain changes a target, the IPL credits the side batting first with
the revised target less one, over the reduced overs. Our sum uses the score they
really made, so rates are slightly out in 2008, 2009, 2011, 2014, 2015, 2016,
2018, 2023, 2025 and 2026. Only 2016 ends in the wrong order: Hyderabad (+0.245) should
be third and Kolkata (+0.106) fourth, and we have them the other way round.

**Tested on 2026-12-29.** Using the revised targets from Cricsheet gives the
published 2016 rates exactly.

**Where to fix.** Store the revised target in `matches.csv` (`scripts/parser.py`,
next to `target_overs`), use it in `scripts/regen_points_table.py`, and do the
same in the two running tables on the site: `standings()` in
`overview/season-data.ts` and `buildStandings()` in `analysis/analysis-data.ts`.

---

## Form column still includes playoffs

**What.** The "Form" column on the season-overview points table reads the
last-5 from `matches` with no `match_stage` filter, so playoff games count.
Standings W/L/Pts are now league-only, but Form isn't.

**Where to fix.** `web/src/app/season/[year]/overview/overview-content.tsx`
around line 165-179 — add `AND LOWER(COALESCE(match_stage,'league'))='league'`
to the `played` CTE.

**Closed, 2026-12-29.** Leave the playoffs in. The approved street poster design
shows each team's last five matches of the whole season, final included.

---

## Street poster redesign: finished, not merged

**What.** Every page is built and committed on the `street-poster` branch.
`STREET_POSTER_DESIGN.md` has the design rules and the answers.
The merge to `main` needs its own go-ahead.

**Before it goes live.** Set `metadataBase` in `web/src/app/layout.tsx` once the
site has a web address, or shared links won't show the picture.

---

## Data problems found while designing (2026-12-24 and 2026-12-28)

The faults in the site itself were fixed in the redesign: overs as decimals, dot
sizes and byes in the economy chart, the Players page economy, both home and away
charts, and the 2026 Raipur match. These are in the data.

- **Salil Arora is split in two.** The 2026 data has the player as `S Arora`
  (10 matches) and `Salil Arora` (1 match), so Transfers lists the name twice
  and the stats are divided. Needs a name merge in the ETL.
- **Retired out is not counted as a wicket** in six team totals: 2022 match 20,
  2023 matches 64 and 73, 2025 matches 16 and 22, 2026 match 18 (Chennai show
  212/1, should be 212/2). Retired hurt is rightly left out.
- **Run-out fielders are blank** for every run out in 2018, 2019 and 2020, and
  for 25 of 46 in 2021.
- **Eleven shortened matches have a target under 20 overs but no method**, such
  as 2026 match 13 (11 overs a side), so they are not marked as rain-affected.
- **More split names:** `NA Saini` (1 match) and `Navdeep Saini`, `Arshad Khan
  (2)` (1 match) and `Arshad Khan`. Check they are the same people, then merge
  with Salil Arora above.
- **Still to check** (reported while researching, not confirmed): maidens wrong
  in 132 of 14,700 bowling lines.

---

## Notes / decisions made (don't redo)

- **Points table is league-only by design.** Playoffs excluded from P/W/L/Pts.
  Built by `scripts/regen_points_table.py`.
- **Aggregator default range** is now 2008–2026 (`scripts/aggregator.py:62`).
  Earlier it stopped at 2025 because 2026 was on the Shiny/CSV path.
- **Washout rows** for matches Cricsheet has no JSON for (no ball bowled) live
  in `matches.csv` directly with empty `cricsheet_match_id`, league stage, and
  `result='no result'`. Orchestrator's playoff renumbering reads existing
  matches.csv so it won't collide on re-runs.
- **2025 m58 PBKS-DC** marked `match_stage='league_replayed'` because BCCI
  treated the m24 May 24 fixture as the replay (not a separate fixture).

---

## Data faults found while building the redesign

Seen on 2026-12-29 and left alone. None of them were caused by the redesign.

- **2025 washouts.** The stored season line counts four. One of those was called
  off and replayed. The Matches page writes its own line for that year.
- **Match 71 of 2025** (17 May) is numbered out of date order.
- **No-balls in the player matchup files.** `player_bowler_matchups` and
  `player_batter_matchups` leave no-balls out of `balls`. The Matchup page counts
  them as faced, so the Player page can be up to 3 balls lower.
- **2025 replayed match.** Punjab v Delhi was called off and replayed, and both
  attempts count in season totals. Priyansh Arya shows 545 runs against an official 475.
- **Retired hurt** counts as out in `player_season_bat` and `player_career_bat`
  (`scripts/build_player_aggregates.py`). The Batting page counts it as not out.
- **Harmeet Singh** in 2013 is two people under one name.
- **Names.** `players_meta` spells Nicholas Pooran "Nicolas". SS Mishra and
  T Dahiya have no row at all.
- **Final partnership listed twice.** 296 innings that ended on a wicket off the last
  ball repeat it in `partnerships`. The Match page skips the repeat.
- **Retired out.** Six matches leave these wickets out of the score in `matches`:
  2022 match 20, 2023 matches 64 and 73, 2025 matches 16 and 22, 2026 match 18.
- **Rain targets.** The revised target of a rain-shortened match isn't stored, so no
  page states one.
- **Matches played.** A player who neither batted nor bowled in a match isn't counted
  as playing it. Virat Kohli shows 276 matches and really has 282, and MS Dhoni shows
  241 and really has 277.
- **People who never played.** `players_meta` has about 159 names, mostly officials, who
  never batted or bowled. The search box lists them. 44 rows in `players` have 0 matches.
- **Kieron Pollard's country** is stored as Australia.
- **One ground under two names.** Feroz Shah Kotla and Arun Jaitley Stadium are counted apart.
- **Mujeeb Ur Rahman** has the wrong short name.
- **No bowling style** for the bowlers of 12% of the balls in 2026.
- **Player roles.** `players.role` calls anyone who batted and bowled an all-rounder. The
  site uses `players_meta.role`, which is right.
