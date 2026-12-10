/* ===== Classification task UI (Parts 5 to 8) ===== */
var C7 = (function () {
  "use strict";
  var $ = U.$, C = U.COL, rows = DATA_CLS, N = rows.length;
  var NUMS = ["lilly_led", "non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023"];
  var INPUTS = NUMS.slice(1);
  var LAB = { lilly_led: "Lilly-led (1) or Novo-led (0)", non_glp1_claims: "Non-GLP-1 claims", total_benes: "Total beneficiaries", avg_age: "Average patient age (years)",
    avg_risk: "Average patient risk score", dual_share: "Share of patients dual-eligible", lilly_share_2023: "2023 Lilly share of GLP-1 claims", specialty: "Specialty" };
  var SHORT = { lilly_led: "Lilly-led", non_glp1_claims: "Non-GLP-1 claims", total_benes: "Beneficiaries", avg_age: "Avg age", avg_risk: "Risk score", dual_share: "Dual share", lilly_share_2023: "2023 Lilly share" };
  var SPECS = ["Primary care physician", "NP or PA", "Endocrinology", "Other"];
  var MODELS = ["lpm", "logit", "probit", "knn"], MCOL = { lpm: C.lpm, logit: C.logit, probit: C.probit, knn: C.knnC };
  var MLAB = { lpm: "M1 LPM", logit: "M2 Logit", probit: "M3 Probit", knn: "M4 kNN" };
  var DEF = { seed: 381, share: 0.7, K: "5", kCls: 15 };
  var S = JSON.parse(JSON.stringify(DEF));
  var part = null, partTune = null, bench = null, tune = null;
  var col = function (k) { return rows.map(function (r) { return r[k]; }); };
  var yAll = col("lilly_led");

  // ---------------- Part 5 ----------------
  function part5() {
    U.table("c_card", ["Item", "Detail"], [
      ["Source", "Centers for Medicare &amp; Medicaid Services, <i>Medicare Part D Prescribers by Provider and Drug</i> (data years 2023 and 2024) and <i>Medicare Part D Prescribers by Provider</i> (2024), joined on the prescriber's National Provider Identifier (NPI)"],
      ["How it was collected", "Prescription drug event records that Part D plan sponsors submit to CMS for every filled prescription, aggregated by prescriber. CMS removes drug rows with fewer than 11 claims and blanks counts of 1 to 10."],
      ["Rows and columns", N + " prescribers (rows), drawn at random with seed 381 from 140,953 eligible prescribers; 1 output, 6 numeric inputs, 1 categorical input"],
      ["One row is", "One individual U.S. prescriber with Lilly or Novo Nordisk GLP-1 claims in both 2023 and 2024"],
      ["Output definition", "Lilly-led = 1 if the prescriber's 2024 claims for Lilly GLP-1 drugs (Mounjaro, Zepbound, Trulicity) exceed their claims for Novo Nordisk GLP-1 drugs (Ozempic, Rybelsus, Wegovy, Victoza); 0 otherwise"]
    ], { cls: "txt" });
    U.table("c_vars", ["Variable", "Role", "Type", "Units", "Definition"], [
      ["lilly_led", "<b>Output</b>", "Binary (0/1)", "", "1 if Lilly GLP-1 claims exceed Novo Nordisk GLP-1 claims in 2024"],
      ["non_glp1_claims", "Input", "Numeric", "claims", "All 2024 Part D claims by the prescriber minus their GLP-1 claims"],
      ["total_benes", "Input", "Numeric", "patients", "Distinct Medicare patients with a Part D fill from this prescriber in 2024"],
      ["avg_age", "Input", "Numeric", "years", "Average age of those patients"],
      ["avg_risk", "Input", "Numeric", "score", "Average CMS hierarchical condition category (HCC) risk score of the patients; 1 is average, higher means sicker"],
      ["dual_share", "Input", "Numeric", "share (0 to 1)", "Share of patients also enrolled in Medicaid, a low-income indicator"],
      ["lilly_share_2023", "Input", "Numeric", "share (0 to 1)", "Lilly claims as a share of the prescriber's Lilly plus Novo Nordisk GLP-1 claims in 2023, the year before the output"],
      ["specialty", "Input", "Categorical (4 levels)", "", "Primary care physician, NP or PA, Endocrinology, Other. Enters models as 3 indicator variables, with primary care as the baseline."]
    ], { cls: "txt" });
    var n1 = yAll.filter(function (v) { return v === 1; }).length, n0 = N - n1;
    U.groupedBars("c_bal_plot", ["Novo-led (0)", "Lilly-led (1)"], [{ label: "Prescribers", color: C.train, values: [n0, n1] }], { w: 460, h: 260, ylabel: "Prescribers", fmt: function (v) { return String(v); } });
    U.table("c_bal", ["Class", "Count", "Share"], [["Novo-led (0)", n0, (100 * n0 / N).toFixed(1) + "%"], ["Lilly-led (1)", n1, (100 * n1 / N).toFixed(1) + "%"]]);
    $("c_bal").innerHTML += "<p class='small'>Predicting the more common class (Novo-led) for every prescriber would be right " + (100 * n0 / N).toFixed(1) + "% of the time. Any model must beat that accuracy to be useful.</p>";
    var sel = $("c_dist_var");
    NUMS.concat(["specialty"]).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = LAB[k]; sel.appendChild(o); });
    sel.value = "lilly_share_2023";
    sel.onchange = drawDist; $("c_dist_bins").oninput = drawDist; $("c_dist_split").onchange = drawDist;
    $("c_dist_reset").onclick = function () { sel.value = "lilly_share_2023"; $("c_dist_bins").value = 30; $("c_dist_split").checked = false; drawDist(); };
    drawDist(); drawCorr();
    var sx = $("c_sc_x"), sy = $("c_sc_y");
    INPUTS.forEach(function (k) { [sx, sy].forEach(function (s) { var o = document.createElement("option"); o.value = k; o.textContent = LAB[k]; s.appendChild(o); }); });
    sx.value = "lilly_share_2023"; sy.value = "avg_risk";
    sx.onchange = drawScatter; sy.onchange = drawScatter;
    $("c_sc_reset").onclick = function () { sx.value = "lilly_share_2023"; sy.value = "avg_risk"; drawScatter(); };
    drawScatter();
  }
  function robustLim(v) { var s = v.slice().sort(function (a, b) { return a - b; }); var lo = E.quantile7(s, 0.005), hi = E.quantile7(s, 0.995), p = (hi - lo) * 0.04 || 1; return [lo - p, hi + p]; }
  function drawDist() {
    var k = $("c_dist_var").value, nb = +$("c_dist_bins").value, split = $("c_dist_split").checked;
    $("c_dist_bins_v").textContent = nb;
    if (k === "specialty" || k === "lilly_led") {
      $("c_dist_bins").disabled = true;
      var cats = k === "specialty" ? SPECS : [0, 1], labs = k === "specialty" ? SPECS : ["Novo-led (0)", "Lilly-led (1)"];
      var series = split && k === "specialty" ? [0, 1].map(function (c) { return { label: c ? "Lilly-led" : "Novo-led", color: c ? C.c1 : C.c0, values: cats.map(function (g) { return rows.filter(function (r) { return r[k] === g && r.lilly_led === c; }).length; }) }; })
        : [{ label: "Prescribers", color: C.train, values: cats.map(function (g) { return rows.filter(function (r) { return r[k] === g; }).length; }) }];
      U.groupedBars("c_dist_plot", labs, series, { w: 560, h: 300, ylabel: "Prescribers", fmt: function (v) { return String(v); } });
      U.table("c_dist_stats", ["Category", "Count", "Share", "Lilly-led share within category"], cats.map(function (g, i) {
        var s = rows.filter(function (r) { return r[k] === g; }); return [labs[i], s.length, (100 * s.length / N).toFixed(1) + "%", (100 * E.mean(s.map(function (r) { return r.lilly_led; }))).toFixed(1) + "%"];
      }));
      return;
    }
    $("c_dist_bins").disabled = false;
    var v = col(k), lim = [Math.min.apply(null, v), Math.max.apply(null, v)];
    if (split) {
      var v0 = rows.filter(function (r) { return r.lilly_led === 0; }).map(function (r) { return r[k]; }), v1 = rows.filter(function (r) { return r.lilly_led === 1; }).map(function (r) { return r[k]; });
      var h0 = U.histogram(v0, nb, lim), h1 = U.histogram(v1, nb, lim);
      var d0 = h0.counts.map(function (c) { return c / v0.length / h0.w; }), d1 = h1.counts.map(function (c) { return c / v1.length / h1.w; });
      var p = U.Plot("c_dist_plot", { w: 560, h: 300, xlim: lim, ylim: [0, Math.max.apply(null, d0.concat(d1)) * 1.1], xlabel: LAB[k], ylabel: "Density" });
      U.drawHist(p, h0, { color: C.c0, opacity: 0.45, density: true, n: v0.length }); U.drawHist(p, h1, { color: C.c1, opacity: 0.45, density: true, n: v1.length });
      p.legend([{ label: "Novo-led (0)", color: C.c0, shape: "box", opacity: 0.45 }, { label: "Lilly-led (1)", color: C.c1, shape: "box", opacity: 0.45 }]);
      U.table("c_dist_stats", ["Class", "Mean", "Median", "Standard deviation", "Minimum", "Maximum"], [[0, v0], [1, v1]].map(function (a) {
        return [a[0] ? "Lilly-led (1)" : "Novo-led (0)", U.fmt(E.mean(a[1]), 3), U.fmt(E.median(a[1]), 3), U.fmt(E.sd(a[1]), 3), U.fmt(Math.min.apply(null, a[1]), 3), U.fmt(Math.max.apply(null, a[1]), 3)];
      }));
      return;
    }
    var h = U.histogram(v, nb), mx = Math.max.apply(null, h.counts);
    var p2 = U.Plot("c_dist_plot", { w: 560, h: 300, xlim: [h.lo, h.lo + nb * h.w], ylim: [0, mx * 1.1], xlabel: LAB[k], ylabel: "Prescribers" });
    U.drawHist(p2, h, { color: C.train }); p2.vline(E.mean(v), { color: "#111", dash: "" }); p2.vline(E.median(v), { color: "#b45309" });
    p2.legend([{ label: "Mean", color: "#111" }, { label: "Median", color: "#b45309", dash: "4 3" }]);
    U.table("c_dist_stats", ["Mean", "Median", "Standard deviation", "Minimum", "Maximum"], [[U.fmt(E.mean(v), 3), U.fmt(E.median(v), 3), U.fmt(E.sd(v), 3), U.fmt(lim[0], 3), U.fmt(lim[1], 3)]]);
  }
  function corrColor(r) { var a = Math.min(1, Math.abs(r)); return r >= 0 ? "rgba(220,38,38," + (0.08 + 0.7 * a) + ")" : "rgba(37,99,235," + (0.08 + 0.7 * a) + ")"; }
  function drawCorr() {
    var M = NUMS.map(function (a) { return NUMS.map(function (b) { return E.corr(col(a), col(b)); }); });
    var h = "<table class='cmp corr'><thead><tr><th></th>" + NUMS.map(function (k) { return "<th>" + SHORT[k] + "</th>"; }).join("") + "</tr></thead><tbody>";
    NUMS.forEach(function (a, i) { h += "<tr><th>" + SHORT[a] + "</th>" + NUMS.map(function (b, j) { return "<td style='background:" + corrColor(M[i][j]) + "'>" + M[i][j].toFixed(3) + "</td>"; }).join("") + "</tr>"; });
    $("c_corr").innerHTML = h + "</tbody></table><p class='small'>The output is coded 0/1, so its column is a point-biserial correlation. Red cells are positive, blue negative.</p>";
  }
  function drawScatter() {
    var kx = $("c_sc_x").value, ky = $("c_sc_y").value, x = col(kx), y = col(ky);
    var p = U.Plot("c_sc_plot", { w: 900, h: 400, xlim: robustLim(x), ylim: robustLim(y), xlabel: LAB[kx], ylabel: LAB[ky] });
    [0, 1].forEach(function (c) {
      var idx = []; rows.forEach(function (r, i) { if (r.lilly_led === c) idx.push(i); });
      p.points(idx.map(function (i) { return x[i]; }), idx.map(function (i) { return y[i]; }), { color: c ? C.c1 : C.c0, r: 2.6, opacity: 0.45 });
    });
    p.legend([{ label: "Novo-led (0)", color: C.c0, shape: "dot" }, { label: "Lilly-led (1)", color: C.c1, shape: "dot" }], "tr");
  }

  // ---------------- Part 6 ----------------
  function part6() {
    var sig = "s = β<sub>0</sub> + β<sub>1</sub>non_glp1_claims + β<sub>2</sub>total_benes + β<sub>3</sub>avg_age + β<sub>4</sub>avg_risk + β<sub>5</sub>dual_share + β<sub>6</sub>lilly_share_2023 + β<sub>7</sub>NP_or_PA + β<sub>8</sub>Endocrinology + β<sub>9</sub>Other";
    U.table("c_cands", ["Candidate", "Model", "Equation or decision rule", "Parameters", "Why it is a candidate"], [
      ["M1", "Linear probability model", "<span class='eq'>P(lilly_led = 1) = s</span>, estimated by least squares on the 0/1 output", "10", "The simplest benchmark: a straight-line signal read directly as a probability, even though it can stray outside 0 to 1."],
      ["M2", "Logit", "<span class='eq'>P(lilly_led = 1) = θ(s) = 1 / (1 + e<sup>−s</sup>)</span>, estimated by maximizing the likelihood (minimizing cross-entropy)", "10", "Part 5 shows the Lilly-led share climbing with the 2023 Lilly share; an S-shaped curve keeps probabilities between 0 and 1 at the extremes."],
      ["M3", "Probit", "<span class='eq'>P(lilly_led = 1) = Φ(s)</span>, where Φ is the standard normal cdf, estimated by maximum likelihood", "10", "Same reasoning as the logit with slightly thinner tails; comparing the two shows whether the choice of S-curve matters."],
      ["M4", "k-nearest neighbors", "Standardize the six numeric inputs with training statistics, keep the specialty indicators as 0/1, find the k closest training prescribers, and predict P(lilly_led = 1) as the share of them that are Lilly-led. Classify as Lilly-led when that share is at least the threshold.", "Tuning setting k = 15", "The two-input scatter in Part 5 shows overlapping classes with no clean straight boundary; kNN can follow an irregular boundary."]
    ], { cls: "txt" });
    $("c_cands").innerHTML += "<p class='small'>Shared signal of M1 to M3: <span class='eq'>" + sig + "</span>. All inputs are standardized with training statistics; predicted probabilities become classes with the 50% threshold by default.</p>";
    var xs = []; for (var i = -40; i <= 40; i++) xs.push(i / 10);
    var p = U.Plot("c_act", { w: 900, h: 300, xlim: [-4, 4], ylim: [-0.02, 1.02], xlabel: "Signal s", ylabel: "Predicted probability" });
    p.line(xs, xs.map(function (s) { return 1 / (1 + Math.exp(-s)); }), { color: C.logit, width: 3 });
    p.line(xs, xs.map(function (s) { return E.pnorm(s); }), { color: C.probit, width: 3, dash: "7 4" });
    p.hline(0.5, { color: "#9ca3af" });
    p.legend([{ label: "Logistic θ(s) (logit)", color: C.logit }, { label: "Standard normal cdf Φ(s) (probit)", color: C.probit, dash: "7 4" }], "br");
  }

  // ---------------- Part 7 ----------------
  function Knum() { return S.K === "n" ? N : +S.K; }
  function readControls() { S.seed = Math.max(0, Math.floor(+$("c_seed").value || 0)); S.share = +U.segGet("c_share"); S.K = U.segGet("c_K"); S.kCls = +$("c_k").value; }
  function writeControls() { $("c_seed").value = S.seed; U.segSet("c_share", S.share); U.segSet("c_K", S.K); $("c_k").value = S.kCls; }
  function recompute() {
    U.busy("c_status", true); U.busy("ct_status", true); if (S.K === "n") $("c_status").textContent = "Computing leave-one-out: about 20 seconds…";
    U.later(function () {
      part = E.partition(N, S.seed, S.share, Knum());
      partTune = S.K === "n" ? E.partition(N, S.seed, S.share, 10) : part;
      bench = T.clsBenchmark(rows, part, { kCls: S.kCls });
      drawPart7(); computeTuning(); drawPart8();
      U.busy("c_status", false); U.busy("ct_status", false);
      if (S.K === "n") $("c_status").textContent = "Leave-one-out: each of the " + part.train.length + " training prescribers is its own fold.";
    });
  }
  function part7() {
    var ks = $("c_k"); T.KNN_CLS_GRID.forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = k; ks.appendChild(o); });
    writeControls();
    $("c_repart").onclick = function () { if (!$("c_lock").checked) S.seed = Math.floor(Math.random() * 100000); else readControls(); writeControls(); recompute(); };
    $("c_seed").onchange = function () { readControls(); writeControls(); recompute(); };
    U.segOn("c_share", function () { readControls(); writeControls(); recompute(); });
    U.segOn("c_K", function () { readControls(); recompute(); });
    $("c_k").onchange = function () { readControls(); recompute(); };
    $("c_reset").onclick = function () { S = JSON.parse(JSON.stringify(DEF)); $("c_lock").checked = false; writeControls(); recompute(); };
    $("c_dl_part").onclick = function () {
      var s = "row,npi,set,fold\n";
      for (var i = 0; i < N; i++) s += (i + 1) + "," + rows[i].npi + "," + (part.fold[i] >= 0 ? "train" : "holdout") + "," + (part.fold[i] >= 0 ? part.fold[i] + 1 : "") + "\n";
      U.download("partition_classification_seed" + S.seed + ".csv", s);
    };
    U.segOn("c_cm_model", drawDiag); $("c_thr").oninput = function () { drawDiag(); drawBoundaries(); };
    $("c_diag_reset").onclick = function () { U.segSet("c_cm_model", "logit"); $("c_thr").value = 0.5; drawDiag(); drawBoundaries(); };
    var dx = $("c_db_x"), dy = $("c_db_y");
    INPUTS.forEach(function (k) { [dx, dy].forEach(function (s) { var o = document.createElement("option"); o.value = k; o.textContent = LAB[k]; s.appendChild(o); }); });
    dx.value = "lilly_share_2023"; dy.value = "avg_risk";
    var bx = $("c_db_boxes");
    MODELS.forEach(function (m) { var l = document.createElement("label"); l.innerHTML = "<input type='checkbox' id='c_db_" + m + "' checked> <i class='sw' style='background:" + MCOL[m] + "'></i>" + MLAB[m] + " boundary"; bx.appendChild(l); });
    [dx, dy, $("c_db_shade")].concat(MODELS.map(function (m) { return $("c_db_" + m); })).forEach(function (e) { e.onchange = function () { drawBoundaries(); drawPartPlot(); }; });
    $("c_db_reset").onclick = function () { dx.value = "lilly_share_2023"; dy.value = "avg_risk"; $("c_db_shade").value = "logit"; MODELS.forEach(function (m) { $("c_db_" + m).checked = true; }); drawBoundaries(); drawPartPlot(); };
  }
  function drawPart7() {
    $("c_counts").innerHTML = (part.train.length + part.hold.length) + " of " + N + " prescribers partitioned · folds K = " + part.K + " · seed " + S.seed + ".";
    $("c_st_counts").textContent = part.train.length + " / " + part.hold.length;
    $("c_st_sel").textContent = MLAB[bench.selected];
    $("c_st_acc").textContent = U.fmt(bench[bench.selected].accHo, 3);
    $("c_st_auc").textContent = U.fmt(bench[bench.selected].aucHo, 3);
    drawPartPlot(); drawBench(); drawBars(); drawDiag(); drawBoundaries(); drawCoefs();
  }
  function drawPartPlot() {
    var kx = $("c_db_x").value, ky = $("c_db_y").value, x = col(kx), y = col(ky);
    var p = U.Plot("c_part_plot", { w: 900, h: 340, xlim: robustLim(x), ylim: robustLim(y), xlabel: LAB[kx], ylabel: LAB[ky] });
    p.points(part.train.map(function (i) { return x[i]; }), part.train.map(function (i) { return y[i]; }), { color: C.train, r: 2.4, opacity: 0.45 });
    p.points(part.hold.map(function (i) { return x[i]; }), part.hold.map(function (i) { return y[i]; }), { color: C.hold, r: 2.8, opacity: 0.55, shape: "tri" });
    p.legend([{ label: "Training (" + part.train.length + ")", color: C.train, shape: "dot" }, { label: "Holdout (" + part.hold.length + ")", color: C.hold, shape: "tri" }], "tr");
  }
  function drawBench() {
    var maj = 1 - E.mean(bench.lpm.yIn), majHo = 1 - E.mean(bench.lpm.yHo);
    var rowsT = MODELS.map(function (id) {
      var r = bench[id];
      return [r.spec.label, r.spec.params].concat([r.accIn, r.accCV, r.accHo, r.aucIn, r.aucCV, r.aucHo].map(function (v) { return U.fmt(v, 4); }));
    });
    rowsT.push(["Majority class (always Novo-led)", "0", U.fmt(maj, 4), "", U.fmt(majHo, 4), "0.5000", "", "0.5000"]);
    U.table("c_bench", ["Candidate", "Parameters", "Accuracy, in-sample", "Accuracy, cross-validated", "Accuracy, holdout", "AUC, in-sample", "AUC, cross-validated", "AUC, holdout"], rowsT, { highlight: [MODELS.indexOf(bench.selected)] });
    var byAuc = MODELS.slice().sort(function (a, b) { return bench[b].aucCV - bench[a].aucCV; }), byAcc = MODELS.slice().sort(function (a, b) { return bench[b].accCV - bench[a].accCV; });
    $("c_bench_note").innerHTML = "Selected on cross-validated accuracy: <b>" + bench[bench.selected].spec.label + "</b> (holdout accuracy " + U.fmt(bench[bench.selected].accHo, 4) + ", holdout AUC " + U.fmt(bench[bench.selected].aucHo, 4) +
      "). Ranking by cross-validated accuracy: " + byAcc.map(function (m) { return MLAB[m]; }).join(" &gt; ") + ". Ranking by cross-validated AUC: " + byAuc.map(function (m) { return MLAB[m]; }).join(" &gt; ") +
      (byAcc.join() === byAuc.join() ? ". <b>The two measures rank the models the same way.</b>" : ". <b>The two measures rank the models differently</b>: accuracy judges one threshold, AUC judges all of them.");
  }
  function drawBars() {
    var g = MODELS.map(function (m) { return MLAB[m]; });
    U.groupedBars("c_bars_acc", g, [
      { label: "In-sample", color: C.ins, values: MODELS.map(function (m) { return bench[m].accIn; }) },
      { label: "Cross-validated", color: C.cv, values: MODELS.map(function (m) { return bench[m].accCV; }) },
      { label: "Holdout", color: C.holdErr, values: MODELS.map(function (m) { return bench[m].accHo; }) }
    ], { w: 520, h: 300, ylabel: "Accuracy (50% threshold)", ymin: 0.5, ymax: 0.9, fmt: function (v) { return v.toFixed(3); }, highlight: MODELS.indexOf(bench.selected), legendPos: "tl" });
    U.groupedBars("c_bars_auc", g, [
      { label: "In-sample", color: C.ins, values: MODELS.map(function (m) { return bench[m].aucIn; }) },
      { label: "Cross-validated", color: C.cv, values: MODELS.map(function (m) { return bench[m].aucCV; }) },
      { label: "Holdout", color: C.holdErr, values: MODELS.map(function (m) { return bench[m].aucHo; }) }
    ], { w: 520, h: 300, ylabel: "AUC", ymin: 0.5, ymax: 0.95, fmt: function (v) { return v.toFixed(3); }, legendPos: "tl" });
  }
  function drawDiag() {
    var m = U.segGet("c_cm_model"), thr = +$("c_thr").value; $("c_thr_v").textContent = thr.toFixed(2);
    var r = bench[m], c = E.confusion(r.scoreHo, r.yHo, thr), n = r.yHo.length;
    var acc = (c.tp + c.tn) / n, sens = c.tp / (c.tp + c.fn), spec = c.tn / (c.tn + c.fp), prec = c.tp + c.fp ? c.tp / (c.tp + c.fp) : NaN;
    $("c_cm").innerHTML = "<div class='cmgrid'><div class='cmh'>actual ↓ &nbsp;predicted →</div><div class='cmh'>Novo-led (0)</div><div class='cmh'>Lilly-led (1)</div><div class='cmh'>row total</div>" +
      "<div class='cmh'>Novo-led (0)</div><div class='cell ok'><b>" + c.tn + "</b><span>true negatives</span></div><div class='cell bad'><b>" + c.fp + "</b><span>false positives</span></div><div class='cell sum'>" + (c.tn + c.fp) + "</div>" +
      "<div class='cmh'>Lilly-led (1)</div><div class='cell bad'><b>" + c.fn + "</b><span>false negatives</span></div><div class='cell ok'><b>" + c.tp + "</b><span>true positives</span></div><div class='cell sum'>" + (c.fn + c.tp) + "</div>" +
      "<div class='cmh'>column total</div><div class='cell sum'>" + (c.tn + c.fn) + "</div><div class='cell sum'>" + (c.fp + c.tp) + "</div><div class='cell sum'>" + n + "</div></div>";
    $("c_cm_stats").innerHTML = "<div class='metrics'><div><span class='k'>accuracy</span><b>" + U.fmt(acc, 4) + "</b><i>(TP + TN) / n</i></div><div><span class='k'>sensitivity (true positive rate)</span><b>" + U.fmt(sens, 4) + "</b><i>TP / (TP + FN)</i></div>" +
      "<div><span class='k'>specificity (true negative rate)</span><b>" + U.fmt(spec, 4) + "</b><i>TN / (TN + FP)</i></div><div><span class='k'>precision</span><b>" + U.fmt(prec, 4) + "</b><i>TP / (TP + FP)</i></div></div>";
    var lt = bench.lpm.scoreIn, lh = bench.lpm.scoreHo;
    var cnt = function (a) { return [a.filter(function (s) { return s < 0; }).length, a.filter(function (s) { return s > 1; }).length]; };
    var ci = cnt(lt), ch = cnt(lh);
    $("c_lpm_range").innerHTML = "M1 LPM fitted values outside [0, 1]: training " + ci[0] + " below 0 and " + ci[1] + " above 1 (of " + lt.length + "); holdout " + ch[0] + " below 0 and " + ch[1] + " above 1 (of " + lh.length + ").";
    var p = U.Plot("c_roc", { w: 520, h: 460, xlim: [0, 1], ylim: [0, 1], xlabel: "False positive rate (1 − specificity)", ylabel: "True positive rate (sensitivity)", title: "Holdout ROC curves" });
    p.line([0, 1], [0, 1], { color: "#9ca3af", dash: "5 4", width: 1.2 });
    var leg = [];
    MODELS.forEach(function (mm) {
      var rr = bench[mm], pts = E.roc(rr.scoreHo, rr.yHo);
      p.line(pts.map(function (q) { return q[0]; }), pts.map(function (q) { return q[1]; }), { color: MCOL[mm], width: mm === m ? 3 : 2 });
      var cc = E.confusion(rr.scoreHo, rr.yHo, thr); p.marker(cc.fp / (cc.fp + cc.tn), cc.tp / (cc.tp + cc.fn), { color: MCOL[mm], r: 5 });
      leg.push({ label: MLAB[mm] + ", AUC " + rr.aucHo.toFixed(3), color: MCOL[mm] });
    });
    leg.push({ label: "Random ranking (AUC 0.5)", color: "#9ca3af", dash: "5 4" }); leg.push({ label: "Dot: threshold " + thr.toFixed(2), color: "#111", shape: "dot" });
    p.legend(leg, "br");
  }
  function drawBoundaries() {
    if (!bench) return;
    var kx = $("c_db_x").value, ky = $("c_db_y").value, thr = +$("c_thr").value, shade = $("c_db_shade").value;
    var tr = T.pick(rows, part.train), ho = T.pick(rows, part.hold);
    var means = {}; T.CLS_NUM.forEach(function (k) { means[k] = E.mean(T.ys(tr, k)); });
    var xl = robustLim(col(kx)), yl = robustLim(col(ky)), G = 60, xs = [], ys = [], i, j;
    for (i = 0; i <= G; i++) { xs.push(xl[0] + (xl[1] - xl[0]) * i / G); ys.push(yl[0] + (yl[1] - yl[0]) * i / G); }
    var grid = []; for (j = 0; j <= G; j++) for (i = 0; i <= G; i++) { var r = { specialty: "Primary care physician" }; T.CLS_NUM.forEach(function (k) { r[k] = means[k]; }); r[kx] = xs[i]; r[ky] = ys[j]; grid.push(r); }
    var p = U.Plot("c_db_plot", { w: 900, h: 460, xlim: xl, ylim: yl, xlabel: LAB[kx], ylabel: LAB[ky] });
    var sc = {};
    MODELS.forEach(function (m) { if (m === shade || $("c_db_" + m).checked) sc[m] = T.scoreCls(bench[m].fitted, grid); });
    var dx = (xl[1] - xl[0]) / G, dy = (yl[1] - yl[0]) / G;
    for (j = 0; j <= G; j++) for (i = 0; i <= G; i++) { var v = sc[shade][j * (G + 1) + i]; p.rect(xs[i] - dx / 2, ys[j] - dy / 2, xs[i] + dx / 2, ys[j] + dy / 2, { fill: v >= thr ? C.c1 : C.c0, "fill-opacity": 0.13 }); }
    [0, 1].forEach(function (c) { var s = ho.filter(function (r) { return r.lilly_led === c; }); p.points(s.map(function (r) { return r[kx]; }), s.map(function (r) { return r[ky]; }), { color: c ? C.c1 : C.c0, r: 2.6, opacity: 0.6 }); });
    var leg = [{ label: "Holdout Novo-led (0)", color: C.c0, shape: "dot" }, { label: "Holdout Lilly-led (1)", color: C.c1, shape: "dot" }];
    MODELS.forEach(function (m) {
      if (!$("c_db_" + m).checked) return;
      var F = []; for (j = 0; j <= G; j++) F.push(sc[m].slice(j * (G + 1), (j + 1) * (G + 1)));
      p.path(U.contourPath(p, xs, ys, F, thr), { stroke: MCOL[m], "stroke-width": 2.5 });
      leg.push({ label: MLAB[m] + " boundary", color: MCOL[m] });
    });
    p.legend(leg, "tr");
  }
  var FEAT = ["non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023", "NP or PA", "Endocrinology", "Other"];
  function drawCoefs() {
    var fs = ["lpm", "logit", "probit"].map(function (m) { return bench[m].fitted.fit; });
    var rowsT = [["Intercept β<sub>0</sub>"].concat(fs.map(function (f) { return U.fmt(f.b0, 4); }))];
    FEAT.forEach(function (n, j) { rowsT.push(["β<sub>" + (j + 1) + "</sub> " + n].concat(fs.map(function (f) { return U.fmt(f.b[j], 4); }))); });
    rowsT.push(["Iterations to convergence", "closed form", fs[1].iters, fs[2].iters]);
    U.table("c_coefs", ["Term", "M1 LPM", "M2 Logit", "M3 Probit"], rowsT);
  }

  // ---------------- Part 8 ----------------
  var TS = { model: "logit", pen: "ridge", idx: null };
  function computeTuning() {
    tune = {};
    ["lpm", "logit", "probit"].forEach(function (f) { tune[f] = { ridge: T.tuneClsPenalized(f, "ridge", rows, partTune), lasso: T.tuneClsPenalized(f, "lasso", rows, partTune) }; });
    tune.knn = T.tuneKnnCls(rows, partTune);
    tune.benchTune = partTune === part ? bench : T.clsBenchmark(rows, partTune, { kCls: S.kCls });
  }
  function part8() {
    U.segOn("ct_model", function (v) { TS.model = v; TS.idx = null; drawPart8(); });
    U.segOn("ct_pen", function (v) { TS.pen = v; TS.idx = null; drawPart8(); });
    $("ct_slider").oninput = function () { TS.idx = +$("ct_slider").value; drawPart8(); };
    $("ct_reset").onclick = function () { TS = { model: "logit", pen: "ridge", idx: null }; U.segSet("ct_model", "logit"); U.segSet("ct_pen", "ridge"); drawPart8(); };
  }
  function lamX(l) { return l === 0 ? 1e-5 : l; }
  var LXF = function (v) { return v <= 1.0001e-5 ? "0" : "1e" + Math.round(Math.log10(v)); };
  function sub(i) { return String(i).split("").map(function (c) { return "₀₁₂₃₄₅₆₇₈₉"[+c]; }).join(""); }
  function drawPart8() {
    if (!tune) return;
    var m = TS.model, sl = $("ct_slider"), info, note = S.K === "n" ? "Leave-one-out is selected in Part 7. Tuning uses K = 10 folds on the same training partition, because leave-one-out tuning would take minutes in a browser." : "";
    $("ct_pen_wrap").style.display = m === "knn" ? "none" : "";
    var errIn, errCV, errHo, xvals, best;
    if (m !== "knn") {
      var t = tune[m][TS.pen]; sl.min = 0; sl.max = T.LAMBDAS.length - 1; if (TS.idx === null) TS.idx = t.best; sl.value = TS.idx;
      $("ct_slider_label").textContent = "λ"; $("ct_slider_v").textContent = U.fmtLam(T.LAMBDAS[TS.idx]);
      xvals = T.LAMBDAS.map(lamX);
      errIn = t.accIn.map(function (a) { return 1 - a; }); errCV = t.accCV.map(function (a) { return 1 - a; }); errHo = t.accHo.map(function (a) { return 1 - a; });
      var p = U.Plot("ct_err", { w: 520, h: 320, xlim: [1e-5, 100], xlog: true, xfmt: LXF, xticks: [1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1, 10, 100], ylim: [Math.min.apply(null, errIn.concat(errCV, errHo)) - 0.02, Math.max.apply(null, errIn.concat(errCV, errHo)) + 0.02],
        xlabel: "λ (log scale; leftmost point is λ = 0)", ylabel: "Error rate = 1 − accuracy", title: MLAB[m] + ", " + TS.pen + ": error against λ" });
      p.line(xvals, errIn, { color: C.ins }); p.line(xvals, errCV, { color: C.cv }); p.line(xvals, errHo, { color: C.holdErr, dash: "6 4", width: 1.4 });
      p.vline(lamX(T.LAMBDAS[t.best]), { color: "#111", dash: "" }); p.vline(lamX(T.LAMBDAS[TS.idx]), { color: "#f59e0b" });
      p.legend([{ label: "Expected in-sample", color: C.ins }, { label: "Cross-validated", color: C.cv }, { label: "Holdout (reported, not used)", color: C.holdErr, dash: "6 4" }, { label: "Tuned λ", color: "#111" }], "tl");
      var all = []; t.path.forEach(function (f) { all = all.concat(f.b); });
      var q = U.Plot("ct_path", { w: 520, h: 320, xlim: [1e-5, 100], xlog: true, xfmt: LXF, xticks: [1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1, 10, 100], ylim: U.extent([all], 0.08), xlabel: "λ (log scale)", ylabel: "Coefficient (standardized inputs)", title: "Coefficient paths" });
      var pal = ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#475569"];
      FEAT.forEach(function (n, j) { q.line(xvals, t.path.map(function (f) { return f.b[j]; }), { color: pal[j], width: 2 }); });
      q.hline(0, { color: "#9ca3af", dash: "" }); q.vline(lamX(T.LAMBDAS[TS.idx]), { color: "#f59e0b" });
      q.legend(FEAT.map(function (n, j) { return { label: "β" + sub(j + 1) + " " + n, color: pal[j] }; }), "tr");
      var cur = t.path[TS.idx], zeros = cur.b.filter(function (b) { return b === 0; }).length;
      info = "At λ = " + U.fmtLam(T.LAMBDAS[TS.idx]) + ": in-sample accuracy " + U.fmt(t.accIn[TS.idx], 4) + ", cross-validated accuracy " + U.fmt(t.accCV[TS.idx], 4) + " (AUC " + U.fmt(t.aucCV[TS.idx], 4) + "), holdout accuracy " +
        U.fmt(t.accHo[TS.idx], 4) + " (AUC " + U.fmt(t.aucHo[TS.idx], 4) + ")" + (TS.pen === "lasso" ? ". Coefficients set exactly to zero: " + zeros + " of 9" : "") +
        (cur.iters ? ". Iterations: " + cur.iters : "") + ". Tuned λ (highest cross-validated accuracy; the smallest λ wins ties): " + U.fmtLam(T.LAMBDAS[t.best]) + ".";
    } else {
      var k = tune.knn, grid = k.grid; sl.min = 0; sl.max = grid.length - 1; if (TS.idx === null) TS.idx = k.best; sl.value = TS.idx;
      $("ct_slider_label").textContent = "Neighbors k"; $("ct_slider_v").textContent = grid[TS.idx];
      errIn = k.accIn.map(function (a) { return 1 - a; }); errCV = k.accCV.map(function (a) { return 1 - a; }); errHo = k.accHo.map(function (a) { return 1 - a; });
      var p2 = U.Plot("ct_err", { w: 520, h: 320, xlim: [0.8, 120], xlog: true, xticks: [1, 3, 10, 30, 100], xfmt: function (v) { return String(v); }, ylim: [0, Math.max.apply(null, errIn.concat(errCV, errHo)) + 0.03], xlabel: "k (log scale; more neighbors = more regularized)", ylabel: "Error rate = 1 − accuracy", title: "M4 kNN: error against k" });
      p2.line(grid, errIn, { color: C.ins }); p2.points(grid, errIn, { color: C.ins, r: 3, opacity: 1 });
      p2.line(grid, errCV, { color: C.cv }); p2.points(grid, errCV, { color: C.cv, r: 3, opacity: 1 });
      p2.line(grid, errHo, { color: C.holdErr, dash: "6 4", width: 1.4 });
      p2.vline(grid[k.best], { color: "#111", dash: "" }); p2.vline(grid[TS.idx], { color: "#f59e0b" });
      p2.legend([{ label: "Expected in-sample", color: C.ins }, { label: "Cross-validated", color: C.cv }, { label: "Holdout (reported, not used)", color: C.holdErr, dash: "6 4" }, { label: "Tuned k", color: "#111" }], "br");
      $("ct_path").innerHTML = "<p class='note' style='padding:20px'>kNN has no coefficients, so there are no coefficient paths and no ridge or lasso penalty. Its complexity control is k: with k = 1 the in-sample error is zero, because each training prescriber is its own nearest neighbor. That is the clearest picture of fitting the training data without generalizing.</p>";
      info = "At k = " + grid[TS.idx] + ": in-sample accuracy " + U.fmt(k.accIn[TS.idx], 4) + ", cross-validated accuracy " + U.fmt(k.accCV[TS.idx], 4) + " (AUC " + U.fmt(k.aucCV[TS.idx], 4) + "), holdout accuracy " + U.fmt(k.accHo[TS.idx], 4) +
        " (AUC " + U.fmt(k.aucHo[TS.idx], 4) + "). Tuned k (highest cross-validated accuracy; the smallest k wins ties): " + grid[k.best] + ".";
    }
    $("ct_note").textContent = note; $("ct_info").textContent = info;
    drawSummary();
  }
  function verdict(b, a) { var d = a - b; return Math.abs(d) < 1e-9 ? "No change" : d > 0 ? "Yes (+" + d.toFixed(4) + ")" : "No (" + d.toFixed(4) + ")"; }
  function drawSummary() {
    var bt = tune.benchTune, rowsT = [];
    ["lpm", "logit", "probit"].forEach(function (f) {
      ["ridge", "lasso"].forEach(function (pen) {
        var t = tune[f][pen];
        rowsT.push([MLAB[f], (pen === "ridge" ? "Ridge" : "Lasso") + " penalty λ", U.fmtLam(T.LAMBDAS[t.best]), U.fmt(t.accHo[0], 4), U.fmt(t.accHo[t.best], 4), U.fmt(t.aucHo[0], 4), U.fmt(t.aucHo[t.best], 4), verdict(t.accHo[0], t.accHo[t.best])]);
      });
    });
    var k = tune.knn;
    rowsT.push([MLAB.knn, "Number of neighbors k (default " + S.kCls + ")", k.grid[k.best], U.fmt(bt.knn.accHo, 4), U.fmt(k.accHo[k.best], 4), U.fmt(bt.knn.aucHo, 4), U.fmt(k.aucHo[k.best], 4), verdict(bt.knn.accHo, k.accHo[k.best])]);
    U.table("ct_summary", ["Model", "What was tuned or regularized", "Tuned value", "Holdout accuracy before", "Holdout accuracy after", "Holdout AUC before", "Holdout AUC after", "Improved accuracy?"], rowsT);
    var before = {}, after = {};
    ["lpm", "logit", "probit"].forEach(function (f) { before[MLAB[f]] = bt[f].accCV; after[MLAB[f]] = Math.max(tune[f].ridge.accCV[tune[f].ridge.best], tune[f].lasso.accCV[tune[f].lasso.best]); });
    before[MLAB.knn] = bt.knn.accCV; after[MLAB.knn] = k.accCV[k.best];
    function rank(o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }); }
    var rb = rank(before), ra = rank(after);
    $("ct_rank").innerHTML = "Ranking by cross-validated accuracy before tuning: " + rb.join(" &gt; ") + ". After tuning (best option per model): " + ra.join(" &gt; ") + ". " + (rb.join() === ra.join() ? "<b>The ranking did not change.</b>" : "<b>The ranking changed.</b>");
  }

  function init() { part5(); part6(); part7(); part8(); recompute(); }
  return { init: init, part: function () { return part; }, kCls: function () { return S.kCls; }, bench: function () { return bench; }, tune: function () { return tune; }, state: function () { return S; } };
})();

