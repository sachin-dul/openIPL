import { LATEST_SEASON } from "@/lib/seasons";

/**
 * Facts about a number, for the matchbox. `test` is SQL that is true for as
 * long as the sentence is. The page runs it first, so when a new season makes
 * a fact untrue the box quietly moves on to a sentence built from the data.
 */
export type Fact = {
  number: number;
  line: string;
  test: string;
  /** The page about it. */
  href: string;
};

/** Position of a ball in its over. An extra comes just before the ball it repeats. */
const BALL_ORDER = `over, CAST(SPLIT_PART(ball, '.', 1) AS INTEGER),
  CASE WHEN COALESCE(wides, 0) > 0 OR COALESCE(noballs, 0) > 0 THEN 0 ELSE 1 END`;

const pair = (batter: string, bowler: string) =>
  `(SELECT {'balls': COUNT(*), 'runs': SUM(batter_runs), 'fours': COUNT(*) FILTER (WHERE batter_runs = 4),
            'sixes': COUNT(*) FILTER (WHERE batter_runs = 6),
            'outs': COUNT(*) FILTER (WHERE player_out = batter
                AND wicket_kind NOT IN ('run out', 'retired hurt', 'retired out', 'obstructing the field'))}
      FROM ball_by_ball
     WHERE batter = '${batter}' AND bowler = '${bowler}' AND COALESCE(wides, 0) = 0)`;

const innings = (batter: string, season: number, runs: number, balls: number) =>
  `EXISTS (SELECT 1 FROM batting_scorecard
            WHERE batter = '${batter}' AND season = ${season} AND runs = ${runs} AND balls = ${balls})`;

const TITLES = `(SELECT season, CASE WHEN winner LIKE 'Royal Challengers%' THEN 'RCB' ELSE winner END AS winner
                   FROM matches WHERE match_stage = 'Final' AND winner IS NOT NULL)`;

/** Balls faced when a batter first reached the mark in an innings. */
const quickest = (mark: number) => `
  (SELECT MIN(f) AS f, ARG_MIN(batter, f) AS batter, ARG_MIN(season, f) AS season,
          LIST(f ORDER BY f) AS all_of_them, LIST(batter ORDER BY f) AS who
     FROM (SELECT batter, season, MIN(f) AS f
             FROM (SELECT season, match_number, innings, batter,
                          ROW_NUMBER() OVER faced AS f,
                          SUM(batter_runs) OVER (faced ROWS UNBOUNDED PRECEDING) AS made
                     FROM ball_by_ball WHERE COALESCE(wides, 0) = 0
                   WINDOW faced AS (PARTITION BY season, match_number, innings, batter ORDER BY ${BALL_ORDER}))
            WHERE made >= ${mark} GROUP BY season, match_number, innings, batter))`;

/** Runs still needed at the start of the last over of a full chase. */
const LAST_OVERS = `
  (SELECT m.season, m.match_number, ANY_VALUE(m.team_1) AS team_1, ANY_VALUE(m.winner) AS winner,
          ANY_VALUE(CAST(SPLIT_PART(m.team_1_score, '/', 1) AS INTEGER)) + 1 - SUM(b.total_runs) AS needed
     FROM matches m JOIN ball_by_ball b USING (season, match_number)
    WHERE b.innings = 2 AND b.over < 20 AND m.method IS NULL AND COALESCE(m.target_overs, 20) = 20
      AND (m.winner IS NOT NULL OR m.result = 'tie')
      AND EXISTS (SELECT 1 FROM ball_by_ball x WHERE x.season = m.season
                   AND x.match_number = m.match_number AND x.innings = 2 AND x.over = 20)
    GROUP BY m.season, m.match_number)`;

const SEASON_SIXES = `
  (SELECT season, CASE WHEN team LIKE 'Royal Challengers%' THEN 'RCB' ELSE team END AS team, SUM(sixes) AS sixes
     FROM batting_scorecard GROUP BY 1, 2)`;

