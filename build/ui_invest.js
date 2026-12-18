/* ===== Part 10: investment extension (football field, revenue build, stress test, re-rating, prescriber evidence) ===== */
var INV = (function () {
  "use strict";
  var $ = U.$, X = DATA_INV, NS = "http://www.w3.org/2000/svg";
  var PCOL = { "Ozempic": "#1E3A8A", "Rybelsus": "#3B6FB6", "Victoza": "#9DB4D8", "Wegovy": "#0E7C7B", "Saxenda": "#7FC4C0",
    "Oral amycretin": "#6D28D9", "Insulin": "#B45309", "Other diabetes": "#D9A066", "Rare disease": "#BE185D" };
  var ORDER = ["Insulin", "Other diabetes", "Victoza", "Rybelsus", "Ozempic", "Saxenda", "Wegovy", "Oral amycretin", "Rare disease"];

  function svg(w, h, parent) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 " + w + " " + h); s.setAttribute("width", "100%"); s.setAttribute("role", "img");
    s.style.display = "block"; s.style.fontFamily = "inherit"; parent.innerHTML = ""; parent.appendChild(s); return s;
  }
  function el(tag, a, p) { return U.el(tag, a, p); }
  function txt(p, x, y, t, a) { var e = el("text", Object.assign({ x: x, y: y, "font-size": 12, fill: "#1C2426", stroke: "#FFFFFF", "stroke-width": 3, "paint-order": "stroke", "stroke-linejoin": "round" }, a || {}), p); e.textContent = t; return e; }
  function usd(v) { return "$" + v.toFixed(2); }
  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function tipper(host) {
    host.style.position = "relative";
    var t = document.createElement("div"); t.className = "invtip"; t.hidden = true; host.appendChild(t);
    return {
      show: function (html, evt) {
        t.innerHTML = html; t.hidden = false;
        var r = host.getBoundingClientRect(), x = evt.clientX - r.left + 14, y = evt.clientY - r.top + 10;
        if (x + t.offsetWidth > r.width) x = Math.max(0, evt.clientX - r.left - t.offsetWidth - 14);
        t.style.left = x + "px"; t.style.top = y + "px";
      },
      hide: function () { t.hidden = true; }
    };
  }

  /* ---------- 1. Football field ---------- */
  function football() {
    var host = $("inv_ff"), rows = X.ff, W = 760, L = 330, R = 34, top = 66, rh = 34, H = top + rows.length * rh + 34;
    var s = svg(W, H, host), lo = 20, hi = 100, x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - R); };
    var tip = tipper(host);
    for (var v = 20; v <= 100; v += 10) {
      el("line", { x1: x(v), x2: x(v), y1: top - 6, y2: H - 26, stroke: "#EAEEEC" }, s);
      txt(s, x(v), H - 10, "$" + v, { "text-anchor": "middle", fill: "#5E6B6E", "font-size": 11 });
    }
    [[X.px.now, "#C8372D", "Today " + usd(X.px.now)], [X.px.pitch, "#5E6B6E", "Pitch " + usd(X.px.pitch)], [X.px.analyst, "#B45309", "Street " + usd(X.px.analyst)], [X.px.target, "#0E7C7B", "Target " + usd(X.px.target)]].forEach(function (m, j) {
      el("line", { x1: x(m[0]), x2: x(m[0]), y1: 4 + j * 13, y2: H - 26, stroke: m[1], "stroke-width": 1.6, "stroke-dasharray": j === 0 ? "none" : "5 4" }, s);
      txt(s, x(m[0]) + 4, 13 + j * 13, m[2], { fill: m[1], "font-size": 11, "font-weight": 600 });
    });
    rows.forEach(function (r, i) {
      var y = top + i * rh;
      txt(s, L - 10, y + 17, r.k, { "text-anchor": "end", "font-size": 11.5 });
      var bar = el("rect", { x: x(r.lo), y: y + 5, width: Math.max(2, x(r.hi) - x(r.lo)), height: 18, rx: 3, fill: i === 0 ? "#C9D2D5" : (i === 5 ? "#0E7C7B" : "#7FA9C9") }, s);
      txt(s, x(r.lo) - 4, y + 18, usd(r.lo), { "text-anchor": "end", "font-size": 10.5, fill: "#5E6B6E" });
      txt(s, x(r.hi) + 4, y + 18, usd(r.hi), { "font-size": 10.5, fill: "#5E6B6E" });
      if (r.mid) el("line", { x1: x(r.mid), x2: x(r.mid), y1: y + 3, y2: y + 25, stroke: "#1C2426", "stroke-width": 2 }, s);
      bar.addEventListener("mousemove", function (e) { tip.show("<b>" + r.k + "</b><br>" + usd(r.lo) + " to " + usd(r.hi) + (r.mid ? "<br>Point estimate " + usd(r.mid) : "") + "<br><span class='m'>" + r.src + "</span>", e); });
      bar.addEventListener("mouseleave", tip.hide);
    });
  }

  /* ---------- 2. Revenue build ---------- */
  function revenue() {
    var sc = U.segGet("inv_scen") || "Base", rev = X.rev[sc], yrs = X.years, host = $("inv_rev");
    var W = 760, H = 340, L = 52, R = 150, T = 26, B = 30, s = svg(W, H, host), tip = tipper(host);
    var tot = yrs.map(function (_, i) { return ORDER.reduce(function (a, k) { return a + rev[k][i]; }, 0); });
    var ymax = 75, bw = (W - L - R) / yrs.length * 0.68;
    var y = function (v) { return H - B - v / ymax * (H - B - T); }, xc = function (i) { return L + (i + 0.5) * (W - L - R) / yrs.length; };
    for (var v = 0; v <= ymax; v += 15) { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "#EAEEEC" }, s); txt(s, L - 6, y(v) + 4, "$" + v, { "text-anchor": "end", "font-size": 11, fill: "#5E6B6E" }); }
    txt(s, 12, 11, "USD bn", { "font-size": 11, fill: "#5E6B6E" });
    yrs.forEach(function (yr, i) {
      var acc = 0, g = el("g", {}, s);
      ORDER.forEach(function (k) {
        var vv = rev[k][i]; if (vv <= 0) return;
        el("rect", { x: xc(i) - bw / 2, y: y(acc + vv), width: bw, height: Math.max(0, y(acc) - y(acc + vv)), fill: PCOL[k], opacity: i >= 5 ? 0.82 : 1 }, g);
        acc += vv;
      });
      txt(s, xc(i), y(tot[i]) - 5, tot[i].toFixed(1), { "text-anchor": "middle", "font-size": 10.5, "font-weight": 600 });
      txt(s, xc(i), H - 12, yr, { "text-anchor": "middle", "font-size": 11, fill: i >= 5 ? "#0E7C7B" : "#5E6B6E" });
      var hit = el("rect", { x: xc(i) - bw / 2 - 4, y: T, width: bw + 8, height: H - B - T, fill: "transparent" }, s);
      hit.addEventListener("mousemove", function (e) {
        var h = "<b>" + yr + " · " + sc + " case</b><table>";
        ORDER.slice().reverse().forEach(function (k) { if (rev[k][i] > 0) h += "<tr><td><i style='background:" + PCOL[k] + "'></i>" + k + "</td><td>$" + rev[k][i].toFixed(2) + "bn</td></tr>"; });
        h += "<tr class='t'><td>Total</td><td>$" + tot[i].toFixed(2) + "bn</td></tr></table>"; tip.show(h, e);
      });
      hit.addEventListener("mouseleave", tip.hide);
    });
    el("line", { x1: (xc(4) + xc(5)) / 2, x2: (xc(4) + xc(5)) / 2, y1: T, y2: H - B, stroke: "#5E6B6E", "stroke-dasharray": "3 4" }, s);
    txt(s, (xc(4) + xc(5)) / 2 + 4, T + 10, "forecast →", { "font-size": 10.5, fill: "#5E6B6E" });
    ORDER.slice().reverse().forEach(function (k, j) { el("rect", { x: W - R + 14, y: T + j * 19, width: 11, height: 11, fill: PCOL[k] }, s); txt(s, W - R + 30, T + 10 + j * 19, k, { "font-size": 11 }); });
    var c = X.scen[sc], cagr = Math.pow(tot[9] / tot[4], 1 / 5) - 1;
    $("inv_st_rev").textContent = "$" + tot[9].toFixed(1) + "bn";
    $("inv_st_cagr").textContent = (cagr >= 0 ? "+" : "") + pct(cagr);
    $("inv_st_eps").textContent = "$" + c.eps2030.toFixed(2);
    $("inv_st_tgt").textContent = usd(c.w);
  }

  /* ---------- 3. Revenue walk (waterfall) ---------- */
  function walk() {
    var w = X.walk, host = $("inv_walk"), W = 760, H = 260, L = 230, R = 70, T = 8, rh = (H - T - 8) / w.length;
    var s = svg(W, H, host), lo = 0, hi = 60, x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - R); }, acc = 0;
    w.forEach(function (r, i) {
      var y = T + i * rh, isTot = i === 0 || i === w.length - 1, a = isTot ? 0 : acc, b = isTot ? r[1] : acc + r[1];
      txt(s, L - 8, y + rh / 2 + 4, r[0].replace("(+) ", "").replace("(−) ", "").replace("(+/−) ", "").replace("(=) ", ""), { "text-anchor": "end", "font-size": 11.5, "font-weight": isTot ? 600 : 400 });
      el("rect", { x: x(Math.min(a, b)), y: y + 4, width: Math.max(1.5, Math.abs(x(b) - x(a))), height: rh - 8, rx: 2, fill: isTot ? "#1E3A8A" : (r[1] >= 0 ? "#0E7C7B" : "#C8372D") }, s);
      txt(s, x(Math.max(a, b)) + 5, y + rh / 2 + 4, (isTot ? "$" + r[1].toFixed(1) : (r[1] >= 0 ? "+" : "−") + Math.abs(r[1]).toFixed(1)) + "bn", { "font-size": 11, fill: "#5E6B6E" });
      if (i < w.length - 1) el("line", { x1: x(b), x2: x(b), y1: y + rh - 4, y2: y + rh + 4, stroke: "#5E6B6E" }, s);
      acc = isTot && i === 0 ? r[1] : b;
    });
  }

  /* ---------- 4. Ozempic stress test ---------- */
  function ozempic() {
    var keys = ["-0.1", "-0.05", "0.0", "0.05", "0.1", "0.15"], i = +$("inv_oz").value, k = keys[i], o = X.oz[k], d = parseFloat(k);
    var path = [-0.10, -0.05, 0.03, 0.02, 0.01].map(function (g) { return g + d; });
    $("inv_oz_v").textContent = (d >= 0 ? "+" : "−") + Math.abs(d * 100).toFixed(0) + " pts a year";
    $("inv_oz_path").textContent = path.map(function (g) { return (g >= 0 ? "+" : "−") + Math.abs(g * 100).toFixed(0) + "%"; }).join(", ");
    $("inv_oz_rev").textContent = "$" + o.oz2030.toFixed(1) + "bn";
    $("inv_oz_tot").textContent = "$" + o.tot2030.toFixed(1) + "bn";
    $("inv_oz_w").textContent = usd(o.w);
    $("inv_oz_up").textContent = (o.w / X.px.now - 1 >= 0 ? "+" : "") + pct(o.w / X.px.now - 1, 0);
  }

  /* ---------- 5. Re-rating calculator ---------- */
  function rerate() {
    var pe = +$("inv_pe").value, eps = X.px.fwdEps, price = pe * eps, host = $("inv_pe_plot");
    $("inv_pe_v").textContent = pe.toFixed(1) + "x";
    $("inv_pe_price").textContent = usd(price);
    $("inv_pe_up").textContent = (price / X.px.now - 1 >= 0 ? "+" : "") + pct(price / X.px.now - 1, 0);
    var W = 760, H = 96, L = 20, R = 20, s = svg(W, H, host), lo = 5, hi = 45, x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - R); };
    el("line", { x1: x(lo), x2: x(hi), y1: 50, y2: 50, stroke: "#C9D2D5", "stroke-width": 6, "stroke-linecap": "round" }, s);
    for (var v = 5; v <= 45; v += 5) txt(s, x(v), 86, v + "x", { "text-anchor": "middle", "font-size": 10.5, fill: "#5E6B6E" });
    [[X.px.fwdPE, "#C8372D", "Novo today " + X.px.fwdPE.toFixed(1) + "x"], [X.px.target / eps, "#0E7C7B", "My target " + (X.px.target / eps).toFixed(1) + "x"], [X.px.lillyPE, "#B45309", "Lilly ~" + X.px.lillyPE.toFixed(0) + "x (normalized)"]].forEach(function (m, j) {
      el("circle", { cx: x(m[0]), cy: 50, r: 6, fill: m[1] }, s);
      txt(s, x(m[0]), j === 1 ? 72 : 30, m[2], { "text-anchor": "middle", "font-size": 11, fill: m[1], "font-weight": 600 });
    });
    el("circle", { cx: x(pe), cy: 50, r: 9, fill: "none", stroke: "#1C2426", "stroke-width": 2 }, s);
  }

  /* ---------- 6. Prescriber evidence, computed from the Part 5 data ---------- */
  function evidence() {
    var rows = DATA_CLS, spec = {}, a = [0, 0], b = [0, 0];
    rows.forEach(function (r) {
      var k = r.specialty; spec[k] = spec[k] || [0, 0]; spec[k][0] += r.lilly_led; spec[k][1] += 1;
      if (r.lilly_share_2023 < 0.5) { a[0] += r.lilly_led; a[1]++; } else if (r.lilly_share_2023 > 0.5) { b[0] += 1 - r.lilly_led; b[1]++; }
    });
    var order = ["Primary care physician", "NP or PA", "Endocrinology", "Other"];
    var host = $("inv_spec"), W = 760, H = 150, L = 190, R = 90, s = svg(W, H, host), rh = 32, x = function (v) { return L + v * (W - L - R); };
    order.forEach(function (k, i) {
      var r = spec[k], p = r[0] / r[1], y = 8 + i * rh;
      txt(s, L - 8, y + 17, k + " (n = " + r[1] + ")", { "text-anchor": "end", "font-size": 11.5 });
      el("rect", { x: L, y: y + 6, width: x(1) - L, height: 16, fill: "#1E3A8A", opacity: 0.18 }, s);
      el("rect", { x: L, y: y + 6, width: x(p) - L, height: 16, fill: "#C8372D" }, s);
      txt(s, x(p) + 5, y + 19, pct(p), { "font-size": 11, "font-weight": 600 });
    });
    el("line", { x1: x(0.5), x2: x(0.5), y1: 4, y2: 8 + order.length * rh, stroke: "#5E6B6E", "stroke-dasharray": "3 3" }, s);
    txt(s, x(0.5) + 4, H - 4, "50%", { "font-size": 10.5, fill: "#5E6B6E" });
    $("inv_flip_n").textContent = pct(a[0] / a[1]); $("inv_flip_l").textContent = pct(b[0] / b[1]);
    $("inv_flip_nn").textContent = a[1]; $("inv_flip_ln").textContent = b[1];
    var m = X.medicare;
    $("inv_med23").textContent = pct(m.lilly_claim_share_2023); $("inv_med24").textContent = pct(m.lilly_claim_share_2024);
    $("inv_mednew").textContent = pct(m.new_2024_lilly_claim_share); $("inv_mednewn").textContent = m.new_2024_prescribers.toLocaleString("en-US");
    $("inv_pcp").textContent = pct(spec["Primary care physician"][1] / rows.length, 0);
  }


  /* ---------- 7. Price since the pitch, with events ---------- */
  function priceChart() {
    var mode = U.segGet("inv_pxmode") || "px", host = $("inv_px"), W = 760, H = 300, L = 50, R = 20, T = 18, B = 34;
    var s = svg(W, H, host), tip = tipper(host), nv = X.px_series.nvo, ll = X.px_series.lly, n = nv.length;
    var base = 0; nv.forEach(function (r, i) { if (r[0] === "2026-05-07") base = i; });
    var a = nv.map(function (r) { return mode === "px" ? r[1] : r[1] / nv[base][1] * 100; });
    var b = ll.map(function (r) { return r[1] / ll[base][1] * 100; });
    var all = mode === "px" ? a.concat([X.px.target, 30]) : a.concat(b);
    var lo = Math.floor(Math.min.apply(null, all) / 5) * 5, hi = Math.ceil(Math.max.apply(null, all) / 5) * 5;
    if (mode === "px") { lo = 30; hi = 65; }
    var x = function (i) { return L + i / (n - 1) * (W - L - R); }, y = function (v) { return H - B - (v - lo) / (hi - lo) * (H - B - T); };
    U.niceTicks(lo, hi, 6).forEach(function (v) { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "#EAEEEC" }, s); txt(s, L - 6, y(v) + 4, mode === "px" ? "$" + v : String(v), { "text-anchor": "end", "font-size": 11, fill: "#5E6B6E" }); });
    var lastM = "";
    nv.forEach(function (r, i) { var m = r[0].slice(0, 7); if (m !== lastM) { lastM = m; txt(s, x(i), H - 14, ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m.slice(5)], { "font-size": 11, fill: "#5E6B6E" }); } });
    if (mode === "px") {
      el("line", { x1: L, x2: W - R, y1: y(X.px.target), y2: y(X.px.target), stroke: "#0E7C7B", "stroke-dasharray": "5 4" }, s);
      txt(s, x(Math.round(n * 0.64)), y(X.px.target) - 5, "My target $" + X.px.target.toFixed(2), { "font-size": 11, fill: "#0E7C7B", "font-weight": 600 });
      el("line", { x1: L, x2: W - R, y1: y(X.px.analyst), y2: y(X.px.analyst), stroke: "#B45309", "stroke-dasharray": "5 4" }, s);
      txt(s, x(Math.round(n * 0.64)), y(X.px.analyst) - 5, "Street $" + X.px.analyst.toFixed(2), { "font-size": 11, fill: "#B45309", "font-weight": 600 });
    } else {
      el("polyline", { points: b.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); }).join(" "), fill: "none", stroke: "#B45309", "stroke-width": 2 }, s);
      txt(s, x(n - 1) - 4, y(b[n - 1]) - 8, "Lilly " + (b[n - 1] - 100 >= 0 ? "+" : "") + (b[n - 1] - 100).toFixed(0) + "%", { "text-anchor": "end", "font-size": 11, fill: "#B45309", "font-weight": 600 });
      txt(s, x(n - 1) - 4, y(a[n - 1]) + 16, "Novo " + (a[n - 1] - 100 >= 0 ? "+" : "") + (a[n - 1] - 100).toFixed(0) + "%", { "text-anchor": "end", "font-size": 11, fill: "#1E3A8A", "font-weight": 600 });
      el("line", { x1: L, x2: W - R, y1: y(100), y2: y(100), stroke: "#5E6B6E", "stroke-dasharray": "3 4" }, s);
    }
    el("polyline", { points: a.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); }).join(" "), fill: "none", stroke: "#1E3A8A", "stroke-width": 2.2 }, s);
    X.events.forEach(function (ev, j) {
      var i = -1; nv.forEach(function (r, k) { if (r[0] === ev[0]) i = k; }); if (i < 0) return;
      el("line", { x1: x(i), x2: x(i), y1: T, y2: H - B, stroke: "#C9D2D5" }, s);
      var c = el("circle", { cx: x(i), cy: y(a[i]), r: 5.5, fill: j === 1 ? "#C8372D" : "#0E7C7B", stroke: "#fff", "stroke-width": 1.5 }, s);
      txt(s, x(i) + 4, T + 10 + (j % 3) * 13, String(j + 1), { "font-size": 10.5, "font-weight": 700, fill: "#5E6B6E" });
      c.addEventListener("mousemove", function (e) { tip.show("<b>" + ev[0] + "</b><br>" + ev[1] + "<br>Close $" + nv[i][1].toFixed(2), e); });
      c.addEventListener("mouseleave", tip.hide);
    });
    var cross = el("line", { x1: 0, x2: 0, y1: T, y2: H - B, stroke: "#1C2426", opacity: 0 }, s);
    var hit = el("rect", { x: L, y: T, width: W - L - R, height: H - B - T, fill: "transparent" }, s);
    s.appendChild(hit);
    X.events.forEach(function () {});
    hit.addEventListener("mousemove", function (e) {
      var r = s.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, i = Math.max(0, Math.min(n - 1, Math.round((px - L) / (W - L - R) * (n - 1))));
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("opacity", 0.35);
      var h = "<b>" + nv[i][0] + "</b><br>NVO $" + nv[i][1].toFixed(2) + (mode === "px" ? "" : " (index " + a[i].toFixed(1) + ")") + "<br>LLY $" + ll[i][1].toFixed(2) + (mode === "px" ? "" : " (index " + b[i].toFixed(1) + ")");
      X.events.forEach(function (ev) { if (ev[0] === nv[i][0]) h += "<br><span class='m'>" + ev[1] + "</span>"; });
      tip.show(h, e);
    });
    hit.addEventListener("mouseleave", function () { cross.setAttribute("opacity", 0); tip.hide(); });
    $("inv_px_legend").innerHTML = X.events.map(function (ev, j) { return "<b>" + (j + 1) + "</b> " + ev[1] + " (" + ev[0].slice(5).replace("-", "/") + ")"; }).join(" · ");
    var gHost = $("inv_guid"), GW = 760, GH = 150, GL = 90, s2 = svg(GW, GH, gHost), gx = function (v) { return GL + (v + 15) / 20 * (GW - GL - 30); };
    for (var v = -14; v <= 4; v += 2) { el("line", { x1: gx(v), x2: gx(v), y1: 6, y2: GH - 22, stroke: v === 0 ? "#5E6B6E" : "#EAEEEC" }, s2); txt(s2, gx(v), GH - 6, (v > 0 ? "+" : "") + v + "%", { "text-anchor": "middle", "font-size": 10.5, fill: "#5E6B6E" }); }
    X.guidance.forEach(function (g, i) {
      var yy = 10 + i * 28; txt(s2, GL - 8, yy + 14, g[0], { "text-anchor": "end", "font-size": 11.5 });
      el("rect", { x: gx(g[1]), y: yy + 3, width: gx(g[2]) - gx(g[1]), height: 16, rx: 3, fill: i === 0 ? "#C9D2D5" : "#0E7C7B", opacity: 0.4 + i * 0.2 }, s2);
      txt(s2, gx(g[2]) + 5, yy + 15, g[1] + "% to " + (g[2] > 0 ? "+" : "") + g[2] + "%", { "font-size": 11, fill: "#1C2426" });
    });
  }

  /* ---------- 8. Probability-weighted return ---------- */
  function probWeighted() {
    var pb = +$("inv_pbear").value / 100, pu = +$("inv_pbull").value / 100;
    if (pb + pu > 1) { if (this && this.id === "inv_pbear") { pu = 1 - pb; $("inv_pbull").value = Math.round(pu * 100); } else { pb = 1 - pu; $("inv_pbear").value = Math.round(pb * 100); } }
    var pm = 1 - pb - pu, sc = X.scen, ev = pb * sc.Bear.w + pm * sc.Base.w + pu * sc.Bull.w;
    $("inv_pbear_v").textContent = pct(pb, 0); $("inv_pbull_v").textContent = pct(pu, 0); $("inv_pbase_v").textContent = pct(pm, 0);
    $("inv_ev").textContent = usd(ev); $("inv_ev_up").textContent = (ev / X.px.now - 1 >= 0 ? "+" : "") + pct(ev / X.px.now - 1, 0);
    var host = $("inv_pw"), W = 760, H = 210, L = 70, R = 20, T = 14, B = 28, s = svg(W, H, host), hi = 80;
    var y = function (v) { return H - B - v / hi * (H - B - T); }, items = [["Bear", sc.Bear.w, pb, "#C8372D"], ["Base", sc.Base.w, pm, "#1E3A8A"], ["Bull", sc.Bull.w, pu, "#0E7C7B"]];
    for (var v = 0; v <= hi; v += 20) { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "#EAEEEC" }, s); txt(s, L - 6, y(v) + 4, "$" + v, { "text-anchor": "end", "font-size": 11, fill: "#5E6B6E" }); }
    var cw = (W - L - R) / 4;
    items.forEach(function (it, i) {
      var cx = L + cw * (i + 0.5), bw = 30 + it[2] * 110;
      el("rect", { x: cx - bw / 2, y: y(it[1]), width: bw, height: y(0) - y(it[1]), fill: it[3], opacity: 0.25 + it[2] * 0.75, rx: 3 }, s);
      txt(s, cx, y(it[1]) - 6, usd(it[1]), { "text-anchor": "middle", "font-size": 11.5, "font-weight": 600 });
      txt(s, cx, H - 10, it[0] + " · " + pct(it[2], 0), { "text-anchor": "middle", "font-size": 11 });
    });
    var cx = L + cw * 3.5;
    el("rect", { x: cx - 36, y: y(ev), width: 72, height: y(0) - y(ev), fill: "#6D28D9", rx: 3 }, s);
    txt(s, cx, y(ev) - 6, usd(ev), { "text-anchor": "middle", "font-size": 11.5, "font-weight": 700, fill: "#6D28D9" });
    txt(s, cx, H - 10, "Expected", { "text-anchor": "middle", "font-size": 11, "font-weight": 600 });
    el("line", { x1: L, x2: W - R, y1: y(X.px.now), y2: y(X.px.now), stroke: "#C8372D", "stroke-width": 1.5 }, s);
    txt(s, L + 4, y(X.px.now) - 5, "Today $" + X.px.now.toFixed(2), { "font-size": 11, fill: "#C8372D", "font-weight": 600 });
  }

  /* ---------- 9. Obesity map by state (tile grid) ---------- */
  var TILE = { AK: [0, 0], ME: [11, 0], WI: [6, 1], VT: [10, 1], NH: [11, 1], WA: [1, 2], ID: [2, 2], MT: [3, 2], ND: [4, 2], MN: [5, 2], IL: [6, 2], MI: [7, 2], NY: [9, 2], MA: [10, 2],
    OR: [1, 3], NV: [2, 3], WY: [3, 3], SD: [4, 3], IA: [5, 3], IN: [6, 3], OH: [7, 3], PA: [8, 3], NJ: [9, 3], CT: [10, 3], RI: [11, 3],
    CA: [1, 4], UT: [2, 4], CO: [3, 4], NE: [4, 4], MO: [5, 4], KY: [6, 4], WV: [7, 4], VA: [8, 4], MD: [9, 4], DE: [10, 4],
    AZ: [2, 5], NM: [3, 5], KS: [4, 5], AR: [5, 5], TN: [6, 5], NC: [7, 5], SC: [8, 5], DC: [9, 5], OK: [4, 6], LA: [5, 6], MS: [6, 6], AL: [7, 6], GA: [8, 6], HI: [0, 7], TX: [4, 7], FL: [9, 7] };
  function stateMap() {
    var metric = U.segGet("inv_map") || "obesity", rows = DATA_REG, n = rows.length, mx = 0, my = 0, sxx = 0, sxy = 0;
    rows.forEach(function (r) { mx += r.inactivity; my += r.obesity; }); mx /= n; my /= n;
    rows.forEach(function (r) { sxx += (r.inactivity - mx) * (r.inactivity - mx); sxy += (r.inactivity - mx) * (r.obesity - my); });
    var b1 = sxy / sxx, b0 = my - b1 * mx, st = {};
    rows.forEach(function (r) { var o = st[r.state] = st[r.state] || { n: 0, ob: 0, ia: 0, res: 0 }; o.n++; o.ob += r.obesity; o.ia += r.inactivity; o.res += r.obesity - (b0 + b1 * r.inactivity); });
    Object.keys(st).forEach(function (k) { var o = st[k]; o.ob /= o.n; o.ia /= o.n; o.res /= o.n; });
    var val = function (o) { return metric === "obesity" ? o.ob : metric === "inactivity" ? o.ia : o.res; };
    var vals = Object.keys(st).map(function (k) { return val(st[k]); }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (metric === "res") { hi = Math.max(Math.abs(lo), Math.abs(hi)); lo = -hi; }
    function col(v) {
      var t = (v - lo) / (hi - lo);
      if (metric === "res") { var u = Math.abs(t - 0.5) * 2; return t >= 0.5 ? mix([244, 246, 244], [200, 55, 45], u) : mix([244, 246, 244], [30, 58, 138], u); }
      return mix([234, 241, 240], [14, 124, 123], t);
    }
    function mix(a, b, t) { return "rgb(" + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(",") + ")"; }
    var host = $("inv_map_svg"), W = 760, cs = 56, s = svg(W, 8 * cs + 50, host), tip = tipper(host), ox = (W - 12 * cs) / 2;
    Object.keys(TILE).forEach(function (k) {
      var p = TILE[k], o = st[k], gx = ox + p[0] * cs, gy = p[1] * cs;
      var r = el("rect", { x: gx + 2, y: gy + 2, width: cs - 4, height: cs - 4, rx: 5, fill: o ? col(val(o)) : "#FFFFFF", stroke: o ? "none" : "#C9D2D5", "stroke-dasharray": o ? "none" : "3 3" }, s);
      var dark = o && (metric === "res" ? Math.abs((val(o) - lo) / (hi - lo) - 0.5) > 0.3 : (val(o) - lo) / (hi - lo) > 0.55);
      txt(s, gx + cs / 2, gy + cs / 2 - 2, k, { "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: dark ? "#fff" : "#1C2426", stroke: "none" });
      txt(s, gx + cs / 2, gy + cs / 2 + 13, o ? (metric === "res" ? (val(o) >= 0 ? "+" : "") + val(o).toFixed(1) : val(o).toFixed(1)) : "n/a", { "text-anchor": "middle", "font-size": 10.5, fill: dark ? "#fff" : "#5E6B6E", stroke: "none" });
      r.addEventListener("mousemove", function (e) { tip.show(o ? "<b>" + k + "</b> · " + o.n + " counties<br>Obesity " + o.ob.toFixed(1) + "%<br>Inactivity " + o.ia.toFixed(1) + "%<br>Obesity vs. what inactivity predicts: " + (o.res >= 0 ? "+" : "") + o.res.toFixed(1) + " pts" : "<b>" + k + "</b><br>No county estimates in the 2025 PLACES release (dropped in cleaning)", e); });
      r.addEventListener("mouseleave", tip.hide);
    });
    var ly = 8 * cs + 18, lw = 240, lx = (W - lw) / 2;
    for (var i = 0; i < 40; i++) el("rect", { x: lx + i * lw / 40, y: ly, width: lw / 40 + 0.5, height: 10, fill: col(lo + (hi - lo) * i / 39) }, s);
    var f = function (v) { return metric === "res" ? (v >= 0 ? "+" : "") + v.toFixed(1) + " pts" : v.toFixed(1) + "%"; };
    txt(s, lx - 6, ly + 9, f(lo), { "text-anchor": "end", "font-size": 11, fill: "#5E6B6E" }); txt(s, lx + lw + 6, ly + 9, f(hi), { "font-size": 11, fill: "#5E6B6E" });
    $("inv_map_note").textContent = metric === "res" ? "Each county's obesity minus what a straight line on physical inactivity predicts (obesity = " + b0.toFixed(2) + " + " + b1.toFixed(3) + " × inactivity, fitted on all " + n + " counties), averaged by state. Red: more obesity than inactivity alone explains." : "Average of the state's counties, not population-weighted.";
  }

  /* ---------- 10. DCF heatmaps ---------- */
  function heat(hostId, grid, rowLab, colLab, colFmt, title) {
    var host = $(hostId), W = 370, H = 250, L = 64, T = 34, cw = (W - L - 8) / 5, ch = (H - T - 30) / 5, s = svg(W, H, host), tip = tipper(host);
    txt(s, L + 2.5 * cw, 14, title, { "text-anchor": "middle", "font-size": 11.5, "font-weight": 600 });
    function col(v) { var u = Math.max(-1, Math.min(1, (v / X.px.now - 1) / 1.2)); var a = [244, 246, 244], b = u >= 0 ? [14, 124, 123] : [200, 55, 45], t = Math.abs(u); return "rgb(" + a.map(function (q, i) { return Math.round(q + (b[i] - q) * t); }).join(",") + ")"; }
    grid.forEach(function (row, i) {
      txt(s, L - 6, T + i * ch + ch / 2 + 4, (rowLab[i] * 100).toFixed(2) + "%", { "text-anchor": "end", "font-size": 10.5, fill: "#5E6B6E" });
      row.forEach(function (v, j) {
        var r = el("rect", { x: L + j * cw + 1, y: T + i * ch + 1, width: cw - 2, height: ch - 2, fill: col(v), stroke: i === 2 && j === 2 ? "#1C2426" : "none", "stroke-width": 2 }, s);
        txt(s, L + j * cw + cw / 2, T + i * ch + ch / 2 + 4, "$" + v.toFixed(0), { "text-anchor": "middle", "font-size": 11, fill: (v / X.px.now - 1) > 0.6 ? "#fff" : "#1C2426", stroke: "none" });
        r.addEventListener("mousemove", function (e) { tip.show("WACC " + (rowLab[i] * 100).toFixed(2) + "% · " + colFmt(colLab[j]) + "<br><b>$" + v.toFixed(2) + "</b> per ADR<br>" + (v / X.px.now - 1 >= 0 ? "+" : "") + pct(v / X.px.now - 1, 0) + " vs. $" + X.px.now.toFixed(2) + (i === 2 && j === 2 ? "<br><span class='m'>Base case</span>" : ""), e); });
        r.addEventListener("mouseleave", tip.hide);
      });
    });
    colLab.forEach(function (c, j) { txt(s, L + j * cw + cw / 2, T - 6, colFmt(c), { "text-anchor": "middle", "font-size": 10.5, fill: "#5E6B6E" }); });
    txt(s, 4, H - 8, "Rows: WACC", { "font-size": 10.5, fill: "#5E6B6E" });
  }
  function heatmaps() {
    var S = X.sens;
    heat("inv_heat_g", S.gordon, S.wacc, S.g, function (g) { return "g " + (g * 100).toFixed(1) + "%"; }, "Gordon growth: WACC × terminal growth");
    heat("inv_heat_x", S.exit, S.wacc, S.mult, function (m) { return m + "x"; }, "Exit multiple: WACC × EV/EBITDA");
  }

  function init() {
    football(); walk(); evidence();
    U.segOn("inv_scen", revenue); revenue();
    $("inv_oz").addEventListener("input", ozempic); ozempic();
    $("inv_pe").addEventListener("input", rerate); rerate();
    U.segOn("inv_pxmode", priceChart); priceChart();
    $("inv_pbear").addEventListener("input", probWeighted); $("inv_pbull").addEventListener("input", probWeighted); probWeighted();
    U.segOn("inv_map", stateMap); stateMap(); heatmaps();
    var tid; window.addEventListener("resize", function () { clearTimeout(tid); tid = setTimeout(function () { football(); revenue(); walk(); evidence(); rerate(); priceChart(); probWeighted(); stateMap(); heatmaps(); }, 150); });
  }
  return { init: init };
})();
try { INV.init(); } catch (e) { console.error("Part 10 failed to start:", e); }
