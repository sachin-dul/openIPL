# Street poster design

The new look for openIPL, chosen on 2026-12-24 and saved here to pick up later.
**Status: approved on 2026-12-28 and being built on the `street-poster` branch.**

- Design file, every page at desktop and phone width: https://claude.ai/artifact/Jyr6pRkuRbuai2XXvux9zR
- Element-by-element plan, 187 entries (written before round 2; where they differ, the design file wins): https://claude.ai/artifact/D5wH1nVnqfxSSwX3uTmfi9
- The three first directions (Scoreboard, Street poster, Threads): https://claude.ai/artifact/VwrAWCCSxo9McwfUsCy6cF

All three are private to the account that made them.

---

## Questions, answered on 2026-12-28

The design file is drawn with the suggested answer to each, and every suggestion was accepted.

1. **Cap charts with two scales** (Batting and Bowling pages). Split each into two small charts, or keep one chart with two scales?
   - Suggested: split.
   - Answer: Split them.
2. **Names on the scatter charts.** Name only the standouts and show the rest on hover or tap, or keep every name?
   - Suggested: standouts only.
   - Answer: Standouts only.
3. **2026 points table on Home.** Include it, or leave it to the season page?
   - Suggested: leave it to the season page. (Changed in round 2: Home now gives that space to the daily game, the countdown and the shelf.)
   - Answer: Season page only.
4. **Nine files nothing uses** (listed at the end). Delete them in the final sweep, or leave them alone?
   - Suggested: delete.
   - Answer: Delete them in the final sweep.
5. **Player season tables on desktop.** Full width, one above the other, so all 13 columns fit, or side by side with sideways scrolling, as the plan has it?
   - Suggested: full width.
   - Answer: Full width, stacked.
6. **Transfers on phones.** Open one team and fold the other nine, or list all ten in full, as the plan has it?
   - Suggested: fold them.
   - Answer: Fold them.
7. **Start building step 1** (shared parts, Home, Overview) on `new-updated-ui`?
   - Answer: Yes, on a new branch, `street-poster`.

Merging to `main` is a separate yes, once the build is done.

---

## The idea

Loud at the top, quiet in the data. Each page opens with one painted band and one big number, closed by a border of triangles. Below it, stats sit on plain white sheets with square corners and aubergine title strips. Team colours only ever mean teams.

### Colours

| Use | Colours |
|---|---|
| Paint | marigold `#ffb400`, aubergine `#2a0a3c`, red `#c41c08`, teal `#00695c` |
| Sunburst rays | `#ffc640`, `#371250`, `#cf2a14`, `#0a7466` |
| Paper | pale marigold `#ffe9b3`, lighter `#fff4d8`, white, hairline `#e6dbec`, bar track `#f0e8f4`, quiet text `#6a5676` |
| Charts | violet `#6b3fa0` first innings, amber `#c77700` second innings and middle overs (`#9a5b00` as text), teal `#00917f` better and powerplay, red `#c41c08` worse, death overs and wickets |
| Low to high | `#d6eeea` to `#00695c` |
| Ball by ball | dot `#d8cbe0`, 1 to 3 `#a9d8d1`, four `#00917f`, six `#ffb400`, out `#c41c08` |

White text on `#00917f` is too faint. Use `#00695c` behind white, or dark text on `#00917f`.

### Type

- **Shrikhand** for titles and headline numbers only, never below 20px. Its digits have different widths, so never use it for a column of figures.
- **Mukta** 500 to 800 for everything else, never below 13px.
- Neither font has arrows, so arrows are drawn as SVG.

### Band on each page

| Page | Band | Big number or title |
|---|---|---|
| Home | Marigold, champions on teal | 15,757 sixes |
| Overview, Matches, Batting, Analysis | Marigold | the season's own |
| Bowling | Aubergine | the Purple Cap |
| Match | Both teams' colours | both scores, result on a bill |
| Washed-out match | Both teams' colours | "Washed out" |
| Page or match not found | Marigold | "Out!" |
| Players | Red | 809 players |
| Player | The player's team colour | career runs or wickets, over a punched season ticket |
| Teams | Teal | Fifteen teams |
| Team | The team's colour | titles won |
| Transfers | Aubergine | Transfers |
| Matchup | Red | balls faced |
| Head to head | Both teams' colours | each side's wins |

### Parts

