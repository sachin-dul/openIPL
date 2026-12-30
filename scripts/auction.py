"""
IPL auctions: who was sold, who bid, and what every squad paid.

Two hand-kept CSVs hold one row per player and one row per bidding team:

    data/auction_squads.csv   everyone in a squad after the auction, and how they got there
    data/auction_bids.csv     every team that bid for a sold player, with its last bid

They come from the open dataset by iplt20players.com (CC BY 4.0), which has to be
credited wherever the figures are shown: https://iplt20players.com/data

    python auction.py --import 2027    # bring in or replace one season
    python auction.py                  # rebuild the two parquet files

`aggregator.py` runs the second one on every update. An import stops without
saving when a sale doesn't add up.
"""

import argparse
import io
import sys
import urllib.request
from functools import lru_cache
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
SQUADS_CSV = DATA_DIR / "auction_squads.csv"
BIDS_CSV = DATA_DIR / "auction_bids.csv"

# Version 1 of the dataset, so an import always reads the files that were checked.
SOURCE = (
    "https://raw.githubusercontent.com/iplt20players/ipl-auction-dataset/"
    "2aaa8e8a7bc3f4fba7f4c1851ec00512349bbb9a/"
)

# The dataset's spelling, where the IPL's own auction page has a plainer one.
NAMES = {
    "Manvanth Kumar L": "Manvanth Kumar",
    "Onkar Tukaram Tarmale": "Onkar Tarmale",
}

MONEY = ["base_lakh", "price_lakh", "pay_lakh", "last_price_lakh"]


def next_bid(lakh: int) -> int:
    """The bid after this one. All 68 sales of 2027 fit these steps exactly."""
    return lakh + (5 if lakh < 100 else 10 if lakh < 200 else 20 if lakh < 1000 else 25)


def bid_ladder(base: int, price: int) -> list[int]:
    """Every price called from the base price to the sale."""
    steps = [base]
    while steps[-1] < price:
        steps.append(next_bid(steps[-1]))
    return steps


def bid_order(base: int, price: int, teams: list[tuple[str, int, int]]) -> list[str] | None:
    """
    Who made each bid, first to last, from how many bids each team made and its
    last one. No team bids against itself, so there is often only one order that
    fits. Returns None when there is none, or more than one.
    """
    ladder = bid_ladder(base, price)
    if ladder[-1] != price or sum(bids for _, bids, _ in teams) != len(ladder):
        return None
    if any(last not in ladder for _, _, last in teams):
        return None
    ends = [ladder.index(last) for _, _, last in teams]

    def fits(at: int, team: int, before: int, left: tuple[int, ...]) -> bool:
        if team == before or left[team] == 0 or at > ends[team]:
            return False
        # A team's final bid falls on its last price, and nowhere earlier.
        return (left[team] == 1) == (at == ends[team])

    def after(left: tuple[int, ...], team: int) -> tuple[int, ...]:
        return tuple(n - (i == team) for i, n in enumerate(left))

    @lru_cache(None)
    def ways(at: int, before: int, left: tuple[int, ...]) -> int:
        if at == len(ladder):
            return int(not any(left))
        return sum(ways(at + 1, t, after(left, t)) for t in range(len(teams)) if fits(at, t, before, left))

    left = tuple(bids for _, bids, _ in teams)
    if ways(0, -1, left) != 1:
        return None
    order, before = [], -1
    for at in range(len(ladder)):
        team = next(
            t for t in range(len(teams))
            if fits(at, t, before, left) and ways(at + 1, t, after(left, t))
        )
        order.append(teams[team][0])
        before, left = team, after(left, team)
    return order


def read_csv(path: Path) -> pd.DataFrame:
    whole = {c: "Int64" for c in ["season", "source_id", "bids", "last_bid_lakh", *MONEY]}
    return pd.read_csv(path, dtype={"cricsheet_id": str, **whole})


def season_rows(season: int, read) -> tuple[pd.DataFrame, pd.DataFrame]:
    """One season of the dataset in our columns. `read` opens one of its files."""
    people = read("players.csv").set_index("player_id")
    contracts = read("player_seasons.csv")
    bids = read("auction_bids.csv").query("season == @season")
    team_names = contracts.query("season == @season").set_index("team")["team_name"].to_dict()
    before = contracts.query("season == @season - 1").set_index("player_id")
    sales = bids.drop_duplicates("player_id").set_index("player_id")

    squads = []
    for row in contracts.query("season == @season and price_lakh.notna()").itertuples():
        person = people.loc[row.player_id]
        sale = sales.loc[row.player_id] if row.how in ("auction", "rtm") and row.player_id in sales.index else None
        price = sale["sold_price_lakh"] if sale is not None else row.purse_lakh
        squads.append({
            "season": season,
            "team": row.team_name,
            "source_id": row.player_id,
            "cricsheet_id": person["cricsheet_id"],
            "name": NAMES.get(row.name, row.name),
            "country": person["country"],
            "role": person["role"],
            "how": row.how,
            "auction_set": sale["set"] if sale is not None else None,
            "base_lakh": sale["base_price_lakh"] if sale is not None else None,
            "price_lakh": row.price_lakh if pd.isna(price) else price,
            "pay_lakh": row.price_lakh,
            "last_team": before["team_name"].get(row.player_id),
            "last_price_lakh": row.previous_price_lakh,
            "left_early": "yes" if pd.notna(row.left_ipl) else None,
        })
    squads = pd.DataFrame(squads).sort_values(["team", "price_lakh", "name"], ascending=[True, False, True])

    offers = pd.DataFrame({
        "season": season,
        "source_id": bids["player_id"],
        "name": bids["name"].replace(NAMES),
        "team": bids["bidding_team"].map(team_names),
        "bids": bids["team_bids"],
        "last_bid_lakh": bids["team_last_bid_lakh"],
    }).sort_values(["name", "last_bid_lakh"], ascending=[True, False])
    whole = {c: "Int64" for c in MONEY}
    return squads.astype(whole), offers