const TOTALS = `
  (SELECT season, match_number, innings, team, SUM(total_runs) AS runs FROM ball_by_ball GROUP BY ALL)`;

const LOST_WITH_147 = `(SELECT COUNT(*) = 13 AND COUNT(*) FILTER (WHERE win_by_runs > 0) = 0
    FROM matches WHERE SPLIT_PART(team_1_score, '/', 1) = '147' AND winner IS NOT NULL
    AND method IS NULL AND COALESCE(target_overs, 20) = 20)`;

const player = (name: string) => `/player/${encodeURIComponent(name)}`;
const matchesIn = (season: number) => `/season/${season}/matches`;
const rivals = (batter: string, bowler: string) =>
  `/matchup?batter=${encodeURIComponent(batter)}&bowler=${encodeURIComponent(bowler)}`;

export const FACTS: Fact[] = [
  {
    number: 0,
    line: "Dirk Nannes bowled one over in a match in 2011 and conceded 0 runs. Everybody else who has bowled an over or more has gone for something.",
    href: player("DP Nannes"),
    test: `(SELECT COUNT(*) = 1 AND ANY_VALUE(bowler) = 'DP Nannes' AND ANY_VALUE(season) = 2011 AND ANY_VALUE(overs) = 1
              FROM bowling_scorecard WHERE runs = 0 AND overs >= 1)`,
  },
  {
    number: 1,
    line: "Adam Gilchrist bowled 1 ball in the IPL and took a wicket with it. Nobody else has done that.",
    href: player("AC Gilchrist"),
    test: `(SELECT COUNT(*) = 1 AND ANY_VALUE(bowler) = 'AC Gilchrist'
              FROM (SELECT bowler FROM bowling_scorecard GROUP BY bowler
                    HAVING COUNT(*) = 1 AND MAX(overs) = 0.1 AND SUM(wickets) = 1 AND SUM(wides) + SUM(noballs) = 0))`,
  },
  {
    number: 2,
    line: "Billy Stanlake has faced 2 balls in the IPL. The second went for four and won Hyderabad a match by one wicket.",
    href: player("B Stanlake"),
    test: `(SELECT COUNT(*) = 1 AND SUM(b.balls) = 2 AND SUM(b.runs) = 5 AND ANY_VALUE(m.win_by_wickets) = 1
                   AND ANY_VALUE(m.winner) = 'Sunrisers Hyderabad'
              FROM batting_scorecard b JOIN matches m USING (season, match_number) WHERE b.batter = 'B Stanlake')`,
  },
  {
    number: 3,
    line: "Rohit Sharma has won 3 matches by hitting the last ball for six. Nobody else has done it twice.",
    href: player("RG Sharma"),
    test: `(SELECT MAX(n) FILTER (WHERE batter = 'RG Sharma') = 3 AND MAX(n) FILTER (WHERE batter <> 'RG Sharma') = 1
              FROM (SELECT batter, COUNT(*) AS n
                      FROM (SELECT b.season, b.match_number, LAST(b.batter ORDER BY ${BALL_ORDER}) AS batter,
                                   LAST(b.batter_runs ORDER BY ${BALL_ORDER}) AS runs, MAX(b.over) AS last_over,
                                   LAST(CAST(SPLIT_PART(b.ball, '.', 1) AS INTEGER) ORDER BY ${BALL_ORDER}) AS last_ball
                              FROM ball_by_ball b JOIN matches m USING (season, match_number)
                             WHERE b.innings = 2 AND m.win_by_wickets > 0 GROUP BY ALL)
                     WHERE runs = 6 AND last_over = 20 AND last_ball = 6 GROUP BY batter))`,
  },
  {
    number: 4,
    line: "Kolkata and Lucknow finished a super over in 4 balls in 2026. No other super over has been as short.",
    href: matchesIn(2026),
    test: `(SELECT COUNT(*) = 1 AND ANY_VALUE(n) = 4 AND ANY_VALUE(season) = 2026
              FROM (SELECT season, match_number, COUNT(*) AS n, RANK() OVER (ORDER BY COUNT(*)) AS place
                      FROM super_over GROUP BY season, match_number) WHERE place = 1)`,
  },
  {
    number: 5,
    line: "Chennai have won 5 titles, and in none of those years did they finish top of the table.",
    href: "/team/CSK",
    test: `(SELECT COUNT(*) = 5 AND COUNT(*) FILTER (WHERE p.position = 1) = 0
              FROM ${TITLES} t JOIN points_table p ON p.season = t.season AND p.team = t.winner
             WHERE t.winner = 'Chennai Super Kings')`,
  },
  {
    number: 6,
    line: "Rohit Sharma has played in 6 finals and won all of them.",
    href: player("RG Sharma"),
    test: `(SELECT COUNT(*) = 6 AND COUNT(*) FILTER (WHERE b.team = m.winner) = 6
              FROM batting_scorecard b JOIN matches m USING (season, match_number)
             WHERE b.batter = 'RG Sharma' AND m.match_stage = 'Final')`,
  },
  {
    number: 7,
    line: "Jasprit Bumrah has got Rishabh Pant out 7 times, more than any other batter.",
    href: rivals("RR Pant", "JJ Bumrah"),
    test: `(SELECT MAX(outs) FILTER (WHERE batter = 'RR Pant') = 7 AND MAX(outs) FILTER (WHERE batter <> 'RR Pant') < 7
              FROM player_bowler_matchups WHERE bowler = 'JJ Bumrah')`,
  },
  {
    number: 8,
    line: "Rajasthan are the only side to win a match defending 8 or fewer in the last over. They've done it three times.",
    href: "/team/RR",
    test: `(SELECT COUNT(*) = 3 AND COUNT(DISTINCT winner) = 1 AND ANY_VALUE(winner) = 'Rajasthan Royals'
              FROM ${LAST_OVERS} WHERE needed BETWEEN 1 AND 8 AND winner = team_1)`,
  },
  {
    number: 9,
    line: "Indore has had 9 IPL matches, and the side chasing won eight of them.",
    href: matchesIn(2018),
    test: `(SELECT COUNT(*) = 9 AND COUNT(*) FILTER (WHERE win_by_wickets > 0) = 8
              FROM matches WHERE venue LIKE 'Holkar%')`,
  },
  {
    number: 12,
    line: "Rashid Khan has been out first ball 12 times. Nobody else has more than ten.",
    href: player("Rashid Khan"),
    test: `(SELECT MAX(n) FILTER (WHERE batter = 'Rashid Khan') = 12 AND MAX(n) FILTER (WHERE batter <> 'Rashid Khan') = 10
              FROM (SELECT batter, COUNT(*) AS n FROM batting_scorecard
                     WHERE runs = 0 AND balls = 1 AND dismissal NOT IN ('not out', 'retired hurt') GROUP BY batter))`,
  },
  {
    number: 13,
    line: "Teams have made 147 batting first 13 times and lost every one.",
    href: matchesIn(LATEST_SEASON),
    test: LOST_WITH_147,
  },
  {
    number: 14,
    line: "187 for 5 is the most common score in the IPL. Teams have finished on it 14 times.",
    href: matchesIn(LATEST_SEASON),
    test: `(SELECT COUNT(*) = 1 AND ANY_VALUE(score) = '187/5' AND ANY_VALUE(n) = 14
              FROM (SELECT score, COUNT(*) AS n, RANK() OVER (ORDER BY COUNT(*) DESC) AS place
                      FROM (SELECT team_1_score AS score FROM matches UNION ALL SELECT team_2_score FROM matches)
                     WHERE score IS NOT NULL GROUP BY score) WHERE place = 1)`,
  },
  {
    number: 15,
    line: "The side chasing has needed exactly 15 off the last over 20 times, and won 11 of those.",
    href: matchesIn(LATEST_SEASON),
    test: `(SELECT COUNT(*) = 20 AND COUNT(*) FILTER (WHERE winner IS NOT NULL AND winner <> team_1) = 11
              FROM ${LAST_OVERS} WHERE needed = 15)`,
  },
  {
    number: 16,
    line: "There have been 16 tied matches in the IPL, and four of those were in 2020.",
    href: matchesIn(2020),
    test: `(SELECT COUNT(*) = 16 AND COUNT(*) FILTER (WHERE season = 2020) = 4 FROM matches WHERE result = 'tie')`,
  },
  {
    number: 17,
    line: "Chris Gayle hit 17 sixes in an innings of 175 in 2013. Nobody else has hit more than 13.",
    href: player("CH Gayle"),
    test: `(SELECT MAX(sixes) = 17 AND ARG_MAX(batter, sixes) = 'CH Gayle' AND ARG_MAX(runs, sixes) = 175
                   AND ARG_MAX(season, sixes) = 2013 AND MAX(sixes) FILTER (WHERE batter <> 'CH Gayle') = 13
              FROM batting_scorecard)`,
  },
  {
    number: 18,
    line: "Virat Kohli's first title came in 2025, in an 18th season with Bengaluru.",
    href: player("V Kohli"),
    test: `(SELECT MIN(season) = 2025 FROM ${TITLES} WHERE winner = 'RCB')
           AND (SELECT COUNT(DISTINCT season) = 18 AND COUNT(DISTINCT team) FILTER (WHERE team NOT LIKE 'Royal Challengers%') = 0
                  FROM batting_scorecard WHERE batter = 'V Kohli' AND season <= 2025)`,
  },
  {
    number: 19,
    line: "Extras for Bengaluru in the first IPL match. Their top scorer made 18.",
    href: matchesIn(2008),
    test: `(SELECT SUM(extra_runs) = 19 FROM ball_by_ball WHERE season = 2008 AND match_number = 1 AND innings = 2)
           AND (SELECT MAX(runs) = 18 AND ANY_VALUE(team) LIKE 'Royal Challengers%'
                  FROM batting_scorecard WHERE season = 2008 AND match_number = 1 AND innings = 2)`,
  },
  {
    number: 20,
    line: "Washington Sundar made 50 not out in the 2026 final. None of the other Gujarat batters got past 20.",
    href: matchesIn(2026),
    test: `(SELECT MAX(b.runs) FILTER (WHERE b.batter LIKE '%Sundar') = 50
                   AND MAX(b.runs) FILTER (WHERE b.batter NOT LIKE '%Sundar') = 20
              FROM batting_scorecard b JOIN matches m USING (season, match_number)
             WHERE m.season = 2026 AND m.match_stage = 'Final' AND b.team = 'Gujarat Titans')`,
  },
  {
    number: 21,
    line: "Mumbai have beaten Chennai 21 times and lost to them 20 times.",
    href: "/h2h?team1=Mumbai%20Indians&team2=Chennai%20Super%20Kings",
    test: `(SELECT COUNT(*) FILTER (WHERE winner = 'Mumbai Indians') = 21
                   AND COUNT(*) FILTER (WHERE winner = 'Chennai Super Kings') = 20
              FROM matches WHERE team_1 IN ('Mumbai Indians', 'Chennai Super Kings')
               AND team_2 IN ('Mumbai Indians', 'Chennai Super Kings'))`,
  },
  {
    number: 23,
    line: "There have been 23 hat-tricks in the IPL. Two of them came on the same day in April 2017.",
    href: "/season/2017/bowling",
    test: `(SELECT COUNT(*) = 23 AND COUNT(*) FILTER (WHERE m.date = '2017-04-14') = 2
              FROM (SELECT season, match_number, bowler, taken,
                           LAG(taken, 1) OVER spell AS one, LAG(taken, 2) OVER spell AS two, LAG(taken, 3) OVER spell AS three
                      FROM (SELECT *, is_wicket AND wicket_kind IN ('caught', 'bowled', 'lbw', 'stumped', 'caught and bowled', 'hit wicket') AS taken
                              FROM ball_by_ball)
                    WINDOW spell AS (PARTITION BY season, match_number, innings, bowler ORDER BY ${BALL_ORDER})) h
              JOIN matches m USING (season, match_number)
             WHERE taken AND one AND two AND NOT COALESCE(three, FALSE))`,
  },
  {
    number: 24,
    line: "Punjab hit 24 sixes against Kolkata in 2024, the most by one side in an innings.",
    href: matchesIn(2024),
    test: `(SELECT MAX(n) = 24 AND ARG_MAX(team, n) = 'Punjab Kings' AND ARG_MAX(season, n) = 2024 AND ARG_MAX(other, n) = 'Kolkata Knight Riders'
                   AND COUNT(*) FILTER (WHERE n = 24) = 1
              FROM (SELECT b.season, b.match_number, b.team, SUM(b.sixes) AS n,
                           ANY_VALUE(CASE WHEN m.team_1 = b.team THEN m.team_2 ELSE m.team_1 END) AS other
                      FROM batting_scorecard b JOIN matches m USING (season, match_number) GROUP BY ALL))`,
  },
  {
    number: 26,
    line: "MS Dhoni has ten scores of 26. Virat Kohli has none.",
    href: player("MS Dhoni"),
    test: `(SELECT COUNT(*) FILTER (WHERE batter = 'MS Dhoni') = 10 AND COUNT(*) FILTER (WHERE batter = 'V Kohli') = 0
              FROM batting_scorecard WHERE runs = 26)`,
  },
  {
    number: 27,
    line: "The most Jasprit Bumrah has conceded in one over is 27. Pat Cummins hit four sixes in it, in 2020.",
    href: player("JJ Bumrah"),
    test: `(SELECT MAX(runs) = 27 AND ARG_MAX(season, runs) = 2020 AND ARG_MAX(sixes, runs) = 4 AND COUNT(*) FILTER (WHERE runs = 27) = 1
              FROM (SELECT season, match_number, over, SUM(total_runs - COALESCE(byes, 0) - COALESCE(legbyes, 0)) AS runs,
                           COUNT(*) FILTER (WHERE batter = 'PJ Cummins' AND batter_runs = 6) AS sixes
                      FROM ball_by_ball WHERE bowler = 'JJ Bumrah' GROUP BY ALL))`,
  },
  {
    number: 28,
    line: "Vaibhav Suryavanshi had 97 from 28 balls in the 2026 Eliminator, then got out to the next one.",
    href: player("V Suryavanshi"),
    test: `(SELECT COUNT(*) = 1 FROM batting_scorecard b JOIN matches m USING (season, match_number)
             WHERE b.batter = 'V Suryavanshi' AND m.season = 2026 AND m.match_stage = 'Eliminator'
               AND b.runs = 97 AND b.balls = 29 AND b.dismissal <> 'not out')`,
  },
  {
    number: 29,
    line: "Kolkata needed 29 off the last over in Ahmedabad in 2023, and Rinku Singh won it with five sixes.",
    href: matchesIn(2023),
    test: `(SELECT COUNT(*) = 1 FROM ${LAST_OVERS} WHERE season = 2023 AND needed = 29 AND winner = 'Kolkata Knight Riders')
           AND (SELECT MAX(n) = 5 FROM (SELECT COUNT(*) AS n FROM ball_by_ball b JOIN matches m USING (season, match_number)
                 WHERE b.season = 2023 AND b.innings = 2 AND b.over = 20 AND b.batter = 'RK Singh' AND b.batter_runs = 6
                   AND m.venue LIKE 'Narendra Modi%' GROUP BY b.match_number))`,
  },
  {
    number: 30,
    line: "Chris Gayle got to a hundred in 30 balls in 2013. It's still the quickest in the IPL.",
    href: player("CH Gayle"),
    test: `(SELECT f = 30 AND batter = 'CH Gayle' AND season = 2013 AND all_of_them[2] > 30 FROM ${quickest(100)})`,
  },
  {
    number: 32,
    line: "The most wickets in a season is 32. Dwayne Bravo did it in 2013 and Harshal Patel in 2021.",
    href: "/season/2021/bowling",
    test: `(SELECT COUNT(*) = 2 AND ANY_VALUE(n) = 32 AND BOOL_AND((bowler = 'DJ Bravo' AND season = 2013) OR (bowler = 'HV Patel' AND season = 2021))
              FROM (SELECT bowler, season, SUM(wickets) AS n, RANK() OVER (ORDER BY SUM(wickets) DESC) AS place
                      FROM bowling_scorecard GROUP BY bowler, season) WHERE place = 1)`,
  },
  {
    number: 33,
    line: "Rohit Sharma faced 33 balls from Vinay Kumar in the IPL and got out to six of them.",
    href: rivals("RG Sharma", "R Vinay Kumar"),
    test: `(SELECT p.balls = 33 AND p.outs = 6 FROM (SELECT ${pair("RG Sharma", "R Vinay Kumar")} AS p))`,
  },
  {
    number: 35,
    line: "Vaibhav Suryavanshi needed 35 balls for a hundred in 2025. Only Chris Gayle has been quicker.",
    href: player("V Suryavanshi"),
    test: `(SELECT all_of_them[2] = 35 AND who[1] = 'CH Gayle' AND who[2] = 'V Suryavanshi' AND all_of_them[3] > 35 FROM ${quickest(100)})`,
  },
  {
    number: 37,
    line: "The most one over has cost is 37. Chris Gayle did the damage in 2011 and Ravindra Jadeja in 2021.",
    href: matchesIn(2021),
    test: `(SELECT COUNT(*) = 2 AND ANY_VALUE(runs) = 37 AND BOOL_AND((who = 'CH Gayle' AND season = 2011) OR (who = 'RA Jadeja' AND season = 2021))
              FROM (SELECT season, match_number, innings, over, SUM(total_runs) AS runs, ANY_VALUE(batter) AS who,
                           COUNT(DISTINCT batter) AS batters, RANK() OVER (ORDER BY SUM(total_runs) DESC) AS place
                      FROM ball_by_ball GROUP BY season, match_number, innings, over) WHERE place = 1)`,
  },
  {
    number: 45,
    line: "No total comes up more often than 162. Teams have finished on it 45 times.",
    href: matchesIn(LATEST_SEASON),
    test: `(SELECT COUNT(*) = 1 AND ANY_VALUE(runs) = 162 AND ANY_VALUE(n) = 45
              FROM (SELECT runs, COUNT(*) AS n, RANK() OVER (ORDER BY COUNT(*) DESC) AS place FROM ${TOTALS} GROUP BY runs)
             WHERE place = 1)`,
  },
  {
    number: 49,
    line: "Kolkata bowled Bengaluru out for 49 in 2017. No side has been bowled out for less.",
    href: matchesIn(2017),
    test: `(SELECT MIN(runs) = 49 AND ARG_MIN(season, runs) = 2017
              FROM (SELECT season, CAST(SPLIT_PART(score, '/', 1) AS INTEGER) AS runs
                      FROM (SELECT season, team_1_score AS score FROM matches UNION ALL SELECT season, team_2_score FROM matches)
                     WHERE score LIKE '%/10'))
           AND EXISTS (SELECT 1 FROM matches WHERE season = 2017 AND team_2_score = '49/10'
                          AND team_2 LIKE 'Royal Challengers%' AND winner = 'Kolkata Knight Riders')`,
  },
  {
    number: 50,
    line: "Balls from Rashid Khan to Jos Buttler without a boundary.",
    href: rivals("JC Buttler", "Rashid Khan"),
    test: `(SELECT p.balls = 50 AND p.fours + p.sixes = 0 FROM (SELECT ${pair("JC Buttler", "Rashid Khan")} AS p))`,
  },
  {
    number: 52,
    line: "Jasprit Bumrah's best figures are 5 for 10, and Mumbai lost that match by 52 runs.",
    href: player("JJ Bumrah"),
    test: `(SELECT ARG_MAX(wickets, wickets * 1000 - runs) = 5 AND ARG_MAX(runs, wickets * 1000 - runs) = 10
                   AND ARG_MAX(margin, wickets * 1000 - runs) = 52 AND ARG_MAX(lost, wickets * 1000 - runs)
              FROM (SELECT b.wickets, b.runs, m.win_by_runs AS margin, m.winner <> 'Mumbai Indians' AS lost
                      FROM bowling_scorecard b JOIN matches m USING (season, match_number) WHERE b.bowler = 'JJ Bumrah'))`,
  },
  {
    number: 55,
    line: "Teams that won the toss in Hyderabad have lost 55 of the 88 matches there.",
    href: "/team/SRH",
    test: `(SELECT COUNT(*) = 88 AND COUNT(*) FILTER (WHERE toss_winner <> winner) = 55
              FROM matches WHERE venue LIKE 'Rajiv Gandhi%' AND winner IS NOT NULL)`,
  },
  {
    number: 59,
    line: "Chris Gayle hit 59 sixes in 2012. Only Vaibhav Suryavanshi has hit more in one season.",
    href: "/season/2012/batting",
    test: `(SELECT MAX(n) FILTER (WHERE batter = 'CH Gayle' AND season = 2012) = 59 AND COUNT(*) FILTER (WHERE n > 59) = 1
                   AND ARG_MAX(batter, n) = 'V Suryavanshi' AND COUNT(*) FILTER (WHERE n = 59) = 1
              FROM (SELECT batter, season, SUM(sixes) AS n FROM batting_scorecard GROUP BY batter, season))`,
  },
  {
    number: 61,
    line: "Lasith Malinga bowled 61 balls to AB de Villiers, went for 124 and never got them out.",
    href: rivals("AB de Villiers", "SL Malinga"),
    test: `(SELECT p.balls = 61 AND p.runs = 124 AND p.outs = 0 FROM (SELECT ${pair("AB de Villiers", "SL Malinga")} AS p))`,
  },
  {
    number: 66,
    line: "Chris Gayle's 175 in 2013 came off 66 balls. It's still the highest score in the IPL.",
    href: player("CH Gayle"),
    test: `(SELECT MAX(runs) = 175 AND ARG_MAX(balls, runs) = 66 AND ARG_MAX(batter, runs) = 'CH Gayle' AND ARG_MAX(season, runs) = 2013
              FROM batting_scorecard)`,
  },
  {
    number: 67,
    line: "KL Rahul made 152 from 67 balls in 2026 and Delhi still lost. It's the highest score in a defeat.",
    href: player("KL Rahul"),
    test: `(SELECT MAX(b.runs) = 152 AND ARG_MAX(b.batter, b.runs) = 'KL Rahul' AND ARG_MAX(b.balls, b.runs) = 67 AND ARG_MAX(b.season, b.runs) = 2026
              FROM batting_scorecard b JOIN matches m USING (season, match_number) WHERE m.winner <> b.team)`,
  },
  {
    number: 72,
    line: "Sixes by Vaibhav Suryavanshi in 2026. 41 teams have hit fewer in a season.",
    href: "/season/2026/batting",
    test: `(SELECT SUM(sixes) = 72 FROM batting_scorecard WHERE batter = 'V Suryavanshi' AND season = 2026)
           AND (SELECT COUNT(*) FILTER (WHERE sixes < 72) = 41 FROM ${SEASON_SIXES})`,
  },
  {
    number: 73,
    line: "Brendon McCullum made 158 from 73 balls in the first IPL match of all.",
    href: player("BB McCullum"),
    test: innings("BB McCullum", 2008, 158, 73),
  },
  {
    number: 74,
    line: "Kolkata played out 74 dot balls in one innings in 2019. No side has had more.",
    href: matchesIn(2019),
    test: `(SELECT MAX(n) = 74 AND ARG_MAX(team, n) = 'Kolkata Knight Riders' AND ARG_MAX(season, n) = 2019 AND COUNT(*) FILTER (WHERE n = 74) = 1
              FROM (SELECT season, match_number, innings, team, COUNT(*) AS n FROM ball_by_ball WHERE total_runs = 0 GROUP BY ALL))`,
  },
  {
    number: 75,
    line: "Jasprit Bumrah has made 75 runs in the IPL, from 30 innings with the bat.",
    href: player("JJ Bumrah"),
    test: `(SELECT SUM(runs) = 75 AND COUNT(*) = 30 FROM batting_scorecard WHERE batter = 'JJ Bumrah')`,
  },
  {
    number: 76,
    line: "Jofra Archer's four overs went for 76 in 2025, the most anybody has conceded in a match.",
    href: player("JC Archer"),
    test: `(SELECT MAX(runs) = 76 AND ARG_MAX(bowler, runs) = 'JC Archer' AND ARG_MAX(season, runs) = 2025 AND ARG_MAX(overs, runs) = 4
                   AND COUNT(*) FILTER (WHERE runs = 76) = 1 FROM bowling_scorecard)`,
  },
  {
    number: 77,
    line: "MS Dhoni has faced 77 balls from Sunil Narine and hit one four, with no sixes.",
    href: rivals("MS Dhoni", "SP Narine"),
    test: `(SELECT p.balls = 77 AND p.fours = 1 AND p.sixes = 0 FROM (SELECT ${pair("MS Dhoni", "SP Narine")} AS p))`,
  },
  {
    number: 82,
    line: "Bengaluru were all out for 82 in the first IPL match, chasing 223.",
    href: matchesIn(2008),
    test: `EXISTS (SELECT 1 FROM matches WHERE season = 2008 AND match_number = 1 AND team_1_score LIKE '222/%'
                      AND team_2_score = '82/10' AND team_2 LIKE 'Royal Challengers%')`,
  },
  {
    number: 86,
    line: "Krunal Pandya made 86 in 2016, then went nearly nine years without another fifty.",
    href: player("KH Pandya"),
    test: `(SELECT MIN(m.date) = '2016-05-15' AND LIST(m.date ORDER BY m.date)[2] = '2025-04-27' AND FIRST(b.runs ORDER BY m.date) = 86
              FROM batting_scorecard b JOIN matches m USING (season, match_number) WHERE b.batter = 'KH Pandya' AND b.runs >= 50)`,
  },
  {
    number: 91,
    line: "No IPL innings has ever finished on 91. It's the only total between 70 and 236 that's missing.",
    href: matchesIn(LATEST_SEASON),
    test: `(SELECT COUNT(DISTINCT runs) = 166 AND COUNT(*) FILTER (WHERE runs = 91) = 0 FROM ${TOTALS} WHERE runs BETWEEN 70 AND 236)`,
  },
  {
    number: 121,
    line: "The lowest score no batter has ever finished on.",
    test: `(SELECT MIN(n) = 121 FROM RANGE(0, 200) AS t(n) WHERE n NOT IN (SELECT runs FROM batting_scorecard WHERE runs IS NOT NULL))`,
    href: "/players",
  },
  {
    number: 147,
    line: "Teams have made this batting first thirteen times and lost every one.",
    test: LOST_WITH_147,
    href: matchesIn(LATEST_SEASON),
  },
];
