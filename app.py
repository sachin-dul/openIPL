"""openIPL Dashboard — IPL Analytics (Shiny for Python)."""

from pathlib import Path

from shiny import App, reactive, render, ui
import pandas as pd
import plotly.graph_objects as go

from utils.impact import compute_impact_scores
from utils.data_loader import (
    load_matches, load_ball_by_ball, load_batting_scorecards,
    load_bowling_scorecards, load_partnerships, load_fall_of_wickets,
    load_fixtures, load_phase_summaries, load_points_table, load_reviews,
    load_substitutions, load_all_fielding, load_players,
    load_super_over,
)
from utils.charts import (
    horizontal_bar, vertical_bar, line_chart, worm_chart,
    phase_comparison_chart, apply_style,
    manhattan_chart, run_rate_chart,
    team_dna_heatmap, team_radar_chart,
    runs_per_over_innings_compare,
    economy_vs_average_scatter,
    drs_volume_accuracy_scatter, impact_player_subs_by_team,
    player_impact_treemap,
    TEAM_COLORS, LAYOUT_TEMPLATE,
    team_color, team_logo, team_short,
    nice_dtick,
)


def plotly_ui(fig, emphasize_on_hover=False):
    """Render a Plotly figure as HTML. Plotly JS is loaded once in <head>.

    `emphasize_on_hover`: when True, hovering over a trace fades the others
    so the hovered series stands out. Useful for crowded line charts.
    """
    if not emphasize_on_hover:
        return ui.HTML(fig.to_html(full_html=False, include_plotlyjs=False, config={"displayModeBar": False}))

    import uuid
    div_id = f"plt-{uuid.uuid4().hex[:10]}"
    html = fig.to_html(full_html=False, include_plotlyjs=False, config={"displayModeBar": False}, div_id=div_id)
    script = f"""
    <script>
    (function() {{
        var attach = function() {{
            var gd = document.getElementById('{div_id}');
            if (!gd || !gd.on || !gd.data) {{ setTimeout(attach, 50); return; }}
            var n = gd.data.length;
            var dim = 0.18;
            gd.on('plotly_hover', function(ev) {{
                if (!ev.points || !ev.points.length) return;
                var hov = ev.points[0].curveNumber;
                var ops = []; var widths = [];
                for (var i = 0; i < n; i++) {{
                    ops.push(i === hov ? 1 : dim);
                    var w = (gd.data[i].line && gd.data[i].line.width) || 4;
                    widths.push(i === hov ? Math.max(w, 5) : w);
                }}
                Plotly.restyle(gd, {{opacity: ops, 'line.width': widths}});
            }});
            gd.on('plotly_unhover', function() {{
                var ops = []; var widths = [];
                for (var i = 0; i < n; i++) {{ ops.push(1); widths.push(4); }}
                Plotly.restyle(gd, {{opacity: ops, 'line.width': widths}});
            }});
        }};
        attach();
    }})();
    </script>
    """
    return ui.HTML(html + script)


def overs_to_balls(overs):
    """Convert overs (e.g. 11.3) to total legal balls (e.g. 69)."""
    ov = int(overs)
    balls = round((overs - ov) * 10)
    return ov * 6 + balls


def normalize_score(score, overs, target_overs=20):
    """Normalize a score to 20-over equivalent. Only applies to rain-shortened matches (target_overs < 20)."""
    target_overs = pd.to_numeric(target_overs, errors="coerce")
    overs = pd.to_numeric(overs, errors="coerce")
    if pd.isna(target_overs) or target_overs >= 20 or pd.isna(overs) or overs <= 0:
        return score
    full_balls = int(target_overs * 6)
    balls = overs_to_balls(overs)
    if balls >= 120 or balls == 0 or balls != full_balls:
        return score
    return score * 120 / balls


def exclude_no_results(matches_df):
    """Filter out abandoned/no-result matches — these don't count in official stats."""
    if "result" in matches_df.columns:
        return matches_df[matches_df["result"] != "no result"]
    return matches_df


def compute_nr_match_numbers(matches_df):
    """Return set of match numbers that are no-result."""
    if "result" in matches_df.columns:
        return set(matches_df[matches_df["result"] == "no result"]["match_number"])
    return set()


def has_rain_shortened(matches_df):
    """Check if any matches were rain-shortened (target_overs < 20)."""
    if "target_overs" not in matches_df.columns:
        return False
    t = pd.to_numeric(matches_df["target_overs"], errors="coerce")
    return (t.dropna() < 20).any()


HOME_VENUES = {
    "Chennai Super Kings": ["MA Chidambaram Stadium, Chepauk, Chennai"],
    "Mumbai Indians": ["Wankhede Stadium, Mumbai"],
    "Royal Challengers Bengaluru": [
        "M Chinnaswamy Stadium, Bengaluru",
        "Shaheed Veer Narayan Singh International Cricket Stadium, Raipur",
    ],
    "Kolkata Knight Riders": ["Eden Gardens, Kolkata"],
    "Rajasthan Royals": [
        "Sawai Mansingh Stadium, Jaipur",
        "Barsapara Cricket Stadium, Guwahati",
        "ACA Stadium, Guwahati",
    ],
    "Sunrisers Hyderabad": ["Rajiv Gandhi International Stadium, Uppal, Hyderabad"],
    "Delhi Capitals": ["Arun Jaitley Stadium, Delhi"],
    "Punjab Kings": [
        "Maharaja Yadavindra Singh International Cricket Stadium, New Chandigarh",
        "New International Cricket Stadium, New Chandigarh",
        "Himachal Pradesh Cricket Association Stadium, Dharamshala",
    ],
    "Gujarat Titans": ["Narendra Modi Stadium, Ahmedabad"],
    "Lucknow Super Giants": ["Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium, Lucknow"],
}


def is_home_venue(team, venue):
    return venue in HOME_VENUES.get(team, [])

RAIN_AVG_FOOTNOTE = '<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">Rain-shortened matches excluded from averages</div>'
RAIN_PHASE_FOOTNOTE = '<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">* Includes rain-shortened match(es) where each ball is assigned to a phase based on adjusted overs (PP = 30% of total balls, remaining 70% split equally between middle and death)</div>'


def empty_state(message="No data available"):
    """Styled empty state placeholder."""
    return ui.HTML(
        f'<div class="empty-state">'
        f'<div class="icon">&#128202;</div>'
        f'<div class="message">{message}</div>'
        f'</div>'
    )


def styled_table(df, highlight_cols=None, bold_cols=None, align_right=None, player_col=None, player_teams=None, row_highlight=None, impact_players=None, sticky_first_col=False):
    """Render a DataFrame as a styled HTML table.

    highlight_cols: list of column names to highlight with accent color
    bold_cols: list of column names to render bold
    align_right: list of column names to right-align (numeric cols)
    player_col: column name containing player names (to prepend team logo)
    player_teams: dict mapping player name -> team name
    row_highlight: optional iterable of bools aligned with df rows; True rows get a tinted background
    impact_players: optional set of player names to flag with an "IMP" badge in the player_col
    """
    highlight_cols = highlight_cols or []
    bold_cols = bold_cols or []
    align_right = align_right or []
    player_teams = player_teams or {}
    row_highlight = list(row_highlight) if row_highlight is not None else [False] * len(df)
    impact_players = impact_players or set()

    # Right-align all columns except player/name columns (first col, bold cols, player col)
    if not align_right:
        text_cols = set(bold_cols or [])
        if player_col:
            text_cols.add(player_col)
        for col in df.columns:
            if col not in text_cols:
                align_right.append(col)

    def sticky_th():
        return "position:sticky;left:0;z-index:3;box-shadow:1px 0 0 #e5e7eb;"

    def sticky_td(bg_color):
        return f"position:sticky;left:0;background:{bg_color};z-index:1;box-shadow:1px 0 0 #e5e7eb;"

    header_cells = []
    for c in df.columns:
        th_extra = sticky_th() if (sticky_first_col and c == player_col) else ""
        header_cells.append(
            f'<th style="padding:8px 12px;text-align:{"right" if c in align_right else "left"};'
            f'border-bottom:2px solid #1a56db;font-weight:700;font-size:12px;color:#1a56db;'
            f'text-transform:uppercase;letter-spacing:0.5px;background:#f8f9fc;{th_extra}">{c}</th>'
        )
    header = "".join(header_cells)
    rows = ""
    for i, (_, row) in enumerate(df.iterrows()):
        if i < len(row_highlight) and row_highlight[i]:
            bg = "#ecfdf5"  # soft emerald tint — denotes "not out / still in"
            row_extra = "border-left:3px solid #10b981;"
        else:
            bg = "#f9fafb" if i % 2 == 1 else "transparent"
            row_extra = ""
        sticky_bg = "#ffffff" if bg == "transparent" else bg
        cells = ""
        for c in df.columns:
            val = row[c]
            style = f'padding:8px 12px;text-align:{"right" if c in align_right else "left"};color:#1f2937;white-space:nowrap;'
            if c in highlight_cols:
                style += "color:#1a56db;font-weight:700;"
            elif c in bold_cols:
                style += "font-weight:700;"
            if sticky_first_col and c == player_col:
                style += sticky_td(sticky_bg)
            if c == player_col:
                name = str(val)
                prefix = ""
                if name in player_teams:
                    logo_url = team_logo(player_teams[name])
                    if logo_url:
                        prefix = f'<img src="{logo_url}" style="height:18px;width:18px;object-fit:contain;vertical-align:middle;margin-right:6px" onerror="this.style.display=\'none\'">'
                suffix = ""
                if name in impact_players:
                    suffix = (' <span title="Impact Player" style="display:inline-block;margin-left:6px;padding:1px 5px;'
                              'font-size:9px;font-weight:700;letter-spacing:0.5px;color:#7c3aed;'
                              'background:#f5f3ff;border:1px solid #ddd6fe;border-radius:3px;'
                              'vertical-align:middle">IMP</span>')
                val = f'{prefix}{name}{suffix}'
            cells += f'<td style="{style}">{val}</td>'
        rows += f'<tr style="background:{bg};border-bottom:1px solid #e5e7eb;{row_extra}">{cells}</tr>'

    return ui.HTML(
        f'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px;font-family:Golos UI,sans-serif">'
        f'<thead><tr>{header}</tr></thead><tbody>{rows}</tbody></table></div>'
    )


# ──────────────────────────────────────────────
# UI
# ──────────────────────────────────────────────
try:
    matches_df = load_matches()
    match_choices = {
        str(int(row["match_number"])): f"Match {int(row['match_number'])}: {team_short(row['team_1'])} vs {team_short(row['team_2'])} ({row['date']})"
        for _, row in matches_df.sort_values("match_number", ascending=False).iterrows()
    }
except Exception:
    matches_df = pd.DataFrame()
    match_choices = {"0": "No matches found"}

