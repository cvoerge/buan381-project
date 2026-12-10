/* ===== Regression task UI (Parts 1 to 4) ===== */
var R = (function () {
  "use strict";
  var $ = U.$, C = U.COL, rows = DATA_REG, N = rows.length;
  var NUMS = ["obesity", "inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured"];
  var INPUTS = NUMS.slice(1);
  var LAB = { obesity: "Obesity (% of adults)", inactivity: "Physical inactivity (%)", short_sleep: "Short sleep (%)", smoking: "Current smoking (%)",
    binge_drinking: "Binge drinking (%)", uninsured: "Uninsured, ages 18 to 64 (%)", region: "Census region" };
  var SHORT = { obesity: "Obesity", inactivity: "Inactivity", short_sleep: "Short sleep", smoking: "Smoking", binge_drinking: "Binge drinking", uninsured: "Uninsured" };
  var REGIONS = ["Midwest", "Northeast", "South", "West"], REGCOL = { Midwest: "#16a34a", Northeast: "#9333ea", South: "#ea580c", West: "#0284c7" };
  var DEF = { seed: 381, share: 0.7, K: "5", knots: 3, kReg: 10 };
  var S = JSON.parse(JSON.stringify(DEF));
  var part = null, partTune = null, bench = null, tune = null;
  var col = function (k) { return rows.map(function (r) { return r[k]; }); };
  var yAll = col("obesity");

  // ---------------- Part 1 ----------------
  function part1() {
    U.table("r_card", ["Item", "Detail"], [
      ["Source", "Centers for Disease Control and Prevention, <i>PLACES: Local Data for Better Health</i>, County Data (GIS Friendly Format), 2025 release (data.cdc.gov/d/i46a-9kgh)"],
      ["How it was collected", "Model-based county estimates built from the Behavioral Risk Factor Surveillance System, a state-run telephone survey of U.S. adults. Most measures use 2023 survey data; short sleep uses 2022."],
      ["Rows and columns", N + " counties (rows) × 10 columns: 3 identifiers, 1 output, 5 numeric inputs, 1 categorical input"],
      ["One row is", "One U.S. county"],
      ["Cleaning", "All 120 Kentucky and 67 Pennsylvania counties were dropped because this release has no estimates for them. Values are age-adjusted percentages."],
      ["Caution", "These are model estimates, not direct counts, so part of the correlation between measures comes from CDC's shared model."]
    ], { cls: "txt" });
    U.table("r_vars", ["Variable", "Role", "Type", "Units", "Definition"], [
      ["obesity", "<b>Output</b>", "Numeric", "% of adults", "Age-adjusted prevalence of obesity (body mass index of 30 or more)"],
      ["inactivity", "Input (key input)", "Numeric", "% of adults", "No leisure-time physical activity in the past month"],
      ["short_sleep", "Input", "Numeric", "% of adults", "Usually sleeps less than 7 hours in 24 hours"],
      ["smoking", "Input", "Numeric", "% of adults", "Currently smokes cigarettes"],
      ["binge_drinking", "Input", "Numeric", "% of adults", "Binge drinking in the past 30 days"],
      ["uninsured", "Input", "Numeric", "% of adults 18 to 64", "No current health insurance"],
      ["region", "Input", "Categorical (4 levels)", "", "Census region of the county's state: Midwest, Northeast, South, West. Enters models as 3 indicator variables, with South as the baseline."]
    ], { cls: "txt" });
    var sel = $("r_dist_var");
    NUMS.concat(["region"]).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = LAB[k]; sel.appendChild(o); });
    sel.value = "obesity";
    sel.onchange = drawDist; $("r_dist_bins").oninput = drawDist;
    $("r_dist_reset").onclick = function () { sel.value = "obesity"; $("r_dist_bins").value = 30; drawDist(); };
    drawDist();
    drawCorr();
    var sx = $("r_sc_x");
    INPUTS.forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = LAB[k]; sx.appendChild(o); });
    sx.value = "inactivity";
    sx.onchange = drawScatter; $("r_sc_color").onchange = drawScatter;
    $("r_sc_reset").onclick = function () { sx.value = "inactivity"; $("r_sc_color").checked = false; drawScatter(); };
    drawScatter();
  }
  function drawDist() {
    var k = $("r_dist_var").value, nb = +$("r_dist_bins").value;
    $("r_dist_bins_v").textContent = nb;
    if (k === "region") {
      $("r_dist_bins").disabled = true;
      var counts = REGIONS.map(function (g) { return rows.filter(function (r) { return r.region === g; }).length; });
      U.groupedBars("r_dist_plot", REGIONS, [{ label: "Counties", color: C.train, values: counts }], { ylabel: "Counties", fmt: function (v) { return String(v); }, h: 300 });
      U.table("r_dist_stats", ["Region", "Counties", "Share"], REGIONS.map(function (g, i) { return [g, counts[i], (100 * counts[i] / N).toFixed(1) + "%"]; }));
      return;
    }
    $("r_dist_bins").disabled = false;
    var v = col(k), h = U.histogram(v, nb), mx = Math.max.apply(null, h.counts);
    var p = U.Plot("r_dist_plot", { w: 560, h: 300, xlim: [h.lo, h.lo + nb * h.w], ylim: [0, mx * 1.1], xlabel: LAB[k], ylabel: "Counties" });
    U.drawHist(p, h, { color: C.train });
    p.vline(E.mean(v), { color: "#111", dash: "" }); p.vline(E.median(v), { color: "#b45309" });
    p.legend([{ label: "Mean", color: "#111" }, { label: "Median", color: "#b45309", dash: "4 3" }]);
    U.table("r_dist_stats", ["Mean", "Median", "Standard deviation", "Minimum", "Maximum"],
      [[U.fmt(E.mean(v), 2), U.fmt(E.median(v), 2), U.fmt(E.sd(v), 2), U.fmt(Math.min.apply(null, v), 2), U.fmt(Math.max.apply(null, v), 2)]]);
  }
  function corrColor(r) { var a = Math.min(1, Math.abs(r)); return r >= 0 ? "rgba(220,38,38," + (0.08 + 0.7 * a) + ")" : "rgba(37,99,235," + (0.08 + 0.7 * a) + ")"; }
  function drawCorr() {
    var M = NUMS.map(function (a) { return NUMS.map(function (b) { return E.corr(col(a), col(b)); }); });
    var key = "inactivity", best = 0;
    INPUTS.forEach(function (k, i) { if (Math.abs(M[0][i + 1]) > best) { best = Math.abs(M[0][i + 1]); key = k; } });
    var h = "<table class='cmp corr'><thead><tr><th></th>" + NUMS.map(function (k) { return "<th>" + SHORT[k] + "</th>"; }).join("") + "</tr></thead><tbody>";
    NUMS.forEach(function (a, i) {
      h += "<tr><th>" + SHORT[a] + "</th>";
      NUMS.forEach(function (b, j) {
        var mark = ((a === "obesity" && b === key) || (b === "obesity" && a === key)) ? "outline:3px solid #111;outline-offset:-3px;font-weight:700;" : "";
        h += "<td style='background:" + corrColor(M[i][j]) + ";" + mark + "'>" + M[i][j].toFixed(3) + "</td>";
      });
      h += "</tr>";
    });
    $("r_corr").innerHTML = h + "</tbody></table><p class='small'>Key input: <b>" + LAB[key] + "</b>, r = " + M[0][NUMS.indexOf(key)].toFixed(3) +
      " with obesity. Red cells are positive correlations, blue cells negative; darker means stronger.</p>";
  }
  function drawScatter() {
    var k = $("r_sc_x").value, colr = $("r_sc_color").checked, x = col(k);
    var p = U.Plot("r_sc_plot", { w: 900, h: 380, xlim: U.extent([x]), ylim: U.extent([yAll]), xlabel: LAB[k], ylabel: LAB.obesity });
    if (colr) {
      REGIONS.forEach(function (g) {
        var s = rows.filter(function (r) { return r.region === g; });
        p.points(s.map(function (r) { return r[k]; }), s.map(function (r) { return r.obesity; }), { color: REGCOL[g], r: 2.3, opacity: 0.55 });
      });
      p.legend(REGIONS.map(function (g) { return { label: g, color: REGCOL[g], shape: "dot" }; }), "br");
    } else p.points(x, yAll, { color: "#475569", r: 2.2, opacity: 0.45 });
    $("r_sc_note").textContent = "Correlation with obesity: r = " + E.corr(x, yAll).toFixed(3) + " (all " + N + " counties).";
  }

  // ---------------- Part 2 ----------------
  function part2() {
    var z = "z", eqs = [
      ["1. Optimal polynomial", "Degree 1", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>z</span>", "2"],
      ["", "Degree 2", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>z + β<sub>2</sub>z<sup>2</sup></span>", "3"],
      ["", "Degree 3", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>z + β<sub>2</sub>z<sup>2</sup> + β<sub>3</sub>z<sup>3</sup></span>", "4"],
      ["", "Degree 4", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>z + β<sub>2</sub>z<sup>2</sup> + β<sub>3</sub>z<sup>3</sup> + β<sub>4</sub>z<sup>4</sup></span>", "5"],
      ["2. Spline", "Natural cubic regression spline", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>z + β<sub>2</sub>N<sub>3</sub>(z) + β<sub>3</sub>N<sub>4</sub>(z) + β<sub>4</sub>N<sub>5</sub>(z)</span>, where each N<sub>k</sub> is a cubic piece that switches on at a knot; 3 interior knots at the quartiles of training z", "5"],
      ["3. Linear multivariate", "Linear regression on all inputs", "<span class='eq'>obesity = β<sub>0</sub> + β<sub>1</sub>inactivity + β<sub>2</sub>short_sleep + β<sub>3</sub>smoking + β<sub>4</sub>binge_drinking + β<sub>5</sub>uninsured + β<sub>6</sub>Midwest + β<sub>7</sub>Northeast + β<sub>8</sub>West</span>", "9"],
      ["4. Model of my choice", "k-nearest neighbors", "Decision rule: standardize the five numeric inputs with training statistics and keep the three region indicators as 0/1; find the k training counties closest to the new county (Euclidean distance); predict the average obesity rate of those k counties.", "Tuning setting k = 10"]
    ];
    var why = [
      "Part 1's scatter shows obesity rising with inactivity, steeply at first and more slowly at high inactivity, so the line may need curvature. The degrees test how much.",
      "", "", "",
      "The curve in Part 1 looks steeper at low inactivity than at high inactivity. A spline can bend differently in each part of the range, where a polynomial must bend everywhere at once.",
      "Smoking (r = 0.715) and short sleep (r = 0.540) are also correlated with obesity, and coloring the scatter by region shows Midwest counties sitting higher at the same inactivity, so other inputs may add information.",
      "Counties with similar profiles may share obesity rates in ways one equation cannot capture, such as different slopes by region. kNN makes no assumption about the shape of the relationship."
    ];
    var rowsT = eqs.map(function (e, i) { return e.concat([why[i]]); });
    U.table("r_cands", ["Segment", "Candidate", "Equation or decision rule (z = physical inactivity, standardized with training statistics)", "Parameters", "Why it is a candidate"], rowsT, { cls: "txt" });
    $("r_sd_knots").oninput = drawSplineDemo; $("r_sd_poly").onchange = drawSplineDemo;
    $("r_sd_reset").onclick = function () { $("r_sd_knots").value = 3; $("r_sd_poly").checked = true; drawSplineDemo(); };
    drawSplineDemo();
  }
  function curve(model, fitted, xs) {
    return T.predictModel(fitted, xs.map(function (x) { return { inactivity: x }; }));
  }
  function xgrid(n) { var x = col("inactivity"), lo = Math.min.apply(null, x), hi = Math.max.apply(null, x), g = []; for (var i = 0; i <= n; i++) g.push(lo + (hi - lo) * i / n); return g; }
  function drawSplineDemo() {
    var m = +$("r_sd_knots").value; $("r_sd_knots_v").textContent = m;
    var mod = { design: T.splineDesign(m, "inactivity"), kind: "ols", y: "obesity" }, f = T.fitModel(mod, rows), xs = xgrid(200);
    var p = U.Plot("r_spline_demo", { w: 900, h: 360, xlim: U.extent([col("inactivity")]), ylim: U.extent([yAll]), xlabel: LAB.inactivity, ylabel: LAB.obesity });
    p.points(col("inactivity"), yAll, { color: "#94a3b8", r: 2, opacity: 0.35 });
    f.tr.knotsRaw.forEach(function (k, i) { p.vline(k, { color: i === 0 || i === f.tr.knotsRaw.length - 1 ? "#9ca3af" : C.spline }); });
    if ($("r_sd_poly").checked) { var m4 = { design: T.polyDesign(4, "inactivity"), kind: "ols", y: "obesity" }; p.line(xs, curve(m4, T.fitModel(m4, rows), xs), { color: C.poly[3], dash: "6 4" }); }
    p.line(xs, curve(mod, f, xs), { color: C.spline, width: 3 });
    p.legend([{ label: "Spline, " + m + " interior knots (" + (m + 2) + " parameters)", color: C.spline }].concat($("r_sd_poly").checked ? [{ label: "Degree-4 polynomial (5 parameters)", color: C.poly[3], dash: "6 4" }] : [])
      .concat([{ label: "Knot (dashed purple); boundary (gray)", color: C.spline, dash: "4 3" }]), "br");
  }

  // ---------------- Part 3 ----------------
  function readControls() {
    S.seed = Math.max(0, Math.floor(+$("r_seed").value || 0)); S.share = +U.segGet("r_share"); S.K = U.segGet("r_K");
    S.knots = +$("r_knots").value; S.kReg = +$("r_k").value;
  }
  function writeControls() {
    $("r_seed").value = S.seed; U.segSet("r_share", S.share); U.segSet("r_K", S.K); $("r_knots").value = S.knots; $("r_k").value = S.kReg;
    $("r_knots_v").textContent = S.knots;
  }
  function Knum() { return S.K === "n" ? N : +S.K; }
  function cfg() { return { knots: S.knots, kReg: S.kReg, kCls: 15 }; }
  function recompute(alsoTune) {
    U.busy("r_status", true); U.busy("rt_status", true); if (S.K === "n") $("r_status").textContent = "Computing leave-one-out: about 10 seconds…";
    U.later(function () {
      var t0 = performance.now();
      part = E.partition(N, S.seed, S.share, Knum());
      partTune = S.K === "n" ? E.partition(N, S.seed, S.share, 10) : part;
      bench = T.regBenchmark(rows, part, cfg());
      drawPart3();
      if (alsoTune !== false) { computeTuning(); }
      drawPart4();
      U.busy("r_status", false); U.busy("rt_status", false);
      if (S.K === "n") $("r_status").textContent = "Leave-one-out: each of the " + part.train.length + " training counties is its own fold.";
      R.lastMs = performance.now() - t0;
    });
  }
  function part3() {
    var ks = $("r_k"); T.KNN_REG_GRID.forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = k; ks.appendChild(o); });
    writeControls();
    var boxes = $("r_curve_boxes"), ids = [["poly1", "Degree 1", C.poly[0]], ["poly2", "Degree 2", C.poly[1]], ["poly3", "Degree 3", C.poly[2]], ["poly4", "Degree 4", C.poly[3]], ["spline", "Spline (knots marked)", C.spline]];
    ids.forEach(function (d) { var l = document.createElement("label"); l.innerHTML = "<input type='checkbox' id='r_cb_" + d[0] + "'" + (d[0] === "poly3" || d[0] === "spline" ? " checked" : "") + "> <i class='sw' style='background:" + d[2] + "'></i>" + d[1]; boxes.appendChild(l); });
    ids.forEach(function (d) { $("r_cb_" + d[0]).onchange = drawPartPlot; });
    $("r_repart").onclick = function () { if (!$("r_lock").checked) { S.seed = Math.floor(Math.random() * 100000); } else readControls(); writeControls(); recompute(); };
    $("r_seed").onchange = function () { readControls(); writeControls(); recompute(); };
    U.segOn("r_share", function () { readControls(); writeControls(); recompute(); });
    U.segOn("r_K", function () { readControls(); recompute(); });
    $("r_knots").oninput = function () { $("r_knots_v").textContent = $("r_knots").value; };
    $("r_knots").onchange = function () { readControls(); recompute(); };
    $("r_k").onchange = function () { readControls(); recompute(); };
    $("r_reset").onclick = function () { S = JSON.parse(JSON.stringify(DEF)); $("r_lock").checked = false; writeControls(); ids.forEach(function (d) { $("r_cb_" + d[0]).checked = d[0] === "poly3" || d[0] === "spline"; }); recompute(); };
    $("r_dl_part").onclick = function () {
      var s = "row,county_fips,set,fold\n";
      for (var i = 0; i < N; i++) s += (i + 1) + "," + rows[i].county_fips + "," + (part.fold[i] >= 0 ? "train" : "holdout") + "," + (part.fold[i] >= 0 ? part.fold[i] + 1 : "") + "\n";
      U.download("partition_regression_seed" + S.seed + ".csv", s);
    };
    $("r_dl_vals").onclick = function () {
      U.busy("r_status", true);
      U.later(function () { var v = T.collectValues(rows, DATA_CLS, part, C7.part(), { knots: S.knots, kReg: S.kReg, kCls: C7.kCls() }); U.download("values_page.json", JSON.stringify(v, null, 1), "application/json"); U.busy("r_status", false); });
    };
    ["r_gd_b0", "r_gd_b1", "r_gd_eta", "r_gd_steps"].forEach(function (id) { $(id).oninput = drawParamSpace; });
    $("r_ps_reset").onclick = function () { $("r_gd_b0").value = 30; $("r_gd_b1").value = -3; $("r_gd_eta").value = 0.1; $("r_gd_steps").value = 60; drawParamSpace(); };
    $("r_ps_pair").onchange = function () { drawPolyMap(); drawPart4(); };
  }
  function drawPart3() {
    $("r_counts").innerHTML = (part.train.length + part.hold.length) + " of " + N + " counties partitioned · folds K = " + part.K + " · seed " + S.seed + ".";
    $("r_st_counts").textContent = part.train.length + " / " + part.hold.length;
    $("r_st_opt").textContent = "degree " + bench.optDeg;
    var selLab = { poly1: "Degree 1", poly2: "Degree 2", poly3: "Degree 3", poly4: "Degree 4", spline: "Spline", lin: "Linear MV", knn: "kNN" };
    $("r_st_sel").textContent = selLab[bench.selected];
    $("r_st_eout").textContent = U.fmt(bench[bench.selected].hold, 3);
    drawPartPlot(); drawBench(); drawDegPlot(); drawBars(); drawPva("r_pva_lin", bench.lin, C.lin); drawPva("r_pva_knn", bench.knn, C.knn); drawCoefs();
    fillPairs(); drawParamSpace(); drawPolyMap();
  }
  function drawPartPlot() {
    var x = col("inactivity"), xs = xgrid(200);
    var p = U.Plot("r_part_plot", { w: 900, h: 400, xlim: U.extent([x]), ylim: U.extent([yAll]), xlabel: LAB.inactivity, ylabel: LAB.obesity });
    p.points(part.train.map(function (i) { return x[i]; }), part.train.map(function (i) { return yAll[i]; }), { color: C.train, r: 2.2, opacity: 0.45 });
    p.points(part.hold.map(function (i) { return x[i]; }), part.hold.map(function (i) { return yAll[i]; }), { color: C.hold, r: 2.6, opacity: 0.55, shape: "tri" });
    var leg = [{ label: "Training (" + part.train.length + ")", color: C.train, shape: "dot" }, { label: "Holdout (" + part.hold.length + ")", color: C.hold, shape: "tri" }];
    ["poly1", "poly2", "poly3", "poly4"].forEach(function (id, i) {
      if ($("r_cb_" + id).checked) { p.line(xs, curve(null, bench[id].fitted, xs), { color: C.poly[i], width: 2.4 }); leg.push({ label: "Degree " + (i + 1), color: C.poly[i] }); }
    });
    if ($("r_cb_spline").checked) {
      bench.spline.fitted.tr.knotsRaw.forEach(function (k, i, a) { if (i > 0 && i < a.length - 1) p.vline(k, { color: C.spline }); });
      p.line(xs, curve(null, bench.spline.fitted, xs), { color: C.spline, width: 3 }); leg.push({ label: "Spline, " + S.knots + " knots", color: C.spline });
    }
    p.legend(leg, "br");
  }
  var ORDER = ["poly1", "poly2", "poly3", "poly4", "spline", "lin", "knn"];
  function drawBench() {
    var hl = [ORDER.indexOf(bench.selected)];
    var rowsT = ORDER.map(function (id) {
      var r = bench[id], lab = r.model.label + (id === "poly" + bench.optDeg ? " <span class='note'>(optimal degree)</span>" : "");
      return [lab, r.model.params, U.fmt(r.ins, 4), U.fmt(r.cv, 4), U.fmt(r.hold, 4)];
    });
    U.table("r_bench", ["Candidate", "Parameters", "Expected in-sample error, E<sub>in</sub>", "Cross-validated error", "Holdout error, E<sub>out</sub>"], rowsT, { highlight: hl });
    var op = bench["poly" + bench.optDeg], sp = bench.spline;
    $("r_bench_note").innerHTML = "Optimal polynomial: <b>degree " + bench.optDeg + "</b> (cross-validated RMSE " + U.fmt(op.cv, 4) + "). Spline vs optimal polynomial (cross-validated): " +
      U.fmt(sp.cv, 4) + " vs " + U.fmt(op.cv, 4) + ". Linear multivariate vs optimal polynomial: " + U.fmt(bench.lin.cv, 4) + " vs " + U.fmt(op.cv, 4) + ". kNN vs linear multivariate: " +
      U.fmt(bench.knn.cv, 4) + " vs " + U.fmt(bench.lin.cv, 4) + ". Selected on cross-validated error: <b>" + bench[bench.selected].model.label + "</b>, whose holdout RMSE of <b>" +
      U.fmt(bench[bench.selected].hold, 4) + "</b> is the estimate of expected out-of-sample error.";
  }
  function drawDegPlot() {
    var d = [1, 2, 3, 4], ins = d.map(function (k) { return bench["poly" + k].ins; }), cv = d.map(function (k) { return bench["poly" + k].cv; }), ho = d.map(function (k) { return bench["poly" + k].hold; });
    var p = U.Plot("r_deg_plot", { w: 520, h: 320, xlim: [0.8, 4.2], ylim: U.extent([ins, cv, ho], 0.2), xticks: d, xlabel: "Polynomial degree", ylabel: "RMSE (percentage points)" });
    p.line(d, ins, { color: C.ins }); p.points(d, ins, { color: C.ins, r: 4, opacity: 1 });
    p.line(d, cv, { color: C.cv }); p.points(d, cv, { color: C.cv, r: 4, opacity: 1 });
    p.line(d, ho, { color: C.holdErr, dash: "6 4" }); p.points(d, ho, { color: C.holdErr, r: 4, opacity: 1, shape: "tri" });
    p.vline(bench.optDeg, { color: "#111" });
    p.legend([{ label: "Expected in-sample", color: C.ins }, { label: "Cross-validated", color: C.cv }, { label: "Holdout", color: C.holdErr, dash: "6 4" }]);
  }
  function drawBars() {
    var ids = ["poly" + bench.optDeg, "spline", "lin", "knn"], g = ["Degree " + bench.optDeg, "Spline", "Linear MV", "kNN"];
    var all = []; ids.forEach(function (id) { all.push(bench[id].ins, bench[id].cv, bench[id].hold); });
    U.groupedBars("r_bars", g, [
      { label: "Expected in-sample", color: C.ins, values: ids.map(function (id) { return bench[id].ins; }) },
      { label: "Cross-validated", color: C.cv, values: ids.map(function (id) { return bench[id].cv; }) },
      { label: "Holdout", color: C.holdErr, values: ids.map(function (id) { return bench[id].hold; }) }
    ], { w: 520, h: 320, ylabel: "RMSE (percentage points)", ymin: 0, ymax: Math.max.apply(null, all) * 1.2, fmt: function (v) { return v.toFixed(2); }, highlight: ids.indexOf(bench.selected) });
  }
  function drawPva(target, res, color, fittedOverride, labelOverride) {
    var m = fittedOverride || res.fitted, tr = T.pick(rows, part.train), ho = T.pick(rows, part.hold);
    var pt = T.predictModel(m, tr), ph = T.predictModel(m, ho), yt = T.ys(tr, "obesity"), yh = T.ys(ho, "obesity");
    var lim = U.extent([yAll, pt, ph], 0.02);
    var p = U.Plot(target, { w: 520, h: 360, xlim: lim, ylim: lim, xlabel: "Actual obesity (%)", ylabel: "Predicted obesity (%)", title: labelOverride || res.model.label });
    p.line(lim, lim, { color: "#111", dash: "5 4", width: 1.2 });
    p.points(yt, pt, { color: C.train, r: 2, opacity: 0.4 }); p.points(yh, ph, { color: C.hold, r: 2.5, opacity: 0.55, shape: "tri" });
    p.legend([{ label: "Training, RMSE " + E.rmse(pt, yt).toFixed(3), color: C.train, shape: "dot" }, { label: "Holdout, RMSE " + E.rmse(ph, yh).toFixed(3), color: C.hold, shape: "tri" }, { label: "Perfect prediction", color: "#111", dash: "5 4" }], "tl");
  }
  var FEAT = {
    poly: ["z", "z²", "z³", "z⁴"], spline: ["z", "N₃(z)", "N₄(z)", "N₅(z)", "N₆(z)", "N₇(z)"],
    lin: ["inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured", "Midwest", "Northeast", "West"]
  };
  function featNames(id) { return id.indexOf("poly") === 0 ? FEAT.poly.slice(0, +id.slice(4)) : FEAT[id].slice(0, bench[id].fitted.fit.b.length); }
  function drawCoefs() {
    var h = "";
    ["poly1", "poly2", "poly3", "poly4", "spline", "lin"].forEach(function (id) {
      var f = bench[id].fitted.fit, names = featNames(id);
      h += "<p class='small' style='margin:8px 0 2px'><b>" + bench[id].model.label + "</b></p><table class='cmp' style='width:auto;min-width:min(100%,520px)'><tr><th>Intercept β<sub>0</sub></th>" + names.map(function (n, j) { return "<th>β<sub>" + (j + 1) + "</sub> (" + n + ")</th>"; }).join("") + "</tr><tr><td class='num'>" +
        U.fmt(f.b0, 4) + "</td>" + f.b.map(function (b) { return "<td class='num'>" + U.fmt(b, 4) + "</td>"; }).join("") + "</tr></table>";
    });
    var kn = bench.spline.fitted.tr.knotsRaw;
    h += "<p class='small'>Spline knots (physical inactivity, %): boundary " + kn[0].toFixed(2) + " and " + kn[kn.length - 1].toFixed(2) + "; interior " + kn.slice(1, -1).map(function (k) { return k.toFixed(2); }).join(", ") + ".</p>";
    $("r_coefs").innerHTML = h;
  }

  // ---- parameter space ----
  function trainZY() { // standardized inactivity and obesity on the training partition
    var tr = T.pick(rows, part.train), x = T.ys(tr, "inactivity"), mx = E.mean(x), sx = E.sd(x);
    return { z: x.map(function (v) { return (v - mx) / sx; }), y: T.ys(tr, "obesity") };
  }
  function costGrid(fn, xs, ys) { return ys.map(function (b) { return xs.map(function (a) { return fn(a, b); }); }); }
  function lin(a, b, n) { var o = []; for (var i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; }
  function drawContours(p, xs, ys, F, cmin) {
    var mults = [1.01, 1.05, 1.15, 1.35, 1.7, 2.3, 3.2, 4.5, 6.5, 9.5, 14, 20, 30, 45];
    mults.forEach(function (mu, i) { p.path(U.contourPath(p, xs, ys, F, cmin * mu), { stroke: "#64748b", "stroke-opacity": 0.35 + 0.5 * (1 - i / mults.length), "stroke-width": 1 }); });
  }
  function drawParamSpace() {
    var d = trainZY(), n = d.z.length, z = d.z, y = d.y;
    var sz = 0, szz = 0, sy = 0, syy = 0, szy = 0;
    for (var i = 0; i < n; i++) { sz += z[i]; szz += z[i] * z[i]; sy += y[i]; syy += y[i] * y[i]; szy += z[i] * y[i]; }
    sz /= n; szz /= n; sy /= n; syy /= n; szy /= n;
    function Cf(b0, b1) { return syy - 2 * b0 * sy - 2 * b1 * szy + b0 * b0 + 2 * b0 * b1 * sz + b1 * b1 * szz; }
    var ls = bench.poly1.fitted.fit, B0 = ls.b0, B1 = ls.b[0];
    var eta = +$("r_gd_eta").value, steps = Math.min(500, Math.max(1, +$("r_gd_steps").value || 1));
    $("r_gd_eta_v").textContent = eta.toFixed(2);
    var b0 = +$("r_gd_b0").value, b1 = +$("r_gd_b1").value, P0 = [b0], P1 = [b1], cost = [Cf(b0, b1)];
    for (var s = 0; s < steps; s++) {
      var g0 = -2 * (sy - b0 - b1 * sz), g1 = -2 * (szy - b0 * sz - b1 * szz);
      b0 -= eta * g0; b1 -= eta * g1; P0.push(b0); P1.push(b1); cost.push(Cf(b0, b1));
      if (!isFinite(b0) || Math.abs(b0) > 1e6) break;
    }
    var xl = [Math.min(B0 - 12, +$("r_gd_b0").value - 2), Math.max(B0 + 12, +$("r_gd_b0").value + 2)], yl = [Math.min(B1 - 12, +$("r_gd_b1").value - 2), Math.max(B1 + 12, +$("r_gd_b1").value + 2)];
    var xs = lin(xl[0], xl[1], 90), ys = lin(yl[0], yl[1], 90), F = costGrid(Cf, xs, ys);
    var p = U.Plot("r_ps_map", { w: 520, h: 440, xlim: xl, ylim: yl, xlabel: "β₀ (intercept)", ylabel: "β₁ (slope on standardized inactivity)", title: "Level curves of C(β) for the degree-1 model" });
    drawContours(p, xs, ys, F, Cf(B0, B1));
    p.line(P0, P1, { color: C.hold, width: 1.8 }); p.points(P0, P1, { color: C.hold, r: 2.2, opacity: 0.9 });
    p.marker(P0[0], P1[0], { color: "#f59e0b", r: 5 }); p.marker(B0, B1, { color: "#111", r: 5 });
    p.legend([{ label: "Least-squares solution", color: "#111", shape: "dot" }, { label: "Start", color: "#f59e0b", shape: "dot" }, { label: "Gradient descent path", color: C.hold }], "br");
    var finite = cost.filter(function (c) { return isFinite(c) && c < 1e8; });
    var q = U.Plot("r_ps_trace", { w: 520, h: 260, xlim: [0, cost.length - 1 || 1], ylim: [Math.max(0, Math.min.apply(null, finite) * 0.9), Math.min(Math.max.apply(null, finite), 2000) * 1.05], xlabel: "Step", ylabel: "C(β) (mean squared error)", title: "Cost at each step" });
    q.line(cost.map(function (_, i) { return i; }), cost, { color: C.hold }); q.hline(Cf(B0, B1), { color: "#111" });
    var last = P0.length - 1, dist = Math.sqrt(Math.pow(P0[last] - B0, 2) + Math.pow(P1[last] - B1, 2));
    $("r_ps_info").innerHTML = "Least-squares solution: β₀ = " + B0.toFixed(4) + ", β₁ = " + B1.toFixed(4) + ", C(β) = " + Cf(B0, B1).toFixed(4) +
      ".<br>After " + last + " steps with η = " + eta.toFixed(2) + ": β₀ = " + (isFinite(P0[last]) ? P0[last].toFixed(4) : "diverged") + ", β₁ = " + (isFinite(P1[last]) ? P1[last].toFixed(4) : "diverged") +
      ", distance to the solution " + (isFinite(dist) ? dist.toFixed(4) : "infinite") + ". " +
      (eta >= 1 ? "<b>With η ≥ 1 the steps overshoot the valley: the search oscillates or diverges.</b>" : eta > 0.8 ? "Large η: the steps overshoot and zig-zag before settling." : "");
  }
  function fillPairs() {
    var sel = $("r_ps_pair"), d = bench.optDeg, prev = sel.value; sel.innerHTML = "";
    var pairs = [];
    if (d === 1) pairs.push([0, 1]);
    else for (var i = 1; i <= d; i++) for (var j = i + 1; j <= d; j++) pairs.push([i, j]);
    pairs.forEach(function (pr) { var o = document.createElement("option"); o.value = pr.join(","); o.textContent = "β" + sub(pr[0]) + " and β" + sub(pr[1]); sel.appendChild(o); });
    if ([].some.call(sel.options, function (o) { return o.value === prev; })) sel.value = prev;
  }
  function sub(i) { return String(i).split("").map(function (c) { return "₀₁₂₃₄₅₆₇₈₉"[+c]; }).join(""); }
  // Cost over two coefficients (i, j; index 0 = intercept) with the others fixed at `fit`
  function pairCost(fitted, fit, i, j) {
    var tr = T.pick(rows, part.train), Z = fitted.tr.Z(tr), y = T.ys(tr, "obesity"), n = y.length;
    var full = [fit.b0].concat(fit.b), cols = Z.map(function (r) { return [1].concat(r); });
    var r0 = y.map(function (v, t) { var s = v; for (var k = 0; k < full.length; k++) if (k !== i && k !== j) s -= full[k] * cols[t][k]; return s; });
    var a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
    for (var t = 0; t < n; t++) { var u = cols[t][i], w = cols[t][j]; a += r0[t] * r0[t]; b += r0[t] * u; c += r0[t] * w; d += u * u; e += w * w; f += u * w; }
    a /= n; b /= n; c /= n; d /= n; e /= n; f /= n;
    return { fn: function (x, yv) { return a - 2 * x * b - 2 * yv * c + x * x * d + yv * yv * e + 2 * x * yv * f; }, bi: full[i], bj: full[j] };
  }
  function drawPolyMap() {
    var op = bench["poly" + bench.optDeg], pr = $("r_ps_pair").value.split(",").map(Number);
    var pc = pairCost(op.fitted, op.fitted.fit, pr[0], pr[1]);
    var span = Math.max(1.5, 1.6 * Math.max(Math.abs(pc.bi), Math.abs(pc.bj)));
    var xl = [Math.min(0, pc.bi) - span * 0.6, Math.max(0, pc.bi) + span * 0.6], yl = [Math.min(0, pc.bj) - span * 0.6, Math.max(0, pc.bj) + span * 0.6];
    if (pr[0] === 0) { xl = [pc.bi - 12, pc.bi + 12]; yl = [pc.bj - 12, pc.bj + 12]; }
    var xs = lin(xl[0], xl[1], 90), ys = lin(yl[0], yl[1], 90), F = costGrid(pc.fn, xs, ys);
    var p = U.Plot("r_ps_poly", { w: 900, h: 420, xlim: xl, ylim: yl, xlabel: "β" + sub(pr[0]), ylabel: "β" + sub(pr[1]), title: "Degree-" + bench.optDeg + " polynomial: C(β) over β" + sub(pr[0]) + " and β" + sub(pr[1]) + ", other coefficients held at their estimates" });
    drawContours(p, xs, ys, F, pc.fn(pc.bi, pc.bj));
    p.marker(pc.bi, pc.bj, { color: "#111" });
    if (pr[0] !== 0) { p.hline(0, { color: "#9ca3af", dash: "" }); p.vline(0, { color: "#9ca3af", dash: "" }); }
    p.legend([{ label: "Least-squares solution (" + pc.bi.toFixed(3) + ", " + pc.bj.toFixed(3) + ")", color: "#111", shape: "dot" }], "br");
  }

  // ---------------- Part 4 ----------------
  var TS = { model: "poly", pen: "ridge", idx: null };
  function computeTuning() {
    var ms = T.regModels(cfg());
    var op = ms[bench.optDeg - 1];
    tune = {
      poly: { ridge: T.tunePenalized(op, rows, partTune, "ridge"), lasso: T.tunePenalized(op, rows, partTune, "lasso") },
      lin: { ridge: T.tunePenalized(ms[5], rows, partTune, "ridge"), lasso: T.tunePenalized(ms[5], rows, partTune, "lasso") },
      spline: T.tuneSetting(function (m) { return T.regModels({ knots: m, kReg: S.kReg, kCls: 15 })[4]; }, [1, 2, 3, 4, 5], rows, partTune),
      knn: T.tuneKnnReg(rows, partTune)
    };
    tune.benchTune = partTune === part ? bench : T.regBenchmark(rows, partTune, cfg());
  }
  function part4() {
    U.segOn("rt_model", function (v) { TS.model = v; TS.idx = null; drawPart4(); });
    U.segOn("rt_pen", function (v) { TS.pen = v; TS.idx = null; drawPart4(); });
    $("rt_slider").oninput = function () { TS.idx = +$("rt_slider").value; drawPart4(); };
    $("rt_reset").onclick = function () { TS = { model: "poly", pen: "ridge", idx: null }; U.segSet("rt_model", "poly"); U.segSet("rt_pen", "ridge"); drawPart4(); };
  }
  function lamX(l) { return l === 0 ? 1e-5 : l; }
  var LXF = function (v) { return v <= 1.0001e-5 ? "0" : "1e" + Math.round(Math.log10(v)); };
  function drawPart4() {
    if (!tune) return;
    var m = TS.model, penal = (m === "poly" || m === "lin");
    $("rt_pen_wrap").style.display = penal ? "" : "none";
    var sl = $("rt_slider");
    if (m === "knn" && TS.pen === "lasso") { /* irrelevant */ }
    var info = "", note = "";
    if (S.K === "n") note = "Leave-one-out is selected in Part 3. Tuning uses K = 10 folds on the same training partition, because leave-one-out tuning would take minutes in a browser.";
    if (penal) {
      var t = tune[m][TS.pen]; sl.min = 0; sl.max = T.LAMBDAS.length - 1; if (TS.idx === null) TS.idx = t.best; sl.value = TS.idx;
      $("rt_slider_label").textContent = "λ"; $("rt_slider_v").textContent = U.fmtLam(T.LAMBDAS[TS.idx]);
      var lx = T.LAMBDAS.map(lamX);
      var p = U.Plot("rt_err", { w: 520, h: 320, xlim: [1e-5, 100], xlog: true, xfmt: LXF, xticks: [1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1, 10, 100], ylim: U.extent([t.ins, t.cv, t.hold], 0.15), xlabel: "λ (log scale; leftmost point is λ = 0)", ylabel: "RMSE (percentage points)", title: (TS.pen === "ridge" ? "Ridge" : "Lasso") + ": error against λ" });
      p.line(lx, t.ins, { color: C.ins }); p.line(lx, t.cv, { color: C.cv }); p.line(lx, t.hold, { color: C.holdErr, dash: "6 4", width: 1.4 });
      p.vline(lamX(T.LAMBDAS[t.best]), { color: "#111", dash: "" }); p.vline(lamX(T.LAMBDAS[TS.idx]), { color: "#f59e0b" });
      p.legend([{ label: "Expected in-sample", color: C.ins }, { label: "Cross-validated", color: C.cv }, { label: "Holdout (reported, not used)", color: C.holdErr, dash: "6 4" }, { label: "Tuned λ", color: "#111" }, { label: "Slider λ", color: "#f59e0b", dash: "4 3" }], "tl");
      var nb = t.path[0].b.length, names = m === "poly" ? FEAT.poly.slice(0, nb) : FEAT.lin, all = [];
      t.path.forEach(function (f) { all = all.concat(f.b); });
      var q = U.Plot("rt_path", { w: 520, h: 320, xlim: [1e-5, 100], xlog: true, xfmt: LXF, xticks: [1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1, 10, 100], ylim: U.extent([all], 0.08), xlabel: "λ (log scale)", ylabel: "Coefficient (standardized features)", title: "Coefficient paths" });
      var pal = ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
      for (var j = 0; j < nb; j++) q.line(lx, t.path.map(function (f) { return f.b[j]; }), { color: pal[j % pal.length], width: 2 });
      q.hline(0, { color: "#9ca3af", dash: "" }); q.vline(lamX(T.LAMBDAS[TS.idx]), { color: "#f59e0b" });
      q.legend(names.map(function (n, j) { return { label: "β" + sub(j + 1) + " " + n, color: pal[j % pal.length] }; }), "tr");
      var cur = t.path[TS.idx], zeros = cur.b.filter(function (b) { return b === 0; }).length;
      if (m === "poly") drawRegFit(t, cur); else drawRegPva(t, cur);
      if (m === "poly") drawConstraint(t, cur); else $("rt_map").innerHTML = "<p class='note' style='padding:20px'>The parameter-space map belongs to the bivariate models: the multivariate model has 8 penalized coefficients, which cannot be drawn on one plane. Watch the coefficient paths instead: lasso sets some exactly to zero.</p>";
      info = "At λ = " + U.fmtLam(T.LAMBDAS[TS.idx]) + ": expected in-sample RMSE " + U.fmt(t.ins[TS.idx], 4) + ", cross-validated RMSE " + U.fmt(t.cv[TS.idx], 4) + ", holdout RMSE " + U.fmt(t.hold[TS.idx], 4) +
        (TS.pen === "lasso" ? ". Coefficients set exactly to zero: " + zeros + " of " + nb : "") + ". Tuned λ (lowest cross-validated RMSE): " + U.fmtLam(T.LAMBDAS[t.best]) + ".";
    } else {
      var tt = tune[m], grid = tt.grid; sl.min = 0; sl.max = grid.length - 1; if (TS.idx === null) TS.idx = tt.best; sl.value = TS.idx;
      $("rt_slider_label").textContent = m === "spline" ? "Interior knots" : "Neighbors k"; $("rt_slider_v").textContent = grid[TS.idx];
      var p2 = U.Plot("rt_err", { w: 520, h: 320, xlim: m === "spline" ? [0.8, 5.2] : [0.8, 110], xlog: m === "knn", xticks: m === "spline" ? [1, 2, 3, 4, 5] : [1, 2, 5, 10, 20, 50, 100], xfmt: function (v) { return String(v); },
        ylim: U.extent([tt.ins, tt.cv, tt.hold], 0.12), xlabel: m === "spline" ? "Number of interior knots (fewer = more regularized)" : "k (log scale; more neighbors = more regularized)", ylabel: "RMSE (percentage points)", title: "Error against the tuning setting" });
      p2.line(grid, tt.ins, { color: C.ins }); p2.points(grid, tt.ins, { color: C.ins, r: 3, opacity: 1 });
      p2.line(grid, tt.cv, { color: C.cv }); p2.points(grid, tt.cv, { color: C.cv, r: 3, opacity: 1 });
      p2.line(grid, tt.hold, { color: C.holdErr, dash: "6 4", width: 1.4 });
      p2.vline(grid[tt.best], { color: "#111", dash: "" }); p2.vline(grid[TS.idx], { color: "#f59e0b" });
      p2.legend([{ label: "Expected in-sample", color: C.ins }, { label: "Cross-validated", color: C.cv }, { label: "Holdout (reported, not used)", color: C.holdErr, dash: "6 4" }, { label: "Tuned value", color: "#111" }], m === "knn" ? "br" : "tr");
      $("rt_path").innerHTML = "<p class='note' style='padding:20px'>" + (m === "spline" ? "The spline has no coefficient penalty here: its flexibility is controlled by the number of knots. Coefficient paths apply to the penalized models (optimal polynomial and linear multivariate)." : "kNN has no coefficients, so there are no coefficient paths or penalties. Its flexibility is controlled by k: with k = 1 each prediction copies one county (low bias, high variance); with large k predictions average many counties (more bias, less variance).") + "</p>";
      $("rt_map").innerHTML = "";
      if (m === "spline") {
        var mod = T.regModels({ knots: grid[TS.idx], kReg: S.kReg, kCls: 15 })[4], f = T.fitModel(mod, T.pick(rows, partTune.train));
        drawRegCurve(f, "Spline with " + grid[TS.idx] + " interior knots", C.spline, f.tr.knotsRaw);
      } else {
        var mk = { id: "knn", label: "kNN", design: T.regKnnDesign(), kind: "knn", k: grid[TS.idx], y: "obesity" };
        drawPva("rt_fit", null, C.knn, T.fitModel(mk, T.pick(rows, partTune.train)), "kNN with k = " + grid[TS.idx]);
      }
      info = "At " + (m === "spline" ? grid[TS.idx] + " interior knots" : "k = " + grid[TS.idx]) + ": expected in-sample RMSE " + U.fmt(tt.ins[TS.idx], 4) + ", cross-validated RMSE " + U.fmt(tt.cv[TS.idx], 4) +
        ", holdout RMSE " + U.fmt(tt.hold[TS.idx], 4) + ". Tuned value (lowest cross-validated RMSE): " + grid[tt.best] + ".";
    }
    $("rt_note").textContent = note; $("rt_info").textContent = info;
    drawSummary();
  }
  function drawRegCurve(fitted, title, color, knots, base) {
    var x = col("inactivity"), xs = xgrid(200);
    var p = U.Plot("rt_fit", { w: 520, h: 360, xlim: U.extent([x]), ylim: U.extent([yAll]), xlabel: LAB.inactivity, ylabel: LAB.obesity, title: title });
    p.points(partTune.train.map(function (i) { return x[i]; }), partTune.train.map(function (i) { return yAll[i]; }), { color: C.train, r: 1.8, opacity: 0.3 });
    p.points(partTune.hold.map(function (i) { return x[i]; }), partTune.hold.map(function (i) { return yAll[i]; }), { color: C.hold, r: 2.2, opacity: 0.4, shape: "tri" });
    if (knots) knots.forEach(function (k, i, a) { if (i > 0 && i < a.length - 1) p.vline(k, { color: C.spline }); });
    if (base) p.line(xs, T.predictModel(base, xs.map(function (v) { return { inactivity: v }; })), { color: "#111", dash: "6 4", width: 1.5 });
    p.line(xs, T.predictModel(fitted, xs.map(function (v) { return { inactivity: v }; })), { color: color, width: 3 });
    p.legend([{ label: "Current fit", color: color }].concat(base ? [{ label: "Unregularized (λ = 0)", color: "#111", dash: "6 4" }] : []), "br");
  }
  function drawRegFit(t, cur) {
    var fitted = { tr: t.design, fit: cur, model: { kind: "ols" } }, base = { tr: t.design, fit: t.path[0], model: { kind: "ols" } };
    drawRegCurve(fitted, "Degree-" + bench.optDeg + " polynomial at λ = " + U.fmtLam(T.LAMBDAS[TS.idx]), C.poly[bench.optDeg - 1], null, base);
  }
  function drawRegPva(t, cur) {
    drawPva("rt_fit", null, C.lin, { tr: t.design, fit: cur, model: { kind: "ols" } }, "Linear multivariate at λ = " + U.fmtLam(T.LAMBDAS[TS.idx]));
  }
  function drawConstraint(t, cur) {
    var pr = $("r_ps_pair").value.split(",").map(Number), fitted = { tr: t.design };
    var pc = pairCost(fitted, cur, pr[0], pr[1]), ols = [t.path[0].b0].concat(t.path[0].b);
    var pathI = t.path.map(function (f) { return [f.b0].concat(f.b)[pr[0]]; }), pathJ = t.path.map(function (f) { return [f.b0].concat(f.b)[pr[1]]; });
    var span = Math.max(1.5, 1.6 * Math.max(Math.abs(ols[pr[0]]), Math.abs(ols[pr[1]])));
    var xl = [Math.min(0, ols[pr[0]]) - span * 0.6, Math.max(0, ols[pr[0]]) + span * 0.6], yl = [Math.min(0, ols[pr[1]]) - span * 0.6, Math.max(0, ols[pr[1]]) + span * 0.6];
    if (pr[0] === 0) { xl = [ols[0] - 12, ols[0] + 12]; yl = [ols[1] - 12, ols[1] + 12]; }
    var xs = lin(xl[0], xl[1], 90), ys = lin(yl[0], yl[1], 90), F = costGrid(pc.fn, xs, ys);
    var p = U.Plot("rt_map", { w: 520, h: 420, xlim: xl, ylim: yl, xlabel: "β" + sub(pr[0]), ylabel: "β" + sub(pr[1]), title: (TS.pen === "ridge" ? "Ridge circle" : "Lasso diamond") + " on the parameter space (pair chosen in Part 3)" });
    drawContours(p, xs, ys, F, pc.fn(pc.bi, pc.bj));
    if (pr[0] === 0) { // degree 1: only the slope is penalized, so the region is a band |β1| <= t
      var tb = Math.abs(pc.bj); p.rect(xl[0], -tb, xl[1], tb, { fill: "#f59e0b", "fill-opacity": 0.15, stroke: "#d97706" });
    } else if (TS.pen === "ridge") {
      var rr = Math.sqrt(pc.bi * pc.bi + pc.bj * pc.bj), d = "";
      for (var a = 0; a <= 64; a++) { var th = 2 * Math.PI * a / 64; d += (a ? "L" : "M") + p.x(rr * Math.cos(th)).toFixed(1) + " " + p.y(rr * Math.sin(th)).toFixed(1); }
      p.path(d + "Z", { fill: "#f59e0b", "fill-opacity": 0.18, stroke: "#d97706", "stroke-width": 1.5 });
    } else {
      var tt = Math.abs(pc.bi) + Math.abs(pc.bj);
      p.path("M" + p.x(tt) + " " + p.y(0) + "L" + p.x(0) + " " + p.y(tt) + "L" + p.x(-tt) + " " + p.y(0) + "L" + p.x(0) + " " + p.y(-tt) + "Z", { fill: "#f59e0b", "fill-opacity": 0.18, stroke: "#d97706", "stroke-width": 1.5 });
    }
    p.line(pathI, pathJ, { color: "#111", dash: "4 3", width: 1.3 });
    p.marker(ols[pr[0]], ols[pr[1]], { color: "#fff", stroke: "#111" }); p.marker(pc.bi, pc.bj, { color: "#d97706" });
    p.legend([{ label: "Unregularized solution", color: "#9ca3af", shape: "dot" }, { label: "Regularized solution at slider λ", color: "#d97706", shape: "dot" }, { label: "Path of the solution as λ grows", color: "#111", dash: "4 3" }], "br");
  }
  function improved(before, after) { var d = after - before; return Math.abs(d) < 1e-9 ? "No change" : d < 0 ? "Yes (" + d.toFixed(4) + ")" : "No (+" + d.toFixed(4) + ")"; }
  function drawSummary() {
    var bt = tune.benchTune, od = bench.optDeg, rowsT = [];
    [["poly", "Optimal polynomial (degree " + od + ")", "poly" + od], ["lin", "Multivariate, linear", "lin"]].forEach(function (a, ai) {
      ["ridge", "lasso"].forEach(function (pen) {
        var t = tune[a[0]][pen];
        rowsT.push([a[1], (pen === "ridge" ? "Ridge" : "Lasso") + " penalty λ", U.fmtLam(T.LAMBDAS[t.best]), U.fmt(t.hold[0], 4), U.fmt(t.hold[t.best], 4), improved(t.hold[0], t.hold[t.best])]);
      });
      if (ai === 0) { var s = tune.spline; rowsT.push(["Spline", "Number of interior knots (default " + S.knots + ")", s.grid[s.best], U.fmt(bt.spline.hold, 4), U.fmt(s.hold[s.best], 4), improved(bt.spline.hold, s.hold[s.best])]); }
    });
    var kk = tune.knn; rowsT.push(["Multivariate, kNN", "Number of neighbors k (default " + S.kReg + ")", kk.grid[kk.best], U.fmt(bt.knn.hold, 4), U.fmt(kk.hold[kk.best], 4), improved(bt.knn.hold, kk.hold[kk.best])]);
    U.table("rt_summary", ["Model", "What was tuned or regularized", "Tuned value", "Holdout RMSE before", "Holdout RMSE after", "Improved?"], rowsT);
    // ranking by cross-validated error before and after (best tuned option per model)
    var before = { "Optimal polynomial": bt["poly" + od].cv, "Spline": bt.spline.cv, "Linear multivariate": bt.lin.cv, "kNN": bt.knn.cv };
    var after = { "Optimal polynomial": Math.min(tune.poly.ridge.cv[tune.poly.ridge.best], tune.poly.lasso.cv[tune.poly.lasso.best]), "Spline": tune.spline.cv[tune.spline.best],
      "Linear multivariate": Math.min(tune.lin.ridge.cv[tune.lin.ridge.best], tune.lin.lasso.cv[tune.lin.lasso.best]), "kNN": tune.knn.cv[tune.knn.best] };
    function rank(o) { return Object.keys(o).sort(function (a, b) { return o[a] - o[b]; }); }
    var rb = rank(before), ra = rank(after);
    $("rt_rank").innerHTML = "Ranking by cross-validated RMSE before tuning: " + rb.join(" &lt; ") + ". After tuning: " + ra.join(" &lt; ") + ". " +
      (rb.join() === ra.join() ? "<b>The ranking did not change.</b>" : "<b>The ranking changed.</b>");
  }

  function init() { part1(); part2(); part3(); part4(); recompute(); }
  return { init: init, state: function () { return S; }, part: function () { return part; }, bench: function () { return bench; }, tune: function () { return tune; } };
})();