/* ===== Start-up: build both tasks, then print the default values for the replication check ===== */
(function () {
  [].forEach.call(document.querySelectorAll(".code-seg button[data-lang]"), function (b) {
    b.addEventListener("click", function () {
      var lang = b.getAttribute("data-lang");
      [].forEach.call(document.querySelectorAll(".code-seg button[data-lang]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      U.$("code-r").hidden = lang !== "r"; U.$("code-py").hidden = lang !== "py";
    });
  });
  [].forEach.call(document.querySelectorAll("button.copy"), function (b) {
    b.addEventListener("click", function () {
      var t = U.$(b.getAttribute("data-target")).textContent;
      try { navigator.clipboard.writeText(t).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy script"; }, 1500); }); }
      catch (e) { var r = document.createRange(); r.selectNodeContents(U.$(b.getAttribute("data-target"))); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    });
  });
  R.init(); C7.init();
  setTimeout(function waitReady() {
    if (!R.part() || !C7.part() || !R.tune() || !C7.tune()) return setTimeout(waitReady, 200);
    var rs = R.state(), cs = C7.state();
    var isDefault = rs.seed === 381 && rs.share === 0.7 && rs.K === "5" && rs.knots === 3 && rs.kReg === 10 && cs.seed === 381 && cs.share === 0.7 && cs.K === "5" && cs.kCls === 15;
    if (!isDefault) return;
    var v = T.collectValues(DATA_REG, DATA_CLS, R.part(), C7.part(), { knots: 3, kReg: 10, kCls: 15 });
    window.PAGE_VALUES = v;
    console.log("Regression rows: " + DATA_REG.length + " × " + Object.keys(DATA_REG[0]).length + " columns; classification rows: " + DATA_CLS.length + " × " + Object.keys(DATA_CLS[0]).length + " columns");
    console.log("Default-setting values for the replication scripts (" + Object.keys(v).length + "):");
    console.table(v);
  }, 300);
})();
