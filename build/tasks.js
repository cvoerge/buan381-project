/* ===== Task layer: features, models, benchmark, tuning for both tasks ===== */
var T = (function () {
  "use strict";
  var LAMBDAS = [0];
  for (var gi = 0; gi < 40; gi++) LAMBDAS.push(Math.pow(10, -4 + 6 * gi / 39));
  var KNN_REG_GRID = [1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100];
  var KNN_CLS_GRID = [1, 3, 5, 7, 9, 11, 15, 21, 31, 41, 51, 75, 101];

  // ---------------- regression task ----------------
  var REG_NUM = ["inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured"];
  var REG_REGIONS = ["Midwest", "Northeast", "West"]; // baseline: South
  function regionDummies(r) { return REG_REGIONS.map(function (g) { return r.region === g ? 1 : 0; }); }

  // A "design" turns raw rows into features. fit(trainRows) learns everything from training rows only.
  function polyDesign(deg, key) {
    return { fit: function (rows) {
      var x = rows.map(function (r) { return r[key]; }), mx = E.mean(x), sx = E.sd(x);
      function raw(r) { var z = (r[key] - mx) / sx, out = []; for (var d = 1; d <= deg; d++) out.push(Math.pow(z, d)); return out; }
      var st = E.stdFit(rows.map(raw));
      return { mx: mx, sx: sx, st: st, Z: function (rs) { return E.stdApply(rs.map(raw), st); } };
    } };
  }
  function splineDesign(nInt, key) {
    return { fit: function (rows) {
      var x = rows.map(function (r) { return r[key]; }), mx = E.mean(x), sx = E.sd(x);
      var zt = x.map(function (v) { return (v - mx) / sx; }), knots = E.splineKnots(zt, nInt);
      function raw(r) { return E.nsBasis((r[key] - mx) / sx, knots); }
      var st = E.stdFit(rows.map(raw));
      return { mx: mx, sx: sx, knots: knots, knotsRaw: knots.map(function (k) { return mx + sx * k; }), st: st, Z: function (rs) { return E.stdApply(rs.map(raw), st); } };
    } };
  }
  function regLinDesign() {
    return { fit: function (rows) {
      function raw(r) { return REG_NUM.map(function (k) { return r[k]; }).concat(regionDummies(r)); }
      var st = E.stdFit(rows.map(raw));
      return { st: st, Z: function (rs) { return E.stdApply(rs.map(raw), st); } };
    } };
  }
  function regKnnDesign() { // numeric inputs standardized, region indicators left as 0/1
    return { fit: function (rows) {
      var st = E.stdFit(rows.map(function (r) { return REG_NUM.map(function (k) { return r[k]; }); }));
      return { st: st, Z: function (rs) { return rs.map(function (r) { return REG_NUM.map(function (k, j) { return (r[k] - st.mu[j]) / st.sig[j]; }).concat(regionDummies(r)); }); } };
    } };
  }

  function pick(rows, idx) { return idx.map(function (i) { return rows[i]; }); }
  function ys(rows, key) { return rows.map(function (r) { return r[key]; }); }

  // A model = design + estimator. kind: "ols" (penalty none/ridge/lasso with lambda) or "knn" (k)
  function fitModel(model, rows) {
    var tr = model.design.fit(rows), Z = tr.Z(rows), y = ys(rows, model.y);
    if (model.kind === "knn") return { tr: tr, Ztr: Z, ytr: y, model: model };
    var f = (model.penalty === "lasso") ? E.lassoFit(Z, y, model.lambda) : E.ridgeFit(Z, y, model.penalty === "ridge" ? model.lambda : 0);
    return { tr: tr, fit: f, model: model };
  }
  function predictModel(m, rows) {
    var Z = m.tr.Z(rows);
    if (m.model.kind === "knn") return E.knnPredict(E.knnOrder(m.Ztr, Z, m.model.k), m.ytr, m.model.k);
    return E.predictLin(Z, m.fit);
  }
  function foldSplit(part, f) {
    var tr = [], te = [];
    part.train.forEach(function (i) { (part.fold[i] === f ? te : tr).push(i); });
    return { tr: tr, te: te };
  }
  // In-sample, K-fold CV (mean of fold RMSEs), holdout
  function evalReg(model, rows, part) {
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold);
    var m = fitModel(model, trRows);
    var ins = E.rmse(predictModel(m, trRows), ys(trRows, model.y));
    var hold = E.rmse(predictModel(m, hoRows), ys(hoRows, model.y));
    var cvs = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te);
      cvs.push(E.rmse(predictModel(fitModel(model, a), b), ys(b, model.y)));
    }
    return { fitted: m, ins: ins, cv: E.mean(cvs), cvFolds: cvs, hold: hold };
  }

  function regModels(cfg) {
    var y = "obesity", key = "inactivity";
    var ms = [];
    for (var d = 1; d <= 4; d++) ms.push({ id: "poly" + d, label: "Degree " + d, params: d + 1, design: polyDesign(d, key), kind: "ols", y: y });
    ms.push({ id: "spline", label: "Spline (" + cfg.knots + " interior knots)", params: cfg.knots + 2, design: splineDesign(cfg.knots, key), kind: "ols", y: y });
    ms.push({ id: "lin", label: "Multivariate, linear", params: 9, design: regLinDesign(), kind: "ols", y: y });
    ms.push({ id: "knn", label: "Multivariate, kNN (k = " + cfg.kReg + ")", params: "k = " + cfg.kReg, design: regKnnDesign(), kind: "knn", k: cfg.kReg, y: y });
    return ms;
  }
  function regBenchmark(rows, part, cfg) {
    var ms = regModels(cfg), res = {};
    ms.forEach(function (m) { res[m.id] = evalReg(m, rows, part); res[m.id].model = m; });
    var best = 1, bestCV = Infinity;
    for (var d = 1; d <= 4; d++) if (res["poly" + d].cv < bestCV - 1e-12) { bestCV = res["poly" + d].cv; best = d; }
    res.optDeg = best;
    var order = ["poly1", "poly2", "poly3", "poly4", "spline", "lin", "knn"], sel = order[0];
    order.forEach(function (id) { if (res[id].cv < res[sel].cv - 1e-12) sel = id; });
    res.selected = sel;
    return res;
  }

  // ---- tuning (regression) ----
  // Penalized model: CV over LAMBDAS with the benchmark folds
  function tunePenalized(baseModel, rows, part, penalty) {
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold);
    var folds = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te), tr = baseModel.design.fit(a);
      folds.push({ Za: tr.Z(a), ya: ys(a, baseModel.y), Zb: tr.Z(b), yb: ys(b, baseModel.y) });
    }
    var full = baseModel.design.fit(trRows), Ztr = full.Z(trRows), ytr = ys(trRows, baseModel.y), Zho = full.Z(hoRows), yho = ys(hoRows, baseModel.y);
    var path = [], cv = [], ins = [], hold = [];
    LAMBDAS.forEach(function (lam) {
      var fitFn = function (Z, y) { return penalty === "lasso" ? E.lassoFit(Z, y, lam) : E.ridgeFit(Z, y, lam); };
      var errs = folds.map(function (fd) { return E.rmse(E.predictLin(fd.Zb, fitFn(fd.Za, fd.ya)), fd.yb); });
      var ff = fitFn(Ztr, ytr);
      path.push(ff); cv.push(E.mean(errs)); ins.push(E.rmse(E.predictLin(Ztr, ff), ytr)); hold.push(E.rmse(E.predictLin(Zho, ff), yho));
    });
    var bi = 0; cv.forEach(function (v, i) { if (v < cv[bi] - 1e-12) bi = i; });
    return { lambdas: LAMBDAS, path: path, cv: cv, ins: ins, hold: hold, best: bi, design: full };
  }
  // Tuning-setting model (spline knots or kNN k)
  function tuneSetting(makeModel, grid, rows, part) {
    var cv = [], ins = [], hold = [];
    grid.forEach(function (g) { var r = evalReg(makeModel(g), rows, part); cv.push(r.cv); ins.push(r.ins); hold.push(r.hold); });
    var bi = 0; cv.forEach(function (v, i) { if (v < cv[bi] - 1e-12) bi = i; });
    return { grid: grid, cv: cv, ins: ins, hold: hold, best: bi };
  }
  function tuneKnnReg(rows, part) { // fast: neighbor order computed once per fold
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold), kmax = KNN_REG_GRID[KNN_REG_GRID.length - 1];
    var des = regKnnDesign(), y = "obesity";
    var folds = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te), tr = des.fit(a);
      folds.push({ ord: E.knnOrder(tr.Z(a), tr.Z(b), kmax), ya: ys(a, y), yb: ys(b, y) });
    }
    var full = des.fit(trRows), Ztr = full.Z(trRows), ytr = ys(trRows, y);
    var oIn = E.knnOrder(Ztr, Ztr, kmax), oHo = E.knnOrder(Ztr, full.Z(hoRows), kmax), yho = ys(hoRows, y);
    var cv = [], ins = [], hold = [];
    KNN_REG_GRID.forEach(function (k) {
      cv.push(E.mean(folds.map(function (fd) { return E.rmse(E.knnPredict(fd.ord, fd.ya, k), fd.yb); })));
      ins.push(E.rmse(E.knnPredict(oIn, ytr, k), ytr)); hold.push(E.rmse(E.knnPredict(oHo, ytr, k), yho));
    });
    var bi = 0; cv.forEach(function (v, i) { if (v < cv[bi] - 1e-12) bi = i; });
    return { grid: KNN_REG_GRID, cv: cv, ins: ins, hold: hold, best: bi };
  }

  // ---------------- classification task ----------------
  var CLS_NUM = ["non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023"];
  var CLS_SPEC = ["NP or PA", "Endocrinology", "Other"]; // baseline: Primary care physician
  function specDummies(r) { return CLS_SPEC.map(function (g) { return r.specialty === g ? 1 : 0; }); }
  function clsLinDesign() {
    return { fit: function (rows) {
      function raw(r) { return CLS_NUM.map(function (k) { return r[k]; }).concat(specDummies(r)); }
      var st = E.stdFit(rows.map(raw));
      return { st: st, Z: function (rs) { return E.stdApply(rs.map(raw), st); } };
    } };
  }
  function clsKnnDesign() {
    return { fit: function (rows) {
      var st = E.stdFit(rows.map(function (r) { return CLS_NUM.map(function (k) { return r[k]; }); }));
      return { st: st, Z: function (rs) { return rs.map(function (r) { return CLS_NUM.map(function (k, j) { return (r[k] - st.mu[j]) / st.sig[j]; }).concat(specDummies(r)); }); } };
    } };
  }
  // fam: "lpm" | "logit" | "probit" | "knn"
  function fitCls(spec, rows) {
    var y = ys(rows, "lilly_led");
    if (spec.fam === "knn") { var tk = clsKnnDesign().fit(rows); return { spec: spec, tr: tk, Ztr: tk.Z(rows), ytr: y }; }
    var tr = clsLinDesign().fit(rows), Z = tr.Z(rows), pen = spec.penalty || "none", lam = spec.lambda || 0, f;
    if (spec.fam === "lpm") f = pen === "lasso" ? E.lassoFit(Z, y, lam) : E.ridgeFit(Z, y, pen === "ridge" ? lam : 0);
    else f = E.binFit(Z, y, spec.fam, pen, lam);
    return { spec: spec, tr: tr, fit: f };
  }
  function scoreCls(m, rows) {
    var Z = m.tr.Z(rows);
    if (m.spec.fam === "knn") return E.knnPredict(E.knnOrder(m.Ztr, Z, m.spec.k), m.ytr, m.spec.k);
    if (m.spec.fam === "lpm") return E.predictLin(Z, m.fit);
    return E.binProb(Z, m.fit);
  }
  function evalCls(spec, rows, part, thr) {
    thr = thr === undefined ? 0.5 : thr;
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold);
    var m = fitCls(spec, trRows), sIn = scoreCls(m, trRows), sHo = scoreCls(m, hoRows);
    var yIn = ys(trRows, "lilly_led"), yHo = ys(hoRows, "lilly_led");
    var cvAcc = [], cvAuc = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te), yb = ys(b, "lilly_led");
      var sc = scoreCls(fitCls(spec, a), b);
      cvAcc.push(E.accuracy(sc, yb, thr));
      var hasBoth = yb.indexOf(0) >= 0 && yb.indexOf(1) >= 0;
      if (hasBoth) cvAuc.push(E.auc(sc, yb));
    }
    return {
      fitted: m, scoreIn: sIn, scoreHo: sHo, yIn: yIn, yHo: yHo,
      accIn: E.accuracy(sIn, yIn, thr), aucIn: E.auc(sIn, yIn),
      accCV: E.mean(cvAcc), aucCV: cvAuc.length ? E.mean(cvAuc) : NaN,
      accHo: E.accuracy(sHo, yHo, thr), aucHo: E.auc(sHo, yHo)
    };
  }
  function clsModels(cfg) {
    return [
      { id: "lpm", fam: "lpm", label: "M1 Linear probability model", params: 10 },
      { id: "logit", fam: "logit", label: "M2 Logit", params: 10 },
      { id: "probit", fam: "probit", label: "M3 Probit", params: 10 },
      { id: "knn", fam: "knn", k: cfg.kCls, label: "M4 kNN (k = " + cfg.kCls + ")", params: "k = " + cfg.kCls }
    ];
  }
  function clsBenchmark(rows, part, cfg) {
    var res = {};
    clsModels(cfg).forEach(function (s) { res[s.id] = evalCls(s, rows, part); res[s.id].spec = s; });
    var sel = "lpm";
    ["lpm", "logit", "probit", "knn"].forEach(function (id) { if (res[id].accCV > res[sel].accCV + 1e-12) sel = id; });
    res.selected = sel;
    return res;
  }
  // Tuning for classification: penalized LPM/logit/probit over LAMBDAS; kNN over k. Criterion: CV accuracy (first best wins).
  function tuneClsPenalized(fam, penalty, rows, part) {
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold), des = clsLinDesign();
    var folds = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te), tr = des.fit(a);
      folds.push({ Za: tr.Z(a), ya: ys(a, "lilly_led"), Zb: tr.Z(b), yb: ys(b, "lilly_led"), warm: null });
    }
    var full = des.fit(trRows), Ztr = full.Z(trRows), ytr = ys(trRows, "lilly_led"), Zho = full.Z(hoRows), yho = ys(hoRows, "lilly_led");
    function fitF(Z, y, lam, warm) {
      if (fam === "lpm") return penalty === "lasso" ? E.lassoFit(Z, y, lam) : E.ridgeFit(Z, y, lam);
      return E.binFit(Z, y, fam, lam === 0 ? "none" : penalty, lam, warm);
    }
    function score(Z, ft) { return fam === "lpm" ? E.predictLin(Z, ft) : E.binProb(Z, ft); }
    var path = [], accCV = [], aucCV = [], accIn = [], accHo = [], aucHo = [], warmFull = null;
    LAMBDAS.forEach(function (lam) {
      var a1 = [], a2 = [];
      folds.forEach(function (fd) {
        var ft = fitF(fd.Za, fd.ya, lam, fd.warm); fd.warm = ft;
        var sc = score(fd.Zb, ft); a1.push(E.accuracy(sc, fd.yb, 0.5)); a2.push(E.auc(sc, fd.yb));
      });
      var ff = fitF(Ztr, ytr, lam, warmFull); warmFull = ff;
      path.push(ff); accCV.push(E.mean(a1)); aucCV.push(E.mean(a2));
      accIn.push(E.accuracy(score(Ztr, ff), ytr, 0.5));
      var sh = score(Zho, ff); accHo.push(E.accuracy(sh, yho, 0.5)); aucHo.push(E.auc(sh, yho));
    });
    var bi = 0; accCV.forEach(function (v, i) { if (v > accCV[bi] + 1e-12) bi = i; });
    return { lambdas: LAMBDAS, path: path, accCV: accCV, aucCV: aucCV, accIn: accIn, accHo: accHo, aucHo: aucHo, best: bi, design: full };
  }
  function tuneKnnCls(rows, part) {
    var trRows = pick(rows, part.train), hoRows = pick(rows, part.hold), kmax = KNN_CLS_GRID[KNN_CLS_GRID.length - 1], des = clsKnnDesign();
    var folds = [];
    for (var f = 0; f < part.K; f++) {
      var s = foldSplit(part, f), a = pick(rows, s.tr), b = pick(rows, s.te), tr = des.fit(a);
      folds.push({ ord: E.knnOrder(tr.Z(a), tr.Z(b), kmax), ya: ys(a, "lilly_led"), yb: ys(b, "lilly_led") });
    }
    var full = des.fit(trRows), Ztr = full.Z(trRows), ytr = ys(trRows, "lilly_led"), yho = ys(hoRows, "lilly_led");
    var oIn = E.knnOrder(Ztr, Ztr, kmax), oHo = E.knnOrder(Ztr, full.Z(hoRows), kmax);
    var accCV = [], aucCV = [], accIn = [], accHo = [], aucHo = [];
    KNN_CLS_GRID.forEach(function (k) {
      var a1 = [], a2 = [];
      folds.forEach(function (fd) { var sc = E.knnPredict(fd.ord, fd.ya, k); a1.push(E.accuracy(sc, fd.yb, 0.5)); a2.push(E.auc(sc, fd.yb)); });
      accCV.push(E.mean(a1)); aucCV.push(E.mean(a2));
      accIn.push(E.accuracy(E.knnPredict(oIn, ytr, k), ytr, 0.5));
      var sh = E.knnPredict(oHo, ytr, k); accHo.push(E.accuracy(sh, yho, 0.5)); aucHo.push(E.auc(sh, yho));
    });
    var bi = 0; accCV.forEach(function (v, i) { if (v > accCV[bi] + 1e-12) bi = i; });
    return { grid: KNN_CLS_GRID, accCV: accCV, aucCV: aucCV, accIn: accIn, accHo: accHo, aucHo: aucHo, best: bi };
  }

  return {
    LAMBDAS: LAMBDAS, KNN_REG_GRID: KNN_REG_GRID, KNN_CLS_GRID: KNN_CLS_GRID, REG_NUM: REG_NUM, REG_REGIONS: REG_REGIONS,
    CLS_NUM: CLS_NUM, CLS_SPEC: CLS_SPEC, polyDesign: polyDesign, splineDesign: splineDesign, regLinDesign: regLinDesign,
    regKnnDesign: regKnnDesign, clsLinDesign: clsLinDesign, clsKnnDesign: clsKnnDesign, pick: pick, ys: ys,
    fitModel: fitModel, predictModel: predictModel, evalReg: evalReg, regModels: regModels, regBenchmark: regBenchmark,
    tunePenalized: tunePenalized, tuneSetting: tuneSetting, tuneKnnReg: tuneKnnReg, foldSplit: foldSplit,
    fitCls: fitCls, scoreCls: scoreCls, evalCls: evalCls, clsModels: clsModels, clsBenchmark: clsBenchmark,
    tuneClsPenalized: tuneClsPenalized, tuneKnnCls: tuneKnnCls
  };
})();
if (typeof module !== "undefined") module.exports = T;
/* Every number the replication scripts check, at the page's current settings, keyed by name.
   The page prints this object to the console and offers it as values_page.json. */
