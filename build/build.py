"""Assemble index.html from the template, engine, UI code, embedded data, texts and scripts."""
import html, json, os, sys
import pandas as pd
B = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(B)
t = open(os.path.join(B, "template.html")).read()
reg = pd.read_csv(os.path.join(ROOT, "data/clean/places_county_clean.csv"), dtype={"county_fips": str})
cls = pd.read_csv(os.path.join(ROOT, "data/clean/cms_glp1_prescribers_clean.csv"), dtype={"npi": str})
reg = reg[["county_fips", "state", "county", "obesity", "inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured", "region"]]
cls = cls[["npi", "state", "lilly_led", "non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023", "specialty"]]
def js(df): return json.dumps(df.to_dict(orient="records"), separators=(",", ":"))
rep = {"{{DATA_REG}}": js(reg), "{{DATA_CLS}}": js(cls), "{{DATA_INV}}": json.dumps(json.load(open(os.path.join(ROOT, "data/extension/nvo_extension.json"))), separators=(",", ":"))}
for k, f in [("ENGINE", "engine.js"), ("TASKS", "tasks.js"), ("UI_COMMON", "ui_common.js"), ("UI_REG", "ui_reg.js"), ("UI_CLS", "ui_cls.js"), ("UI_INV", "ui_invest.js")]:
    rep["{{" + k + "}}"] = open(os.path.join(B, f)).read().replace("if (typeof module !== \"undefined\") module.exports = E;", "").replace("if (typeof module !== \"undefined\") module.exports = T;", "")
for k, f in [("R_SCRIPT", "scripts/replication.R"), ("PY_SCRIPT", "scripts/replication.py")]:
    p = os.path.join(ROOT, f)
    rep["{{" + k + "}}"] = html.escape(open(p).read()) if os.path.exists(p) else "(script being finalized)"
for part in ["P0", "P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "SPLINE", "P10A", "P10B", "P10C", "P10D", "P10E", "P10F"]:
    p = os.path.join(B, "texts", part + ".html")
    rep["{{TEXT_" + part + "}}"] = open(p).read() if os.path.exists(p) else "<div class='block placeholder'><p>Explanation for this part: Carter is writing it.</p></div>"
for k, v in rep.items():
    t = t.replace(k, v)
out = os.path.join(ROOT, "index.html")
open(out, "w").write(t)
print("wrote", out, round(len(t) / 1024), "KB")