- **Sheet:** white, square corners, aubergine strip with a Shrikhand title. Replaces every grey rounded card and the small capital label above it.
- **Lead sheet:** the first sheet on Overview, Batting and Bowling gets a 34px title (28px on phones) and a small triangle edge under its strip, so the main table stands out.
- **Bill:** a white poster, for champions, teams and match results. It stands straight. Nothing on the site is slanted or tilted (decided 2026-12-29).
- **Controls:** white with an aubergine outline, filled aubergine when chosen, marigold on dark strips, 44px tall on phones.
- **Tables:** pale marigold heading row, sorted column red with an arrow. On phones the name stays pinned and the sorted column sits next to it.
- **Logos:** always the real logo, on a white disc over any colour.
- **Bars for players:** the colour of the player's team, one colour for each bar. Red stays for wickets, worse and death overs.
- **Best match or season:** teal on the Batting and Bowling cap charts. On a player's season chart, aubergine on the team colour (marigold for Kolkata and Gujarat, whose colours are too dark).
- **Player pages** put the player's main job first: bowling before batting for a bowler.
- **Charts:** same chart types and same data as now, in the new colours, with Mukta for the text (13 to 15px), aubergine labels, quiet scales in `#6a5676`, `#e6dbec` gridlines and square corners. The live charts have 35 other colours typed into them in 104 places, so each one needs this when its page is built.
- **Economy chart on Analysis:** the economy scale starts at 6, not 0, so the dots spread out.
- **Movement:** the big number's shade drops in once and bars grow in. Nothing moves for people who turn motion off.
- **Waiting, empty, broken:** pale blank strips while loading, never zeros. One plain sentence when empty. A red strip with "Try again" on an error.

### Round 2: the paint is the data

Decoration has to carry a real figure, or it goes.

- **Season rays:** each sunburst ray on Home is a season, as wide as its sixes.
- **Over-by-over border:** one tooth for each over, one side for each team, 0 to 37 runs on the same scale in every match. Used big on Match and small in match lists.
- **Punched ticket:** a hole for every season played, in the team's colour.
- **Ball tape:** an innings or a rivalry, ball by ball.
- **Score board:** every score from 0 up, shaded by how often the batter has made it.
- **Wicket stacks:** one ball for each wicket, stacked by over.

Rules that go with it:

- Sheet titles say what was found, with the plain name beside it. When built, a title comes from a tested rule with a minimum sample, and falls back to the plain name when nothing qualifies.
- One signature picture on each page. A figure appears once on a page.
- Second skills and long tables fold under one line that already gives the answer.
- Every page ends with doors to other pages.
- "Been here before" counts past chases from the same spot. Never call it a prediction.
- Bills never hold charts, and markers sit exactly on their figures.

### How the small lines are written

The captions under each stat should sound like someone who watches a lot of cricket.

- Say it in one or two full sentences: "MS Dhoni has ten scores of 26. Virat Kohli has none."
- No clipped two-beat lines with a punchline, such as "Never 26, never 40" or "Not one boundary."
- Don't tease. A link says what is on the other side: "Mumbai win by one run."
- If the line explains a chart, say what the marks are and stop.
- Say "yellow" and "spike", not "marigold" and "tooth". Those are names for the people building it.
- Every line keeps its figures. A line never claims more than the data shows.
- Fixed text written by hand, such as chart notes, link lines and empty states, goes through the `humanize` skill before it is committed.

### Keeping that voice when the site is live

The `/humanize` skill runs every time the site's data is rebuilt, on the Mac, as the last step of `scripts/aggregator.py`. It can't run in a visitor's browser, because the Claude sign-in would have to be on the public site.

What happens in each update:

1. `scripts/line_patterns.py` writes a plain sentence from the data for every stat that has enough of it.
2. `scripts/humanize_lines.py` sends the new and changed ones to Claude Code, which runs the installed skill. A sentence whose facts didn't change keeps the wording it has, so a normal update only sends a few.
3. Each rewrite is checked. If it changes a figure, a name or a "never", adds a claim, or breaks a voice rule, the plain sentence is used.
4. Everything is saved to `data/aggregated/lines.parquet`. The site reads the `text` column.

If Claude Code is signed out or the plan's limit is reached, the update still finishes with the plain sentences and tries those again next time. To try it without saving: `python scripts/humanize_lines.py --only "V Kohli" --show`.

Tested on 2026-12-28: 180 rewrites of real lines, one refused (it put the figures in a different order). The first full run was done the same day: 1,557 of 1,563 lines rewritten. The other 6 were refused by a fault in the checker and went through after it was fixed. `lines` is in the table list in `web/src/lib/db.ts`, and pages read it with `useLine()` from `web/src/lib/use-line.ts`.

The GitHub job (`.github/workflows/update.yml`) doesn't rebuild the site's data, so the skill doesn't run there. If that changes, it needs a Claude sign-in saved as a repository secret and a copy of the skill in this public repo.

**1. The plain sentences.** All 1,563 pass the voice rules before the skill sees them.

