"""Download the GLP-1 rows of CMS 'Medicare Part D Prescribers - by Provider and Drug' through the CMS data API.

Usage:  python scripts/pull_cms_drug.py 2024 data/raw/cms/partd_glp1_by_provider_drug_raw.csv
        python scripts/pull_cms_drug.py 2023 data/raw/cms/partd_glp1_by_provider_drug_2023_raw.csv

Brands are pulled with filter[Brnd_Name]; liraglutide is pulled with filter[Gnrc_Name]=Liraglutide because its
brand rows are named "Victoza 2-Pak" and "Victoza 3-Pak". Every query is paged 5,000 rows at a time until a page
comes back short.
"""
import csv
import json
import sys
import urllib.parse
import urllib.request

DATASETS = {"2024": "9552739e-3d05-4c1b-8eff-ecabf391e2e5", "2023": "e54db557-cd82-4e91-a0fe-61aad5865d69"}
BRANDS = ["Ozempic", "Rybelsus", "Wegovy", "Mounjaro", "Zepbound", "Trulicity"]


def pull(ds, field, value):
    rows, off = [], 0
    while True:
        q = urllib.parse.urlencode({f"filter[{field}]": value, "size": 5000, "offset": off})
        with urllib.request.urlopen(f"https://data.cms.gov/data-api/v1/dataset/{ds}/data?{q}", timeout=120) as r:
            page = json.load(r)
        rows += page
        if len(page) < 5000:
            return rows
        off += 5000


def main():
    year, out = sys.argv[1], sys.argv[2]
    ds = DATASETS[year]
    rows = []
    for b in BRANDS:
        got = pull(ds, "Brnd_Name", b)
        print(b, len(got), flush=True)
        rows += got
    lira = pull(ds, "Gnrc_Name", "Liraglutide")
    print("Liraglutide (generic name)", len(lira), flush=True)
    rows += lira
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print("total", len(rows))


if __name__ == "__main__":
    main()
