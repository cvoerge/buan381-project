"""Facts used in Part 10 that come from the raw CMS files (not the 2,000-prescriber sample).
Usage: python scripts/extension_facts.py data/raw/cms/partd_glp1_by_provider_drug_raw.csv.gz data/raw/cms/partd_glp1_by_provider_drug_2023_raw.csv.gz
Lilly brands: Mounjaro, Zepbound, Trulicity. Novo brands: Ozempic, Rybelsus, Wegovy, Victoza 2-Pak, Victoza 3-Pak (generic liraglutide excluded),
the same definitions as scripts/clean_cms.py."""
import sys, json
import pandas as pd
L = {"Mounjaro", "Zepbound", "Trulicity"}; N = {"Ozempic", "Rybelsus", "Wegovy", "Victoza 2-Pak", "Victoza 3-Pak"}
def agg(p):
    d = pd.read_csv(p, dtype=str, usecols=["Prscrbr_NPI", "Brnd_Name", "Tot_Clms"])
    d["c"] = pd.to_numeric(d.Tot_Clms)
    d["m"] = d.Brnd_Name.map(lambda b: "L" if b in L else ("N" if b in N else None))
    d = d.dropna(subset=["m"])
    return d.pivot_table(index="Prscrbr_NPI", columns="m", values="c", aggfunc="sum", fill_value=0)
a, b = agg(sys.argv[1]), agg(sys.argv[2])
share = lambda s: float(s.L.sum() / (s.L.sum() + s.N.sum()))
new, cont = a.index.difference(b.index), a.index.intersection(b.index)
out = {"lilly_claim_share_2023": share(b), "lilly_claim_share_2024": share(a),
       "new_2024_prescribers": int(len(new)), "new_2024_lilly_claim_share": share(a.loc[new]),
       "continuing_prescribers": int(len(cont)), "continuing_lilly_claim_share_2024": share(a.loc[cont]),
       "lilly_claims_2024": int(a.L.sum()), "novo_claims_2024": int(a.N.sum())}
print(json.dumps(out, indent=1))
