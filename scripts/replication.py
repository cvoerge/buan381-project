"""
BUAN/ECON 381 replication script (Python): GLP-1 demand and competition.

Reproduces every coefficient and error shown in the interactive page at its default settings:
seed 381, 70% training share, K = 5 folds, 3 interior spline knots, k = 10 (regression kNN),
k = 15 (classification kNN), 50% threshold.

The page exports its partition (training/holdout rows and fold of each training row). This script loads
those files instead of re-drawing the random split, so both use identical rows.

Run from the repository root:   python scripts/replication.py
Needs: numpy, pandas, scipy.

Conventions shared with the page and with replication.R:
  * Inputs are standardized with the mean and sample SD (n - 1) of the rows a model is trained on
    (within cross-validation: the fold's training rows).
  * Regression cost C(beta) = mean squared error. Ridge adds lambda * sum(beta_j^2); lasso adds
    lambda * sum(|beta_j|). The intercept is never penalized.
  * Classification cost for logit/probit = mean cross-entropy, with the same penalties.
  * Cross-validated error = the average of the K fold errors.
  * kNN ties in distance are broken by row order in the training set.
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from scipy.stats import norm

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "clean")

LAMBDAS = np.array([0.0] + [10 ** (-4 + 6 * i / 39) for i in range(40)])
KNN_REG_GRID = [1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100]
KNN_CLS_GRID = [1, 3, 5, 7, 9, 11, 15, 21, 31, 41, 51, 75, 101]
REG_NUM = ["inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured"]
REG_REGIONS = ["Midwest", "Northeast", "West"]          # baseline: South
CLS_NUM = ["non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023"]
CLS_SPEC = ["NP or PA", "Endocrinology", "Other"]       # baseline: Primary care physician


# ----------------------------------------------------------------------------- helpers
def std_fit(F):
    """Mean and sample SD (n - 1) of each column; SD of 0 is replaced by 1."""
    mu = F.mean(axis=0)
    sig = F.std(axis=0, ddof=1)
    sig[sig == 0] = 1.0
    return mu, sig


def quantile7(x, p):
    """Type-7 quantile (the default in R and numpy)."""
    return float(np.quantile(x, p, method="linear"))


def rmse(yhat, y):
    return float(np.sqrt(np.mean((yhat - y) ** 2)))


def ridge_fit(Z, y, lam):
    """Minimize (1/n) sum (y - b0 - Z b)^2 + lam * sum b^2 (closed form on centered data)."""
    n = len(y)
    zbar, ybar = Z.mean(axis=0), y.mean()
    X = Z - zbar
    A = X.T @ X / n + lam * np.eye(Z.shape[1])
    b = np.linalg.solve(A, X.T @ (y - ybar) / n)
    return ybar - zbar @ b, b


def lasso_fit(Z, y, lam):
    """Minimize (1/n) sum (y - b0 - Z b)^2 + lam * sum |b| by coordinate descent."""
    if lam == 0:
        return ridge_fit(Z, y, 0.0)
    n, p = Z.shape
    zbar, ybar = Z.mean(axis=0), y.mean()
    X = Z - zbar
    a = (X ** 2).sum(axis=0) / n
    b = np.zeros(p)
    r = y - ybar - X @ b
    for _ in range(100000):
        maxd = 0.0
        for j in range(p):
            rho = X[:, j] @ (r + X[:, j] * b[j]) / n
            nb = np.sign(rho) * max(abs(rho) - lam / 2, 0.0) / a[j]
            d = nb - b[j]
            if d != 0:
                r -= X[:, j] * d
                b[j] = nb
            maxd = max(maxd, abs(d))
        if maxd < 1e-12:
            break
    return ybar - zbar @ b, b


def ns_basis(z, knots):
    """Natural cubic spline basis (Hastie, Tibshirani & Friedman, eq. 5.4-5.5), without the intercept."""
    K = len(knots)
    xK = knots[-1]

    def d(k):
        return (np.maximum(0, z - knots[k]) ** 3 - np.maximum(0, z - xK) ** 3) / (xK - knots[k])

    cols = [z]
    dK1 = d(K - 2)
    for k in range(K - 2):
        cols.append(d(k) - dK1)
    return np.column_stack(cols)


def knn_order(Xtr, Xq, kmax):
    """Indices of the kmax nearest training rows, ordered by (squared distance, row order)."""
    out = []
    for q in Xq:
        dist = ((Xtr - q) ** 2).sum(axis=1)
        order = np.lexsort((np.arange(len(dist)), dist))[:kmax]
        out.append(order)
    return np.array(out)


def knn_predict(order, ytr, k):
    return ytr[order[:, :k]].mean(axis=1)


# ----------------------------------------------------------------------------- binary models
def bin_fit(Z, y, link, penalty="none", lam=0.0):
    """Minimize mean cross-entropy + lam * penalty by IRLS (Newton for logit, Fisher scoring for probit);
    lasso steps are solved by coordinate descent. Returns (b0, b, iterations)."""
    n, p = Z.shape
    ym = min(max(y.mean(), 1e-6), 1 - 1e-6)
    b0 = np.log(ym / (1 - ym)) if link == "logit" else norm.ppf(ym)
    b = np.zeros(p)
    if penalty == "none":
        lam = 0.0
    X1 = np.column_stack([np.ones(n), Z])
    for it in range(500):
        eta = b0 + Z @ b
        if link == "logit":
            P = 1 / (1 + np.exp(-eta))
            w = np.maximum(P * (1 - P), 1e-12)
            zr = eta + (y - P) / w
        else:
            P, Q, f = norm.cdf(eta), norm.cdf(-eta), norm.pdf(eta)
            w = np.maximum(f * f / np.maximum(P * Q, 1e-300), 1e-12)
            zr = eta + (y - P) / np.maximum(f, 1e-300)
        if penalty != "lasso" or lam == 0:
            A = (X1 * w[:, None]).T @ X1 / n
            A[1:, 1:] += 2 * lam * np.eye(p)
            sol = np.linalg.solve(A, (X1 * w[:, None]).T @ zr / n)
            nb0, nb = sol[0], sol[1:]
        else:
            nb0, nb = b0, b.copy()
            r = zr - nb0 - Z @ nb
            sw = w.sum()
            a = (w[:, None] * Z ** 2).sum(axis=0) / n
            for _ in range(100000):
                d0 = (w * r).sum() / sw
                if d0 != 0:
                    r -= d0
                    nb0 += d0
                md = abs(d0)
                for j in range(p):
                    rho = (w * Z[:, j] * (r + Z[:, j] * nb[j])).sum() / n
                    v = np.sign(rho) * max(abs(rho) - lam, 0.0) / a[j]
                    d = v - nb[j]
                    if d != 0:
                        r -= Z[:, j] * d
                        nb[j] = v
                    md = max(md, abs(d))
                if md < 1e-13:
                    break
        change = max(abs(nb0 - b0), np.max(np.abs(nb - b)))
        b0, b = nb0, nb
        if change < 1e-10:
            break
    return b0, b, it + 1


def bin_prob(Z, b0, b, link):
    eta = b0 + Z @ b
    return 1 / (1 + np.exp(-eta)) if link == "logit" else norm.cdf(eta)


def accuracy(score, y, thr=0.5):
    return float(np.mean((score >= thr).astype(int) == y))


def auc(score, y):
    """Mann-Whitney AUC with average ranks for ties."""
    ranks = pd.Series(score).rank(method="average").to_numpy()
    n1 = int(y.sum()); n0 = len(y) - n1
    return float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def confusion(score, y, thr=0.5):
    p = (score >= thr).astype(int)
    return dict(tp=int(((p == 1) & (y == 1)).sum()), fp=int(((p == 1) & (y == 0)).sum()),
                tn=int(((p == 0) & (y == 0)).sum()), fn=int(((p == 0) & (y == 1)).sum()))


# ----------------------------------------------------------------------------- designs
# Each design is fitted on training rows only and returns a function that builds features for any rows.
def poly_design(deg, key="inactivity"):
    def fit(df):
        x = df[key].to_numpy(); mx, sx = x.mean(), x.std(ddof=1)
        raw = lambda d: np.column_stack([((d[key].to_numpy() - mx) / sx) ** k for k in range(1, deg + 1)])
        mu, sig = std_fit(raw(df))
        return lambda d: (raw(d) - mu) / sig, {}
    return fit


def spline_design(n_int, key="inactivity"):
    def fit(df):
        x = df[key].to_numpy(); mx, sx = x.mean(), x.std(ddof=1)
        zt = (x - mx) / sx
        knots = [zt.min()] + [quantile7(zt, k / (n_int + 1)) for k in range(1, n_int + 1)] + [zt.max()]
        raw = lambda d: ns_basis((d[key].to_numpy() - mx) / sx, knots)
        mu, sig = std_fit(raw(df))
        return lambda d: (raw(d) - mu) / sig, {"knots_raw": [mx + sx * k for k in knots]}
    return fit


def reg_raw(d):
    return np.column_stack([d[REG_NUM].to_numpy()] + [(d["region"] == g).astype(float).to_numpy() for g in REG_REGIONS])


def reg_lin_design(df):
    mu, sig = std_fit(reg_raw(df))
    return lambda d: (reg_raw(d) - mu) / sig, {}


def reg_knn_design(df):
    mu, sig = std_fit(df[REG_NUM].to_numpy())
    return lambda d: np.column_stack([(d[REG_NUM].to_numpy() - mu) / sig] +
                                     [(d["region"] == g).astype(float).to_numpy() for g in REG_REGIONS]), {}


def cls_raw(d):
    return np.column_stack([d[CLS_NUM].to_numpy()] + [(d["specialty"] == g).astype(float).to_numpy() for g in CLS_SPEC])


def cls_lin_design(df):
    mu, sig = std_fit(cls_raw(df))
    return lambda d: (cls_raw(d) - mu) / sig, {}


def cls_knn_design(df):
    mu, sig = std_fit(df[CLS_NUM].to_numpy())
    return lambda d: np.column_stack([(d[CLS_NUM].to_numpy() - mu) / sig] +
                                     [(d["specialty"] == g).astype(float).to_numpy() for g in CLS_SPEC]), {}


# ----------------------------------------------------------------------------- data and partitions
def load():
    reg = pd.read_csv(os.path.join(DATA, "places_county_clean.csv"), dtype={"county_fips": str})
    cls = pd.read_csv(os.path.join(DATA, "cms_glp1_prescribers_clean.csv"), dtype={"npi": str})
    pr = pd.read_csv(os.path.join(DATA, "partition_regression_seed381.csv"))
    pc = pd.read_csv(os.path.join(DATA, "partition_classification_seed381.csv"))
    return reg, cls, pr, pc


def split(part):
    train = part.index[part["set"] == "train"].to_numpy()
    hold = part.index[part["set"] == "holdout"].to_numpy()
    fold = part["fold"].to_numpy()
    K = int(np.nanmax(fold))
    return train, hold, fold, K


# ----------------------------------------------------------------------------- regression task
def reg_eval(design, kind, df, train, hold, fold, K, k=None, penalty="none", lam=0.0):
    y = df["obesity"].to_numpy()

    def fit_predict(tr_idx, te_idx):
        Zf, info = design(df.iloc[tr_idx])
        Ztr, Zte = Zf(df.iloc[tr_idx]), Zf(df.iloc[te_idx])
        if kind == "knn":
            return knn_predict(knn_order(Ztr, Zte, k), y[tr_idx], k), None, info
        b0, b = lasso_fit(Ztr, y[tr_idx], lam) if penalty == "lasso" else ridge_fit(Ztr, y[tr_idx], lam if penalty == "ridge" else 0.0)
        return b0 + Zte @ b, (b0, b), info

    pin, coef, info = fit_predict(train, train)
    pho, _, _ = fit_predict(train, hold)
    cvs = []
    for f in range(1, K + 1):
        tr = train[fold[train] != f]; te = train[fold[train] == f]
        cvs.append(rmse(fit_predict(tr, te)[0], y[te]))
    return dict(ins=rmse(pin, y[train]), cv=float(np.mean(cvs)), hold=rmse(pho, y[hold]), coef=coef, info=info)


def regression(reg, part, knots=3, k_reg=10):
    train, hold, fold, K = split(part)
    out = {}
    res = {}
    for d in range(1, 5):
        res[f"poly{d}"] = reg_eval(poly_design(d), "ols", reg, train, hold, fold, K)
    res["spline"] = reg_eval(spline_design(knots), "ols", reg, train, hold, fold, K)
    res["lin"] = reg_eval(reg_lin_design, "ols", reg, train, hold, fold, K)
    res["knn"] = reg_eval(reg_knn_design, "knn", reg, train, hold, fold, K, k=k_reg)
    for m, r in res.items():
        out[f"reg.{m}.ins"], out[f"reg.{m}.cv"], out[f"reg.{m}.hold"] = r["ins"], r["cv"], r["hold"]
        if r["coef"] is not None:
            out[f"reg.{m}.b0"] = float(r["coef"][0])
            for j, v in enumerate(r["coef"][1]):
                out[f"reg.{m}.b{j + 1}"] = float(v)
    for j, v in enumerate(res["spline"]["info"]["knots_raw"]):
        out[f"reg.spline.knot{j}"] = float(v)
    opt = 1 + int(np.argmin([res[f"poly{d}"]["cv"] for d in range(1, 5)]))
    out["reg.optDeg"] = opt

    # Tuning: ridge and lasso for the optimal polynomial and the linear multivariate model
    y = reg["obesity"].to_numpy()
    for name, design in [("poly", poly_design(opt)), ("lin", reg_lin_design)]:
        for pen in ["ridge", "lasso"]:
            folds = []
            for f in range(1, K + 1):
                tr = train[fold[train] != f]
                te = train[fold[train] == f]
                Zf, _ = design(reg.iloc[tr])
                folds.append((Zf(reg.iloc[tr]), y[tr], Zf(reg.iloc[te]), y[te]))
            Zf, _ = design(reg.iloc[train])
            Ztr, Zho = Zf(reg.iloc[train]), Zf(reg.iloc[hold])
            fitf = lasso_fit if pen == "lasso" else ridge_fit
            cv, hold_err, coefs = [], [], []
            for lam in LAMBDAS:
                cv.append(np.mean([rmse(b0 + Zb @ b, yb) for (Za, ya, Zb, yb) in folds for (b0, b) in [fitf(Za, ya, lam)]]))
                b0, b = fitf(Ztr, y[train], lam)
                hold_err.append(rmse(b0 + Zho @ b, y[hold])); coefs.append((b0, b))
            bi = int(np.argmin(cv))
            out[f"tune.{name}.{pen}.lambda"] = float(LAMBDAS[bi])
            out[f"tune.{name}.{pen}.holdBefore"] = float(hold_err[0])
            out[f"tune.{name}.{pen}.holdAfter"] = float(hold_err[bi])
            out[f"tune.{name}.{pen}.lambda0_maxdiff"] = float(np.max(np.abs(coefs[0][1] - res["poly%d" % opt if name == "poly" else "lin"]["coef"][1])))
            for j, v in enumerate(coefs[bi][1]):
                out[f"tune.{name}.{pen}.b{j + 1}"] = float(v)
    # Spline knots
    cvs = [reg_eval(spline_design(m), "ols", reg, train, hold, fold, K) for m in range(1, 6)]
    bi = int(np.argmin([c["cv"] for c in cvs]))
    out["tune.spline.knots"] = bi + 1
    out["tune.spline.holdBefore"] = res["spline"]["hold"]
    out["tune.spline.holdAfter"] = cvs[bi]["hold"]
    # kNN k
    cvk = [reg_eval(reg_knn_design, "knn", reg, train, hold, fold, K, k=kk) for kk in KNN_REG_GRID]
    bi = int(np.argmin([c["cv"] for c in cvk]))
    out["tune.knnReg.k"] = KNN_REG_GRID[bi]
    out["tune.knnReg.holdBefore"] = res["knn"]["hold"]
    out["tune.knnReg.holdAfter"] = cvk[bi]["hold"]
    return out


# ----------------------------------------------------------------------------- classification task
def cls_fit_score(fam, df, tr_idx, te_idx, k=None, penalty="none", lam=0.0):
    y = df["lilly_led"].to_numpy()
    if fam == "knn":
        Zf, _ = cls_knn_design(df.iloc[tr_idx])
        return knn_predict(knn_order(Zf(df.iloc[tr_idx]), Zf(df.iloc[te_idx]), k), y[tr_idx], k), None
    Zf, _ = cls_lin_design(df.iloc[tr_idx])
    Ztr, Zte = Zf(df.iloc[tr_idx]), Zf(df.iloc[te_idx])
    if fam == "lpm":
        b0, b = lasso_fit(Ztr, y[tr_idx], lam) if penalty == "lasso" else ridge_fit(Ztr, y[tr_idx], lam if penalty == "ridge" else 0.0)
        return b0 + Zte @ b, (b0, b, None)
    b0, b, its = bin_fit(Ztr, y[tr_idx], fam, penalty if lam > 0 else "none", lam)
    return bin_prob(Zte, b0, b, fam), (b0, b, its)


def cls_eval(fam, df, train, hold, fold, K, k=None, penalty="none", lam=0.0):
    y = df["lilly_led"].to_numpy()
    sin, coef = cls_fit_score(fam, df, train, train, k, penalty, lam)
    sho, _ = cls_fit_score(fam, df, train, hold, k, penalty, lam)
    acc, au = [], []
    for f in range(1, K + 1):
        tr = train[fold[train] != f]; te = train[fold[train] == f]
        s, _ = cls_fit_score(fam, df, tr, te, k, penalty, lam)
        acc.append(accuracy(s, y[te])); au.append(auc(s, y[te]))
    return dict(accIn=accuracy(sin, y[train]), aucIn=auc(sin, y[train]), accCV=float(np.mean(acc)), aucCV=float(np.mean(au)),
                accHo=accuracy(sho, y[hold]), aucHo=auc(sho, y[hold]), coef=coef, conf=confusion(sho, y[hold]),
                lpm_out=int(((sho < 0) | (sho > 1)).sum()) if fam == "lpm" else None, lpm_out_in=int(((sin < 0) | (sin > 1)).sum()) if fam == "lpm" else None)


def classification(cls, part, k_cls=15):
    train, hold, fold, K = split(part)
    out = {}
    res = {f: cls_eval(f, cls, train, hold, fold, K, k=k_cls if f == "knn" else None) for f in ["lpm", "logit", "probit", "knn"]}
    for m, r in res.items():
        for key in ["accIn", "aucIn", "accCV", "aucCV", "accHo", "aucHo"]:
            out[f"cls.{m}.{key}"] = r[key]
        for key, v in r["conf"].items():
            out[f"cls.{m}.{key}"] = v
        if r["coef"] is not None:
            out[f"cls.{m}.b0"] = float(r["coef"][0])
            for j, v in enumerate(r["coef"][1]):
                out[f"cls.{m}.b{j + 1}"] = float(v)
    out["cls.lpm.outOfRangeTrain"] = res["lpm"]["lpm_out_in"]
    # Tuning
    for fam in ["lpm", "logit", "probit"]:
        for pen in ["ridge", "lasso"]:
            accs = [cls_eval(fam, cls, train, hold, fold, K, penalty=pen, lam=lam) for lam in LAMBDAS]
            cv = [a["accCV"] for a in accs]
            bi = int(np.argmax(cv))
            out[f"tune.{fam}.{pen}.lambda"] = float(LAMBDAS[bi])
            out[f"tune.{fam}.{pen}.accHoBefore"] = accs[0]["accHo"]
            out[f"tune.{fam}.{pen}.accHoAfter"] = accs[bi]["accHo"]
            out[f"tune.{fam}.{pen}.aucHoBefore"] = accs[0]["aucHo"]
            out[f"tune.{fam}.{pen}.aucHoAfter"] = accs[bi]["aucHo"]
    kk = [cls_eval("knn", cls, train, hold, fold, K, k=k) for k in KNN_CLS_GRID]
    bi = int(np.argmax([a["accCV"] for a in kk]))
    out["tune.knnCls.k"] = KNN_CLS_GRID[bi]
    out["tune.knnCls.accHoBefore"] = res["knn"]["accHo"]
    out["tune.knnCls.accHoAfter"] = kk[bi]["accHo"]
    out["tune.knnCls.aucHoBefore"] = res["knn"]["aucHo"]
    out["tune.knnCls.aucHoAfter"] = kk[bi]["aucHo"]
    return out


# ----------------------------------------------------------------------------- main
def main():
    reg, cls, pr, pc = load()
    vals = {}
    vals.update(regression(reg, pr))
    vals.update(classification(cls, pc))
    with open(os.path.join(ROOT, "scripts", "values_python.json"), "w") as f:
        json.dump(vals, f, indent=1)
    page_path = os.path.join(ROOT, "scripts", "values_page.json")
    if os.path.exists(page_path):
        page = json.load(open(page_path))
        rows, flagged = [], 0
        for k, v in vals.items():
            if k in page:
                pv = page[k]
                diff = v - pv
                rel = abs(diff) / max(abs(pv), 1e-8)
                ok = abs(diff) < 1e-8 or rel < 5e-4      # agreement to at least three significant digits
                flagged += (not ok)
                rows.append(f"{k:42s} {v:>16.8g} {pv:>16.8g} {diff:>12.3g}  {'' if ok else 'FLAG'}")
        print(f"{'value':42s} {'python':>16s} {'page':>16s} {'difference':>12s}")
        print("\n".join(rows))
        print(f"\n{len(rows)} values compared; {flagged} differ beyond three significant digits.")
    else:
        for k, v in vals.items():
            print(f"{k:42s} {v:.8g}")


if __name__ == "__main__":
    main()
