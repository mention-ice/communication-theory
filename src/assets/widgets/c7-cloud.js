/* Lecture 7, Sections 7.1 and 7.3: the round cloud. 800 draws of a pair z = (z1, z2) of independent N(0, sigma^2)
   (white), or of a pair with the correlation rho = 0.8 (correlated), and their coordinates in the orthonormal basis
   phi1 = (cos theta, sin theta), phi2 = (-sin theta, cos theta): z'1 = <z, phi1>, z'2 = <z, phi2>. White: whatever theta,
   the coordinates have the variance sigma^2 and no correlation, by (b) of the proposition on Gaussian vectors.
   Correlated: the cloud is an ellipse, the variances are sigma^2 (1 +- rho sin 2 theta) and the correlation
   rho cos 2 theta / sqrt(1 - rho^2 sin^2 2 theta) depends on theta. Left: the cloud, the basis (drag the tip of phi1)
   and the two coordinates of one draw. Right: the histograms of z'1 and z'2 and the laws that the theory gives.
   Draws into every [data-widget="c7-cloud"]. Optional argument: theta=30 (degrees). No libraries. */
(function () {
  "use strict";
  var NAME = "c7-cloud", SVGNS = "http://www.w3.org/2000/svg";
  var NPTS = 800, RHO = 0.8, LIM = 4.2, BW = 0.3;

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, cls, anchor) {
    var t = svg("text", { x: x, y: y, "class": cls || "tick", "text-anchor": anchor || "middle" }, parent);
    t.textContent = s;
    return t;
  }
  function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function num(x, d) { return (x < 0 ? "−" : "") + Math.abs(x).toFixed(d); }

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/); if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var th = isFinite(arg.theta) ? ((Math.round(arg.theta) % 360) + 360) % 360 : 30, white = true;
    // the draws: u1, u2 independent N(0, 1), by Box and Muller
    var r = rng(7031), U1 = [], U2 = [];
    for (var i = 0; i < NPTS; i++) {
      var a = Math.sqrt(-2 * Math.log(1 - r())), b = 2 * Math.PI * r();
      U1.push(a * Math.cos(b)); U2.push(a * Math.sin(b));
    }
    var hi = 0;   // the draw whose coordinates are drawn: about 2 sigma away, up and to the right
    for (i = 0; i < NPTS; i++) {
      var rad = Math.hypot(U1[i], U2[i]), ang = Math.atan2(U2[i], U1[i]) * 180 / Math.PI;
      if (rad > 2 && rad < 2.6 && ang > 50 && ang < 75) { hi = i; break; }
    }
    function z(i) { return white ? [U1[i], U2[i]] : [U1[i], RHO * U1[i] + Math.sqrt(1 - RHO * RHO) * U2[i]]; }

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: the same noise in every basis"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "angle <i>θ</i>"));
    var rt = el("input"); rt.type = "range"; rt.min = 0; rt.max = 359; rt.step = 1; rt.value = th;
    rt.setAttribute("aria-label", "angle of the basis, in degrees");
    var vt = el("span", "cw-ctl-val"); lab.appendChild(rt); lab.appendChild(vt); ctl.appendChild(lab);
    var tg = el("span", "cw-toggle"), bW = el("button", null, "white"), bC = el("button", null, "correlated, <i>ρ</i> = 0.8");
    bW.type = bC.type = "button"; tg.appendChild(bW); tg.appendChild(bC); ctl.appendChild(tg);
    box.appendChild(ctl);

    var pair = el("div", "cw-pair");
    // the cloud
    var f1 = el("div", "cw-figure cw-half");
    var P = 320, C = 160, S = (C - 8) / LIM;
    var sp = svg("svg", { viewBox: "0 0 " + P + " " + P, role: "img", "class": "cw-drag-y",
      "aria-label": "A cloud of 800 noise pairs and an orthonormal basis turned by the angle theta; drag the tip of the first vector." });
    f1.appendChild(sp);
    function PX(x) { return C + x * S; }
    function PY(y) { return C - y * S; }
    svg("line", { x1: PX(-LIM), x2: PX(LIM), y1: C, y2: C, "class": "grid" }, sp);
    svg("line", { x1: C, x2: C, y1: PY(-LIM), y2: PY(LIM), "class": "grid" }, sp);
    var dots = [];
    for (i = 0; i < NPTS; i++) dots.push(svg("circle", { r: 1.7, "class": "f-cloud" }, sp));
    var ax1 = svg("line", { "class": "c-sig c-thin" }, sp), ax2 = svg("line", { "class": "c-ok c-thin" }, sp);
    var pr1 = svg("line", { "class": "c-faint" }, sp), pr2 = svg("line", { "class": "c-faint" }, sp);
    var v1 = svg("line", { x1: C, y1: C, "class": "c-sig" }, sp), v2 = svg("line", { x1: C, y1: C, "class": "c-ok" }, sp);
    var ft1 = svg("circle", { r: 3.5, "class": "f-sig f-dot" }, sp), ft2 = svg("circle", { r: 3.5, "class": "f-ok f-dot" }, sp);
    var pz = svg("circle", { r: 4.5, "class": "f-ink f-dot" }, sp);
    var l1 = text(sp, 0, 0, "ϕ₁", "lbl-i t-sig"), l2 = text(sp, 0, 0, "ϕ₂", "lbl-i t-ok"), lz = text(sp, 0, 0, "z", "lbl-i", "start");
    var handle = svg("circle", { r: 8, "class": "handle", tabindex: 0, role: "slider", "aria-label": "drag to turn the basis",
      "aria-valuemin": 0, "aria-valuemax": 359 }, sp);
    text(sp, P - 6, P - 8, "scale: 1 tick = σ", "tick", "end");
    for (var n = -4; n <= 4; n++) if (n) {
      svg("line", { x1: PX(n), x2: PX(n), y1: C - 3, y2: C + 3, "class": "ax" }, sp);
      svg("line", { x1: C - 3, x2: C + 3, y1: PY(n), y2: PY(n), "class": "ax" }, sp);
    }

    // the two histograms
    var f2 = el("div", "cw-figure cw-half");
    var sh = svg("svg", { viewBox: "0 0 " + P + " " + P, role: "img",
      "aria-label": "Histograms of the two coordinates of the 800 draws, with the Gaussian laws that the theory gives." });
    f2.appendChild(sh);
    var HX0 = 12, HX1 = 308, panels = [[24, 140], [184, 300]];
    function HX(x) { return HX0 + (x + LIM) / (2 * LIM) * (HX1 - HX0); }
    var gH = [svg("g", {}, sh), svg("g", {}, sh)], hl = [];
    panels.forEach(function (pn, k) {
      svg("line", { x1: HX0, x2: HX1, y1: pn[1], y2: pn[1], "class": "ax" }, sh);
      for (var m = -4; m <= 4; m += 2) {
        svg("line", { x1: HX(m), x2: HX(m), y1: pn[1], y2: pn[1] + 4, "class": "ax" }, sh);
        text(sh, HX(m), pn[1] + 16, m === 0 ? "0" : (m < 0 ? "−" : "") + Math.abs(m) + "σ");
      }
      hl.push(text(sh, HX0, pn[0] - 6, "", "lbl " + (k ? "t-ok" : "t-sig"), "start"));
    });
    pair.appendChild(f1); pair.appendChild(f2); box.appendChild(pair);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "800 draws, with <i>σ</i> = 1. For the draw <i>z</i>, the dashed lines go to its coordinates " +
      "<i>z</i>′<sub>1</sub> = ⟨<i>z</i>, <i>ϕ</i><sub>1</sub>⟩ and <i>z</i>′<sub>2</sub> = ⟨<i>z</i>, <i>ϕ</i><sub>2</sub>⟩. " +
      "The dashed curves are the laws that the theory gives for the two coordinates; the variances written over the histograms are measured on the draws."));
    root.appendChild(box);

    function placeCloud() { for (var i = 0; i < NPTS; i++) { var p = z(i); dots[i].setAttribute("cx", PX(p[0]).toFixed(1)); dots[i].setAttribute("cy", PY(p[1]).toFixed(1)); } }
    function draw() {
      var t = th * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), L = LIM * 1.02, A = 2.6;
      ax1.setAttribute("x1", PX(-L * c)); ax1.setAttribute("y1", PY(-L * s)); ax1.setAttribute("x2", PX(L * c)); ax1.setAttribute("y2", PY(L * s));
      ax2.setAttribute("x1", PX(L * s)); ax2.setAttribute("y1", PY(-L * c)); ax2.setAttribute("x2", PX(-L * s)); ax2.setAttribute("y2", PY(L * c));
      v1.setAttribute("x2", PX(A * c)); v1.setAttribute("y2", PY(A * s));
      v2.setAttribute("x2", PX(-A * s)); v2.setAttribute("y2", PY(A * c));
      handle.setAttribute("cx", PX(A * c)); handle.setAttribute("cy", PY(A * s)); handle.setAttribute("aria-valuenow", th);
      l1.setAttribute("x", PX((A + 0.5) * c - 0.5 * s)); l1.setAttribute("y", PY((A + 0.5) * s + 0.5 * c) + 5);
      l2.setAttribute("x", PX(-(A + 0.5) * s - 0.5 * c)); l2.setAttribute("y", PY((A + 0.5) * c - 0.5 * s) + 5);
      var p = z(hi), c1 = p[0] * c + p[1] * s, c2 = -p[0] * s + p[1] * c;
      pz.setAttribute("cx", PX(p[0])); pz.setAttribute("cy", PY(p[1]));
      lz.setAttribute("x", PX(p[0]) + 7); lz.setAttribute("y", PY(p[1]) - 7);
      ft1.setAttribute("cx", PX(c1 * c)); ft1.setAttribute("cy", PY(c1 * s));
      ft2.setAttribute("cx", PX(-c2 * s)); ft2.setAttribute("cy", PY(c2 * c));
      pr1.setAttribute("x1", PX(p[0])); pr1.setAttribute("y1", PY(p[1])); pr1.setAttribute("x2", PX(c1 * c)); pr1.setAttribute("y2", PY(c1 * s));
      pr2.setAttribute("x1", PX(p[0])); pr2.setAttribute("y1", PY(p[1])); pr2.setAttribute("x2", PX(-c2 * s)); pr2.setAttribute("y2", PY(c2 * c));

      // coordinates of all the draws
      var Z1 = [], Z2 = [], s11 = 0, s22 = 0, s12 = 0;
      for (var i = 0; i < NPTS; i++) {
        var q = z(i), a1 = q[0] * c + q[1] * s, a2 = -q[0] * s + q[1] * c;
        Z1.push(a1); Z2.push(a2); s11 += a1 * a1; s22 += a2 * a2; s12 += a1 * a2;
      }
      var var1 = s11 / NPTS, var2 = s22 / NPTS, corr = s12 / Math.sqrt(s11 * s22);
      var sin2 = Math.sin(2 * t), th1 = white ? 1 : 1 + RHO * sin2, th2 = white ? 1 : 1 - RHO * sin2;
      [[Z1, th1, var1], [Z2, th2, var2]].forEach(function (h, k) {
        var g = gH[k], pn = panels[k], nb = Math.round(2 * LIM / BW), cnt = [];
        clear(g);
        for (var b = 0; b < nb; b++) cnt.push(0);
        h[0].forEach(function (x) { var b = Math.floor((x + LIM) / BW); if (b >= 0 && b < nb) cnt[b]++; });
        var peak = 1 / Math.sqrt(2 * Math.PI * h[1]), dmax = peak;
        cnt.forEach(function (n) { dmax = Math.max(dmax, n / (NPTS * BW)); });
        dmax *= 1.08;
        var hgt = pn[1] - pn[0];
        cnt.forEach(function (n, b) {
          if (!n) return;
          var hh = n / (NPTS * BW) / dmax * hgt;
          svg("rect", { x: HX(-LIM + b * BW) + 0.5, width: HX(BW) - HX(0) - 1, y: pn[1] - hh, height: hh, "class": k ? "f-ok-soft" : "f-sig-bar" }, g);
        });
        var d = "";
        for (var j = 0; j <= 200; j++) {
          var x = -LIM + 2 * LIM * j / 200, dens = Math.exp(-x * x / (2 * h[1])) / Math.sqrt(2 * Math.PI * h[1]);
          d += (j ? "L" : "M") + HX(x).toFixed(1) + " " + (pn[1] - dens / dmax * hgt).toFixed(1);
        }
        svg("path", { d: d, "class": "c-faint", style: "stroke: var(--ink); stroke-width: 1.5" }, g);
        hl[k].textContent = "z′" + (k ? "₂" : "₁") + " = ⟨z, ϕ" + (k ? "₂" : "₁") + "⟩: variance " + h[2].toFixed(2) + " σ²";
      });

      var rr = "<b><i>θ</i> = " + th + "°</b>: on the 800 draws, the coordinates have the variances " + var1.toFixed(2) + " <i>σ</i><sup>2</sup> and " +
        var2.toFixed(2) + " <i>σ</i><sup>2</sup>, and the correlation " + num(corr, 2) + ". ";
      rr += white
        ? "Whatever the angle, they are independent and N(0, <i>σ</i><sup>2</sup>), as in the first basis: the cloud is round, and white noise looks the same in every orthonormal basis."
        : "This noise is not the same in every direction: the variances change with the angle, and the coordinates are correlated except along the axes of the ellipse (<i>θ</i> = 45° or 135°).";
      read.innerHTML = rr;
      vt.textContent = th + "°";
      bW.setAttribute("aria-pressed", white ? "true" : "false");
      bC.setAttribute("aria-pressed", white ? "false" : "true");
    }
    function setTh(x) { th = ((Math.round(x) % 360) + 360) % 360; rt.value = th; draw(); }
    rt.addEventListener("input", function () { th = parseInt(rt.value, 10); draw(); });
    bW.addEventListener("click", function () { white = true; placeCloud(); draw(); });
    bC.addEventListener("click", function () { white = false; placeCloud(); draw(); });
    var drag = false;
    function fromEvent(ev) {
      var rc = sp.getBoundingClientRect(), x = (ev.clientX - rc.left) / rc.width * P - C, y = C - (ev.clientY - rc.top) / rc.height * P;
      if (Math.hypot(x, y) > 6) setTh(Math.atan2(y, x) * 180 / Math.PI);
    }
    handle.addEventListener("pointerdown", function (ev) { drag = true; handle.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    handle.addEventListener("pointermove", function (ev) { if (drag) fromEvent(ev); });
    handle.addEventListener("pointerup", function () { drag = false; });
    handle.addEventListener("pointercancel", function () { drag = false; });
    handle.addEventListener("keydown", function (ev) {
      var d = ev.shiftKey ? 15 : 1;
      if (ev.key === "ArrowRight" || ev.key === "ArrowUp") setTh(th + d);
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") setTh(th - d);
      else return;
      ev.preventDefault();
    });
    placeCloud(); draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