app_ui = ui.page_navbar(
    ui.nav_spacer(),
    # Overview
    ui.nav_panel("Overview",
        ui.tags.div(
            ui.output_ui("overview_last_updated"),
            style="float:right; padding-top:14px; max-width:60%;",
        ),
        # Stats tabs — compact on mobile, full grid on desktop
        ui.navset_pill(
            ui.nav_panel("Key Stats",
                ui.tags.div(style="margin-top:12px;"),
                ui.layout_columns(
                    ui.value_box(ui.tags.span("Matches Played", style="text-decoration:underline;"), ui.tags.span(ui.output_text("overview_matches"), style="font-weight:700;"), theme="primary"),
                    ui.value_box(ui.tags.span("Highest Total", style="text-decoration:underline;"), ui.tags.span(ui.output_text("overview_highest"), style="font-weight:700;"), ui.output_text("overview_highest_team"), theme="success"),
                    ui.value_box(ui.tags.span("Lowest Total", style="text-decoration:underline;"), ui.tags.span(ui.output_text("overview_lowest"), style="font-weight:700;"), ui.output_text("overview_lowest_team"), theme="warning"),
                    ui.value_box(ui.tags.span("Closest Match", style="text-decoration:underline;"), ui.tags.span(ui.output_text("closest_match"), style="font-weight:700;"), ui.output_text("closest_match_detail"), theme="danger"),
                    col_widths={"sm": [6, 6, 6, 6], "lg": [3, 3, 3, 3]},
                ),
            ),
            ui.nav_panel("Leaders",
                ui.tags.div(style="margin-top:12px;"),
                ui.layout_columns(
                    ui.value_box(ui.tags.span("Leading Run Scorer", style="text-decoration:underline;"), ui.tags.span(ui.output_ui("top_scorer"), style="font-weight:700;"), ui.output_ui("top_scorer_runs"), theme="light"),
                    ui.value_box(ui.tags.span("Leading Wicket Taker", style="text-decoration:underline;"), ui.tags.span(ui.output_ui("top_bowler"), style="font-weight:700;"), ui.output_ui("top_bowler_wkts"), theme="light"),
                    col_widths={"sm": [6, 6], "md": [6, 6]},
                ),
            ),
            ui.nav_panel("Numbers",
                ui.tags.div(style="margin-top:12px;"),
                ui.layout_columns(
                    ui.value_box(ui.tags.span("Total Sixes", style="text-decoration:underline;"), ui.tags.span(ui.output_text("total_sixes"), style="font-weight:700;"), theme="light"),
                    ui.value_box(ui.tags.span("Total Fours", style="text-decoration:underline;"), ui.tags.span(ui.output_text("total_fours"), style="font-weight:700;"), theme="light"),
                    ui.value_box(ui.tags.span("Toss Winner Won", style="text-decoration:underline;"), ui.tags.span(ui.output_ui("toss_win_pct"), style="font-weight:700;"), theme="light"),
                    ui.value_box(ui.tags.span("Chose to Field", style="text-decoration:underline;"), ui.tags.span(ui.output_ui("field_first_pct"), style="font-weight:700;"), theme="light"),
                    col_widths={"sm": [6, 6, 6, 6], "lg": [3, 3, 3, 3]},
                ),
            ),
            id="overview_stats_tabs",
        ),
        # Row 3: Points Table with team colors
        ui.layout_columns(
            ui.card(ui.card_header("Points Table"), ui.output_ui("overview_points_table")),
            col_widths=[12],
        ),
        # Row 4: Recent Results
        ui.layout_columns(
            ui.card(ui.card_header("Recent Results"), ui.output_ui("recent_results")),
            col_widths=[12],
        ),
        # Row 5: Charts
        ui.layout_columns(
            ui.card(ui.card_header("Wins: Bat First vs Chase"), ui.output_ui("overview_pie")),
            ui.card(ui.card_header("Average Score by Innings"), ui.output_ui("overview_avg_innings")),
            col_widths=[6, 6],
        ),
        # Row 6: Explosive performances
        ui.layout_columns(
            ui.card(
                ui.card_header(
                    ui.tags.div(
                        ui.tags.span("Most Sixes", style="font-weight:600;"),
                        ui.input_select("sixes_view", None, {"overall": "Overall", "innings": "Best in an Innings"}, width="160px"),
                        style="display:flex;align-items:center;justify-content:space-between;width:100%;",
                    ),
                ),
                ui.output_ui("most_sixes_chart"),
            ),
            ui.card(
                ui.card_header(
                    ui.tags.div(
                        ui.tags.span("Most Fours", style="font-weight:600;"),
                        ui.input_select("fours_view", None, {"overall": "Overall", "innings": "Best in an Innings"}, width="160px"),
                        style="display:flex;align-items:center;justify-content:space-between;width:100%;",
                    ),
                ),
                ui.output_ui("most_fours_chart"),
            ),
            col_widths=[6, 6],
        ),
    ),

    # Batting
    ui.nav_panel("Batting",
        ui.layout_columns(
            ui.card(ui.card_header("Orange Cap Race"), ui.output_ui("orange_cap_chart")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Batting Leaderboard"), ui.output_ui("batting_leaderboard")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Highest Scores"), ui.output_ui("highest_scores")),
            ui.card(ui.card_header("Best Strike Rates (min 30 balls)"), ui.output_ui("best_sr")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Most Boundaries"), ui.output_ui("boundaries_chart")),
            ui.card(
                ui.card_header(
                    ui.tags.div(
                        ui.tags.span("Batting by Phase", style="font-weight:600;"),
                        ui.input_select("batting_phase_team", None, {"All Teams": "All Teams"}, width="150px"),
                        style="display:flex;align-items:center;justify-content:space-between;width:100%;",
                    ),
                ),
                ui.output_ui("batting_phase_chart"),
            ),
            col_widths=[6, 6],
        ),
    ),

    # Bowling
    ui.nav_panel("Bowling",
        ui.layout_columns(
            ui.card(ui.card_header("Purple Cap Race"), ui.output_ui("purple_cap_chart")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Bowling Leaderboard"), ui.output_ui("bowling_leaderboard")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Best Bowling Figures"), ui.output_ui("best_figures")),
            ui.card(ui.card_header("Best Economy (min 10 overs)"), ui.output_ui("best_economy")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Most Dot Balls"), ui.output_ui("dots_chart")),
            ui.card(
                ui.card_header(
                    ui.tags.div(
                        ui.tags.span("Bowling by Phase", style="font-weight:600;"),
                        ui.input_select("bowling_phase_team", None, {"All Teams": "All Teams"}, width="150px"),
                        style="display:flex;align-items:center;justify-content:space-between;width:100%;",
                    ),
                ),
                ui.output_ui("bowling_phase_chart"),
            ),
            col_widths=[6, 6],
        ),
    ),

    # Fielding & Partnerships
    ui.nav_panel("Fielding & Partnerships",
        ui.h4("Fielding", class_="mt-3 mb-2"),
        ui.layout_columns(
            ui.card(ui.card_header("Fielding Leaderboard"), ui.output_ui("fielding_table")),
            col_widths=[12],
        ),
        ui.h4("Partnerships", class_="mt-3 mb-2"),
        ui.layout_columns(
            ui.card(ui.card_header("Opening Pairs Leaderboard"), ui.output_ui("opening_pairs_leaderboard")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Top 10 Partnerships"), ui.output_ui("partnerships_chart")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Best Partnership by Wicket"), ui.output_ui("best_by_wicket_chart")),
            col_widths=[12],
        ),
    ),

    # Team Analysis
    ui.nav_panel("Season Analysis",
        ui.layout_columns(
            ui.card(
                ui.card_header("Standings Progression"),
                ui.output_ui("bump_chart"),
            ),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(
                ui.card_header(
                    ui.HTML(
                        '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;">'
                        '<span>Player Contribution to Team Success'
                        '<span class="beta-badge">BETA</span>'
                        '</span>'
                        '<span class="info-icon" tabindex="0" aria-label="How impact is calculated">i'
                        '<span class="info-popup">'
                        '<strong>Impact</strong> measures each player\'s contribution across batting, bowling and fielding on a single runs-equivalent scale.<br><br>'
                        '<strong>Batting:</strong> <code>(R + 10·N) × S</code> — runs plus 10 per not-out, multiplied by relative strike rate (clamped 0.5–2×).<br><br>'
                        '<strong>Bowling:</strong> <code>(O × E × 0.45) + (W × S₁ × wickets)</code>, then × K — balls bowled × relative economy, plus wickets × league avg wicket-cost × relative bowling strike rate.<br><br>'
                        '<strong>Fielding:</strong> catches × 8 + stumpings × 12 + run-outs × 6.<br><br>'
                        '<strong>Pressure layer:</strong> ±15% nudge per ball based on phase (PP/Mid/Death), wickets-in-hand, and chase RRR/RR ratio.<br><br>'
                        '<em>Beta — the model is still being tuned; rankings may shift as weights are calibrated.</em>'
                        '</span>'
                        '</span>'
                        '</div>'
                    ),
                ),
                ui.output_ui("player_impact_chart"),
            ),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Scoring Rhythm — Avg runs per over by team"), ui.output_ui("season_team_dna")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Team Fingerprint (batting + bowling by phase)"), ui.output_ui("season_radar")),
            ui.card(
                ui.card_header(
                    ui.tags.div(
                        ui.tags.span("Runs per over — 1st vs 2nd innings", style="font-weight:600;"),
                        ui.input_select("runs_innings_team", None, {"All Teams": "All Teams"}, width="150px"),
                        style="display:flex;align-items:center;justify-content:space-between;width:100%;",
                    ),
                ),
                ui.output_ui("season_runs_innings"),
            ),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Economy vs Bowling Average (min 4 overs)"), ui.output_ui("season_econ_avg")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Toss Decisions"), ui.output_ui("toss_decision_chart")),
            ui.card(ui.card_header("Toss Win = Match Win?"), ui.output_ui("toss_match_chart")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(
                ui.card_header(
                    ui.HTML(
                        '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;">'
                        '<span>DRS Reviews</span>'
                        '<span class="info-icon" tabindex="0" aria-label="How DRS metrics are calculated">i'
                        '<span class="info-popup">'
                        '<strong>Umpire — Accuracy</strong> = (Stood + Umpire\'s Call) / total reviews.<br>'
                        '<strong>Team — Success</strong> = Overturned / total reviews.<br><br>'
                        'Umpire\'s Call helps the umpire\'s accuracy, but not the team\'s success — the on-field decision stands.<br><br>'
                        'Numbered bubbles group ties at the same (volume, accuracy) coordinate; hover any bubble for individual names with their stood / UC / overturned breakdown. Umpires with fewer than 2 reviews are excluded.'
                        '</span>'
                        '</span>'
                        '</div>'
                    ),
                ),
                ui.tags.style("#drs_view .form-check-inline { margin-right: 1.25rem; } #drs_view-label { display:none; }"),
                ui.div(
                    ui.input_radio_buttons("drs_view", None, choices={"umpire": "By Umpire", "team": "By Team"}, selected="umpire", inline=True),
                    style="display:flex;justify-content:flex-end;",
                ),
                ui.output_ui("drs_scatter_chart"),
            ),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Impact Player Introductions — by over"), ui.output_ui("season_subs_chart")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(
                ui.card_header("Team Phase Comparison"),
                ui.tags.style("""
                    .phase-controls {
                        display: flex !important;
                        justify-content: flex-end !important;
                        align-items: center !important;
                        gap: 24px;
                        width: 100%;
                    }
                    .phase-controls > .form-group,
                    .phase-controls > .shiny-input-radiogroup {
                        margin: 0 !important;
                        display: flex;
                        flex-direction: column;
                        justify-content: center;
                    }
                    .phase-controls .control-label {
                        display: block;
                        margin: 0 0 6px 0;
                        font-weight: 500;
                        line-height: 1.2;
                        font-size: 13px;
                    }
                    #phase_perspective .form-check-inline { margin-right: 1.25rem; }
                    #phase_metric { width: 130px; }
                """),
                ui.div(
                    ui.input_radio_buttons("phase_perspective", "Perspective", choices={"batting": "Batting", "bowling": "Bowling"}, selected="batting", inline=True),
                    ui.input_select("phase_metric", "Metric", choices={"run_rate": "Run Rate", "wickets": "Wickets", "boundaries": "Boundaries", "dots": "Dots"}),
                    class_="phase-controls",
                ),
                ui.output_ui("team_phase_chart"),
            ),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Venue Performance"), ui.output_ui("venue_table"), full_screen=True),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Home vs Away — Overall"), ui.output_ui("home_away_overall")),
            ui.card(ui.card_header("Home vs Away — By Team"), ui.output_ui("home_advantage_chart")),
            col_widths=[4, 8],
        ),
    ),

    # Match Centre
    ui.nav_panel("Match Centre",
        ui.layout_columns(
            ui.card(
                ui.input_select("match_select", "Select Match", choices=match_choices),
                ui.output_ui("match_header"),
            ),
            col_widths=[12],
        ),
        ui.output_ui("match_super_over_card"),
        ui.layout_columns(
            ui.card(ui.card_header("Key Stats"), ui.output_ui("match_key_moments")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Worm Chart"), ui.output_ui("match_worm")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.output_ui("match_manhattan_1_header"), ui.output_ui("match_manhattan_1")),
            ui.card(ui.output_ui("match_manhattan_2_header"), ui.output_ui("match_manhattan_2")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("Run Rate — Current vs Required"), ui.output_ui("match_run_rate")),
            col_widths=[12],
        ),
        ui.layout_columns(
            ui.card(ui.output_ui("scorecard_bat_1_header"), ui.output_ui("scorecard_bat_1")),
            ui.card(ui.output_ui("scorecard_bat_2_header"), ui.output_ui("scorecard_bat_2")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.output_ui("scorecard_bowl_1_header"), ui.output_ui("scorecard_bowl_1")),
            ui.card(ui.output_ui("scorecard_bowl_2_header"), ui.output_ui("scorecard_bowl_2")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.output_ui("match_phase_1_header"), ui.output_ui("match_phase_1")),
            ui.card(ui.output_ui("match_phase_2_header"), ui.output_ui("match_phase_2")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.output_ui("match_partnership_1_header"), ui.output_ui("match_partnership_1")),
            ui.card(ui.output_ui("match_partnership_2_header"), ui.output_ui("match_partnership_2")),
            col_widths=[6, 6],
        ),
        ui.layout_columns(
            ui.card(ui.card_header("DRS Reviews"), ui.output_ui("match_reviews")),
            ui.card(ui.card_header("Substitutions"), ui.output_ui("match_subs")),
            col_widths=[6, 6],
        ),
    ),

    title=ui.tags.span("openIPL", style="font-weight:900;cursor:pointer;", title="Go to Overview"),
    id="nav",
    theme=ui.Theme("flatly"),
    header=ui.head_content(
        ui.tags.script(src="https://cdn.plot.ly/plotly-2.35.2.min.js", type="text/javascript"),

        ui.tags.style("""
            @font-face {
                font-family: 'Golos UI';
                src: url('/static/fonts/golos-ui_vf.woff2') format('woff2-variations'),
                     url('/static/fonts/golos-ui_vf.woff2') format('woff2');
                font-weight: 400 900;
                font-display: swap;
                font-style: normal;
            }
            body, .card, .card-header, .card-body, .form-control, .nav-link, .navbar-brand, table {
                font-family: 'Golos UI', system-ui, -apple-system, sans-serif !important;
            }
            .card-header, .card-header * { font-weight: 600 !important; }
            /* Tabular figures for numeric content so columns line up. Prose stays
               proportional (better word spacing) since these only target tables,
               chart text, and elements that opt in via the .tabular-nums class. */
            table, .js-plotly-plot text, .tabular-nums {
                font-variant-numeric: tabular-nums;
                font-feature-settings: "tnum";
            }
            .info-icon {
                display:inline-flex; align-items:center; justify-content:center;
                width:16px; height:16px; border-radius:50%;
                background:#e5e7eb; color:#374151;
                font-size:11px; font-weight:600; cursor:help;
                position:relative; user-select:none;
            }
            .info-icon:hover { background:#d1d5db; }
            .info-icon .info-popup {
                visibility:hidden; opacity:0; transition:opacity 120ms;
                position:absolute; top:22px; right:0; z-index:1000;
                background:#ffffff; color:#1f2937;
                font-size:12px; line-height:1.65;
                padding:14px 16px; border-radius:8px;
                width:380px; max-width:80vw; text-align:left; cursor:default;
                box-shadow:0 8px 24px rgba(0,0,0,0.15), 0 0 0 1px rgba(0,0,0,0.06);
            }
            .info-icon .info-popup, .info-icon .info-popup * { font-weight:400 !important; }
            .info-icon .info-popup strong { font-weight:600 !important; color:#111827; }
            .info-icon:hover .info-popup, .info-icon:focus-within .info-popup {
                visibility:visible; opacity:1;
            }
            .info-popup code {
                background:#f3f4f6; color:#1f2937;
                padding:1px 5px; border-radius:3px;
                font-size:11px; font-family:ui-monospace,monospace;
            }
            .beta-badge {
                display:inline-block; background:#fef3c7; color:#92400e;
                font-size:10px; font-weight:700; letter-spacing:0.5px;
                padding:2px 6px; border-radius:4px; margin-left:6px;
                vertical-align:1px;
            }
        """),

        ui.tags.script("""
            // Close mobile hamburger nav after selecting a page
            document.addEventListener('click', function(e) {
                var link = e.target.closest('a[data-bs-toggle="tab"]');
                if (!link) return;
                var navCollapse = document.querySelector('.navbar-collapse.show');
                if (!navCollapse) return;
                navCollapse.classList.remove('show');
                navCollapse.classList.add('collapse');
                var toggler = document.querySelector('.navbar-toggler');
                if (toggler) toggler.setAttribute('aria-expanded', 'false');
            });

            // Clicking the openIPL brand sends the user to the Overview tab.
            document.addEventListener('click', function(e) {
                var brand = e.target.closest('.navbar-brand');
                if (!brand) return;
                e.preventDefault();
                var tabs = document.querySelectorAll('a[data-bs-toggle="tab"]');
                for (var i = 0; i < tabs.length; i++) {
                    if (tabs[i].textContent.trim() === 'Overview') {
                        tabs[i].click();
                        window.scrollTo(0, 0);
                        break;
                    }
                }
            });
        """),
    ),
)


