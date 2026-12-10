"""Clean CMS Part D 2024 prescriber data for the BUAN/ECON 381 classification task.

Usage: python clean_cms.py <2024 drug-level GLP-1 raw csv> <2024 provider-level raw csv> <2023 drug-level GLP-1 raw csv> <out csv> <log txt>
"""
import sys
import numpy as np
import pandas as pd

drug_path, prov_path, drug23_path, out_path, log_path = sys.argv[1:6]
SEED, N_SAMPLE = 381, 2000
log = []

# 1. Drug-level GLP-1 rows -> claims by manufacturer per prescriber
d = pd.read_csv(drug_path, dtype=str)
log.append(f"Drug-level GLP-1 file: {len(d)} rows, {d.Prscrbr_NPI.nunique()} prescribers")
d["clms"] = pd.to_numeric(d.Tot_Clms)
lilly = {"Mounjaro", "Zepbound", "Trulicity"}
novo = {"Ozempic", "Rybelsus", "Wegovy", "Victoza 2-Pak", "Victoza 3-Pak"}
d["maker"] = np.where(d.Brnd_Name.isin(lilly), "lilly", np.where(d.Brnd_Name.isin(novo), "novo", "other"))
log.append("Brand rows: " + str(d.Brnd_Name.value_counts().to_dict()))
g = d.pivot_table(index="Prscrbr_NPI", columns="maker", values="clms", aggfunc="sum", fill_value=0)
for c in ["lilly", "novo", "other"]:
    if c not in g:
        g[c] = 0
g["glp1_claims"] = g.lilly + g.novo + g.other
g = g[(g.lilly + g.novo) > 0]
log.append(f"Prescribers with at least one Lilly or Novo Nordisk GLP-1 row: {len(g)}")

# 1b. Prior year (2023): Lilly share of the prescriber's Lilly + Novo GLP-1 claims
d23 = pd.read_csv(drug23_path, dtype=str)
d23["clms"] = pd.to_numeric(d23.Tot_Clms)
d23["maker"] = np.where(d23.Brnd_Name.isin(lilly), "lilly", np.where(d23.Brnd_Name.isin(novo), "novo", "other"))
g23 = d23.pivot_table(index="Prscrbr_NPI", columns="maker", values="clms", aggfunc="sum", fill_value=0)
g23 = g23[(g23.lilly + g23.novo) > 0]
g23["lilly_share_2023"] = g23.lilly / (g23.lilly + g23.novo)
log.append(f"2023 drug-level file: {len(d23)} rows; {len(g23)} prescribers with a Lilly or Novo GLP-1 row")
n0 = len(g)
g = g.join(g23[["lilly_share_2023"]], how="inner")
log.append(f"Kept prescribers with Lilly or Novo GLP-1 rows in both 2023 and 2024: {len(g)} (dropped {n0 - len(g)} new to GLP-1s in 2024)")

# 2. Provider-level profile
cols = ["Prscrbr_NPI", "Prscrbr_Ent_Cd", "Prscrbr_Cntry", "Prscrbr_State_Abrvtn", "Prscrbr_Type",
        "Tot_Clms", "Tot_Benes", "Bene_Avg_Age", "Bene_Avg_Risk_Scre", "Bene_Dual_Cnt", "Bene_Ndual_Cnt"]
p = pd.read_csv(prov_path, dtype=str, usecols=cols)
log.append(f"Provider-level file: {len(p)} prescribers")
m = g.join(p.set_index("Prscrbr_NPI"), how="inner")
log.append(f"After joining on NPI: {len(m)} prescribers ({len(g) - len(m)} had no provider-level record)")

n0 = len(m)
m = m[(m.Prscrbr_Ent_Cd == "I") & (m.Prscrbr_Cntry == "US")]
log.append(f"Kept individual U.S. prescribers: dropped {n0 - len(m)}")

for c in ["Tot_Clms", "Tot_Benes", "Bene_Avg_Age", "Bene_Avg_Risk_Scre", "Bene_Dual_Cnt", "Bene_Ndual_Cnt"]:
    m[c] = pd.to_numeric(m[c])
n0 = len(m)
m = m.dropna(subset=["Tot_Clms", "Tot_Benes", "Bene_Avg_Age", "Bene_Avg_Risk_Scre", "Bene_Dual_Cnt", "Bene_Ndual_Cnt"])
log.append(f"Dropped {n0 - len(m)} prescribers with a suppressed (blank) input value")

# 3. Build variables
out = pd.DataFrame(index=m.index)
out["state"] = m.Prscrbr_State_Abrvtn
out["lilly_claims"] = m.lilly
out["novo_claims"] = m.novo
out["lilly_led"] = (m.lilly > m.novo).astype(int)
out["non_glp1_claims"] = m.Tot_Clms - m.glp1_claims
out["total_benes"] = m.Tot_Benes
out["avg_age"] = m.Bene_Avg_Age.round(3)
out["avg_risk"] = m.Bene_Avg_Risk_Scre.round(4)
out["lilly_share_2023"] = m.lilly_share_2023.round(4)
out["dual_share"] = (m.Bene_Dual_Cnt / (m.Bene_Dual_Cnt + m.Bene_Ndual_Cnt)).round(4)
primary = {"Family Practice", "Family Medicine", "Internal Medicine", "General Practice", "Geriatric Medicine"}
nppa = {"Nurse Practitioner", "Physician Assistant", "Certified Clinical Nurse Specialist"}
out["specialty"] = np.select(
    [m.Prscrbr_Type.isin(primary), m.Prscrbr_Type.isin(nppa), m.Prscrbr_Type == "Endocrinology"],
    ["Primary care physician", "NP or PA", "Endocrinology"], default="Other")
log.append(f"Ties (Lilly claims equal Novo claims), coded 0: {(m.lilly == m.novo).sum()}")
log.append(f"Eligible population: {len(out)} prescribers; Lilly-led share {out.lilly_led.mean():.4f}")

# 4. Random sample with a recorded seed
s = out.sample(n=N_SAMPLE, random_state=SEED).sort_index()
s.index.name = "npi"
s = s.reset_index()
s.to_csv(out_path, index=False)
log.append(f"Sample: {len(s)} prescribers drawn with pandas sample(random_state={SEED}); Lilly-led share {s.lilly_led.mean():.4f}")
log.append("Sample specialty counts: " + str(s.specialty.value_counts().to_dict()))
open(log_path, "w").write("\n".join(log) + "\n")
print("\n".join(log))
