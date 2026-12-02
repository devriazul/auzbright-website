"""
Builds public/assets/data/postcodes.json, the suburb list behind the postcode suggestions
(input[data-postcode] in public/assets/js/main.js), from Geoscape G-NAF.

G-NAF is open data (CC BY 4.0, with a use restriction on compiling addresses for sending mail, which
this list doesn't do). The site credits it in the footer: "Suburb data: G-NAF © Geoscape Australia".

Usage (about 5 minutes; reads the zip without unpacking it):
    1. Download the latest "Geoscape G-NAF" ZIP (GDA2020, about 1.7 GB) from
       https://data.gov.au/data/dataset/geocoded-national-address-file-g-naf
    2. python3 -I scripts/build-postcodes.py path/to/g-naf.zip

Output: [["3026","Derrimut","VIC"], ...] sorted by postcode, then suburb. A suburb/postcode pair is
kept when at least MIN_ADDRESSES current addresses use it, or when it is the suburb's most-used
postcode, which drops the odd mistyped postcode in the source data.
"""

import csv
import io
import json
import os
import re
import sys
import zipfile
from collections import Counter, defaultdict

MIN_ADDRESSES = 5
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "assets", "data", "postcodes.json")


def rows(zf, name):
    """Yields each row of a pipe-separated G-NAF file as a dict."""
    with zf.open(name) as raw:
        reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8", newline=""), delimiter="|")
        header = next(reader)
        for r in reader:
            yield dict(zip(header, r))


def title(name):
    """DERRIMUT -> Derrimut, ST KILDA EAST -> St Kilda East, MCKINNON -> McKinnon, O'CONNOR -> O'Connor."""
    def word(w):
        w = w.capitalize()
        if re.match(r"^Mc[a-z]", w):
            w = "Mc" + w[2:].capitalize()
        return w
    return re.sub(r"[A-Za-z]+", lambda m: word(m.group(0)), name.lower()).replace("'S ", "'s ")


def main(zip_path):
    zf = zipfile.ZipFile(zip_path)
    names = zf.namelist()
    std = [n for n in names if "/Standard/" in n and n.endswith("_psv.psv")]
    states = sorted({os.path.basename(n).split("_")[0] for n in std if n.endswith("_LOCALITY_psv.psv")})
    result = set()
    for st in states:
        loc_file = next(n for n in std if os.path.basename(n) == f"{st}_LOCALITY_psv.psv")
        addr_file = next(n for n in std if os.path.basename(n) == f"{st}_ADDRESS_DETAIL_psv.psv")
        localities = {r["LOCALITY_PID"]: r["LOCALITY_NAME"] for r in rows(zf, loc_file) if not r.get("DATE_RETIRED")}
        counts = defaultdict(Counter)
        for r in rows(zf, addr_file):
            pc = r.get("POSTCODE", "")
            if r.get("DATE_RETIRED") or not re.fullmatch(r"\d{4}", pc) or r["LOCALITY_PID"] not in localities:
                continue
            counts[r["LOCALITY_PID"]][pc] += 1
        kept = 0
        for pid, pcs in counts.items():
            top = pcs.most_common(1)[0][0]
            for pc, n in pcs.items():
                if n >= MIN_ADDRESSES or pc == top:
                    result.add((pc, title(localities[pid]), st))
                    kept += 1
        print(f"{st}: {len(localities)} suburbs, {kept} suburb/postcode pairs", file=sys.stderr)
    data = sorted(result)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump([list(r) for r in data], f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(data)} rows to {os.path.normpath(OUT)} ({os.path.getsize(OUT) // 1024} KB)", file=sys.stderr)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
