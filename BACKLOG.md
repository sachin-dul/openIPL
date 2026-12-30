# openIPL Backlog

Open items deferred from prior sessions. Each entry: what + why it's deferred + where to start.

---

## Street poster redesign: finished, not merged

**What.** Every page is built on the `street-poster` branch.
`STREET_POSTER_DESIGN.md` has the design rules and the answers.
The merge to `main` needs its own go-ahead.

**Bring `main` in first.** On 2026-12-29 `main` had 28 commits this branch
lacks. A trial merge gave 122 conflicts, 119 of them under `data/2026`. Compare
the two sets of 2026 data before choosing one.

**Before it goes live.** Shared links need the site's address for their picture.
Vercel gives its own. On any other host, set `NEXT_PUBLIC_SITE_URL` (such as
`https://example.com`) when building.

---

## Auctions before 2027

Transfers opens with the IPL 2027 auction. The same dataset goes back to 2018, and
`scripts/auction.py --import 2026` brings in a season at a time. Before showing one:

- **Base prices** are missing before 2027, so the order of the bids can't be worked out
  as it stands. Each team's number of bids and its last bid are there.
- **Price steps** were only checked against 2027. Earlier auctions may have used others.
- **Right to match** sales in 2018 and 2025 have two teams on the same last bid.
- **Tejasvi Dahiya (Kolkata, 2026)** has no bids in the dataset, so that import stops
  until it's handled.
- **The page** shows the latest season it finds. It needs a season picker, a date and a
  place for each auction in `AUCTIONS` (`transfers/auction/auction.ts`), and its
  "no team has paid more" line worked out from the prices.
- **Check each season** against another source before it goes up.

Unsold players and the money each team has left aren't shown. The dataset has neither.

---

## Batting hand of four players

Saurabh Dubey, DP Vijaykumar, Shivam Singh and Vikrant Yeligati have no batting
hand. They have faced eight balls between them. Sources disagree about Saurabh
Dubey. Add any we find to `data/player_styles.csv`.

---

## Full names of two umpires

GA Pratapkumar and MSS Ranawat (both 2008) are only ever written with initials.
Add any we find to `data/officials.csv`.

---

## Notes / decisions made (don't redo)

- **Points table is league-only by design.** Playoffs excluded from P/W/L/Pts.
  Built by `scripts/regen_points_table.py`, which the orchestrator calls. The two
  running tables on the site use the same sum: `standings()` in
  `overview/season-data.ts` and `buildStandings()` in `analysis/analysis-data.ts`.
- **Super overs count as wins in the points table.** `matches.csv` still has
  `result='tie'` and an empty `winner`, because the match itself was tied. All-time
  records on the Team and Head to head pages count those matches as ties.
- **The last five** on the Overview table include the playoffs.
- **Aggregator default range** is 2008–2026 (`scripts/aggregator.py`).
- **Washout rows** for matches Cricsheet has no JSON for (no ball bowled) live
  in `matches.csv` directly with empty `cricsheet_match_id`, league stage, and
  `result='no result'`. Orchestrator's playoff renumbering reads existing
  matches.csv so it won't collide on re-runs.
- **2025 m58 PBKS-DC** is `match_stage='league_replayed'`, because it was called off
  and played again on 24 May. It has its own page and counts in no total
  (`counted` is false in the parquet files).
- **2025 m71** (17 May) is numbered out of date order, since its real number is
  taken by m58. Pages sort by date.
- **Renamed grounds** keep the name each match was played under, and count as one
  ground wherever grounds are counted (`groundToday()` in `web/src/lib/venues.ts`
  and `GROUND_TODAY` in `scripts/build_player_aggregates.py`).
- **An over counts as six balls** once another over follows it, even when the
  umpire allowed five or seven. The published net run rates are worked out this
  way (`balls_by_the_book()` in `scripts/parser.py`).
- **Names** are the ones people go by. Twelve players and two umpires are known by
  their initials (KL Rahul, AB de Villiers, CK Nandan) and keep them. Corrections
  go in `data/player_aliases.csv` and `data/officials.csv`.
- **Run-out fielders** that Cricsheet leaves out, mostly 2018 to 2021, come from
  `data/run_out_fielders.csv`. A name from Cricsheet always wins.
- **The rerun** (`web/src/app/rerun/`) counts back from `NEXT_IPL.start` in
  `web/src/app/home/season-dates.ts`, so its days move if that date does.
- **Auction figures** come from the iplt20players.com dataset (CC BY 4.0), which the page
  has to credit. Wikipedia's 2027 list has errors: the wrong team for Siddharth Joon and
  Nahid Rana, and the wrong price for Kuldeep Yadav and Vipraj Nigam.
- **Retired hurt** is not a wicket or a dismissal. Retired out is both.