T.collectValues = function (reg, cls, partR, partC, cfg) {
  var v = {}, ids = ["poly1", "poly2", "poly3", "poly4", "spline", "lin", "knn"];
  var rb = T.regBenchmark(reg, partR, cfg);
  ids.forEach(function (id) {
    var r = rb[id]; v["reg." + id + ".ins"] = r.ins; v["reg." + id + ".cv"] = r.cv; v["reg." + id + ".hold"] = r.hold;
    if (r.fitted.fit) { v["reg." + id + ".b0"] = r.fitted.fit.b0; r.fitted.fit.b.forEach(function (b, j) { v["reg." + id + ".b" + (j + 1)] = b; }); }
  });
  rb.spline.fitted.tr.knotsRaw.forEach(function (k, j) { v["reg.spline.knot" + j] = k; });
  v["reg.optDeg"] = rb.optDeg;
  var ms = T.regModels(cfg);
  [["poly", ms[rb.optDeg - 1], "poly" + rb.optDeg], ["lin", ms[5], "lin"]].forEach(function (a) {
    ["ridge", "lasso"].forEach(function (pen) {
      var t = T.tunePenalized(a[1], reg, partR, pen);
      v["tune." + a[0] + "." + pen + ".lambda"] = t.lambdas[t.best];
      v["tune." + a[0] + "." + pen + ".holdBefore"] = t.hold[0];
      v["tune." + a[0] + "." + pen + ".holdAfter"] = t.hold[t.best];
      var base = rb[a[2]].fitted.fit.b, md = 0; t.path[0].b.forEach(function (b, j) { md = Math.max(md, Math.abs(b - base[j])); });
      v["tune." + a[0] + "." + pen + ".lambda0_maxdiff"] = md;
      t.path[t.best].b.forEach(function (b, j) { v["tune." + a[0] + "." + pen + ".b" + (j + 1)] = b; });
    });
  });
  var ts = T.tuneSetting(function (m) { return T.regModels({ knots: m, kReg: cfg.kReg, kCls: cfg.kCls })[4]; }, [1, 2, 3, 4, 5], reg, partR);
  v["tune.spline.knots"] = ts.grid[ts.best]; v["tune.spline.holdBefore"] = rb.spline.hold; v["tune.spline.holdAfter"] = ts.hold[ts.best];
  var tk = T.tuneKnnReg(reg, partR);
  v["tune.knnReg.k"] = tk.grid[tk.best]; v["tune.knnReg.holdBefore"] = rb.knn.hold; v["tune.knnReg.holdAfter"] = tk.hold[tk.best];

  var cb = T.clsBenchmark(cls, partC, cfg);
  ["lpm", "logit", "probit", "knn"].forEach(function (id) {
    var r = cb[id];
    ["accIn", "aucIn", "accCV", "aucCV", "accHo", "aucHo"].forEach(function (k) { v["cls." + id + "." + k] = r[k]; });
    var c = E.confusion(r.scoreHo, r.yHo, 0.5); ["tp", "fp", "tn", "fn"].forEach(function (k) { v["cls." + id + "." + k] = c[k]; });
    if (r.fitted.fit) { v["cls." + id + ".b0"] = r.fitted.fit.b0; r.fitted.fit.b.forEach(function (b, j) { v["cls." + id + ".b" + (j + 1)] = b; }); }
  });
  v["cls.lpm.outOfRangeTrain"] = cb.lpm.scoreIn.filter(function (s) { return s < 0 || s > 1; }).length;
  ["lpm", "logit", "probit"].forEach(function (fam) {
    ["ridge", "lasso"].forEach(function (pen) {
      var t = T.tuneClsPenalized(fam, pen, cls, partC);
      v["tune." + fam + "." + pen + ".lambda"] = t.lambdas[t.best];
      v["tune." + fam + "." + pen + ".accHoBefore"] = t.accHo[0]; v["tune." + fam + "." + pen + ".accHoAfter"] = t.accHo[t.best];
      v["tune." + fam + "." + pen + ".aucHoBefore"] = t.aucHo[0]; v["tune." + fam + "." + pen + ".aucHoAfter"] = t.aucHo[t.best];
    });
  });
  var kc = T.tuneKnnCls(cls, partC);
  v["tune.knnCls.k"] = kc.grid[kc.best];
  v["tune.knnCls.accHoBefore"] = cb.knn.accHo; v["tune.knnCls.accHoAfter"] = kc.accHo[kc.best];
  v["tune.knnCls.aucHoBefore"] = cb.knn.aucHo; v["tune.knnCls.aucHoAfter"] = kc.aucHo[kc.best];
  return v;
};
