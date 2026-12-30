# Data Dictionary

Detailed column descriptions for every CSV in this dataset.

---

## Season-Level CSVs

### `matches.csv`

Season-level match index.

| Column | Type | Description |
|--------|------|-------------|
| cricsheet_match_id | string | Cricsheet match ID |
| match_number | int | Match number in the season (1-70 league, 71+ playoffs) |
| date | date | Match date (YYYY-MM-DD) |
| venue | string | Stadium and city |
| team_1 | string | Team batting first |
| team_2 | string | Team batting second |
| toss_winner | string | Team that won the toss |
| toss_decision | string | bat / field |
| winner | string | Winning team (empty for no result, and for a tie even when a super over settled it) |
| result | string | Special result type: "no result", "tie" (empty for normal wins) |
| win_by_runs | int | Margin in runs (0 if chasing team won) |
| win_by_wickets | int | Margin in wickets (0 if batting first team won) |
| player_of_match | string | Player of the match |
| team_1_score | string | Total score (e.g., "185/4") |
| team_2_score | string | Total score (e.g., "170/10") |
| team_1_overs | float | Overs batted by team_1 |
| team_2_overs | float | Overs batted by team_2 |
| method | string | Match result method (e.g., "D/L" for Duckworth-Lewis). Eleven shortened matches have none, because both sides had the same overs |
| target_overs | float | Target overs for rain-shortened matches (< 20 if affected) |
| target_runs | int | What the side batting second had to make, after any change for rain. Empty when they never batted |
| match_stage | string | league / Qualifier 1 / Qualifier 2 / Eliminator / Final. `league_replayed` is the 2025 match that was called off and played again, which counts for nobody |
| umpire_1 | string | On-field umpire |
| umpire_2 | string | On-field umpire |
| tv_umpire | string | TV umpire |
| match_referee | string | Match referee |

### `points_table.csv`

League standings with Net Run Rate, playoffs left out. The winner of a super over gets the win and two points. Ordered by points, then wins, then Net Run Rate. In the rate, the side batting first counts as the target less one over the overs of the chase, and a side that is all out or falls short counts as using all its overs.

| Column | Type | Description |
|--------|------|-------------|
| position | int | Current ranking |
| team | string | Team name |
| played | int | Matches played |
| won | int | Matches won, super overs included |
| lost | int | Matches lost, super overs included |
| no_result | int | No result matches |
| net_run_rate | float | Net Run Rate |
| points | int | Total points (2 per win, 1 per NR) |

### `players.csv`

Everyone who was in a side in the season.

| Column | Type | Description |
|--------|------|-------------|
| player | string | Player name |
| team | string | Team name |
| role | string | batter / bowler / all-rounder. An all-rounder usually bats in the top seven and bowls an over a match |
| matches | int | Matches in the side, whether or not the player batted or bowled |

### `lineups.csv`

Who was in each side, one row for each player and match. Players brought in as substitutes with a full part in the match are included.

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Match number in the season |
| team | string | Team name |
| player | string | Player name |

### `player_registry.csv`

Unique Cricsheet IDs for the players in the season and anyone who fielded as a substitute. Useful for linking players across seasons even if names change. `PLAYER_NAMES` in `scripts/parser.py` holds the few people Cricsheet spells two ways.

| Column | Type | Description |
|--------|------|-------------|
| player | string | Player name |
| cricsheet_id | string | Unique Cricsheet identifier |

---

## Per-Match CSVs

Located in `matches/match_XX_Team1_vs_Team2/`.

### `ball_by_ball.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Batting team |
| over | int | Over number (1-indexed) |
| ball | int / string | Legal-ball counter within the over (`1`, `2`, …, `6`). Illegal deliveries (wides, no-balls) carry a suffix naming the extra type and the number of the **upcoming** legal ball: a wide before legal ball 2 records as `2.wides`; a wide as the over's first delivery records as `1.wides`. So the sequence `1, 2.wides, 2, 3.wides, 3, 4` means: legal 1 → wide → legal 2 → wide → legal 3 → legal 4 |
| batter | string | Striker name |
| bowler | string | Bowler name |
| non_striker | string | Non-striker name |
| batter_runs | int | Runs scored by batter |
| extra_runs | int | Total extra runs |
| total_runs | int | Total runs off the delivery |
| extra_type | string | wide / noball / legbye / bye / penalty (empty if none) |
| wides | int | Wide runs (0 if not a wide) |
| noballs | int | No ball runs (0 if not a no ball) |
| byes | int | Bye runs (0 if none) |
| legbyes | int | Leg bye runs (0 if none) |
| penalty | int | Penalty runs (0 if none) |
| is_wicket | bool | Whether a wicket fell. False when a batter retired hurt, true when retired out |
| wicket_kind | string | caught / bowled / lbw / run out / stumped / retired hurt / etc. |
| player_out | string | Dismissed batter, or the one who retired hurt |
| fielder | string | Fielder involved in dismissal. Cricsheet has none for run outs from 2018 to 2020 and most of 2021 |
| phase | string | powerplay / middle / death |