def problems(squads: pd.DataFrame, offers: pd.DataFrame) -> list[str]:
    """What doesn't add up between a season's squads and its bids."""
    found = []
    if offers["team"].isna().any():
        found.append("a team that bid has no name")
    if squads["source_id"].duplicated().any():
        found.append("somebody is in two squads")
    bought = squads[squads["how"].isin(["auction", "rtm"])]
    for sale in bought.itertuples():
        rows = offers[offers["source_id"] == sale.source_id]
        top = rows[rows["last_bid_lakh"] == rows["last_bid_lakh"].max()]
        if rows.empty:
            found.append(f"{sale.name}: sold with no bids")
        elif top.iloc[0]["last_bid_lakh"] != sale.price_lakh or sale.team not in set(top["team"]):
            found.append(f"{sale.name}: the top bid isn't the sale")
        elif pd.notna(sale.base_lakh) and order_of(sale, rows) is None:
            found.append(f"{sale.name}: the bids don't fit the price steps")
    lost = set(offers["source_id"]) - set(bought["source_id"])
    if lost:
        found.append(f"bids for players in no squad: {sorted(lost)}")
    return found


def order_of(sale, rows: pd.DataFrame) -> list[str] | None:
    teams = [(r.team, int(r.bids), int(r.last_bid_lakh)) for r in rows.itertuples()]
    return bid_order(int(sale.base_lakh), int(sale.price_lakh), teams)


def import_season(season: int) -> None:
    def read(name: str) -> pd.DataFrame:
        with urllib.request.urlopen(SOURCE + name, timeout=60) as reply:
            return pd.read_csv(io.BytesIO(reply.read()), dtype={"cricsheet_id": str})

    squads, offers = season_rows(season, read)
    if squads.empty:
        sys.exit(f"The dataset has nothing for {season}.")
    if found := problems(squads, offers):
        sys.exit("Nothing saved.\n  " + "\n  ".join(found))
    for path, new in ((SQUADS_CSV, squads), (BIDS_CSV, offers)):
        kept = read_csv(path).query("season != @season") if path.exists() else new.iloc[:0]
        table = new if kept.empty else pd.concat([kept, new])
        table.sort_values("season", kind="stable").to_csv(path, index=False)
    sold = squads[squads["how"].isin(["auction", "rtm"])]
    print(f"{season}: {len(sold)} sold for {sold['price_lakh'].sum() / 100:,.2f} crore, {len(squads)} in squads")


def write_auction(out_dir: Path) -> None:
    """The two parquet files, with the site's key for each player and the order of the bids."""
    squads, offers = read_csv(SQUADS_CSV), read_csv(BIDS_CSV)
    people = pd.read_parquet(
        out_dir / "players_meta.parquet", columns=["cricsheet_id", "registry_name", "display_name"]
    ).set_index("cricsheet_id")
    # Anyone with a page on the site goes by the same name here.
    squads["player"] = squads["cricsheet_id"].map(people["registry_name"])
    squads["name"] = squads["cricsheet_id"].map(people["display_name"]).fillna(squads["name"])

    rows = dict(list(offers.groupby(["season", "source_id"])))

    def order(sale) -> str | None:
        found = rows.get((sale.season, sale.source_id))
        if found is None or pd.isna(sale.base_lakh):
            return None
        teams = order_of(sale, found)
        return "|".join(teams) if teams else None

    squads["bid_order"] = [order(sale) for sale in squads.itertuples()]
    for name, table in (("auction_squads", squads), ("auction_bids", offers)):
        table.to_parquet(out_dir / f"{name}.parquet", engine="pyarrow", compression="zstd", index=False)
    print(f"auction: {len(squads)} squad places, {squads['bid_order'].notna().sum()} sales with every bid in order")


def main() -> None:
    ap = argparse.ArgumentParser(description="IPL auctions: sales, bids and squads.")
    ap.add_argument("--import", dest="season", type=int, help="Bring in or replace one season first.")
    ap.add_argument("--out", type=Path, default=DATA_DIR / "aggregated")
    args = ap.parse_args()
    if args.season:
        import_season(args.season)
    write_auction(args.out)


if __name__ == "__main__":
    main()
