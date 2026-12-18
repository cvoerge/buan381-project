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

  function init() {
    football(); walk(); evidence();
    U.segOn("inv_scen", revenue); revenue();
    $("inv_oz").addEventListener("input", ozempic); ozempic();
    $("inv_pe").addEventListener("input", rerate); rerate();
    var tid; window.addEventListener("resize", function () { clearTimeout(tid); tid = setTimeout(function () { football(); revenue(); walk(); evidence(); rerate(); }, 150); });
  }
  return { init: init };
})();
try { INV.init(); } catch (e) { console.error("Part 10 failed to start:", e); }