### `batting_scorecard.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Batter's team |
| batter | string | Batter name |
| runs | int | Runs scored |
| balls | int | Balls faced |
| fours | int | Number of 4s |
| sixes | int | Number of 6s |
| strike_rate | float | (runs / balls) * 100 |
| dismissal | string | How out (e.g., "c Fielder b Bowler") or "not out" |
| batting_position | int | Batting order position |

### `bowling_scorecard.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Bowler's team |
| bowler | string | Bowler name |
| overs | float | Overs bowled (e.g., 3.4). An over with another one after it counts as six balls, even when five or seven were bowled |
| maidens | int | Maiden overs. Byes and leg byes don't spoil one |
| runs | int | Runs conceded |
| wickets | int | Wickets taken |
| economy | float | Runs per over |
| dots | int | Dot balls bowled |
| wides | int | Wides bowled |
| noballs | int | No balls bowled |

### `partnerships.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Batting team |
| wicket_number | int | Partnership for Nth wicket |
| batter_1 | string | First batter |
| batter_1_runs | int | Runs by batter 1 |
| batter_1_balls | int | Balls faced by batter 1 |
| batter_2 | string | Second batter |
| batter_2_runs | int | Runs by batter 2 |
| batter_2_balls | int | Balls faced by batter 2 |
| total_runs | int | Partnership runs (including extras) |
| total_balls | int | Partnership balls |

### `fall_of_wickets.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Batting team |
| wicket_number | int | Nth wicket to fall |
| player_out | string | Dismissed batter |
| score | int | Team score when wicket fell |
| over | string | Over at which wicket fell in cricket notation (e.g., "5.3" = 5 overs 3 balls, "6.0" = 6 overs complete) |

### `phase_summary.csv`

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| team | string | Batting team |
| phase | string | powerplay (1-6) / middle (7-15) / death (16-20) |
| runs | int | Runs scored in phase |
| wickets | int | Wickets lost in phase |
| balls | int | Legal deliveries in phase |
| run_rate | float | Runs per over in phase |
| boundaries | int | 4s + 6s in phase |
| dots | int | Dot balls in phase |

### `reviews.csv` *(only present when DRS reviews occurred)*

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| over | int | Over number (1-indexed) |
| ball | int | Ball number |
| team | string | Team that requested the review |
| batter | string | Batter facing the delivery |
| bowler | string | Bowler |
| umpire | string | Umpire whose decision was reviewed |
| type | string | Review type (e.g., "wicket") |
| decision | string | `upheld` (review accepted → on-field call overturned → reviewer wins) or `struck down` (review rejected → on-field call stands → reviewer loses) |
| umpires_call | bool | `True` when ball-tracking was inconclusive and the on-field call stood under the umpire's-call rule (always paired with `decision = struck down`). `False` otherwise |

### `super_over.csv` *(only present when a super over was played)*

| Column | Type | Description |
|--------|------|-------------|
| team | string | Batting team |
| ball | int | Ball number |
| batter | string | Striker name |
| bowler | string | Bowler name |
| non_striker | string | Non-striker name |
| batter_runs | int | Runs scored by batter |
| extra_runs | int | Extra runs |
| total_runs | int | Total runs off the delivery |
| extra_type | string | Extra type (empty if none) |
| is_wicket | bool | Whether a wicket fell |
| wicket_kind | string | Dismissal type |
| player_out | string | Dismissed batter |

### `substitutions.csv` *(only present when substitutions occurred)*

| Column | Type | Description |
|--------|------|-------------|
| innings | int | 1 or 2 |
| over | int | Over number (1-indexed) |
| ball | int | Ball number |
| team | string | Team making the substitution |
| player_in | string | Replacement player |
| player_out | string | Player being replaced |
| reason | string | impact_player / concussion_substitute / etc. |

---

## Per-Player CSVs

Located in `players/<Player_Name>/`.

### `batting.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| date | date | Match date |
| opponent | string | Opposition team |
| venue | string | Stadium |
| runs | int | Runs scored |
| balls | int | Balls faced |
| fours | int | 4s hit |
| sixes | int | 6s hit |
| strike_rate | float | Strike rate |
| dismissal | string | How out or "not out" |
| batting_position | int | Batting position |
| phase_pp_runs | int | Runs in powerplay |
| phase_mid_runs | int | Runs in middle overs |
| phase_death_runs | int | Runs in death overs |

