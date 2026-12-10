/* ===== Shared UI helpers: SVG charts, formatting, controls ===== */
var U = (function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var COL = { train: "#1E3A8A", hold: "#C8372D", cv: "#C8372D", ins: "#1E3A8A", holdErr: "#6D28D9",
    poly: ["#0E7C7B", "#6D28D9", "#B45309", "#2E7D32"], spline: "#BE185D", lin: "#2E7D32", knn: "#B45309",
    lpm: "#0E7C7B", logit: "#6D28D9", probit: "#B45309", knnC: "#BE185D", c0: "#1E3A8A", c1: "#C8372D", grid: "#EAEEEC", axis: "#D9DFDD" };

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function $(id) { return document.getElementById(id); }
  function fmt(v, d) { if (v === null || v === undefined || isNaN(v)) return "n/a"; d = d === undefined ? 3 : d; return Number(v).toFixed(d); }
  function sig(v, s) { if (!isFinite(v)) return String(v); if (v === 0) return "0"; return Number(v).toPrecision(s || 4); }
  function fmtLam(l) { return l === 0 ? "0" : (l < 0.01 || l >= 100 ? l.toExponential(2) : l.toPrecision(3)); }

  function niceTicks(lo, hi, n) {
    if (hi === lo) { hi = lo + 1; }
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = n / span * step;
    if (err <= 0.15) step *= 10; else if (err <= 0.35) step *= 5; else if (err <= 0.75) step *= 2;
    var t = [], s = Math.ceil(lo / step) * step;
    for (var v = s; v <= hi + 1e-9 * span; v += step) t.push(Math.abs(v) < 1e-12 ? 0 : v);
    return t;
  }
  function extent(arrs, pad) {
    var lo = Infinity, hi = -Infinity;
    arrs.forEach(function (a) { a.forEach(function (v) { if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }); });
    var p = (hi - lo) * (pad === undefined ? 0.05 : pad); if (p === 0) p = 1;
    return [lo - p, hi + p];
  }

  // Plot: a 2-D chart with linear (or log-x) axes.
  function Plot(container, o) {
    if (typeof container === "string") container = $(container);
    container.innerHTML = "";
    var W = o.w || 520, H = o.h || 340, m = o.margin || { l: 58, r: 16, t: o.title ? 26 : 12, b: 46 };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img", "aria-label": o.title || o.ylabel || "chart" }, container);
    var xl = o.xlim, yl = o.ylim, xlog = !!o.xlog;
    function tx(v) { return xlog ? Math.log10(v) : v; }
    var X0 = tx(xl[0]), X1 = tx(xl[1]);
    var self = {
      svg: svg, W: W, H: H, m: m,
      x: function (v) { return m.l + (tx(v) - X0) / (X1 - X0) * (W - m.l - m.r); },
      y: function (v) { return H - m.b - (v - yl[0]) / (yl[1] - yl[0]) * (H - m.t - m.b); },
      ix: function (px) { var t = X0 + (px - m.l) / (W - m.l - m.r) * (X1 - X0); return xlog ? Math.pow(10, t) : t; },
      iy: function (py) { return yl[0] + (H - m.b - py) / (H - m.t - m.b) * (yl[1] - yl[0]); }
    };
    var clipId = "clip" + Math.random().toString(36).slice(2);
    var defs = el("defs", {}, svg), cp = el("clipPath", { id: clipId }, defs);
    el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b }, cp);
    // axes and grid
    var g = el("g", { class: "axes" }, svg);
    var yt = o.yticks || niceTicks(yl[0], yl[1], 5);
    yt.forEach(function (v) {
      var y = self.y(v); if (y < m.t - 0.5 || y > H - m.b + 0.5) return;
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: COL.grid }, g);
      var t = el("text", { x: m.l - 6, y: y + 4, "text-anchor": "end", class: "tick" }, g); t.textContent = o.yfmt ? o.yfmt(v) : +v.toPrecision(6);
    });
    var xt;
    if (o.xticks) xt = o.xticks;
    else if (xlog) { xt = []; for (var e = Math.ceil(X0); e <= Math.floor(X1); e++) xt.push(Math.pow(10, e)); }
    else xt = niceTicks(xl[0], xl[1], 6);
    xt.forEach(function (v) {
      var x = self.x(v); if (x < m.l - 0.5 || x > W - m.r + 0.5) return;
      el("line", { x1: x, x2: x, y1: m.t, y2: H - m.b, stroke: COL.grid }, g);
      var t = el("text", { x: x, y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, g);
      t.textContent = o.xfmt ? o.xfmt(v) : (xlog ? "1e" + Math.round(Math.log10(v)) : +v.toPrecision(6));
    });
    el("path", { d: "M" + m.l + " " + m.t + "V" + (H - m.b) + "H" + (W - m.r), fill: "none", stroke: COL.axis }, g);
    if (o.xlabel) { var a = el("text", { x: (m.l + W - m.r) / 2, y: H - 8, "text-anchor": "middle", class: "alabel" }, g); a.textContent = o.xlabel; }
    if (o.ylabel) { var b = el("text", { x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", class: "alabel", transform: "rotate(-90 14 " + (m.t + H - m.b) / 2 + ")" }, g); b.textContent = o.ylabel; }
    if (o.title) { var c = el("text", { x: m.l, y: 16, class: "ctitle" }, g); c.textContent = o.title; }
    var layer = el("g", { "clip-path": "url(#" + clipId + ")" }, svg);
    self.layer = layer;
    self.points = function (xs, ys, s) {
      s = s || {}; var r = s.r || 2.6, gg = el("g", { fill: s.color || COL.train, "fill-opacity": s.opacity === undefined ? 0.6 : s.opacity, stroke: s.stroke || "none" }, layer);
      for (var i = 0; i < xs.length; i++) {
        var cx = self.x(xs[i]), cy = self.y(ys[i]), fill = s.colors ? s.colors[i] : null;
        if (s.shape === "tri") el("path", fill ? { d: "M" + cx + " " + (cy - r * 1.3) + "L" + (cx + r * 1.15) + " " + (cy + r * 0.8) + "L" + (cx - r * 1.15) + " " + (cy + r * 0.8) + "Z", fill: fill } : { d: "M" + cx + " " + (cy - r * 1.3) + "L" + (cx + r * 1.15) + " " + (cy + r * 0.8) + "L" + (cx - r * 1.15) + " " + (cy + r * 0.8) + "Z" }, gg);
        else el("circle", fill ? { cx: cx, cy: cy, r: r, fill: fill } : { cx: cx, cy: cy, r: r }, gg);
      }
      return gg;
    };
    self.line = function (xs, ys, s) {
      s = s || {}; var d = "", started = false;
      for (var i = 0; i < xs.length; i++) {
        if (!isFinite(ys[i]) || !isFinite(xs[i])) { started = false; continue; }
        var py = Math.max(-1e4, Math.min(1e4, self.y(ys[i])));
        d += (started ? "L" : "M") + self.x(xs[i]).toFixed(2) + " " + py.toFixed(2); started = true;
      }
      return el("path", { d: d, fill: "none", stroke: s.color || "#111", "stroke-width": s.width || 2, "stroke-dasharray": s.dash || "", "stroke-opacity": s.opacity || 1 }, s.noclip ? svg : layer);
    };
    self.path = function (d, s) { return el("path", Object.assign({ d: d, fill: "none" }, s || {}), layer); };
    self.rect = function (x0, y0, x1, y1, s) {
      var a = self.x(x0), b = self.x(x1), c = self.y(y0), d = self.y(y1);
      return el("rect", Object.assign({ x: Math.min(a, b), y: Math.min(c, d), width: Math.abs(b - a), height: Math.abs(d - c) }, s || {}), layer);
    };
    self.vline = function (x, s) { s = s || {}; return el("line", { x1: self.x(x), x2: self.x(x), y1: m.t, y2: H - m.b, stroke: s.color || "#111", "stroke-dasharray": s.dash || "4 3", "stroke-width": s.width || 1.2 }, layer); };
    self.hline = function (y, s) { s = s || {}; return el("line", { x1: m.l, x2: W - m.r, y1: self.y(y), y2: self.y(y), stroke: s.color || "#111", "stroke-dasharray": s.dash || "4 3", "stroke-width": s.width || 1.2 }, layer); };
    self.text = function (x, y, str, s) { s = s || {}; var t = el("text", { x: self.x(x) + (s.dx || 0), y: self.y(y) + (s.dy || 0), "text-anchor": s.anchor || "start", class: "annot", fill: s.color || "#111" }, layer); t.textContent = str; return t; };
    self.marker = function (x, y, s) { s = s || {}; return el("circle", { cx: self.x(x), cy: self.y(y), r: s.r || 5, fill: s.color || "#111", stroke: s.stroke || "#fff", "stroke-width": 1.5 }, layer); };
    self.legend = function (items, pos) {
      pos = pos || "tr"; var lg = el("g", { class: "legend" }, svg), lh = 16, wmax = 0;
      items.forEach(function (it) { wmax = Math.max(wmax, it.label.length * 6.4 + 26); });
      var x0 = pos.indexOf("l") >= 0 ? m.l + 8 : W - m.r - wmax - 8, y0 = pos.indexOf("b") >= 0 ? H - m.b - items.length * lh - 8 : m.t + 6;
      el("rect", { x: x0 - 4, y: y0 - 2, width: wmax + 4, height: items.length * lh + 4, fill: "#fff", "fill-opacity": 0.85, stroke: "#d1d5db", rx: 3 }, lg);
      items.forEach(function (it, i) {
        var yy = y0 + i * lh + 8;
        if (it.shape === "tri") el("path", { d: "M" + (x0 + 8) + " " + (yy - 5) + "L" + (x0 + 13) + " " + (yy + 4) + "L" + (x0 + 3) + " " + (yy + 4) + "Z", fill: it.color }, lg);
        else if (it.shape === "dot") el("circle", { cx: x0 + 8, cy: yy, r: 4, fill: it.color }, lg);
        else if (it.shape === "box") el("rect", { x: x0 + 2, y: yy - 5, width: 12, height: 10, fill: it.color, "fill-opacity": it.opacity || 1 }, lg);
        else el("line", { x1: x0, x2: x0 + 16, y1: yy, y2: yy, stroke: it.color, "stroke-width": 2.5, "stroke-dasharray": it.dash || "" }, lg);
        var t = el("text", { x: x0 + 20, y: yy + 4, class: "ltext" }, lg); t.textContent = it.label;
      });
    };
    return self;
  }

  // Histogram data
  function histogram(vals, nb, lim) {
    var lo = lim ? lim[0] : Math.min.apply(null, vals), hi = lim ? lim[1] : Math.max.apply(null, vals);
    if (hi === lo) hi = lo + 1;
    var w = (hi - lo) / nb, c = new Array(nb).fill(0);
    vals.forEach(function (v) { var b = Math.min(nb - 1, Math.max(0, Math.floor((v - lo) / w))); c[b]++; });
    return { lo: lo, w: w, counts: c };
  }
  function drawHist(p, h, s) {
    s = s || {};
    h.counts.forEach(function (c, i) { if (c > 0) p.rect(h.lo + i * h.w, 0, h.lo + (i + 1) * h.w, s.density ? c / s.n / h.w : c, { fill: s.color || COL.train, "fill-opacity": s.opacity || 0.75, stroke: "#fff", "stroke-width": 0.5 }); });
  }

  // Grouped bars: groups (labels), series [{label, color, values[]}]
  function groupedBars(container, groups, series, o) {
    var all = []; series.forEach(function (s) { all = all.concat(s.values); });
    var ymin = o.ymin !== undefined ? o.ymin : 0, ymax = o.ymax !== undefined ? o.ymax : Math.max.apply(null, all) * 1.12;
    var p = Plot(container, { w: o.w || 560, h: o.h || 300, xlim: [0, groups.length], ylim: [ymin, ymax], ylabel: o.ylabel, xticks: [], title: o.title });
    var bw = 0.8 / series.length;
    groups.forEach(function (g, gi) {
      series.forEach(function (s, si) {
        var x0 = gi + 0.1 + si * bw, v = s.values[gi];
        p.rect(x0, ymin, x0 + bw * 0.92, v, { fill: s.color, stroke: gi === o.highlight ? "#111" : "none", "stroke-width": 2 });
        var t = el("text", { x: p.x(x0 + bw * 0.46), y: p.y(v) - 4, "text-anchor": "middle", class: "barval" }, p.svg); t.textContent = (o.fmt || function (z) { return z.toFixed(3); })(v);
      });
      var lab = el("text", { x: p.x(gi + 0.5), y: p.H - p.m.b + 16, "text-anchor": "middle", class: "tick" }, p.svg); lab.textContent = g;
    });
    p.legend(series.map(function (s) { return { label: s.label, color: s.color, shape: "box" }; }), o.legendPos || "tr");
    return p;
  }

  // Marching squares: returns SVG path data for the level set f = level on a grid
  function contourPath(p, xs, ys, F, level) {
    var d = "", nx = xs.length, ny = ys.length;
    function interp(x1, y1, v1, x2, y2, v2) { var t = (level - v1) / (v2 - v1); return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)]; }
    for (var j = 0; j < ny - 1; j++) for (var i = 0; i < nx - 1; i++) {
      var a = F[j][i], b = F[j][i + 1], c = F[j + 1][i + 1], dd = F[j + 1][i];
      var pts = [];
      if ((a < level) !== (b < level)) pts.push(interp(xs[i], ys[j], a, xs[i + 1], ys[j], b));
      if ((b < level) !== (c < level)) pts.push(interp(xs[i + 1], ys[j], b, xs[i + 1], ys[j + 1], c));
      if ((c < level) !== (dd < level)) pts.push(interp(xs[i + 1], ys[j + 1], c, xs[i], ys[j + 1], dd));
      if ((dd < level) !== (a < level)) pts.push(interp(xs[i], ys[j + 1], dd, xs[i], ys[j], a));
      for (var k = 0; k + 1 < pts.length; k += 2)
        d += "M" + p.x(pts[k][0]).toFixed(1) + " " + p.y(pts[k][1]).toFixed(1) + "L" + p.x(pts[k + 1][0]).toFixed(1) + " " + p.y(pts[k + 1][1]).toFixed(1);
    }
    return d;
  }

  function table(container, head, rows, o) {
    o = o || {};
    var h = "<table class='cmp" + (o.cls ? " " + o.cls : "") + "'><thead><tr>" + head.map(function (x) { return "<th>" + x + "</th>"; }).join("") + "</tr></thead><tbody>";
    rows.forEach(function (r, i) { h += "<tr" + (o.highlight && o.highlight.indexOf(i) >= 0 ? " class='hl'" : "") + ">" + r.map(function (x) { return "<td>" + x + "</td>"; }).join("") + "</tr>"; });
    h += "</tbody></table>";
    (typeof container === "string" ? $(container) : container).innerHTML = h;
  }
  function download(name, text, type) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/csv" }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // Segmented button groups (the course labs' "seg" control): value lives in data-v, state in aria-pressed
  function segGet(id) { var b = $(id).querySelector("button[aria-pressed='true']"); return b ? b.getAttribute("data-v") : null; }
  function segSet(id, v) { [].forEach.call($(id).querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === String(v))); }); }
  function segOn(id, fn) { [].forEach.call($(id).querySelectorAll("button"), function (b) { b.addEventListener("click", function () { segSet(id, b.getAttribute("data-v")); fn(b.getAttribute("data-v")); }); }); }
  function busy(id, on) { var e = $(id); if (e) e.textContent = on ? "Computing…" : ""; }
  function later(fn) { setTimeout(fn, 20); }

  return { COL: COL, el: el, $: $, fmt: fmt, sig: sig, fmtLam: fmtLam, Plot: Plot, histogram: histogram, drawHist: drawHist,
    segGet: segGet, segSet: segSet, segOn: segOn, groupedBars: groupedBars, contourPath: contourPath, table: table, download: download, extent: extent, niceTicks: niceTicks, busy: busy, later: later };
})();