| Line | Shown for | Example | Other forms it needs |
|---|---|---|---|
| Seasons ticket | every player with a match | Thirteen seasons, all with Mumbai. Bumrah didn't play in 2023. | one season; two ("both with"); several teams; a different team each time; more than two gaps |
| Never made | batters with 100 innings | Kohli has never made 26. There's no 40 or 60 either, after 275 innings. | only one or two scores missing |
| Most common score | batters with 20 innings, made 3 times or more | The most common is 0, twelve times. | two scores level; leave out when more are level |
| Wickets by over | bowlers with 20 wickets | All 187 wickets, sorted by the over they came in. Bumrah has bowled 36 balls in the ninth over without taking one. | two empty overs; none; only count overs with 30 balls or more |
| Average when chasing | 25 innings and 10 outs each way | 42.9 average when chasing, helped by 31 not outs. It's 38.5 batting first. | under 10 not outs, make it one sentence |
| Season results | every season | 72 matches had a winner. One was tied and one was washed out. | every match had a winner; only ties; only washouts |
| Toss | every season | Toss winners won 37 of 72 matches | |
| Head to head | every pair of teams | Mumbai lead by 21 wins to 20. | level; one side won them all; one match; a team that no longer plays ("finished ahead") |
| Finals between them | every pair of teams | They've met in four finals and Mumbai won three. | never met; one final; shared |
| Titles | every team | Two titles, the last in 2026. | one title; still waiting; a team that no longer plays |

Names: use the last name after the first mention, but the full name when four or more players share it (Sharma, Singh, Kumar). Keep "de Villiers" and "du Plessis" whole.

**2. The voice rules**, checked on both the plain sentence and the rewrite. A line fails if it has:

- a long dash, a semicolon or curly quotes
- a word from the skill's banned list, or design words like "marigold"
- two sentences in a row of four words or fewer
- "not just X" or "not X, it's Y"
- he, she, his or her
- "1 runs", a blank value or a double space
- more than 170 letters

A rewrite that fails is replaced by the plain sentence. A plain sentence that fails is left out, and the update prints it so the pattern can be fixed.

**3. New patterns** are written with the skill first, then tried on every player or team before they go in. Looking only at Kohli hides the mistakes: the first version of the chasing line read badly for 45 other batters.

### Reasons to come back

- **Whose knock is this?** One real innings a day, shown ball by ball. Name the batter.
- **Countdown and matchbox shelf:** the days left until the season, each with a true fact about that number, kept on a shelf.
- **The rerun:** from 10 February, IPL 2008 again, one match day at a time. Pick a winner, then watch both innings an over at a time. After the final it stays open from the first match.
- **Calls to seal:** yes or no questions for 2027, opened after the final.
- **Drop me anywhere:** one odd, real match out of 1,242.

The daily game's difficulty has not been tried on real people. The countdown assumes IPL 2027 starts on 27 March. Shelf, calls and streaks can be kept in the browser, without accounts.

Held back for later: guess the line of a chart before seeing it, a "has this score happened before" page, a ladder of who held each record, and a match's nearest twin.

### What stays

All 13 Analysis charts, the home and away points matrix, the Decoded section, and every stat and link unless the plan says otherwise.

---

## Build progress

On 2026-12-28 the plan changed: build every page with sub-agents and show only the finished site, with no stop after step 1.

- Done: every shared part (`web/src/components/poster/`), the header, menu, search, season list and footer, colours, fonts, tab titles, the share picture and the site icon.
- Done: the true home side of each match (`web/src/lib/home-side.ts`). `team_1` is whoever batted first, never the home side.
- Done: all 1,563 captions are humanized. The checker no longer reads the initials in "R. P. Singh" as sentence ends.
- Done on 2026-12-29: every page, each measured against the approved design on desktop and phone.
- Done on 2026-12-29: the final sweep. The nine unused files, the old colour names and the old shared parts are gone. Links, keyboard, contrast, reduced motion and the production build were checked.
- Done on 2026-12-29: super-over wins count in every season's points table, so the note under the Overview table is gone.
- Done on 2026-12-29: the rerun of IPL 2008, at `/rerun`, with its card on Home. It opens on 10 February 2027. Until then you can pick the winner of the first match.
- Done on 2026-12-29: the IPL 2027 auction, at the top of Transfers. It isn't in the design file. The aubergine band now opens with the auction, and the season-to-season half keeps its own band, pickers and sheets below. Each contest has a row for every team and a stripe for every bid. Shrikhand's unbreakable space is three times too wide, so prices in titles go through `Priced`.
- Waiting: the merge to `main`, which needs its own approval.

## Build order

Each step leaves the whole site working.

1. Shared parts (including reading `lines.parquet` and one set of chart colours), Home and Overview.
2. Matches, Batting, Bowling.
3. Match, including washed out, tied and not found, and its phone layout.
4. Players and Player, with their phone layouts.
5. Teams, Team, Matchup, Head to head, with their phone layouts.
6. Analysis and Transfers.
7. Final sweep: move the colours written directly into 27 files to the new set, then tab titles, the share picture, and checks for phone, keyboard, contrast, reduced motion and the production build.
8. Merge to `main`, when approved.

---

## Files nothing imported, now deleted (question 4)

Under `web/src/`:

- `components/pill.tsx`
- `components/charts/bump-chart.tsx`
- `components/charts/phase-heatmap.tsx`
- `components/charts/phase-stack.tsx`
- `components/charts/results-grid.tsx`
- `components/charts/spark.tsx`
- `components/charts/wickets-by-over.tsx`
- `app/season/[year]/components/page-tabs.tsx`
- `app/season/[year]/components/season-picker.tsx`
