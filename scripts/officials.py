"""
Full names of umpires and match referees.

Cricsheet writes "HDPK Dharmasena". `data/officials.csv` gives the name each
one is known by, with where it came from, and `aggregator.py` puts those names
in the parquet files. The season CSVs keep Cricsheet's spelling.

`normalize_players.py` runs `add_new_officials` on every update. It looks up
anyone who isn't in the file on Wikidata, and never changes a row that is
already there, so corrections made by hand stay.
"""

import re
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
OFFICIALS_CSV = DATA_DIR / "officials.csv"
COLUMNS = ["cricsheet_id", "name", "full_name", "source"]

# Where the names appear. A cell can hold two TV umpires, split by a comma.
NAME_COLUMNS = {
    "matches": ["umpire_1", "umpire_2", "tv_umpire", "match_referee"],
    "reviews": ["umpire"],
}


def read_officials() -> pd.DataFrame:
    if not OFFICIALS_CSV.exists():
        return pd.DataFrame(columns=COLUMNS)
    return pd.read_csv(OFFICIALS_CSV, dtype=str)


def with_full_names(df: pd.DataFrame, table: str) -> pd.DataFrame:
    """Swap Cricsheet's spelling for the full name wherever we have one."""
    columns = [c for c in NAME_COLUMNS.get(table, []) if c in df.columns]
    if not columns:
        return df
    known = read_officials().dropna(subset=["full_name"])
    names = dict(zip(known["name"], known["full_name"]))

    def full(cell):
        if not isinstance(cell, str):
            return cell
        return ", ".join(names.get(n, n) for n in cell.split(", "))

    df = df.copy()
    for column in columns:
        df[column] = df[column].map(full)
    return df


def has_initials(name: str) -> bool:
    return any(re.fullmatch(r"([A-Z]\.?){1,4}", word) for word in name.split())


def same_person(short: str, found: str) -> bool:
    """Whether a name from Wikidata fits: a full name, ending in the same surname."""
    return not has_initials(found) and found.split()[-1].lower() == short.split()[-1].lower()


def add_new_officials(people: pd.DataFrame, look_up) -> None:
    """Add a row for each official we haven't seen before.

    `people` is Cricsheet's register, and `look_up` takes Cricinfo ids and gives
    back Wikidata entries. Someone we can't name yet gets no row, so the next
    update tries again.
    """
    seen = set()
    for path in sorted(DATA_DIR.glob("20*/matches.csv")):
        for cells in pd.read_csv(path, usecols=NAME_COLUMNS["matches"], dtype=str).to_numpy():
            seen.update(n for cell in cells if isinstance(cell, str) for n in cell.split(", "))
    officials = read_officials()
    new = sorted(seen - set(officials["name"]))
    if not new:
        print(f"Officials: all {len(seen)} are in {OFFICIALS_CSV.name}")
        return

    register = people.drop_duplicates("name").set_index("name")
    ids = {n: str(register.at[n, "key_cricinfo"]) for n in new if n in register.index}
    entries = look_up([i for i in ids.values() if i != "nan"])
    rows, unnamed = [], []
    for name in new:
        entry = entries.get(ids.get(name, ""), {})
        found = entry.get("label") or ""
        if not has_initials(name):
            found, source = name, "cricsheet"
        elif found and same_person(name, found):
            source = f"https://www.wikidata.org/wiki/{entry['wikidata_id']}"
        else:
            unnamed.append(name)
            continue
        identifier = register.at[name, "identifier"] if name in register.index else ""
        rows.append(dict(zip(COLUMNS, [identifier, name, found, source])))
    if rows:
        pd.concat([officials, pd.DataFrame(rows)]).sort_values("name").to_csv(OFFICIALS_CSV, index=False)
    print(f"Officials: added {len(rows)} to {OFFICIALS_CSV.name}")
    if unnamed:
        print(f"  no full name found, add by hand: {', '.join(unnamed)}")