# ──────────────────────────────────────────────
# SERVER
# ──────────────────────────────────────────────
def server(input, output, session):

    @reactive.calc
    def nr_match_numbers():
        """Match numbers of abandoned/no-result matches — excluded from stats."""
        return compute_nr_match_numbers(load_matches())

    def stat_matches():
        """Matches excluding no-result — for all stat calculations."""
        return exclude_no_results(load_matches())

    def stat_bbb():
        """Ball-by-ball excluding no-result matches."""
        bbb = load_ball_by_ball()
        nr = nr_match_numbers()
        return bbb[~bbb["match_number"].isin(nr)] if nr and not bbb.empty else bbb

    def stat_bat():
        """Batting scorecards excluding no-result matches."""
        bat = load_batting_scorecards()
        nr = nr_match_numbers()
        return bat[~bat["match_number"].isin(nr)] if nr and not bat.empty else bat

    def stat_bowl():
        """Bowling scorecards excluding no-result matches."""
        bowl = load_bowling_scorecards()
        nr = nr_match_numbers()
        return bowl[~bowl["match_number"].isin(nr)] if nr and not bowl.empty else bowl

    def stat_phase():
        """Phase summaries excluding no-result matches."""
        phase = load_phase_summaries()
        nr = nr_match_numbers()
        return phase[~phase["match_number"].isin(nr)] if nr and not phase.empty else phase

    @reactive.calc
    def player_teams():
        """Map player name -> team for the current season (from scorecards)."""
        mapping = {}
        bat = load_batting_scorecards()
        if not bat.empty and "team" in bat.columns and "batter" in bat.columns:
            for _, r in bat[["batter", "team"]].drop_duplicates("batter").iterrows():
                mapping[r["batter"]] = r["team"]
        bowl = load_bowling_scorecards()
        if not bowl.empty and "team" in bowl.columns and "bowler" in bowl.columns:
            for _, r in bowl[["bowler", "team"]].drop_duplicates("bowler").iterrows():
                if r["bowler"] not in mapping:
                    mapping[r["bowler"]] = r["team"]
        return mapping

    # Populate team filters for phase charts
    @reactive.effect
    def populate_phase_teams():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return
        teams = sorted(bbb["team"].dropna().unique().tolist())
        choices = {"All Teams": "All Teams"}
        choices.update({t: t for t in teams})
        ui.update_select("batting_phase_team", choices=choices)
        ui.update_select("bowling_phase_team", choices=choices)
        ui.update_select("runs_innings_team", choices=choices)

    # ── Overview ──────────────────────────────

    @render.text
    def overview_matches():
        m = load_matches()
        return str(len(m))

    @render.ui
    def overview_last_updated():
        """Small header line on the Overview page showing the most
        recently played match."""
        m = load_matches()
        if m.empty:
            return ui.HTML("")
        mc = m.copy()
        mc["mn"] = pd.to_numeric(mc["match_number"], errors="coerce")
        mc = mc.dropna(subset=["mn"]).sort_values("mn")
        if mc.empty:
            return ui.HTML("")
        row = mc.iloc[-1]
        try:
            date_label = pd.to_datetime(row["date"]).strftime("%b %-d, %Y")
        except Exception:
            date_label = str(row.get("date", ""))
        return ui.HTML(
            f'<div style="font-size:12px;color:#6b7280;line-height:1.4;text-align:right;">'
            f'Last match updated: <strong style="color:#1f2937">M{int(row["mn"])} — '
            f'{team_short(row["team_1"])} vs {team_short(row["team_2"])}</strong>'
            f' <span style="color:#9ca3af">· {date_label}</span></div>'
        )



    @reactive.calc
    def all_scores():
        matches = stat_matches()
        # Exclude rain-shortened matches from highest/lowest totals
        if "target_overs" in matches.columns:
            matches = matches[pd.to_numeric(matches["target_overs"], errors="coerce").fillna(20) >= 20]
        scores = []
        for _, row in matches.iterrows():
            for col, tcol, opp_col in [("team_1_score", "team_1", "team_2"), ("team_2_score", "team_2", "team_1")]:
                s = str(row[col])
                if "/" in s:
                    scores.append((int(s.split("/")[0]), s, row[tcol], row[opp_col], row["match_number"]))
        return scores

    @render.text
    def overview_highest():
        scores = all_scores()
        if not scores:
            return "-"
        best = max(scores, key=lambda x: x[0])
        return f"{best[1]}"

    @render.text
    def overview_highest_team():
        scores = all_scores()
        if not scores:
            return ""
        best = max(scores, key=lambda x: x[0])
        return f"{team_short(best[2])} vs {team_short(best[3])}, M{best[4]}"

    @render.text
    def overview_lowest():
        scores = all_scores()
        if not scores:
            return "-"
        worst = min(scores, key=lambda x: x[0])
        return f"{worst[1]}"

    @render.text
    def overview_lowest_team():
        scores = all_scores()
        if not scores:
            return ""
        worst = min(scores, key=lambda x: x[0])
        return f"{team_short(worst[2])} vs {team_short(worst[3])}, M{worst[4]}"

    def recent_form_map(matches_df, n=5):
        """Map team → list of last n results in chronological order ('W'/'L'/'NR')."""
        out = {}
        if matches_df.empty:
            return out
        m = matches_df.sort_values("match_number")
        # Only consider league-stage matches for form displayed on points table
        m = m[m["match_stage"].astype(str).str.lower() == "league"] if "match_stage" in m.columns else m
        teams = set(m["team_1"].dropna()) | set(m["team_2"].dropna())
        for team in teams:
            played = m[(m["team_1"] == team) | (m["team_2"] == team)].tail(n)
            results = []
            for _, row in played.iterrows():
                if str(row.get("result", "")).lower() == "no result":
                    results.append("NR")
                elif row.get("winner") == team:
                    results.append("W")
                else:
                    results.append("L")
            out[team] = results
        return out

    def next_match_map(fixtures_df, matches_df=None):
        """Map team -> next scheduled fixture (earliest date), skipping any match
        that already has a result in matches.csv (compared by match_number)."""
        if fixtures_df is None or fixtures_df.empty:
            return {}
        df = fixtures_df.copy()
        df["date"] = pd.to_datetime(df["date"], errors="coerce")
        df = df.dropna(subset=["date"]).sort_values("date")
        played = set()
        if matches_df is not None and not matches_df.empty and "match_number" in matches_df.columns:
            played = set(pd.to_numeric(matches_df["match_number"], errors="coerce").dropna().astype(int))
        out = {}
        for _, r in df.iterrows():
            try:
                if int(r["match_number"]) in played:
                    continue
            except (ValueError, TypeError):
                pass
            venue = r.get("venue", "")
            for team_col, opp_col in [("team_1", "team_2"), ("team_2", "team_1")]:
                t = r[team_col]
                if t not in out:
                    out[t] = {
                        "opp": r[opp_col],
                        "date_label": r["date"].strftime("%b %-d"),
                        "venue": venue,
                        "is_home": is_home_venue(t, venue),
                    }
        return out

    def form_badges_html(results):
        """Render W/L/NR results as colored badges; most recent one underlined."""
        if not results:
            return '<span style="color:#9ca3af;font-size:12px">–</span>'
        colors = {"W": "#16a34a", "L": "#dc2626", "NR": "#9ca3af"}
        badges = []
        last_idx = len(results) - 1
        for i, r in enumerate(results):
            wrapper_style = (
                "display:inline-block;padding-bottom:3px;"
                + ("border-bottom:2px solid #374151;" if i == last_idx else "")
                + "margin:0 2px;"
            )
            badge_style = (
                "display:inline-block;width:22px;height:22px;line-height:22px;"
                f"text-align:center;border-radius:5px;background:{colors[r]};"
                "color:white;font-weight:700;font-size:11px;"
            )
            badges.append(
                f'<span style="{wrapper_style}"><span style="{badge_style}">{r}</span></span>'
            )
        return "".join(badges)

    @render.ui
    def overview_points_table():
        pt = load_points_table()
        if pt.empty:
            return empty_state("Points table not available")
        pt = pt.copy()
        matches_df = load_matches()
        form_by_team = recent_form_map(matches_df, n=5)
        next_by_team = next_match_map(load_fixtures(), matches_df)
        show_next = bool(next_by_team)

        rows_html = ""
        for _, r in pt.iterrows():
            logo = team_logo(r["team"])
            short = team_short(r["team"])
            nrr = f"{r['net_run_rate']:+.3f}"
            form_html = form_badges_html(form_by_team.get(r["team"], []))
            next_cell = ""
            if show_next:
                nx = next_by_team.get(r["team"])
                if nx:
                    opp_logo = team_logo(nx["opp"])
                    opp_logo_html = (f'<img src="{opp_logo}" style="height:16px;width:16px;'
                                     f'object-fit:contain;vertical-align:middle;margin-right:4px" '
                                     f'onerror="this.style.display=\'none\'">' if opp_logo else "")
                    ha_color = "#16a34a" if nx["is_home"] else "#6b7280"
                    ha_label = "(H)" if nx["is_home"] else "(A)"
                    ha_text = (f'<span title="{nx["venue"]}" style="color:{ha_color};'
                               f'font-weight:600;margin-left:4px">{ha_label}</span>')
                    next_html = (f'<span style="white-space:nowrap;color:#1f2937">vs '
                                 f'{opp_logo_html}<strong>{team_short(nx["opp"])}</strong>{ha_text}</span>'
                                 f'<span style="color:#6b7280;font-size:0.85em;margin-left:6px">{nx["date_label"]}</span>')
                else:
                    next_html = '<span style="color:#9ca3af">—</span>'
                next_cell = f'<td style="text-align:left;padding:6px;white-space:nowrap">{next_html}</td>'
            rows_html += f"""<tr style="border-bottom:1px solid #e5e7eb">
                <td style="text-align:center;padding:6px;color:#6b7280">{int(r['position'])}</td>
                <td style="white-space:nowrap;padding:6px"><img src="{logo}" style="height:22px;width:22px;object-fit:contain;vertical-align:middle;margin-right:8px" onerror="this.style.display='none'"><strong style="color:#1f2937">{short}</strong> <span style="color:#6b7280;font-size:0.85em">{r['team']}</span></td>
                <td style="text-align:center;padding:6px;color:#1f2937">{int(r['played'])}</td>
                <td style="text-align:center;color:#16a34a;font-weight:600;padding:6px">{int(r['won'])}</td>
                <td style="text-align:center;color:#dc2626;padding:6px">{int(r['lost'])}</td>
                <td style="text-align:center;padding:6px;color:#6b7280">{int(r['no_result'])}</td>
                <td style="text-align:center;padding:6px;color:#1f2937">{nrr}</td>
                <td style="text-align:center;padding:6px;color:#1a56db"><strong>{int(r['points'])}</strong></td>
                <td style="text-align:center;padding:6px;white-space:nowrap">{form_html}</td>
                {next_cell}
            </tr>"""
        next_th = '<th style="padding:8px;text-align:left;color:#1a56db;font-size:12px;text-transform:uppercase">Next</th>' if show_next else ""
        return ui.HTML(f"""<table style="width:100%;border-collapse:collapse;font-size:14px;color:#1f2937">
            <thead><tr style="border-bottom:2px solid #1a56db;text-align:center">
                <th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">#</th><th style="padding:8px;text-align:left;color:#1a56db;font-size:12px;text-transform:uppercase">Team</th>
                <th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">P</th><th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">W</th><th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">L</th>
                <th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">NR</th><th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">NRR</th><th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">Pts</th>
                <th style="padding:8px;color:#1a56db;font-size:12px;text-transform:uppercase">Form</th>
                {next_th}
            </tr></thead><tbody style="line-height:2.2">{rows_html}</tbody></table>""")

    def toss_matches():
        """Matches for toss stats: exclude no-result only (rain-shortened games still have a toss outcome)."""
        return exclude_no_results(load_matches())

    def has_abandoned():
        """Check if any matches were abandoned."""
        m = load_matches()
        return "result" in m.columns and (m["result"] == "no result").any()

    @render.ui
    def toss_win_pct():
        m = toss_matches()
        if m.empty:
            return ui.HTML("-")
        wins = (m["toss_winner"] == m["winner"]).sum()
        pct = round(wins / len(m) * 100)
        foot = '<div style="font-size:10px;color:#6b7280;margin-top:4px">Abandoned matches excluded</div>' if has_abandoned() else ""
        return ui.HTML(f'{wins}/{len(m)} <span style="font-size:0.6em;color:#6b7280;">({pct}%)</span>{foot}')

    @render.ui
    def field_first_pct():
        m = toss_matches()
        if m.empty:
            return ui.HTML("-")
        ff = (m["toss_decision"] == "field").sum()
        pct = round(ff / len(m) * 100)
        foot = '<div style="font-size:10px;color:#6b7280;margin-top:4px">Abandoned matches excluded</div>' if has_abandoned() else ""
        return ui.HTML(f'{ff}/{len(m)} <span style="font-size:0.6em;color:#6b7280;">({pct}%)</span>{foot}')

    def player_with_logo(name):
        """Return player name with team logo HTML inline."""
        pt = player_teams()
        if name in pt:
            logo_url = team_logo(pt[name])
            if logo_url:
                return ui.HTML(
                    f'<span style="display:inline-flex;align-items:center;gap:6px">'
                    f'<img src="{logo_url}" style="height:0.85em;width:0.85em;object-fit:contain" onerror="this.style.display=\'none\'">'
                    f'<span>{name}</span></span>'
                )
        return name

    @render.ui
    def top_scorer():
        agg = batting_agg()
        if agg.empty:
            return "-"
        return player_with_logo(agg.iloc[0]["batter"])

    @render.ui
    def top_scorer_runs():
        agg = batting_agg()
        if agg.empty:
            return ""
        return f"{int(agg.iloc[0]['runs'])} runs"

    @render.ui
    def top_bowler():
        agg = bowling_agg()
        if agg.empty:
            return "-"
        return player_with_logo(agg.iloc[0]["bowler"])

    @render.ui
    def top_bowler_wkts():
        agg = bowling_agg()
        if agg.empty:
            return ""
        return f"{int(agg.iloc[0]['wickets'])} wickets"

    @render.text
    def total_sixes():
        bbb = stat_bbb()
        if bbb.empty:
            return "0"
        return str(int(bbb["is_six"].sum()))

    @render.text
    def total_fours():
        bbb = stat_bbb()
        if bbb.empty:
            return "0"
        return str(int(bbb["is_four"].sum()))

    @render.ui
    def overview_pie():
        m = stat_matches()
        has_rain = has_rain_shortened(m)
        # Exclude rain-shortened matches — no clear bat-first/chase distinction
        if has_rain and "target_overs" in m.columns:
            m = m[pd.to_numeric(m["target_overs"], errors="coerce").fillna(20) >= 20]
        if m.empty:
            return empty_state()
        bat_wins = len(m[m["win_by_runs"].astype(int) > 0])
        chase_wins = len(m[m["win_by_wickets"].astype(int) > 0])
        fig = go.Figure(go.Pie(
            labels=["Bat First", "Chasing"],
            values=[bat_wins, chase_wins],
            hole=0.45,
            marker=dict(colors=["#dc2626", "#16a34a"], line=dict(color="#ffffff", width=2)),
            textinfo="label+percent",
            textfont=dict(size=13),
        ))
        fig.update_layout(height=300, showlegend=False,
                          margin=dict(l=10, r=10, t=10, b=10),
                          paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", font=dict(color="#1f2937"))
        chart = plotly_ui(fig)
        if has_rain:
            return ui.TagList(chart, ui.HTML('<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">Rain-shortened matches excluded</div>'))
        return chart

    @render.ui
    def overview_avg_innings():
        m = stat_matches()
        if m.empty:
            return empty_state()
        has_rain = has_rain_shortened(m)
        # Exclude rain-shortened matches from averages (they skew unnaturally)
        if has_rain and "target_overs" in m.columns:
            m = m[pd.to_numeric(m["target_overs"], errors="coerce").fillna(20) >= 20]
        m["s1"] = m["team_1_score"].apply(lambda x: int(str(x).split("/")[0]) if "/" in str(x) else 0)
        m["s2"] = m["team_2_score"].apply(lambda x: int(str(x).split("/")[0]) if "/" in str(x) else 0)
        avg1 = m["s1"].mean()
        avg2 = m["s2"].mean()
        fig = go.Figure(go.Bar(
            x=["1st Innings", "2nd Innings"], y=[avg1, avg2],
            marker=dict(color=["#1a73e8", "#45B7D1"], cornerradius=4),
            text=[f"{avg1:.0f}", f"{avg2:.0f}"], textposition="outside",
            textfont=dict(size=13, color="#374151"), width=0.5,
        ))
        fig.update_layout(height=300, yaxis_title="Avg Score",
                          margin=dict(l=40, r=10, t=50, b=10),
                          paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", font=dict(color="#1f2937"))
        fig.update_xaxes(gridcolor="rgba(0,0,0,0.05)", zeroline=False)
        fig.update_yaxes(gridcolor="rgba(0,0,0,0.08)", zeroline=False,
                         range=[0, max(avg1, avg2) * 1.15])
        chart = plotly_ui(fig)
        if has_rain:
            return ui.TagList(chart, ui.HTML(RAIN_AVG_FOOTNOTE))
        return chart

    @reactive.calc
    def closest_match_data():
        """Find the closest match by margin.

        Super-over matches always rank as the closest contest in regulation
        (margin = 0 runs / 0 wickets). When multiple super overs exist,
        break ties by the smallest super-over margin itself; if still tied,
        pick the most recent match.
        """
        m = load_matches()
        if m.empty:
            return None
        super_overs = m[(m["result"].astype(str) == "tie") & m["winner"].astype(str).str.strip().ne("")]
        if not super_overs.empty:
            so = load_super_over()
            so_margin = {}  # match_number -> winning_runs - losing_runs in super over
            for mn, grp in (so.groupby("match_number") if not so.empty else []):
                totals = grp.groupby("team")["total_runs"].sum()
                if len(totals) >= 2:
                    so_margin[int(mn)] = int(totals.max() - totals.min())
            best = sorted(
                ((int(r["match_number"]),
                  so_margin.get(int(r["match_number"]), 10**6),
                  r) for _, r in super_overs.iterrows()),
                key=lambda t: (t[1], -t[0]),  # tightest super over, then most recent
            )
            row = best[0][2]
            return (0, "Super Over", row)
        bat_wins = m[m["win_by_runs"].astype(int) > 0]
        chase_wins = m[m["win_by_wickets"].astype(int) > 0]
        closest = None
        if not bat_wins.empty:
            row = bat_wins.loc[bat_wins["win_by_runs"].astype(int).idxmin()]
            closest = (int(row["win_by_runs"]), f"by {int(row['win_by_runs'])} runs", row)
        if not chase_wins.empty:
            row = chase_wins.loc[chase_wins["win_by_wickets"].astype(int).idxmin()]
            margin = int(row["win_by_wickets"])
            if closest is None or margin <= 2:
                closest = (margin, f"by {margin} wicket{'s' if margin > 1 else ''}", row)
        return closest

    @render.text
    def closest_match():
        data = closest_match_data()
        return data[1] if data else "-"

    @render.text
    def closest_match_detail():
        data = closest_match_data()
        if not data:
            return ""
        row = data[2]
        loser = row["team_1"] if row["winner"] == row["team_2"] else row["team_2"]
        return f"{team_short(row['winner'])} vs {team_short(loser)}, M{row['match_number']}"

    @render.ui
    def recent_results():
        m = load_matches()
        if m.empty:
            return empty_state("No match results available")
        m = m.sort_values("match_number", ascending=False)
        cards_html = ""
        for _, row in m.iterrows():
            t1, t2 = row["team_1"], row["team_2"]
            s1 = str(row["team_1_score"]) if str(row["team_1_score"]) != "nan" else "-"
            s2 = str(row["team_2_score"]) if str(row["team_2_score"]) != "nan" else "-"
            winner = str(row.get("winner", ""))
            result = str(row.get("result", ""))
            is_no_result = result == "no result" or winner == "nan" or winner == ""
            logo1, logo2 = team_logo(t1), team_logo(t2)
            mn = int(row["match_number"])
            is_dls = str(row.get("method", "")) == "D/L"
            if is_no_result:
                w1 = w2 = "opacity:0.6"
                margin = "No Result"
            elif winner == t1:
                w1 = "font-weight:800"
                w2 = "opacity:0.6"
                if int(row["win_by_wickets"]) > 0:
                    margin = f"{winner} won by {int(row['win_by_wickets'])} wickets"
                elif int(row["win_by_runs"]) > 0:
                    margin = f"{winner} won by {int(row['win_by_runs'])} runs"
                else:
                    margin = f"{winner} won the Super Over"
            else:
                w1 = "opacity:0.6"
                w2 = "font-weight:800"
                if int(row["win_by_wickets"]) > 0:
                    margin = f"{winner} won by {int(row['win_by_wickets'])} wickets"
                elif int(row["win_by_runs"]) > 0:
                    margin = f"{winner} won by {int(row['win_by_runs'])} runs"
                else:
                    margin = f"{winner} won the Super Over"
            if is_dls and not is_no_result:
                margin = f"{margin} (D/L)"
            cards_html += f"""
            <div class="rr-card" onclick="goToMatch('{mn}')">
                <div style="font-size:11px;color:#6b7280;margin-bottom:8px">Match {mn} &bull; {row['date']}</div>
                <div style="display:flex;align-items:center;margin-bottom:6px;{w1}">
                    <img src="{logo1}" style="height:24px;width:24px;object-fit:contain;flex-shrink:0" onerror="this.style.display='none'">
                    <span style="margin-left:8px;white-space:nowrap;flex:1;color:#1f2937">{team_short(t1)}</span>
                    <span class="tabular-nums" style="font-size:13px;white-space:nowrap;color:#1f2937">{s1}</span>
                </div>
                <div style="display:flex;align-items:center;{w2}">
                    <img src="{logo2}" style="height:24px;width:24px;object-fit:contain;flex-shrink:0" onerror="this.style.display='none'">
                    <span style="margin-left:8px;white-space:nowrap;flex:1;color:#1f2937">{team_short(t2)}</span>
                    <span class="tabular-nums" style="font-size:13px;white-space:nowrap;color:#1f2937">{s2}</span>
                </div>
                <div style="font-size:11px;color:#6b7280;margin-top:8px;border-top:1px solid #e5e7eb;padding-top:4px;white-space:nowrap">{margin}</div>
                {"" if is_no_result else f'<div style="font-size:11px;color:#6b7280;margin-top:4px;white-space:nowrap">POM: <strong style="color:#1a56db">{row["player_of_match"]}</strong></div>'}
            </div>"""
        return ui.HTML(f"""
        <style>
        .rr-scroll {{ display:flex; gap:12px; overflow-x:auto; padding:4px 0; scroll-behavior:smooth; -webkit-overflow-scrolling:touch; }}
        .rr-scroll::-webkit-scrollbar {{ height:6px; }}
        .rr-scroll::-webkit-scrollbar-thumb {{ background:#9ca3af; border-radius:3px; }}
        .rr-scroll::-webkit-scrollbar-track {{ background:transparent; }}
        .rr-card {{ flex:0 0 220px; border:1px solid #e5e7eb; border-radius:10px; padding:14px; background:#ffffff; cursor:pointer; transition:border-color 0.2s, box-shadow 0.2s; }}
        .rr-card:hover {{ border-color:#1a56db; box-shadow:0 2px 8px rgba(26,86,219,0.12); }}
        </style>
        <script>
        function goToMatch(mn) {{
            var sel = document.querySelector('#match_select');
            if (sel) {{ sel.value = mn; sel.dispatchEvent(new Event('change')); }}
            var tabs = document.querySelectorAll('.navbar .nav-link, [data-bs-toggle="tab"]');
            tabs.forEach(function(tab) {{ if (tab.textContent.trim() === 'Match Centre') tab.click(); }});
            window.scrollTo(0, 0);
        }}
        </script>
        <div class="rr-scroll">{cards_html}</div>""")

    def boundary_chart(stat, view_value, color):
        """Shared logic for most sixes/fours charts."""
        bat = stat_bat()
        if bat.empty:
            return empty_state()
        pt = player_teams()
        if view_value == "overall":
            top = bat.groupby("batter").agg(count=(stat, "sum"), innings=(stat, "count")).reset_index()
            top = top.nlargest(10, "count")
            top["team_code"] = top["batter"].map(lambda b: f" ({team_short(pt[b])})" if b in pt else "")
            top["label"] = top["batter"] + top["team_code"] + " — " + top["innings"].astype(str) + " inn"
        else:
            matches = stat_matches()
            top = bat.sort_values([stat, "strike_rate"], ascending=[False, False]).head(10)[["batter", stat, "runs", "balls", "team", "match_number"]].copy()
            top = top.merge(matches[["match_number", "team_1", "team_2"]], on="match_number", how="left")
            top["opponent"] = top.apply(lambda r: team_short(r["team_2"]) if r["team"] == r["team_1"] else team_short(r["team_1"]), axis=1)
            top["team_code"] = top["batter"].map(lambda b: f" ({team_short(pt[b])})" if b in pt else "")
            top["label"] = top["batter"] + top["team_code"] + " vs " + top["opponent"] + ", M" + top["match_number"].astype(str)
            top["count"] = top[stat]
        colors = [team_color(pt.get(b, "")) for b in top["batter"]]
        fig = go.Figure(go.Bar(
            x=top["count"], y=top["label"], orientation="h",
            marker=dict(color=colors, line=dict(width=0), cornerradius=4),
            text=top["count"], textposition="outside", textfont=dict(size=13, color="#374151"),
        ))
        fig.update_layout(yaxis=dict(autorange="reversed"))
        fig.update_xaxes(dtick=nice_dtick(top["count"].max()))
        return plotly_ui(apply_style(fig, height=max(300, len(top) * 40)))

    @render.ui
    def most_sixes_chart():
        return boundary_chart("sixes", input.sixes_view(), "#FF6B6B")

    @render.ui
    def most_fours_chart():
        return boundary_chart("fours", input.fours_view(), "#1a73e8")

    # ── Batting ───────────────────────────────

    @reactive.calc
    def batting_agg():
        bat = stat_bat()
        if bat.empty:
            return pd.DataFrame()
        bat["dismissed"] = bat["dismissal"].apply(lambda d: 0 if str(d).strip().lower() == "not out" else 1)
        bat["fifty"] = bat["runs"].apply(lambda r: 1 if 50 <= r < 100 else 0)
        bat["hundred"] = bat["runs"].apply(lambda r: 1 if r >= 100 else 0)
        agg = bat.groupby("batter").agg(
            runs=("runs", "sum"), innings=("runs", "count"),
            balls=("balls", "sum"), fours=("fours", "sum"), sixes=("sixes", "sum"),
            dismissals=("dismissed", "sum"),
            fifties=("fifty", "sum"), hundreds=("hundred", "sum"),
        ).reset_index()
        agg["avg"] = agg.apply(lambda r: round(r["runs"] / r["dismissals"], 2) if r["dismissals"] > 0 else float("inf"), axis=1)
        agg["sr"] = agg.apply(lambda r: round(r["runs"] / r["balls"] * 100, 2) if r["balls"] > 0 else 0, axis=1)
        return agg.sort_values(["runs", "sr", "innings"], ascending=[False, False, True])

    @render.ui
    def orange_cap_chart():
        agg = batting_agg()
        if agg.empty:
            return empty_state()
        return plotly_ui(horizontal_bar(agg.head(10), x="runs", y="batter", title="", text="runs", player_teams=player_teams()))

    @render.ui
    def batting_leaderboard():
        agg = batting_agg().head(15)
        if agg.empty:
            return empty_state()
        tbl = agg.copy()
        tbl["avg"] = tbl["avg"].apply(lambda x: f"{x:.2f}" if x != float("inf") else "-")
        return styled_table(tbl.drop(columns=["dismissals"]).rename(columns={
            "batter": "Batter", "runs": "Runs", "innings": "Inn",
            "balls": "Balls", "fours": "4s", "sixes": "6s", "fifties": "50s", "hundreds": "100s", "avg": "Avg", "sr": "SR",
        }), highlight_cols=["Runs"], bold_cols=["Batter"], player_col="Batter", player_teams=player_teams())

    @render.ui
    def highest_scores():
        bat = stat_bat()
        if bat.empty:
            return empty_state()
        matches = load_matches()
        top = bat.nlargest(10, "runs")[["batter", "runs", "balls", "fours", "sixes", "strike_rate", "team", "match_number", "dismissal"]].copy()
        # Add opponent and match info
        def get_opponent(row):
            m = matches[matches["match_number"] == row["match_number"]]
            if m.empty:
                return ""
            m = m.iloc[0]
            return m["team_2"] if row["team"] == m["team_1"] else m["team_1"]
        top["opponent"] = top.apply(get_opponent, axis=1)
        top["opponent"] = top["opponent"].apply(lambda t: team_short(t))
        top["match"] = "M" + top["match_number"].astype(str)
        # Append "*" to Runs when batter was not out (cricket convention).
        not_out = top["dismissal"].astype(str).str.strip().str.lower() == "not out"
        top["runs"] = top["runs"].astype(int).astype(str) + not_out.map({True: "*", False: ""})
        top = top[["batter", "runs", "balls", "fours", "sixes", "strike_rate", "opponent", "match"]]
        top.columns = ["Batter", "Runs", "Balls", "4s", "6s", "SR", "vs", "Match"]
        return styled_table(top, highlight_cols=["Runs"], bold_cols=["Batter"], player_col="Batter", player_teams=player_teams())

    @render.ui
    def best_sr():
        agg = batting_agg()
        if agg.empty:
            return empty_state()
        q = agg[agg["balls"] >= 30].nlargest(10, "sr")[["batter", "sr", "runs", "balls"]].copy()
        q.columns = ["Batter", "SR", "Runs", "Balls"]
        return styled_table(q, highlight_cols=["SR"], bold_cols=["Batter"], player_col="Batter", player_teams=player_teams())

    @render.ui
    def boundaries_chart():
        agg = batting_agg()
        if agg.empty:
            return empty_state()
        agg = agg.copy()
        agg["boundaries"] = agg["fours"] + agg["sixes"]
        top = agg.nlargest(10, "boundaries").reset_index(drop=True)
        pt = player_teams()
        labels = [f"{b} ({team_short(pt[b])})" if b in pt else b for b in top["batter"]]
        fig = go.Figure()
        fig.add_trace(go.Bar(
            x=labels, y=top["fours"], name="Fours",
            marker=dict(color="#1a73e8", cornerradius=4),
        ))
        fig.add_trace(go.Bar(
            x=labels, y=top["sixes"], name="Sixes",
            marker=dict(color="#FF6B6B", cornerradius=4),
        ))
        fig.update_layout(barmode="stack", showlegend=True,
                          legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
                          margin=dict(l=10, r=10, t=40, b=10),
                          paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", font=dict(color="#1f2937"))
        fig.update_xaxes(gridcolor="rgba(0,0,0,0.05)", zeroline=False)
        fig.update_yaxes(gridcolor="rgba(0,0,0,0.08)", zeroline=False)
        return plotly_ui(fig)

    @render.ui
    def batting_phase_chart():
        bbb = stat_bbb()
        if bbb.empty:
            return empty_state()
        dls = has_rain_shortened(stat_matches())
        team_filter = input.batting_phase_team()
        if team_filter and team_filter != "All Teams":
            bbb = bbb[bbb["team"] == team_filter]
        # Run Rate uses legal balls (team convention, reconciles with bowling chart).
        # Boundary % / Dot Ball % use balls faced (batter convention, matches Statsguru):
        # balls faced excludes wides but includes no-balls.
        et = bbb["extra_type"].astype(str)
        is_wide = et.str.contains("wides", na=False)
        is_legal = ~is_wide & ~et.str.contains("noballs", na=False)
        bbb_b = bbb.assign(
            legal=is_legal.astype(int),
            faced=(~is_wide).astype(int),
            dot=((bbb["total_runs"] == 0) & (~is_wide)).astype(int),
            four=bbb["is_four"].astype(int),
            six=bbb["is_six"].astype(int),
        )
        phase_bat = bbb_b.groupby("phase").agg(
            runs=("total_runs", "sum"),
            legal_balls=("legal", "sum"),
            faced_balls=("faced", "sum"),
            sixes=("six", "sum"),
            fours=("four", "sum"),
            dots=("dot", "sum"),
        ).reset_index()
        phase_bat["Run Rate"] = phase_bat.apply(lambda r: round(r["runs"] / r["legal_balls"] * 6, 2) if r["legal_balls"] > 0 else 0, axis=1)
        phase_bat["Boundary %"] = phase_bat.apply(lambda r: round((r["sixes"] + r["fours"]) / r["faced_balls"] * 100, 1) if r["faced_balls"] > 0 else 0, axis=1)
        phase_bat["Dot Ball %"] = phase_bat.apply(lambda r: round(r["dots"] / r["faced_balls"] * 100, 1) if r["faced_balls"] > 0 else 0, axis=1)
        labels = {"powerplay": "Powerplay (1-6)", "middle": "Middle (7-15)", "death": "Death (16-20)"}
        phase_bat["phase_label"] = phase_bat["phase"].map(labels)
        ordered = ["Powerplay (1-6)", "Middle (7-15)", "Death (16-20)"]
        phase_bat = phase_bat.set_index("phase_label").reindex(ordered).reset_index()
        # Filter out phases with no data
        phase_bat = phase_bat.dropna(subset=["Run Rate"])
        if phase_bat.empty:
            return empty_state("No data for selected team")
        y_labels = phase_bat["phase_label"].tolist()

        metrics = ["Run Rate", "Boundary %", "Dot Ball %"]
        z = phase_bat[metrics].fillna(0).values
        # Normalize each column independently so colors are comparable within each metric
        z_norm = z.copy().astype(float)
        for col in range(z_norm.shape[1]):
            cmin, cmax = z_norm[:, col].min(), z_norm[:, col].max()
            z_norm[:, col] = (z_norm[:, col] - cmin) / (cmax - cmin) if cmax > cmin else 0.5
        text = [[f"{v}" for v in row] for row in z]

        # Choose text color based on normalized intensity
        text_colors = [["white" if z_norm[r][c] > 0.55 else "#1f2937" for c in range(len(metrics))] for r in range(len(y_labels))]
        fig = go.Figure(go.Heatmap(
            z=z_norm, x=metrics, y=y_labels,
            text=text, texttemplate="%{text}", textfont=dict(size=16),
            colorscale=[[0, "#eff6ff"], [0.5, "#60a5fa"], [1, "#1a56db"]],
            showscale=False, xgap=3, ygap=3,
            hovertemplate="%{y}<br>%{x}: %{text}<extra></extra>",
        ))
        for r in range(len(y_labels)):
            for c in range(len(metrics)):
                fig.add_annotation(
                    x=metrics[c], y=y_labels[r], text=text[r][c],
                    showarrow=False, font=dict(size=16, color=text_colors[r][c], family="Golos UI, sans-serif"),
                )
        fig.update_traces(texttemplate="")
        chart_height = max(120, len(y_labels) * 55 + 30)
        fig.update_layout(
            **LAYOUT_TEMPLATE, margin=dict(l=0, r=0, t=30, b=0, autoexpand=True), height=chart_height,
            xaxis=dict(side="top"), yaxis=dict(autorange="reversed"),
        )

        # Donut: Runs by Phase
        phase_colors = ["#1a73e8", "#45B7D1", "#e8f4f8"]
        donut = go.Figure(go.Pie(
            labels=phase_bat["phase_label"], values=phase_bat["runs"],
            hole=0.55, marker=dict(colors=phase_colors, line=dict(color="white", width=2)),
            textinfo="label+percent", textfont=dict(size=11),
            hovertemplate="%{label}<br>%{value} runs (%{percent})<extra></extra>",
        ))
        donut.update_layout(
            **LAYOUT_TEMPLATE, margin=dict(l=0, r=0, t=25, b=0), height=180,
            showlegend=False,
            annotations=[dict(text="Runs", x=0.5, y=0.5, font_size=13, showarrow=False)],
        )
        children = [
            ui.div(plotly_ui(fig), style="max-width:500px;margin:0 auto;"),
            ui.HTML('<hr style="border:none;border-top:1px solid #eee;margin:24px 0;">'),
            ui.div(
                ui.p("Runs by Phase", style="text-align:center;font-weight:600;font-size:13px;margin:0 0 -10px 0;color:#6b7280;"),
                plotly_ui(donut),
                style="max-width:280px;margin:0 auto;",
            ),
        ]
        if dls:
            children.append(ui.HTML(RAIN_PHASE_FOOTNOTE))
        return ui.div(*children)

    # ── Bowling ───────────────────────────────

    @reactive.calc
    def bowling_agg():
        bowl = stat_bowl()
        if bowl.empty:
            return pd.DataFrame()
        agg = bowl.groupby("bowler").agg(
            wickets=("wickets", "sum"), innings=("wickets", "count"),
            overs=("overs", "sum"), runs=("runs", "sum"), maidens=("maidens", "sum"),
            dots=("dots", "sum"), wides=("wides", "sum"), noballs=("noballs", "sum"),
        ).reset_index()
        agg["economy"] = agg.apply(lambda r: round(r["runs"] / r["overs"], 2) if r["overs"] > 0 else 0, axis=1)
        agg["avg"] = agg.apply(lambda r: round(r["runs"] / r["wickets"], 2) if r["wickets"] > 0 else float("inf"), axis=1)
        # Strike rate: balls per wicket
        agg["sr"] = agg.apply(lambda r: round(overs_to_balls(r["overs"]) / r["wickets"], 1) if r["wickets"] > 0 else float("inf"), axis=1)
        # Best bowling figures (best innings)
        best = bowl.sort_values(["wickets", "runs"], ascending=[False, True]).drop_duplicates("bowler")[["bowler", "wickets", "runs"]].copy()
        best["bbi"] = best["wickets"].astype(str) + "/" + best["runs"].astype(str)
        agg = agg.merge(best[["bowler", "bbi"]], on="bowler", how="left")
        # 4-wicket and 5-wicket hauls
        agg["4w"] = bowl[bowl["wickets"] >= 4].groupby("bowler").size().reindex(agg["bowler"].values, fill_value=0).values
        agg["5w"] = bowl[bowl["wickets"] >= 5].groupby("bowler").size().reindex(agg["bowler"].values, fill_value=0).values
        return agg.sort_values(["wickets", "economy", "innings"], ascending=[False, True, True])

    @render.ui
    def purple_cap_chart():
        agg = bowling_agg()
        if agg.empty:
            return empty_state()
        return plotly_ui(horizontal_bar(agg.head(10), x="wickets", y="bowler", title="", text="wickets", player_teams=player_teams()))

    @render.ui
    def bowling_leaderboard():
        agg = bowling_agg().head(15).copy()
        if agg.empty:
            return empty_state()
        agg["avg"] = agg["avg"].apply(lambda x: f"{x:.2f}" if x != float("inf") else "-")
        agg["sr"] = agg["sr"].apply(lambda x: f"{x:.1f}" if x != float("inf") else "-")
        display = agg[["bowler", "innings", "overs", "runs", "wickets", "bbi", "avg", "economy", "sr", "4w", "5w"]].copy()
        return styled_table(display.rename(columns={
            "bowler": "Bowler", "wickets": "Wkts", "innings": "Inn",
            "overs": "Overs", "runs": "Runs", "bbi": "BBI",
            "economy": "Econ", "avg": "Avg", "sr": "SR",
            "4w": "4W", "5w": "5W",
        }), highlight_cols=["Wkts"], bold_cols=["Bowler"], player_col="Bowler", player_teams=player_teams())

    @render.ui
    def best_figures():
        bowl = stat_bowl()
        if bowl.empty:
            return empty_state()
        bowl = bowl.copy()
        bowl["figures"] = bowl["wickets"].astype(str) + "/" + bowl["runs"].astype(str)
        matches = stat_matches()
        best = bowl.sort_values(["wickets", "runs", "overs"], ascending=[False, True, True]).head(10)[["bowler", "figures", "overs", "economy", "dots", "team", "match_number"]].copy()
        def get_opponent(row):
            m = matches[matches["match_number"] == row["match_number"]]
            if m.empty:
                return ""
            m = m.iloc[0]
            return m["team_2"] if row["team"] == m["team_1"] else m["team_1"]
        best["vs"] = best.apply(get_opponent, axis=1).apply(lambda t: team_short(t))
        best["match"] = "M" + best["match_number"].astype(str)
        best = best[["bowler", "figures", "overs", "economy", "dots", "vs", "match"]]
        best.columns = ["Bowler", "Figures", "Overs", "Econ", "Dots", "vs", "Match"]
        return styled_table(best, highlight_cols=["Figures"], bold_cols=["Bowler"], player_col="Bowler", player_teams=player_teams())

    @render.ui
    def best_economy():
        agg = bowling_agg()
        if agg.empty:
            return empty_state()
        q = agg[agg["overs"] >= 10].nsmallest(10, "economy")[["bowler", "economy", "overs", "wickets"]].copy()
        q.columns = ["Bowler", "Econ", "Overs", "Wkts"]
        return styled_table(q, highlight_cols=["Econ"], bold_cols=["Bowler"], player_col="Bowler", player_teams=player_teams())

    @render.ui
    def dots_chart():
        agg = bowling_agg()
        if agg.empty:
            return empty_state()
        top = agg.sort_values(["dots", "economy"], ascending=[False, True]).head(10)[["bowler", "dots", "overs", "economy", "wickets"]].copy()
        balls_total = top["overs"].apply(overs_to_balls)
        top["dot_%"] = top.apply(lambda r: round(r["dots"] / overs_to_balls(r["overs"]) * 100, 1) if overs_to_balls(r["overs"]) > 0 else 0, axis=1)
        top = top[["bowler", "dots", "dot_%", "overs", "economy", "wickets"]]
        top.columns = ["Bowler", "Dots", "Dot %", "Overs", "Econ", "Wkts"]
        return styled_table(top, highlight_cols=["Dots"], bold_cols=["Bowler"], player_col="Bowler", player_teams=player_teams())

    @render.ui
    def bowling_phase_chart():
        bbb = stat_bbb()
        if bbb.empty:
            return empty_state()
        dls = has_rain_shortened(stat_matches())
        team_filter = input.bowling_phase_team()
        if team_filter and team_filter != "All Teams":
            # Derive bowling team from match data
            matches = stat_matches()[["match_number", "team_1", "team_2"]]
            bbb = bbb.merge(matches, on="match_number", how="left")
            bbb["bowling_team"] = bbb.apply(
                lambda r: r["team_2"] if r["team"] == r["team_1"] else r["team_1"], axis=1
            )
            bbb = bbb[bbb["bowling_team"] == team_filter]
        # Bowler perspective: only legal deliveries count (exclude wides + no-balls).
        # Dot = legal delivery with 0 total runs (IPL standard); economy is over legal balls.
        et = bbb["extra_type"].astype(str)
        is_legal = ~et.str.contains("wides|noballs", na=False)
        bbb_w = bbb.assign(
            legal=is_legal.astype(int),
            dot=((bbb["total_runs"] == 0) & is_legal).astype(int),
            wicket=bbb["is_wicket"].astype(bool).astype(int),
        )
        phase_bowl = bbb_w.groupby("phase").agg(
            runs=("total_runs", "sum"),
            balls=("legal", "sum"),
            wickets=("wicket", "sum"),
            dots=("dot", "sum"),
        ).reset_index()
        phase_bowl["Economy"] = phase_bowl.apply(lambda r: round(r["runs"] / r["balls"] * 6, 2) if r["balls"] > 0 else 0, axis=1)
        phase_bowl["Strike Rate"] = phase_bowl.apply(
            lambda r: round(r["balls"] / r["wickets"], 1) if r["wickets"] > 0 else float("inf"), axis=1
        )
        phase_bowl["Dot Ball %"] = phase_bowl.apply(lambda r: round(r["dots"] / r["balls"] * 100, 1) if r["balls"] > 0 else 0, axis=1)
        labels = {"powerplay": "Powerplay (1-6)", "middle": "Middle (7-15)", "death": "Death (16-20)"}
        phase_bowl["phase_label"] = phase_bowl["phase"].map(labels)
        ordered = ["Powerplay (1-6)", "Middle (7-15)", "Death (16-20)"]
        phase_bowl = phase_bowl.set_index("phase_label").reindex(ordered).reset_index()
        phase_bowl = phase_bowl.dropna(subset=["Economy"])
        if phase_bowl.empty:
            return empty_state("No data for selected team")
        y_labels = phase_bowl["phase_label"].tolist()

        # Replace inf strike rate with a display-friendly value
        phase_bowl["Strike Rate"] = phase_bowl["Strike Rate"].replace(float("inf"), None)
        metrics = ["Economy", "Strike Rate", "Dot Ball %"]
        z = phase_bowl[metrics].values
        # For normalization, replace None/NaN with max + 1 (worst strike rate)
        z_filled = pd.DataFrame(z, columns=metrics).copy()
        sr_max = z_filled["Strike Rate"].max()
        z_filled["Strike Rate"] = z_filled["Strike Rate"].fillna(sr_max + 10 if pd.notna(sr_max) else 50)
        z_arr = z_filled.values.astype(float)
        z_norm = z_arr.copy()
        for col in range(z_norm.shape[1]):
            cmin, cmax = z_norm[:, col].min(), z_norm[:, col].max()
            z_norm[:, col] = (z_norm[:, col] - cmin) / (cmax - cmin) if cmax > cmin else 0.5
        text = [[("-" if pd.isna(z[r][c]) else f"{z[r][c]}") for c in range(len(metrics))] for r in range(len(y_labels))]

        text_colors = [["white" if z_norm[r][c] > 0.55 else "#1f2937" for c in range(len(metrics))] for r in range(len(y_labels))]
        fig = go.Figure(go.Heatmap(
            z=z_norm, x=metrics, y=y_labels,
            text=text, texttemplate="", textfont=dict(size=16),
            colorscale=[[0, "#fef2f2"], [0.5, "#f87171"], [1, "#dc2626"]],
            showscale=False, xgap=3, ygap=3,
            hovertemplate="%{y}<br>%{x}: %{text}<extra></extra>",
        ))
        for r in range(len(y_labels)):
            for c in range(len(metrics)):
                fig.add_annotation(
                    x=metrics[c], y=y_labels[r], text=text[r][c],
                    showarrow=False, font=dict(size=16, color=text_colors[r][c], family="Golos UI, sans-serif"),
                )
        chart_height = max(120, len(y_labels) * 55 + 30)
        fig.update_layout(
            **LAYOUT_TEMPLATE, margin=dict(l=0, r=0, t=30, b=0, autoexpand=True), height=chart_height,
            xaxis=dict(side="top"), yaxis=dict(autorange="reversed"),
        )

        # Donut: Wickets by Phase
        phase_colors = ["#d63031", "#FF6B6B", "#fde8e8"]
        donut = go.Figure(go.Pie(
            labels=phase_bowl["phase_label"], values=phase_bowl["wickets"],
            hole=0.55, marker=dict(colors=phase_colors, line=dict(color="white", width=2)),
            textinfo="label+percent", textfont=dict(size=11),
            hovertemplate="%{label}<br>%{value} wkts (%{percent})<extra></extra>",
        ))
        donut.update_layout(
            **LAYOUT_TEMPLATE, margin=dict(l=0, r=0, t=25, b=0), height=180,
            showlegend=False,
            annotations=[dict(text="Wickets", x=0.5, y=0.5, font_size=13, showarrow=False)],
        )
        children = [
            ui.div(plotly_ui(fig), style="max-width:500px;margin:0 auto;"),
            ui.HTML('<hr style="border:none;border-top:1px solid #eee;margin:24px 0;">'),
            ui.div(
                ui.p("Wickets by Phase", style="text-align:center;font-weight:600;font-size:13px;margin:0 0 -10px 0;color:#6b7280;"),
                plotly_ui(donut),
                style="max-width:280px;margin:0 auto;",
            ),
        ]
        if dls:
            children.append(ui.HTML(RAIN_PHASE_FOOTNOTE))
        return ui.div(*children)

    # ── Fielding & Partnerships ───────────────

    @reactive.calc
    def fielding_agg():
        fielding = load_all_fielding()
        if fielding.empty:
            return pd.DataFrame()
        fagg = fielding.groupby("player").agg(
            catches=("catches", "sum"), stumpings=("stumpings", "sum"), run_outs=("run_outs", "sum"),
        ).reset_index()
        fagg["total"] = fagg["catches"] + fagg["stumpings"] + fagg["run_outs"]
        return fagg.sort_values("total", ascending=False)

    @render.ui
    def fielding_table():
        fagg = fielding_agg()
        if fagg.empty:
            return empty_state()
        top = fagg.head(15)[["player", "catches", "stumpings", "run_outs", "total"]].copy()
        top.columns = ["Player", "Catches", "Stumpings", "Run Outs", "Total"]
        return styled_table(top, highlight_cols=["Total"], bold_cols=["Player"], player_col="Player", player_teams=player_teams())

    @render.ui
    def partnerships_chart():
        p = load_partnerships()
        nr = nr_match_numbers()
        if nr and not p.empty and "match_number" in p.columns:
            p = p[~p["match_number"].isin(nr)]
        if p.empty:
            return empty_state()
        top = p.nlargest(10, "total_runs").copy()
        matches = stat_matches()
        def get_opponent(row):
            m = matches[matches["match_number"] == row["match_number"]]
            if m.empty:
                return ""
            m = m.iloc[0]
            return m["team_2"] if row["team"] == m["team_1"] else m["team_1"]
        top["opponent"] = top.apply(get_opponent, axis=1).apply(lambda t: team_short(t))
        top["pair"] = top["batter_1"] + " & " + top["batter_2"] + " (" + top["team"].map(team_short) + " vs " + top["opponent"] + ", M" + top["match_number"].astype(str) + ")"
        top = top.iloc[::-1]  # reverse so highest is at top
        fig = go.Figure()
        # Connecting lines
        for _, row in top.iterrows():
            fig.add_trace(go.Scatter(
                x=[row["batter_1_runs"], row["batter_2_runs"]],
                y=[row["pair"], row["pair"]],
                mode="lines",
                line=dict(color="#d1d5db", width=6),
                showlegend=False, hoverinfo="skip",
            ))
        # Batter 1 dots
        fig.add_trace(go.Scatter(
            x=top["batter_1_runs"], y=top["pair"],
            mode="markers+text", name="Batter 1",
            marker=dict(color="#1a73e8", size=14, line=dict(width=2, color="white")),
            text=top["batter_1_runs"].astype(str),
            textposition="bottom center", textfont=dict(size=10, color="#1a73e8"),
            hovertemplate=top["batter_1"] + ": %{x} runs<extra></extra>",
        ))
        # Batter 2 dots
        fig.add_trace(go.Scatter(
            x=top["batter_2_runs"], y=top["pair"],
            mode="markers+text", name="Batter 2",
            marker=dict(color="#34A853", size=14, line=dict(width=2, color="white")),
            text=top["batter_2_runs"].astype(str),
            textposition="bottom center", textfont=dict(size=10, color="#34A853"),
            hovertemplate=top["batter_2"] + ": %{x} runs<extra></extra>",
        ))
        # Total annotation at the midpoint
        for _, row in top.iterrows():
            mid = (row["batter_1_runs"] + row["batter_2_runs"]) / 2
            fig.add_annotation(
                x=max(row["batter_1_runs"], row["batter_2_runs"]) + 3,
                y=row["pair"],
                text=f"<b>{row['total_runs']}</b> ({row['total_balls']}b)",
                showarrow=False, font=dict(size=11, color="#374151"), xanchor="left",
            )
        fig.update_layout(
            showlegend=False,
            **LAYOUT_TEMPLATE, margin=dict(l=10, r=80, t=20, b=10, autoexpand=True),
            height=max(300, len(top) * 50),
        )
        fig.update_xaxes(gridcolor="rgba(0,0,0,0.05)", zeroline=False, title_text="Runs")
        fig.update_yaxes(gridcolor="rgba(0,0,0,0.08)", zeroline=False)
        return plotly_ui(fig)

    @render.ui
    def best_by_wicket_chart():
        p = load_partnerships()
        nr = nr_match_numbers()
        if nr and not p.empty and "match_number" in p.columns:
            p = p[~p["match_number"].isin(nr)]
        if p.empty:
            return empty_state()
        best = p.loc[p.groupby("wicket_number")["total_runs"].idxmax()].copy()
        best = best.sort_values("wicket_number", ascending=False)
        def ordinal(n):
            return str(n) + ("th" if 4 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th"))
        matches = stat_matches()
        def get_opponent(row):
            m = matches[matches["match_number"] == row["match_number"]]
            if m.empty:
                return ""
            m = m.iloc[0]
            return m["team_2"] if row["team"] == m["team_1"] else m["team_1"]
        best["opponent"] = best.apply(get_opponent, axis=1).apply(lambda t: team_short(t))
        best["wicket_label"] = best["wicket_number"].apply(lambda n: ordinal(n) + " wkt") + " (" + best["team"].map(team_short) + " vs " + best["opponent"] + ", M" + best["match_number"].astype(str) + ")"

        colors = [team_color(t) for t in best["team"]]
        fig = go.Figure()
        # Batter 1 extends left (negative)
        fig.add_trace(go.Bar(
            y=best["wicket_label"], x=-best["batter_1_runs"], orientation="h",
            name="Batter 1", marker=dict(color="#1a73e8", cornerradius=4),
            text=best["batter_1"] + ": " + best["batter_1_runs"].astype(str),
            textposition="inside", textfont=dict(color="white", size=11),
            hovertemplate="%{text}<extra></extra>",
        ))
        # Batter 2 extends right (positive)
        fig.add_trace(go.Bar(
            y=best["wicket_label"], x=best["batter_2_runs"], orientation="h",
            name="Batter 2", marker=dict(color="#34A853", cornerradius=4),
            text=best["batter_2"] + ": " + best["batter_2_runs"].astype(str),
            textposition="inside", textfont=dict(color="white", size=11),
            hovertemplate="%{text}<extra></extra>",
        ))
        # Total annotations on the right
        for _, row in best.iterrows():
            fig.add_annotation(
                x=row["batter_2_runs"] + 3, y=row["wicket_label"],
                text=f"<b>{row['total_runs']}</b> ({row['total_balls']}b)",
                showarrow=False, font=dict(size=11, color="#374151"), xanchor="left",
            )
        fig.update_layout(
            barmode="relative", showlegend=True,
            legend=dict(orientation="h", yanchor="bottom", y=-0.15, xanchor="center", x=0.5),
            xaxis=dict(
                title="Runs", zeroline=True, zerolinecolor="rgba(0,0,0,0.2)", zerolinewidth=1,
                tickvals=[], showticklabels=False,
            ),
            **LAYOUT_TEMPLATE, margin=dict(l=10, r=80, t=20, b=40, autoexpand=True),
            height=max(300, len(best) * 50),
        )
        fig.update_yaxes(gridcolor="rgba(0,0,0,0.08)", zeroline=False)
        return plotly_ui(fig)

    @render.ui
    def opening_pairs_leaderboard():
        p = load_partnerships()
        nr = nr_match_numbers()
        if nr and not p.empty and "match_number" in p.columns:
            p = p[~p["match_number"].isin(nr)]
        if p.empty:
            return empty_state()
        opens = p[p["wicket_number"] == 1].copy()
        if opens.empty:
            return empty_state("No opening partnerships yet")
        # Canonical pair name regardless of which batter is recorded as 1 vs 2.
        opens["pair_key"] = opens.apply(
            lambda r: " & ".join(sorted([r["batter_1"], r["batter_2"]])), axis=1
        )
        opens["is_50"] = (opens["total_runs"] >= 50).astype(int)
        opens["is_100"] = (opens["total_runs"] >= 100).astype(int)
        opens["bat_first"] = (opens["innings"] == 1)

        rows = []
        for (pair, team), grp in opens.groupby(["pair_key", "team"]):
            n = len(grp)
            bf = grp[grp["bat_first"]]["total_runs"]
            ch = grp[~grp["bat_first"]]["total_runs"]
            rows.append({
                "Pair": pair,
                "Team": team,
                "Stands": n,
                "Runs": int(grp["total_runs"].sum()),
                "Highest": int(grp["total_runs"].max()),
                "Avg": round(float(grp["total_runs"].mean()), 1),
                "50+": int(grp["is_50"].sum()),
                "100+": int(grp["is_100"].sum()),
                "Bat 1st Avg": round(float(bf.mean()), 1) if len(bf) else None,
                "Chase Avg": round(float(ch.mean()), 1) if len(ch) else None,
            })
        agg = pd.DataFrame(rows)
        if agg.empty:
            return empty_state("No opening partnerships yet")
        agg = agg[agg["Stands"] >= 2]  # filter noise (one-off pairings)
        if agg.empty:
            return empty_state("No pair has opened more than once")
        agg = agg.sort_values(["Stands", "Avg"], ascending=[False, False])
        # Use the team column for the team-logo treatment, then drop it.
        pair_team_map = dict(zip(agg["Pair"], agg["Team"]))
        agg = agg.drop(columns=["Team"])
        # pandas converts None → NaN in numeric columns; use pd.isna to catch both.
        agg["Bat 1st Avg"] = agg["Bat 1st Avg"].apply(lambda v: "—" if pd.isna(v) else v)
        agg["Chase Avg"] = agg["Chase Avg"].apply(lambda v: "—" if pd.isna(v) else v)
        return styled_table(
            agg, highlight_cols=["Highest"], bold_cols=["Pair"],
            player_col="Pair", player_teams=pair_team_map,
        )

    # ── Season Analysis ─────────────────────────

    @render.ui
    def season_team_dna():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return empty_state()
        return plotly_ui(team_dna_heatmap(bbb))

    @render.ui
    def season_radar():
        bbb = load_ball_by_ball()
        matches = load_matches()
        if bbb.empty or matches.empty:
            return empty_state()
        return plotly_ui(team_radar_chart(bbb, matches))

    @render.ui
    def season_runs_innings():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return empty_state()
        team = input.runs_innings_team()
        team_label = None
        if team and team != "All Teams":
            bbb = bbb[bbb["team"] == team]
            if bbb.empty:
                return empty_state(f"No data for {team}")
            team_label = team
        return plotly_ui(runs_per_over_innings_compare(bbb, team_label=team_label))

    @render.ui
    def season_econ_avg():
        bowl = load_bowling_scorecards()
        if bowl.empty:
            return empty_state()
        return plotly_ui(economy_vs_average_scatter(bowl))

    @render.ui
    def drs_scatter_chart():
        r = load_reviews()
        if r.empty:
            return empty_state("No DRS reviews yet")
        return plotly_ui(drs_volume_accuracy_scatter(r, by=input.drs_view()))

    @render.ui
    def season_subs_chart():
        s = load_substitutions()
        if s.empty:
            return empty_state("No impact player subs yet")
        return plotly_ui(impact_player_subs_by_team(
            s, load_players(), load_ball_by_ball(), load_matches()
        ))

    @render.ui
    def bump_chart():
        matches = load_matches()
        if matches.empty:
            return empty_state()

        bbb = load_ball_by_ball()
        team_stats = {}
        team_match_num = {}  # team -> count of matches played
        snapshots = []

        for _, row in matches.sort_values("match_number").iterrows():
            # Skip playoff matches — standings progression only tracks league stage
            if str(row.get("match_stage", "league")).lower() != "league":
                continue
            mn = int(row["match_number"])
            result = str(row.get("result", ""))
            winner = row.get("winner", "")
            match_teams = []

            # Update both teams' stats first
            for team_col, score_col, opp_score_col in [
                ("team_1", "team_1_score", "team_2_score"),
                ("team_2", "team_2_score", "team_1_score"),
            ]:
                team = row[team_col]
                if team not in team_stats:
                    team_stats[team] = {"points": 0, "rs": 0, "bf": 0, "rc": 0, "bb": 0}
                    team_match_num[team] = 0
                team_match_num[team] += 1
                match_teams.append(team)

                if result == "no result":
                    team_stats[team]["points"] += 1
                elif team == winner:
                    team_stats[team]["points"] += 2

                if result != "no result" and not bbb.empty:
                    score_str = str(row[score_col])
                    opp_str = str(row[opp_score_col])
                    s_parts = score_str.split("/") if "/" in score_str else []
                    o_parts = opp_str.split("/") if "/" in opp_str else []
                    runs = int(s_parts[0]) if len(s_parts) >= 1 else 0
                    wickets = int(s_parts[1]) if len(s_parts) >= 2 else 0
                    opp_runs = int(o_parts[0]) if len(o_parts) >= 1 else 0
                    opp_wickets = int(o_parts[1]) if len(o_parts) >= 2 else 0

                    # NRR: when a team is all out, use the team's allotted overs (per ICC rules),
                    # which equals target_overs in DLS-shortened matches and 20 otherwise.
                    allotted = pd.to_numeric(row.get("target_overs"), errors="coerce")
                    allotted_balls = int(allotted * 6) if pd.notna(allotted) and allotted > 0 else 120

                    # Legal-ball check is regex-based so combo extras like "noballs, legbyes"
                    # are also excluded (isin would only match exact single-key strings).
                    match_bbb = bbb[bbb["match_number"] == mn]
                    inn_df = match_bbb[match_bbb["team"] == team]
                    inn_legal = ~inn_df["extra_type"].astype(str).str.contains("wides|noballs", na=False)
                    balls = allotted_balls if wickets == 10 else int(inn_legal.sum())

                    opp_team = row["team_2"] if team == row["team_1"] else row["team_1"]
                    opp_inn_df = match_bbb[match_bbb["team"] == opp_team]
                    opp_legal = ~opp_inn_df["extra_type"].astype(str).str.contains("wides|noballs", na=False)
                    opp_balls = allotted_balls if opp_wickets == 10 else int(opp_legal.sum())

                    team_stats[team]["rs"] += runs
                    team_stats[team]["bf"] += balls
                    team_stats[team]["rc"] += opp_runs
                    team_stats[team]["bb"] += opp_balls

            # Snapshot the standings after every match (once all 10 teams have started),
            # so every position change between matches is visible.
            if len(team_match_num) == 10:
                ranking = []
                for t, s in team_stats.items():
                    nrr = round((s["rs"] / (s["bf"] / 6) - s["rc"] / (s["bb"] / 6)), 3) if s["bf"] > 0 and s["bb"] > 0 else 0.0
                    ranking.append({"team": t, "points": s["points"], "nrr": nrr})
                ranking.sort(key=lambda x: (-x["points"], -x["nrr"]))
                for i, r in enumerate(ranking):
                    snapshots.append({
                        "round": mn,  # x-axis is match number now
                        "team": r["team"],
                        "points": r["points"],
                        "nrr": r["nrr"],
                        "position": i + 1,
                    })

        snap_df = pd.DataFrame(snapshots) if snapshots else pd.DataFrame()
        if snap_df.empty:
            return empty_state()

        y_col = "position"

        max_round = int(snap_df["round"].max())
        min_round = int(snap_df["round"].min())
        num_teams = snap_df["team"].nunique()
        x_pad = max(2, (max_round - min_round) * 0.05)

        fig = go.Figure()
        for team in snap_df["team"].unique():
            tdf = snap_df[snap_df["team"] == team].sort_values("round")
            color = team_color(team)
            short = team_short(team)

            fig.add_trace(go.Scatter(
                x=tdf["round"], y=tdf[y_col],
                mode="lines",
                name=short,
                line=dict(color=color, width=3, shape="spline", smoothing=0.5),
                hovertemplate=(
                    f"<b>{team}</b><br>"
                    "After M%{x}<br>"
                    "Position: %{customdata[0]}<br>"
                    "Pts: %{customdata[1]}, NRR: %{customdata[2]:+.3f}"
                    "<extra></extra>"
                ),
                customdata=tdf[["position", "points", "nrr"]].values,
            ))

        # Build right-edge labels at a fixed x, offsetting collisions
        label_x = max_round + max(0.5, x_pad * 0.1)
        end_points = []
        for team in snap_df["team"].unique():
            tdf = snap_df[snap_df["team"] == team].sort_values("round")
            last = tdf.iloc[-1]
            end_points.append({"team": team, "y": last[y_col]})
        # Sort by y position and nudge overlapping ones
        end_points.sort(key=lambda p: p["y"])
        min_gap = 0.55
        for i in range(1, len(end_points)):
            if end_points[i]["y"] - end_points[i - 1]["y"] < min_gap:
                end_points[i]["y"] = end_points[i - 1]["y"] + min_gap

        for ep in end_points:
            logo_url = team_logo(ep["team"])
            if logo_url:
                fig.add_layout_image(dict(
                    source=logo_url,
                    xref="x", yref="y",
                    x=label_x, y=ep["y"],
                    sizex=0.5, sizey=0.5,
                    xanchor="left", yanchor="middle",
                    layer="above",
                ))

        fig.update_layout(
            xaxis_title="Match",
            yaxis_title="",
            showlegend=False,
            hovermode="closest",
            hoverdistance=-1,  # always snap to closest line, no distance limit
            **LAYOUT_TEMPLATE,
            margin=dict(l=40, r=100, t=20, b=50),
        )
        fig.update_xaxes(
            dtick=nice_dtick(max_round - min_round), gridcolor="rgba(0,0,0,0.06)",
            range=[min_round - 0.5, max_round + x_pad],
        )
        fig.update_yaxes(
            autorange="reversed", dtick=1,
            gridcolor="rgba(0,0,0,0.04)",
            range=[0.5, num_teams + 0.5],
            showticklabels=True,
            tickfont=dict(size=12, color="#9ca3af"),
        )
        x_left = min_round - 0.5
        x_right = max_round + x_pad
        for pos in range(1, num_teams + 1):
            fig.add_shape(
                type="line", x0=x_left, x1=x_right,
                y0=pos, y1=pos,
                line=dict(color="rgba(0,0,0,0.06)", width=1),
                layer="below",
            )
        if num_teams > 4:
            fig.add_shape(
                type="line", x0=x_left, x1=x_right,
                y0=4.5, y1=4.5,
                line=dict(color="#dc2626", width=1.5, dash="dash"),
                layer="below",
            )
            fig.add_annotation(
                x=x_right, y=4.5,
                text="Playoff cutoff",
                xanchor="right", yanchor="bottom",
                showarrow=False,
                font=dict(size=10, color="#dc2626"),
            )

        chart = plotly_ui(apply_style(fig, height=500), emphasize_on_hover=True)
        footnote = ui.HTML('<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">Standings are recorded after every match (starting from the first match where all 10 teams have played at least once). Hover any line to see that team\'s position, points, and NRR after a given match.</div>')
        return ui.TagList(chart, footnote)

    @reactive.calc
    def impact_scores():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return pd.DataFrame()
        return compute_impact_scores(
            bbb, load_matches(),
            load_batting_scorecards(), load_bowling_scorecards(),
            load_all_fielding(),
        )

    @render.ui
    def player_impact_chart():
        df = impact_scores()
        if df.empty:
            return empty_state()
        return plotly_ui(player_impact_treemap(df))

    @render.ui
    def toss_decision_chart():
        m = toss_matches()
        td = m["toss_decision"].value_counts().reset_index()
        td.columns = ["Decision", "Count"]
        chart = plotly_ui(vertical_bar(td, x="Decision", y="Count", title="", text="Count"))
        if has_abandoned():
            return ui.TagList(chart, ui.HTML('<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">Abandoned matches excluded</div>'))
        return chart

    @render.ui
    def toss_match_chart():
        m = toss_matches().copy()
        m["toss_won_match"] = m["toss_winner"] == m["winner"]
        tw = m["toss_won_match"].value_counts().reset_index()
        tw.columns = ["Result", "Count"]
        tw["Result"] = tw["Result"].map({True: "Yes", False: "No"})
        chart = plotly_ui(vertical_bar(tw, x="Result", y="Count", title="", text="Count"))
        if has_abandoned():
            return ui.TagList(chart, ui.HTML('<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">Abandoned matches excluded</div>'))
        return chart

    @render.ui
    def team_phase_chart():
        phase = stat_phase()
        if phase.empty:
            return empty_state()
        metric = input.phase_metric()
        perspective = input.phase_perspective()

        # For bowling perspective: swap each row's batting team for the opposing team in that match.
        # All metrics flip semantics: runs scored -> conceded, wickets lost -> taken, etc.
        if perspective == "bowling":
            matches = stat_matches()
            opp_map = {}
            for _, m in matches.iterrows():
                t1, t2 = m.get("team_1"), m.get("team_2")
                mn = m.get("match_number")
                if t1 and t2 and pd.notna(mn):
                    opp_map[(int(mn), t1)] = t2
                    opp_map[(int(mn), t2)] = t1
            phase = phase.copy()
            phase["team"] = [opp_map.get((int(mn), t)) for mn, t in zip(phase["match_number"], phase["team"])]
            phase = phase.dropna(subset=["team"])

        team_phase = phase.groupby(["team", "phase"]).agg(
            runs=("runs", "sum"), wickets=("wickets", "sum"),
            balls=("balls", "sum"), boundaries=("boundaries", "sum"), dots=("dots", "sum"),
        ).reset_index()
        team_phase["run_rate"] = ((team_phase["runs"] / team_phase["balls"]) * 6).round(2)

        # Y-axis label depends on perspective so users know which side of the ball this is.
        labels = {
            "batting": {"run_rate": "Run Rate (scored)", "wickets": "Wickets Lost", "boundaries": "Boundaries Hit", "dots": "Dots Faced"},
            "bowling": {"run_rate": "Economy (conceded)", "wickets": "Wickets Taken", "boundaries": "Boundaries Conceded", "dots": "Dots Bowled"},
        }
        chart = plotly_ui(phase_comparison_chart(team_phase, metric=metric, metric_label=labels[perspective][metric]))
        if has_rain_shortened(stat_matches()):
            return ui.TagList(chart, ui.HTML(RAIN_PHASE_FOOTNOTE))
        return chart

    @render.ui
    def venue_table():
        matches = stat_matches()
        matches = matches.copy()
        # Split "Stadium, City" into separate columns
        venue_parts = matches["venue"].str.rsplit(", ", n=1, expand=True)
        matches["stadium"] = venue_parts[0]
        matches["city"] = venue_parts[1] if 1 in venue_parts.columns else ""
        matches["venue_has_rain"] = pd.to_numeric(matches.get("target_overs", 20), errors="coerce").fillna(20) < 20
        vs = matches.groupby(["stadium", "city"]).agg(
            matches_count=("match_number", "count"),
            venue_has_rain=("venue_has_rain", "any"),
        ).reset_index()
        has_rain = vs["venue_has_rain"].any()
        # Exclude rain-shortened matches from score averages (they skew unnaturally)
        full_matches = matches[pd.to_numeric(matches.get("target_overs", 20), errors="coerce").fillna(20) >= 20] if has_rain else matches
        venue_scores = []
        for _, row in full_matches.iterrows():
            s1 = int(str(row["team_1_score"]).split("/")[0]) if "/" in str(row["team_1_score"]) else 0
            s2 = int(str(row["team_2_score"]).split("/")[0]) if "/" in str(row["team_2_score"]) else 0
            venue_scores.append({"stadium": row["stadium"], "city": row["city"], "first_inn": s1, "second_inn": s2})
        if venue_scores:
            vdf = pd.DataFrame(venue_scores)
            va = vdf.groupby(["stadium", "city"]).agg(avg_1st=("first_inn", "mean"), avg_2nd=("second_inn", "mean")).round(0).reset_index()
            vs = vs.merge(va, on=["stadium", "city"], how="left")
        else:
            vs["avg_1st"] = 0
            vs["avg_2nd"] = 0
        vs = vs[["stadium", "city", "matches_count", "avg_1st", "avg_2nd", "venue_has_rain"]]
        vs["avg_1st"] = vs["avg_1st"].fillna(0).astype(int).astype(str).replace("0", "-")
        vs["avg_2nd"] = vs["avg_2nd"].fillna(0).astype(int).astype(str).replace("0", "-")
        vs.loc[vs["venue_has_rain"], "avg_1st"] = vs.loc[vs["venue_has_rain"], "avg_1st"] + "*"
        vs.loc[vs["venue_has_rain"], "avg_2nd"] = vs.loc[vs["venue_has_rain"], "avg_2nd"] + "*"
        tbl = styled_table(vs.drop(columns=["venue_has_rain"]).rename(columns={
            "stadium": "Stadium", "city": "City", "matches_count": "Matches",
            "avg_1st": "Avg 1st Inn", "avg_2nd": "Avg 2nd Inn",
        }), bold_cols=["Stadium"])
        if has_rain:
            return ui.TagList(tbl, ui.HTML('<div style="font-size:11px;color:#6b7280;margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb">* Rain-shortened matches excluded from score averages</div>'))
        return tbl

    @render.ui
    def home_away_overall():
        matches = stat_matches()
        if matches.empty:
            return empty_state()

        home_wins = 0
        away_wins = 0
        for _, row in matches.iterrows():
            if str(row.get("match_stage", "league")).lower() != "league":
                continue
            if str(row.get("result", "")) == "no result" or not row.get("winner"):
                continue
            winner = row["winner"]
            venue = row["venue"]
            if is_home_venue(winner, venue):
                home_wins += 1
            else:
                away_wins += 1

        total = home_wins + away_wins
        if total == 0:
            return empty_state()

        fig = go.Figure(go.Pie(
            labels=["Home Wins", "Away Wins"],
            values=[home_wins, away_wins],
            marker=dict(colors=["#16a34a", "#3b82f6"], line=dict(color="#ffffff", width=2)),
            textinfo="label+value+percent",
            textfont=dict(size=13, color="#1f2937"),
            hovertemplate="<b>%{label}</b><br>%{value} wins (%{percent})<extra></extra>",
            hole=0.45,
        ))
        fig.update_layout(
            showlegend=False,
            annotations=[dict(text=f"{total}", x=0.5, y=0.5, font_size=20, font_color="#1f2937", showarrow=False)],
        )
        return plotly_ui(apply_style(fig, height=350))

    @render.ui
    def home_advantage_chart():
        matches = stat_matches()
        if matches.empty:
            return empty_state()

        rows = []
        for _, row in matches.iterrows():
            if str(row.get("match_stage", "league")).lower() != "league":
                continue
            venue = row["venue"]
            winner = row.get("winner", "")
            result = str(row.get("result", ""))
            if result == "no result":
                continue
            for team_col in ["team_1", "team_2"]:
                team = row[team_col]
                is_home = is_home_venue(team, venue)
                loc = "Home" if is_home else "Away"
                won = 1 if team == winner else 0
                rows.append({"team": team, "location": loc, "won": won})

        if not rows:
            return empty_state()

        df = pd.DataFrame(rows)
        agg = df.groupby(["team", "location"]).agg(played=("won", "count"), wins=("won", "sum")).reset_index()
        agg["win_pct"] = (agg["wins"] / agg["played"] * 100).round(1)

        teams_sorted = sorted(agg["team"].unique())
        fig = go.Figure()
        for loc in ["Home", "Away"]:
            ldf = agg[agg["location"] == loc].set_index("team").reindex(teams_sorted).reset_index()
            colors = [team_color(t) for t in ldf["team"]]
            # Away bars get 50% opacity
            if loc == "Away":
                def fade(hex_c):
                    r, g, b = int(hex_c[1:3], 16), int(hex_c[3:5], 16), int(hex_c[5:7], 16)
                    return f"rgba({r},{g},{b},0.45)"
                colors = [fade(c) for c in colors]
            fig.add_trace(go.Bar(
                x=[team_short(t) for t in ldf["team"]],
                y=ldf["win_pct"].fillna(0),
                name=loc,
                marker=dict(color=colors, cornerradius=4),
                text=[f"{int(w)}/{int(p)}" if pd.notna(w) else "" for w, p in zip(ldf["wins"], ldf["played"])],
                textposition="outside",
                textfont=dict(size=11, color="#1f2937"),
                hovertemplate="<b>%{x}</b> " + loc + "<br>Win%: %{y:.1f}%<br>Record: %{text}<extra></extra>",
            ))

        fig.update_layout(
            barmode="group",
            xaxis_title="",
            yaxis_title="Win %",
            yaxis=dict(range=[0, 110]),
            legend=dict(orientation="h", yanchor="bottom", y=-0.2, xanchor="center", x=0.5),
        )
        return plotly_ui(apply_style(fig))

    # ── Match Centre ──────────────────────────

    @reactive.calc
    def selected_match_num():
        return int(input.match_select())

    def match_allotted_overs(mn):
        """Allotted overs for a match (target_overs from matches.csv, fallback 20)."""
        m = load_matches()
        if m.empty or "target_overs" not in m.columns:
            return 20
        row = m[m["match_number"] == mn]
        if row.empty:
            return 20
        v = pd.to_numeric(row["target_overs"].iloc[0], errors="coerce")
        return float(v) if pd.notna(v) and v > 0 else 20

    def match_dls_target(mn):
        """DLS-revised chase target for a match, or None when no DLS was applied."""
        m = load_matches()
        if m.empty or "dls_revised_target" not in m.columns:
            return None
        row = m[m["match_number"] == mn]
        if row.empty:
            return None
        v = pd.to_numeric(row["dls_revised_target"].iloc[0], errors="coerce")
        return int(v) if pd.notna(v) and v > 0 else None

    @reactive.calc
    def match_innings_teams():
        """Return dict mapping innings number to team name for selected match."""
        bbb = load_ball_by_ball()
        mn = selected_match_num()
        mbbb = bbb[bbb["match_number"] == mn]
        teams = {}
        for inn in mbbb["innings"].unique():
            inn_df = mbbb[mbbb["innings"] == inn]
            if not inn_df.empty:
                teams[int(inn)] = inn_df["team"].iloc[0]
        return teams

    @render.ui
    def match_header():
        mn = selected_match_num()
        m = load_matches()
        match_rows = m[m["match_number"] == mn]
        if match_rows.empty:
            return empty_state("Match data not found")
        row = match_rows.iloc[0]
        t1, t2 = row["team_1"], row["team_2"]
        winner = str(row.get("winner", ""))
        result = str(row.get("result", ""))
        is_no_result = result == "no result" or winner == "nan" or winner == ""
        s1 = str(row["team_1_score"]) if str(row["team_1_score"]) != "nan" else "-"
        s2 = str(row["team_2_score"]) if str(row["team_2_score"]) != "nan" else "-"

        toss_winner = str(row.get("toss_winner", ""))
        toss_decision = str(row.get("toss_decision", ""))
        toss_line = ""
        if toss_winner and toss_winner != "nan":
            toss_line = (
                f'<strong style="color:{team_color(toss_winner)};">{team_short(toss_winner)}</strong>'
                f' won the toss, chose to <strong style="color:#111827;">{toss_decision}</strong>'
            )

        method = str(row.get("method", ""))
        is_dls = method == "D/L"
        if is_no_result:
            result_line = '<span style="color:#6b7280;">No Result</span>'
            pom = ""
        else:
            wbw = pd.to_numeric(row.get("win_by_wickets", 0), errors="coerce") or 0
            wbr = pd.to_numeric(row.get("win_by_runs", 0), errors="coerce") or 0
            if wbw > 0:
                margin = f"won by {int(wbw)} wickets"
            elif wbr > 0:
                margin = f"won by {int(wbr)} runs"
            elif result == "tie":
                margin = "won the Super Over"
            else:
                margin = result
            if is_dls:
                margin = f"{margin} (D/L Method)"
            result_line = f'<span style="color:{team_color(winner)}; font-weight:700;">{winner}</span> {margin}'
            pom = str(row.get("player_of_match", ""))
            if pom == "nan":
                pom = ""

        # Three-column meta grid under the teams
        meta_cells = []
        if toss_line:
            meta_cells.append(("TOSS", toss_line, "#374151"))
        meta_cells.append(("VENUE", str(row["venue"]), "#374151"))
        if pom:
            meta_cells.append(("PLAYER OF THE MATCH", pom, "#1a56db"))

        # Chase target annotation under team_2's score (only when DLS revised it).
        # An invisible placeholder is mirrored under team_1 so both blocks keep
        # the same height and the "vs" stays centered.
        chase_target_html = ""
        chase_target_spacer = ""
        if is_dls:
            dls_target = pd.to_numeric(row.get("dls_revised_target"), errors="coerce")
            tov = pd.to_numeric(row.get("target_overs"), errors="coerce")
            if pd.notna(dls_target) and dls_target > 0:
                tov_part = f" in {int(tov) if tov == int(tov) else tov} ov" if pd.notna(tov) and tov < 20 else ""
                label = f"DLS target: {int(dls_target)}{tov_part}"
                chase_target_html = (
                    f'<div style="font-size:11px; color:#b45309; font-weight:600; margin-top:2px;">'
                    f'{label}</div>'
                )
                chase_target_spacer = (
                    f'<div style="font-size:11px; font-weight:600; margin-top:2px; visibility:hidden;">'
                    f'{label}</div>'
                )

        meta_html = "".join(
            f'<div style="flex:1; min-width:140px; text-align:center; padding:0 12px;">'
            f'<div style="font-size:10px; font-weight:600; letter-spacing:0.08em; color:#9ca3af; margin-bottom:4px;">{label}</div>'
            f'<div style="font-size:13px; color:{color}; font-weight:500;">{value}</div>'
            f'</div>'
            for label, value, color in meta_cells
        )

        return ui.HTML(f"""
        <div style="display:flex; align-items:center; justify-content:center; gap:30px; padding:20px 0 10px;">
            <div style="text-align:center;">
                <div style="height:70px; display:flex; align-items:center; justify-content:center;">
                    <img src="{team_logo(t1)}" style="max-height:70px; max-width:70px; object-fit:contain;">
                </div>
                <div style="font-weight:700; font-size:16px; margin-top:8px; white-space:nowrap;">{t1}</div>
                <div style="font-size:28px; font-weight:800; color:{team_color(t1)};">{s1}</div>
                {chase_target_spacer}
            </div>
            <div style="font-size:20px; font-weight:600; color:#6b7280;">vs</div>
            <div style="text-align:center;">
                <div style="height:70px; display:flex; align-items:center; justify-content:center;">
                    <img src="{team_logo(t2)}" style="max-height:70px; max-width:70px; object-fit:contain;">
                </div>
                <div style="font-weight:700; font-size:16px; margin-top:8px; white-space:nowrap;">{t2}</div>
                <div style="font-size:28px; font-weight:800; color:{team_color(t2)};">{s2}</div>
                {chase_target_html}
            </div>
        </div>
        <div style="text-align:center; font-size:16px; padding-bottom:16px;">{result_line}</div>
        <div style="display:flex; justify-content:center; flex-wrap:wrap; border-top:1px solid #e5e7eb; padding:14px 0 16px;">
            {meta_html}
        </div>
        """)

    @render.ui
    def match_super_over_card():
        """Ball-by-ball Super Over card; renders nothing if the match had none."""
        so = load_super_over()
        mn = selected_match_num()
        if so.empty:
            return ui.HTML("")
        m_so = so[so["match_number"] == mn]
        if m_so.empty:
            return ui.HTML("")

        m = load_matches()
        match_rows = m[m["match_number"] == mn]
        winner = str(match_rows.iloc[0].get("winner", "")) if not match_rows.empty else ""

        # Order innings by appearance in the file (first batting team first).
        teams_in_order = list(dict.fromkeys(m_so["team"].tolist()))

        def clean(v):
            if v is None:
                return ""
            s = str(v)
            return "" if s.lower() == "nan" else s.strip()

        EXTRA_SHORT = {"wides": "wd", "noballs": "nb", "legbyes": "lb",
                       "byes": "b", "penalty": "pen"}

        def outcome_chip(row):
            if bool(row["is_wicket"]):
                return ('<span style="display:inline-block;min-width:26px;text-align:center;'
                        'padding:2px 6px;border-radius:4px;background:#dc2626;color:#fff;'
                        'font-weight:700;font-size:12px;">W</span>')
            runs = int(row["total_runs"])
            bg = {0: "#e5e7eb", 1: "#dbeafe", 2: "#bfdbfe", 3: "#93c5fd",
                  4: "#1d4ed8", 6: "#7c3aed"}.get(runs, "#e5e7eb")
            color = "#1f2937" if runs < 4 else "#fff"
            extra = clean(row.get("extra_type", ""))
            label = str(runs)
            if extra:
                first = extra.split(",")[0].strip().lower()
                label = f"{runs}{EXTRA_SHORT.get(first, first[:2])}"
            return (f'<span style="display:inline-block;min-width:26px;text-align:center;'
                    f'padding:2px 6px;border-radius:4px;background:{bg};color:{color};'
                    f'font-weight:700;font-size:12px;">{label}</span>')

        def dismissal_text(row):
            """Short dismissal note (bowler is shown once in the innings header)."""
            kind = clean(row.get("wicket_kind", "")).lower()
            fielders = clean(row.get("fielders", ""))
            bowler = clean(row.get("bowler", ""))
            if kind == "bowled":
                return "bowled"
            if kind == "lbw":
                return "lbw"
            if kind == "caught":
                return f"c {fielders}" if fielders else "caught"
            if kind == "caught and bowled":
                return f"c & b {bowler}"
            if kind == "stumped":
                return f"st {fielders}" if fielders else "stumped"
            if kind == "run out":
                return f"run out ({fielders})" if fielders else "run out"
            if kind == "hit wicket":
                return "hit wicket"
            return kind or "out"

        innings_html = []
        for team in teams_in_order:
            inn = m_so[m_so["team"] == team].sort_values("ball")
            total_runs = int(inn["total_runs"].sum())
            wkts = int(inn["is_wicket"].sum())
            balls = int(inn["ball"].max())
            is_winner = team == winner
            score_color = team_color(team) if is_winner else "#374151"
            bowlers = list(dict.fromkeys(clean(b) for b in inn["bowler"].tolist() if clean(b)))
            bowler_line = (f'<div style="font-size:11px;color:#6b7280;margin-top:2px;">'
                           f'Bowler: <strong style="color:#1f2937;">{" / ".join(bowlers)}</strong></div>'
                           if bowlers else "")
            balls_html = ""
            for _, brow in inn.iterrows():
                outcome = outcome_chip(brow)
                if bool(brow["is_wicket"]):
                    detail = (f'<span style="color:#6b7280;font-size:12px;"> '
                              f'{dismissal_text(brow)}</span>')
                else:
                    detail = ""
                balls_html += f"""
                <div style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-bottom:1px solid #f3f4f6;">
                    <div style="font-size:11px;color:#9ca3af;width:24px;">{int(brow["ball"])}</div>
                    <div style="flex:1;font-size:13px;color:#1f2937;">
                        <strong>{brow["batter"]}</strong>{detail}
                    </div>
                    {outcome}
                </div>
                """
            winner_badge = ('<span style="margin-left:8px;font-size:10px;font-weight:700;'
                            'letter-spacing:0.06em;color:#16a34a;">WON</span>' if is_winner else "")
            innings_html.append(f"""
            <div style="flex:1;min-width:260px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;background:#fff;">
                <div style="padding:10px 12px;background:{team_color(team)}10;border-bottom:1px solid #e5e7eb;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <img src="{team_logo(team)}" style="height:24px;width:24px;object-fit:contain;">
                            <strong style="font-size:13px;color:{team_color(team)};">{team_short(team)}</strong>
                            {winner_badge}
                        </div>
                        <div class="tabular-nums" style="font-size:15px;font-weight:700;color:{score_color};">
                            {total_runs}/{wkts} <span style="color:#9ca3af;font-weight:500;font-size:11px;">({balls} ball{'s' if balls != 1 else ''})</span>
                        </div>
                    </div>
                    {bowler_line}
                </div>
                {balls_html}
            </div>
            """)

        return ui.card(
            ui.card_header("Super Over"),
            ui.HTML(f"""
            <div style="display:flex;flex-wrap:wrap;gap:16px;padding:4px 0 8px;">
                {''.join(innings_html)}
            </div>
            """),
        )

    @render.ui
    def match_worm():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return empty_state()
        fow = load_fall_of_wickets()
        mn = selected_match_num()
        return plotly_ui(worm_chart(bbb, mn, fow_df=fow if not fow.empty else None, allotted_overs=match_allotted_overs(mn)))

    @render.ui
    def match_key_moments():
        mn = selected_match_num()
        bat = load_batting_scorecards()
        bowl = load_bowling_scorecards()
        part = load_partnerships()
        bbb = load_ball_by_ball()

        tiles = []

        # Top batter
        bdf = bat[bat["match_number"] == mn] if not bat.empty else pd.DataFrame()
        if not bdf.empty:
            tb = bdf.sort_values("runs", ascending=False).iloc[0]
            no_star = "*" if str(tb.get("dismissal", "")).strip().lower() == "not out" else ""
            tiles.append((
                "Top Batter",
                tb["batter"],
                f"{int(tb['runs'])}{no_star} ({int(tb['balls'])}b)",
                f"SR {float(tb['strike_rate']):.1f} · {int(tb['fours'])}×4 · {int(tb['sixes'])}×6",
                team_color(tb["team"]) if "team" in tb else "#1a56db",
            ))

        # Top bowler (by wickets, then economy)
        wdf = bowl[bowl["match_number"] == mn] if not bowl.empty else pd.DataFrame()
        if not wdf.empty:
            wdf_sorted = wdf.sort_values(["wickets", "economy"], ascending=[False, True])
            tw = wdf_sorted.iloc[0]
            tiles.append((
                "Top Bowler",
                tw["bowler"],
                f"{int(tw['wickets'])}/{int(tw['runs'])}",
                f"{float(tw['overs']):.1f} ov · ER {float(tw['economy']):.2f}",
                team_color(tw["team"]) if "team" in tw else "#1a56db",
            ))

        # Highest partnership
        pdf = part[part["match_number"] == mn] if not part.empty else pd.DataFrame()
        if not pdf.empty:
            hp = pdf.sort_values("total_runs", ascending=False).iloc[0]
            tiles.append((
                "Best Partnership",
                f"{hp['batter_1']} & {hp['batter_2']}",
                f"{int(hp['total_runs'])} ({int(hp['total_balls'])}b)",
                f"{team_short(hp['team'])} · wkt #{int(hp['wicket_number'])}",
                team_color(hp["team"]),
            ))

        # Biggest over
        obb = bbb[bbb["match_number"] == mn] if not bbb.empty else pd.DataFrame()
        if not obb.empty:
            ov = obb.groupby(["innings", "team", "over"])["total_runs"].sum().reset_index()
            if not ov.empty:
                big = ov.sort_values("total_runs", ascending=False).iloc[0]
                tiles.append((
                    "Biggest Over",
                    f"Over {int(big['over'])}",
                    f"{int(big['total_runs'])} runs",
                    team_short(big["team"]),
                    team_color(big["team"]),
                ))

        if not tiles:
            return empty_state()

        tile_html = "".join(
            f"""
            <div style="flex:1;min-width:180px;border:1px solid #e5e7eb;border-left:4px solid {accent};
                        border-radius:8px;padding:12px 14px;background:#ffffff;">
                <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em;">{label}</div>
                <div style="font-size:16px;font-weight:700;color:#111827;margin-top:4px;">{name}</div>
                <div style="font-size:20px;font-weight:800;color:{accent};margin-top:2px;">{main}</div>
                <div style="font-size:12px;color:#6b7280;margin-top:2px;">{sub}</div>
            </div>
            """
            for (label, name, main, sub, accent) in tiles
        )
        return ui.HTML(
            f'<div style="display:flex;flex-wrap:wrap;gap:12px;padding:4px 0;">{tile_html}</div>'
        )

    @render.ui
    def match_manhattan_1_header():
        return team_header(1, "Manhattan")

    @render.ui
    def match_manhattan_2_header():
        return team_header(2, "Manhattan")

    def match_manhattan(innings):
        bbb = load_ball_by_ball()
        if bbb.empty:
            return empty_state()
        mn = selected_match_num()
        mbbb = bbb[(bbb["match_number"] == mn) & (bbb["innings"] == innings)]
        if mbbb.empty:
            return empty_state()
        return plotly_ui(manhattan_chart(bbb, mn, innings, allotted_overs=match_allotted_overs(mn)))

    @render.ui
    def match_manhattan_1():
        return match_manhattan(1)

    @render.ui
    def match_manhattan_2():
        return match_manhattan(2)

    @render.ui
    def match_run_rate():
        bbb = load_ball_by_ball()
        if bbb.empty:
            return empty_state()
        mn = selected_match_num()
        mbbb = bbb[bbb["match_number"] == mn]
        if mbbb.empty:
            return empty_state()
        return plotly_ui(run_rate_chart(bbb, mn, allotted_overs=match_allotted_overs(mn), dls_revised_target=match_dls_target(mn)))

    def team_header(innings, label):
        teams = match_innings_teams()
        team = teams.get(innings, f"{innings} Innings")
        short = team_short(team)
        color = team_color(team)
        return ui.HTML(
            f'<div class="card-header" style="display:flex;align-items:center;gap:8px;">'
            f'<span style="width:10px;height:10px;border-radius:50%;background:{color};display:inline-block;"></span>'
            f'<b>{label} — {short}</b>'
            f'</div>'
        )

    @render.ui
    def scorecard_bat_1_header():
        return team_header(1, "Batting")

    @render.ui
    def scorecard_bat_2_header():
        return team_header(2, "Batting")

    @render.ui
    def scorecard_bowl_1_header():
        return team_header(2, "Bowling")  # team 2 bowls in innings 1

    @render.ui
    def scorecard_bowl_2_header():
        return team_header(1, "Bowling")  # team 1 bowls in innings 2

    @render.ui
    def match_phase_1_header():
        return team_header(1, "Phase Summary")

    @render.ui
    def match_phase_2_header():
        return team_header(2, "Phase Summary")

    @render.ui
    def match_partnership_1_header():
        return team_header(1, "Partnerships")

    @render.ui
    def match_partnership_2_header():
        return team_header(2, "Partnerships")

    def impact_players_for_match(mn):
        s = load_substitutions()
        if s.empty or "reason" not in s.columns:
            return set()
        sub = s[(s["match_number"] == mn) & (s["reason"].astype(str) == "impact_player")]
        if sub.empty:
            return set()
        return set(sub["player_in"].astype(str).tolist())

    def batting_scorecard(innings):
        batting = load_batting_scorecards()
        if batting.empty:
            return empty_state()
        df = batting[(batting["match_number"] == selected_match_num()) & (batting["innings"] == innings)]
        if df.empty:
            return empty_state()
        df = df[["batter", "runs", "balls", "fours", "sixes", "strike_rate", "dismissal"]].copy()
        not_out = df["dismissal"].astype(str).str.strip().str.lower() == "not out"
        df.loc[not_out, "dismissal"] = ""  # row highlight conveys "not out"; drop the text
        df.columns = ["Batter", "Runs", "Balls", "4s", "6s", "SR", "Dismissal"]
        return styled_table(
            df, highlight_cols=["Runs"], bold_cols=["Batter"],
            player_col="Batter", player_teams=player_teams(),
            row_highlight=not_out.tolist(),
            impact_players=impact_players_for_match(selected_match_num()),
            sticky_first_col=True,
        )

    def bowling_scorecard(innings):
        bowling = load_bowling_scorecards()
        if bowling.empty:
            return empty_state()
        df = bowling[(bowling["match_number"] == selected_match_num()) & (bowling["innings"] == innings)]
        if df.empty:
            return empty_state()
        df = df[["bowler", "overs", "maidens", "runs", "wickets", "economy", "dots"]].copy()
        df.columns = ["Bowler", "Overs", "Mdns", "Runs", "Wkts", "Econ", "Dots"]
        return styled_table(
            df, highlight_cols=["Wkts"], bold_cols=["Bowler"],
            player_col="Bowler", player_teams=player_teams(),
            impact_players=impact_players_for_match(selected_match_num()),
            sticky_first_col=True,
        )

    @render.ui
    def scorecard_bat_1():
        return batting_scorecard(1)

    @render.ui
    def scorecard_bat_2():
        return batting_scorecard(2)

    @render.ui
    def scorecard_bowl_1():
        return bowling_scorecard(1)

    @render.ui
    def scorecard_bowl_2():
        return bowling_scorecard(2)

    def phase_table(innings):
        phase = load_phase_summaries()
        if phase.empty:
            return empty_state()
        mp = phase[(phase["match_number"] == selected_match_num()) & (phase["innings"] == innings)].copy()
        if mp.empty:
            return empty_state()
        phase_order = ["powerplay", "middle", "death"]
        mp["phase"] = pd.Categorical(mp["phase"], categories=phase_order, ordered=True)
        mp = mp.sort_values("phase")
        phase_labels = {"powerplay": "Powerplay", "middle": "Middle", "death": "Death"}
        mp["phase"] = mp["phase"].astype(str).map(phase_labels).fillna(mp["phase"].astype(str))
        mp = mp[["phase", "runs", "wickets", "balls", "run_rate", "boundaries", "dots"]]
        mp.columns = ["Phase", "Runs", "Wkts", "Balls", "RR", "Boundaries", "Dots"]
        return styled_table(mp, highlight_cols=["RR"], bold_cols=["Phase"])

    @render.ui
    def match_phase_1():
        return phase_table(1)

    @render.ui
    def match_phase_2():
        return phase_table(2)

    def partnership_chart(innings):
        p = load_partnerships()
        if p.empty:
            return empty_state()
        idf = p[(p["match_number"] == selected_match_num()) & (p["innings"] == innings)].copy()
        if idf.empty:
            return empty_state()
        idf = idf.sort_values("wicket_number")
        team = idf["team"].iloc[0]
        color = team_color(team)

        def ordinal(n):
            return str(n) + ("th" if 4 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th"))

        labels = [ordinal(int(w)) + " wkt" for w in idf["wicket_number"]]

        fig = go.Figure()
        r, g, b = int(color[1:3], 16), int(color[3:5], 16), int(color[5:7], 16)
        lighter = f"rgba({r},{g},{b},0.55)"
        max_runs = idf["total_runs"].max() if not idf.empty else 1

        fig.add_trace(go.Bar(
            y=labels, x=idf["batter_1_runs"], orientation="h",
            name="Batter 1", marker=dict(color=color, cornerradius=3),
            hovertemplate=idf["batter_1"] + ": " + idf["batter_1_runs"].astype(str) + "<extra></extra>",
        ))
        fig.add_trace(go.Bar(
            y=labels, x=idf["batter_2_runs"], orientation="h",
            name="Batter 2", marker=dict(color=lighter, cornerradius=3),
            hovertemplate=idf["batter_2"] + ": " + idf["batter_2_runs"].astype(str) + "<extra></extra>",
        ))
        # Total annotation on the right
        x_pad = max(max_runs * 0.03, 2)
        for _, row in idf.iterrows():
            wkt_label = ordinal(int(row["wicket_number"])) + " wkt"
            fig.add_annotation(
                x=row["total_runs"] + x_pad, y=wkt_label,
                text=f"<b>{int(row['total_runs'])}</b> ({int(row['total_balls'])}b)",
                showarrow=False, font=dict(size=10, color="#6b7280"), xanchor="left",
            )

        fig.update_layout(
            barmode="stack", showlegend=False,
            xaxis=dict(title="Runs", showgrid=False, range=[0, max_runs * 1.25]),
            **LAYOUT_TEMPLATE,
            margin=dict(l=10, r=10, t=10, b=30),
            height=max(200, len(idf) * 40 + 50),
        )
        fig.update_yaxes(gridcolor="rgba(0,0,0,0.05)", zeroline=False, autorange="reversed")
        return plotly_ui(fig)

    @render.ui
    def match_partnership_1():
        return partnership_chart(1)

    @render.ui
    def match_partnership_2():
        return partnership_chart(2)

    @render.ui
    def match_reviews():
        r = load_reviews()
        if r.empty:
            return empty_state("No reviews data available")
        mr = r[r["match_number"] == selected_match_num()]
        if mr.empty:
            return empty_state("No DRS reviews in this match")
        cards = []
        for _, row in mr.iterrows():
            color = team_color(row["team"])
            short = team_short(row["team"])
            upheld = row["decision"].strip().lower() == "upheld"
            # upheld = review accepted (reviewer won); struck down = review rejected (reviewer lost)
            badge_color = "#27ae60" if upheld else "#d63031"
            badge_text = "Upheld" if upheld else "Struck Down"
            cards.append(f"""
            <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-left:4px solid {color};
                        background:#f9fafb;border-radius:0 8px 8px 0;margin-bottom:8px;">
                <div style="min-width:50px;text-align:center;">
                    <div style="font-size:11px;color:#6b7280;">Over</div>
                    <div style="font-weight:700;font-size:16px;">{row['over']}.{row['ball']}</div>
                </div>
                <div style="flex:1;">
                    <div style="font-weight:600;font-size:13px;">{short} reviewed ({row['type']})</div>
                    <div style="font-size:12px;color:#6b7280;">{row['batter']} vs {row['bowler']} &middot; Umpire: {row['umpire']}</div>
                </div>
                <div style="background:{badge_color};color:white;padding:3px 10px;border-radius:12px;
                            font-size:11px;font-weight:700;white-space:nowrap;">{badge_text}</div>
            </div>""")
        return ui.HTML("".join(cards))

    @render.ui
    def match_subs():
        s = load_substitutions()
        if s.empty:
            return empty_state("No substitutions data available")
        ms = s[s["match_number"] == selected_match_num()]
        if ms.empty:
            return empty_state("No substitutions in this match")
        cards = []
        for _, row in ms.iterrows():
            color = team_color(row["team"])
            short = team_short(row["team"])
            reason = row["reason"].replace("_", " ").title()
            cards.append(f"""
            <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-left:4px solid {color};
                        background:#f9fafb;border-radius:0 8px 8px 0;margin-bottom:8px;">
                <div style="min-width:50px;text-align:center;">
                    <div style="font-size:11px;color:#6b7280;">Over</div>
                    <div style="font-weight:700;font-size:16px;">{row['over']}</div>
                </div>
                <div style="flex:1;">
                    <div style="font-size:13px;">
                        <span style="color:#27ae60;font-weight:700;">&#9650; {row['player_in']}</span>
                        <span style="color:#6b7280;margin:0 4px;">for</span>
                        <span style="color:#d63031;font-weight:700;">&#9660; {row['player_out']}</span>
                    </div>
                    <div style="font-size:12px;color:#6b7280;">{short} &middot; {reason}</div>
                </div>
            </div>""")
        return ui.HTML("".join(cards))


app = App(app_ui, server, static_assets={
    "/logos": Path(__file__).parent / "logos",
    "/static": Path(__file__).parent / "static",
})
