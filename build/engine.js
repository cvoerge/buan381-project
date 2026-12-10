/* ===== Numeric engine: BUAN/ECON 381 GLP-1 activity =====
   Everything is estimated here, live, from the embedded data.
   Conventions (mirrored exactly in replication.py and replication.R):
   - Inputs are standardized with the mean and sample SD (n-1) of the rows a model is trained on.
   - Regression cost C(b) = mean squared error; classification cost = mean cross-entropy.
   - Ridge adds lambda * sum(b_j^2); lasso adds lambda * sum(|b_j|); the intercept is never penalized.
*/
var E = (function () {
  "use strict";

  // ---------- random numbers, partition, folds ----------
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Returns {train:[idx...], hold:[idx...], fold: Int32Array(n) (-1 for holdout)}
  function partition(n, seed, trainShare, K) {
    var rng = mulberry32(seed), perm = [], i, j, t;
    for (i = 0; i < n; i++) perm.push(i);
    for (i = n - 1; i > 0; i--) { j = Math.floor(rng() * (i + 1)); t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    var nTrain = Math.round(trainShare * n);
    var fold = new Int32Array(n).fill(-1);
    var kk = Math.min(K, nTrain);
    for (i = 0; i < nTrain; i++) fold[perm[i]] = i % kk;
    var train = perm.slice(0, nTrain).sort(function (a, b) { return a - b; });
    var hold = perm.slice(nTrain).sort(function (a, b) { return a - b; });
    return { train: train, hold: hold, fold: fold, K: kk };
  }

  // ---------- basic statistics ----------
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function sd(a) { var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); }
  function quantile7(sorted, p) {
    var h = (sorted.length - 1) * p, lo = Math.floor(h), hi = Math.min(lo + 1, sorted.length - 1);
    return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
  }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return quantile7(s, 0.5); }
  function corr(a, b) {
    var ma = mean(a), mb = mean(b), sab = 0, saa = 0, sbb = 0;
    for (var i = 0; i < a.length; i++) { var da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
    return sab / Math.sqrt(saa * sbb);
  }

  // ---------- linear algebra ----------
  function solve(A, b) { // Gaussian elimination with partial pivoting; A is array of rows (copied)
    var n = b.length, M = A.map(function (r, i) { return r.slice().concat([b[i]]); }), i, j, k;
    for (k = 0; k < n; k++) {
      var p = k, mx = Math.abs(M[k][k]);
      for (i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > mx) { mx = Math.abs(M[i][k]); p = i; }
      var tmp = M[k]; M[k] = M[p]; M[p] = tmp;
      for (i = k + 1; i < n; i++) {
        var f = M[i][k] / M[k][k];
        if (f !== 0) for (j = k; j <= n; j++) M[i][j] -= f * M[k][j];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) { var s = M[i][n]; for (j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }

  // ---------- standardization ----------
  // F: array of rows (raw features, no intercept). Returns {mu, sig}
  function stdFit(F) {
    var p = F[0].length, n = F.length, mu = [], sig = [], j, i;
    for (j = 0; j < p; j++) {
      var col = new Array(n); for (i = 0; i < n; i++) col[i] = F[i][j];
      var m = mean(col), s = sd(col); mu.push(m); sig.push(s > 0 ? s : 1);
    }
    return { mu: mu, sig: sig };
  }
  function stdApply(F, st) { return F.map(function (r) { return r.map(function (v, j) { return (v - st.mu[j]) / st.sig[j]; }); }); }

  // ---------- least squares, ridge, lasso (Z standardized, no intercept column) ----------
  // Minimizes (1/n) sum (y - b0 - Z b)^2 + lambda * penalty(b)
  function ridgeFit(Z, y, lambda) {
    var n = Z.length, p = Z[0].length, ybar = mean(y), A = [], c = [], i, j, k;
    var zbar = new Array(p).fill(0);
    for (i = 0; i < n; i++) for (j = 0; j < p; j++) zbar[j] += Z[i][j] / n;
    for (j = 0; j < p; j++) { A.push(new Array(p).fill(0)); c.push(0); }
    for (i = 0; i < n; i++) {
      var yi = y[i] - ybar;
      for (j = 0; j < p; j++) {
        var zij = Z[i][j] - zbar[j]; c[j] += zij * yi / n;
        for (k = j; k < p; k++) A[j][k] += zij * (Z[i][k] - zbar[k]) / n;
      }
    }
    for (j = 0; j < p; j++) { for (k = 0; k < j; k++) A[j][k] = A[k][j]; A[j][j] += lambda; }
    var b = solve(A, c), b0 = ybar;
    for (j = 0; j < p; j++) b0 -= b[j] * zbar[j];
    return { b0: b0, b: b };
  }
  function soft(x, t) { return x > t ? x - t : (x < -t ? x + t : 0); }
  function lassoFit(Z, y, lambda, warm) {
    if (lambda === 0) return ridgeFit(Z, y, 0);
    var n = Z.length, p = Z[0].length, i, j, it;
    var zbar = new Array(p).fill(0), ybar = mean(y);
    for (i = 0; i < n; i++) for (j = 0; j < p; j++) zbar[j] += Z[i][j] / n;
    var X = Z.map(function (r) { return r.map(function (v, j) { return v - zbar[j]; }); });
    var a = new Array(p).fill(0);
    for (i = 0; i < n; i++) for (j = 0; j < p; j++) a[j] += X[i][j] * X[i][j] / n;
    var b = warm ? warm.slice() : new Array(p).fill(0);
    var r = new Array(n);
    for (i = 0; i < n; i++) { var s = y[i] - ybar; for (j = 0; j < p; j++) s -= X[i][j] * b[j]; r[i] = s; }
    for (it = 0; it < 100000; it++) {
      var maxd = 0;
      for (j = 0; j < p; j++) {
        var rho = 0; for (i = 0; i < n; i++) rho += X[i][j] * (r[i] + X[i][j] * b[j]);
        rho /= n;
        var nb = soft(rho, lambda / 2) / a[j], d = nb - b[j];
        if (d !== 0) { for (i = 0; i < n; i++) r[i] -= X[i][j] * d; b[j] = nb; }
        if (Math.abs(d) > maxd) maxd = Math.abs(d);
      }
      if (maxd < 1e-12) break;
    }
    var b0 = ybar; for (j = 0; j < p; j++) b0 -= b[j] * zbar[j];
    return { b0: b0, b: b, iters: it + 1 };
  }
  function predictLin(Z, fit) { return Z.map(function (r) { var s = fit.b0; for (var j = 0; j < r.length; j++) s += fit.b[j] * r[j]; return s; }); }
  function rmse(yhat, y) { var s = 0; for (var i = 0; i < y.length; i++) s += (yhat[i] - y[i]) * (yhat[i] - y[i]); return Math.sqrt(s / y.length); }

  // ---------- natural cubic spline basis (ESL eq. 5.4-5.5) ----------
  function nsBasis(z, knots) { // knots: all knots incl. boundary, ascending; returns K-1 columns (no intercept)
    var K = knots.length, xK = knots[K - 1], xK1 = knots[K - 2];
    function d(k, x) { var a = Math.max(0, x - knots[k]), c = Math.max(0, x - xK); return (a * a * a - c * c * c) / (xK - knots[k]); }
    var row = [z];
    var dK1 = d(K - 2, z);
    for (var k = 0; k < K - 2; k++) row.push(d(k, z) - dK1);
    return row;
  }
  function splineKnots(ztrain, nInterior) {
    var s = ztrain.slice().sort(function (a, b) { return a - b; }), kn = [s[0]];
    for (var k = 1; k <= nInterior; k++) kn.push(quantile7(s, k / (nInterior + 1)));
    kn.push(s[s.length - 1]);
    return kn;
  }

  // ---------- k-nearest neighbors ----------
  // Returns for each query row the training indices sorted by (distance, index)
  function knnOrder(Xtr, Xq, kmax) {
    // Keeps a sorted buffer of the kmax nearest; scanning rows in index order and inserting only when
    // strictly closer keeps ties in index order, which is the tie rule the replication scripts use.
    var out = [], kk = Math.min(kmax, Xtr.length), p = Xtr[0].length;
    var bd = new Float64Array(kk), bi = new Int32Array(kk);
    for (var q = 0; q < Xq.length; q++) {
      var b = Xq[q], cnt = 0;
      for (var i = 0; i < Xtr.length; i++) {
        var s = 0, a = Xtr[i];
        for (var j = 0; j < p; j++) { var t = a[j] - b[j]; s += t * t; }
        if (cnt < kk || s < bd[cnt - 1]) {
          var pos = cnt < kk ? cnt : kk - 1;
          while (pos > 0 && bd[pos - 1] > s) { if (pos < kk) { bd[pos] = bd[pos - 1]; bi[pos] = bi[pos - 1]; } pos--; }
          bd[pos] = s; bi[pos] = i;
          if (cnt < kk) cnt++;
        }
      }
      out.push(Int32Array.from(bi.subarray(0, kk)));
    }
    return out;
  }
  function knnPredict(order, ytr, k) {
    return order.map(function (o) { var s = 0; for (var i = 0; i < k; i++) s += ytr[o[i]]; return s / k; });
  }

  // ---------- normal distribution (Hart 1968 double-precision algorithm) ----------
  function pnorm(x) {
    var XAbs = Math.abs(x), c, b, e;
    if (XAbs > 37) c = 0;
    else {
      e = Math.exp(-XAbs * XAbs / 2);
      if (XAbs < 7.07106781186547) {
        b = 3.52624965998911E-02 * XAbs + 0.700383064443688; b = b * XAbs + 6.37396220353165; b = b * XAbs + 33.912866078383;
        b = b * XAbs + 112.079291497871; b = b * XAbs + 221.213596169931; b = b * XAbs + 220.206867912376; c = e * b;
        b = 8.83883476483184E-02 * XAbs + 1.75566716318264; b = b * XAbs + 16.064177579207; b = b * XAbs + 86.7807322029461;
        b = b * XAbs + 296.564248779674; b = b * XAbs + 637.333633378831; b = b * XAbs + 793.826512519948; b = b * XAbs + 440.413735824752;
        c = c / b;
      } else { b = XAbs + 0.65; b = XAbs + 4 / b; b = XAbs + 3 / b; b = XAbs + 2 / b; b = XAbs + 1 / b; c = e / b / 2.506628274631; }
    }
    return x > 0 ? 1 - c : c;
  }
  function dnorm(x) { return Math.exp(-x * x / 2) / 2.5066282746310002; }

  // ---------- binary models: logit and probit, plain / ridge / lasso ----------
  // Minimizes mean cross-entropy + lambda * penalty(b). Z standardized, no intercept column.
  function linkFns(link) {
    if (link === "logit") return {
      p: function (eta) { return 1 / (1 + Math.exp(-eta)); },
      // working weight and working-response slope for Newton / Fisher scoring
      wz: function (eta, y) { var p = 1 / (1 + Math.exp(-eta)); var w = Math.max(p * (1 - p), 1e-12); return [w, (y - p) / w]; }
    };
    return {
      p: function (eta) { return pnorm(eta); },
      wz: function (eta, y) {
        var P = pnorm(eta), Q = pnorm(-eta), f = dnorm(eta), w = Math.max(f * f / Math.max(P * Q, 1e-300), 1e-12);
        return [w, (y - P) / Math.max(f, 1e-300)];
      }
    };
  }
  function crossEntropy(eta, y, link) {
    var s = 0;
    for (var i = 0; i < y.length; i++) {
      var lp, lq;
      if (link === "logit") { lp = -Math.log1p(Math.exp(-eta[i])); lq = -Math.log1p(Math.exp(eta[i])); if (!isFinite(lp)) lp = eta[i]; if (!isFinite(lq)) lq = -eta[i]; }
      else { lp = Math.log(Math.max(pnorm(eta[i]), 1e-300)); lq = Math.log(Math.max(pnorm(-eta[i]), 1e-300)); }
      s -= y[i] * lp + (1 - y[i]) * lq;
    }
    return s / y.length;
  }
  // penalty: "none" | "ridge" | "lasso". Uses IRLS (Newton for logit, Fisher scoring for probit);
  // for lasso each IRLS step is solved by coordinate descent. Returns {b0, b, iters}.
  function binFit(Z, y, link, penalty, lambda, warm) {
    var n = Z.length, p = Z[0].length, L = linkFns(link), i, j, k, it;
    var b0 = warm ? warm.b0 : 0, b = warm ? warm.b.slice() : new Array(p).fill(0);
    if (!warm) { var ym = mean(y); ym = Math.min(Math.max(ym, 1e-6), 1 - 1e-6); b0 = link === "logit" ? Math.log(ym / (1 - ym)) : qnormApprox(ym); }
    var lam = penalty === "none" ? 0 : lambda;
    for (it = 0; it < 500; it++) {
      var w = new Array(n), zr = new Array(n), eta = new Array(n);
      for (i = 0; i < n; i++) { var s = b0; for (j = 0; j < p; j++) s += Z[i][j] * b[j]; eta[i] = s; var t = L.wz(s, y[i]); w[i] = t[0]; zr[i] = s + t[1]; }
      var nb0, nb;
      if (penalty !== "lasso" || lam === 0) {
        // weighted least squares with ridge term: minimize (1/2n) sum w (zr - b0 - Zb)^2 + lam * sum b^2
        var q = p + 1, A = [], c = [];
        for (j = 0; j < q; j++) { A.push(new Array(q).fill(0)); c.push(0); }
        for (i = 0; i < n; i++) {
          var row = [1].concat(Z[i]);
          for (j = 0; j < q; j++) { c[j] += w[i] * row[j] * zr[i] / n; for (k = j; k < q; k++) A[j][k] += w[i] * row[j] * row[k] / n; }
        }
        for (j = 0; j < q; j++) for (k = 0; k < j; k++) A[j][k] = A[k][j];
        for (j = 1; j < q; j++) A[j][j] += 2 * lam;
        var sol = solve(A, c); nb0 = sol[0]; nb = sol.slice(1);
      } else {
        nb0 = b0; nb = b.slice();
        var r = new Array(n), sw = 0;
        for (i = 0; i < n; i++) { var s2 = nb0; for (j = 0; j < p; j++) s2 += Z[i][j] * nb[j]; r[i] = zr[i] - s2; sw += w[i]; }
        var aj = new Array(p).fill(0);
        for (i = 0; i < n; i++) for (j = 0; j < p; j++) aj[j] += w[i] * Z[i][j] * Z[i][j] / n;
        for (var cd = 0; cd < 100000; cd++) {
          var md = 0;
          var d0 = 0; for (i = 0; i < n; i++) d0 += w[i] * r[i]; d0 /= sw;
          if (d0 !== 0) { for (i = 0; i < n; i++) r[i] -= d0; nb0 += d0; }
          md = Math.abs(d0);
          for (j = 0; j < p; j++) {
            var rho = 0; for (i = 0; i < n; i++) rho += w[i] * Z[i][j] * (r[i] + Z[i][j] * nb[j]);
            rho /= n;
            var v = soft(rho, lam) / aj[j], d = v - nb[j];
            if (d !== 0) { for (i = 0; i < n; i++) r[i] -= Z[i][j] * d; nb[j] = v; }
            if (Math.abs(d) > md) md = Math.abs(d);
          }
          if (md < 1e-13) break;
        }
      }
      var change = Math.abs(nb0 - b0);
      for (j = 0; j < p; j++) change = Math.max(change, Math.abs(nb[j] - b[j]));
      b0 = nb0; b = nb;
      if (change < 1e-10) break;
    }
    return { b0: b0, b: b, iters: it + 1, link: link };
  }
  function qnormApprox(p) { // only used for a starting value
    var lo = -10, hi = 10; for (var i = 0; i < 100; i++) { var m = (lo + hi) / 2; if (pnorm(m) < p) lo = m; else hi = m; } return (lo + hi) / 2;
  }
  function binProb(Z, fit) {
    var L = linkFns(fit.link);
    return Z.map(function (r) { var s = fit.b0; for (var j = 0; j < r.length; j++) s += fit.b[j] * r[j]; return L.p(s); });
  }
  function linPred(Z, fit) { return predictLin(Z, fit); }

  // ---------- classification metrics ----------
  function accuracy(score, y, thr) { var c = 0; for (var i = 0; i < y.length; i++) if ((score[i] >= thr ? 1 : 0) === y[i]) c++; return c / y.length; }
  function confusion(score, y, thr) {
    var tp = 0, fp = 0, tn = 0, fn = 0;
    for (var i = 0; i < y.length; i++) { var p = score[i] >= thr ? 1 : 0; if (p === 1 && y[i] === 1) tp++; else if (p === 1) fp++; else if (y[i] === 1) fn++; else tn++; }
    return { tp: tp, fp: fp, tn: tn, fn: fn };
  }
  function auc(score, y) { // Mann-Whitney with average ranks for ties
    var n = y.length, idx = [], i;
    for (i = 0; i < n; i++) idx.push(i);
    idx.sort(function (a, b) { return score[a] - score[b]; });
    var rank = new Array(n);
    i = 0;
    while (i < n) { var j = i; while (j + 1 < n && score[idx[j + 1]] === score[idx[i]]) j++; var r = (i + j) / 2 + 1; for (var k = i; k <= j; k++) rank[idx[k]] = r; i = j + 1; }
    var n1 = 0, sr = 0; for (i = 0; i < n; i++) if (y[i] === 1) { n1++; sr += rank[i]; }
    var n0 = n - n1;
    return (sr - n1 * (n1 + 1) / 2) / (n1 * n0);
  }
  function roc(score, y) { // points (fpr, tpr) as the threshold falls through every distinct score
    var idx = y.map(function (_, i) { return i; }).sort(function (a, b) { return score[b] - score[a]; });
    var P = 0, N = 0; y.forEach(function (v) { if (v === 1) P++; else N++; });
    var pts = [[0, 0]], tp = 0, fp = 0, i = 0;
    while (i < idx.length) {
      var s = score[idx[i]];
      while (i < idx.length && score[idx[i]] === s) { if (y[idx[i]] === 1) tp++; else fp++; i++; }
      pts.push([fp / N, tp / P]);
    }
    return pts;
  }

  return {
    mulberry32: mulberry32, partition: partition, mean: mean, sd: sd, median: median, quantile7: quantile7, corr: corr,
    solve: solve, stdFit: stdFit, stdApply: stdApply, ridgeFit: ridgeFit, lassoFit: lassoFit, predictLin: predictLin,
    rmse: rmse, nsBasis: nsBasis, splineKnots: splineKnots, knnOrder: knnOrder, knnPredict: knnPredict,
    pnorm: pnorm, dnorm: dnorm, binFit: binFit, binProb: binProb, linPred: linPred, crossEntropy: crossEntropy,
    accuracy: accuracy, confusion: confusion, auc: auc, roc: roc
  };
})();
if (typeof module !== "undefined") module.exports = E;