### `bowling.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| date | date | Match date |
| opponent | string | Opposition team |
| venue | string | Stadium |
| overs | float | Overs bowled |
| maidens | int | Maidens |
| runs | int | Runs conceded |
| wickets | int | Wickets taken |
| economy | float | Economy rate |
| dots | int | Dot balls |
| wides | int | Wides |
| noballs | int | No balls |

### `fielding.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| date | date | Match date |
| opponent | string | Opposition team |
| catches | int | Catches taken |
| stumpings | int | Stumpings |
| run_outs | int | Run out involvements |

---

## Per-Team CSVs

Located in `teams/<Team_Name>/`.

### `results.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| date | date | Match date |
| opponent | string | Opposition team |
| venue | string | Stadium |
| result | string | won / lost / no result |
| margin | string | e.g., "by 20 runs", "by 5 wickets" |

### `batting.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| opponent | string | Opposition team |
| batter | string | Batter name |
| runs | int | Runs scored |
| balls | int | Balls faced |
| fours | int | 4s hit |
| sixes | int | 6s hit |
| strike_rate | float | Strike rate |
| dismissal | string | How out or "not out" |

### `bowling.csv`

| Column | Type | Description |
|--------|------|-------------|
| match_number | int | Season match number |
| opponent | string | Opposition team |
| bowler | string | Bowler name |
| overs | float | Overs bowled |
| maidens | int | Maidens |
| runs | int | Runs conceded |
| wickets | int | Wickets taken |
| economy | float | Economy rate |
| dots | int | Dot balls |

---

## Parquet files

`scripts/aggregator.py` joins every season into `data/aggregated/`, one file for each table. Match tables gain a `counted` column there. It is false for the 2025 match that was called off and played again, so leave those rows out of any total. On the site the plain table names already do, and `<table>_with_void` keeps them for that match's own page.

To rebuild the CSVs of every season from the saved Cricsheet files, run `scripts/rebuild_seasons.py` and then `scripts/regen_points_table.py`, `scripts/normalize_players.py` and `scripts/aggregator.py`.

`data/player_aliases.csv`, `data/player_country_overrides.csv` and `data/player_styles.csv` hold the corrections made by hand to `players_meta`.

`data/officials.csv` gives the full name of each umpire and match referee, with where it came from. The season CSVs keep Cricsheet's spelling, and `scripts/aggregator.py` puts the full names in the parquet files. `scripts/normalize_players.py` looks up new officials on Wikidata and lists any it can't name. GA Pratapkumar and MSS Ranawat have no full name yet.

`data/run_out_fielders.csv` names the fielders for run outs where Cricsheet names nobody, mostly from 2018 to 2021, with where each name came from. The parser reads it.

## Auctions

`scripts/auction.py --import 2027` brings in one season's auction and rebuilds the two parquet files. Run it once for each season you want. It saves nothing if a sale doesn't add up. `scripts/aggregator.py` rebuilds the parquet files on every update.

The figures come from the [IPL auction dataset by iplt20players.com](https://iplt20players.com/data), version 1, shared under CC BY 4.0. Any page that shows them has to credit the site and link to that page. The dataset takes its bids from Cricbuzz. It covers 2018 to 2027, but only 2027 has base prices, so earlier seasons won't have the order of the bids yet.

Money is in lakh. 100 lakh is 1 crore.

### `data/auction_squads.csv`

One row for each player in a squad after the auction.

| Column | Meaning |
|---|---|
| `season`, `team` | The season, and the team's name that season |
| `source_id` | The player's id in the dataset, which joins the two files |
| `cricsheet_id` | Empty for some players who haven't played in a match Cricsheet covers |
| `name`, `country`, `role` | From the dataset. The parquet uses the site's name for anyone with a page |
| `how` | `auction`, `retained` or `traded` for 2027. Earlier seasons also have `rtm`, `draft`, `carried` and `replacement` |
| `auction_set` | The set the player was called in, such as `FA1` |
| `base_lakh` | Base price, for players sold at the auction |
| `price_lakh` | What the team paid |
| `pay_lakh` | What the player earns. It is lower than the price for overseas players bought above the ₹18 crore cap |
| `last_team`, `last_price_lakh` | Team and pay the season before |
| `left_early` | `yes` for players who retired or pulled out after being picked |

The parquet adds `player`, the key of the player's page, and `bid_order`, the team that made each bid from first to last. The order is worked out, not recorded: no team bids against itself, and for all 68 sales of 2027 only one order fits each team's number of bids and its last one.

### `data/auction_bids.csv`

One row for each team that bid for a player who was sold: `season`, `source_id`, `name`, `team`, `bids` (how many it made) and `last_bid_lakh`. Unsold players aren't in the dataset.
