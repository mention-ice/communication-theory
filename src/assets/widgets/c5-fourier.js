/* Lecture 5, Section 5.4: the Fourier series of a signal of duration T = 1, drawn by the reader or chosen among three.
   x is kept on M = 1024 points of [-1/2, 1/2); its coordinates a_k = <x, phi_k> (5.5) are Riemann sums, and the partial
   sum x_N = sum_{|k| <= N} a_k phi_k, the projection of x on 2N + 1 basis signals, is drawn on top of x. Readout: the
   share of the energy of x carried by the kept coordinates (Bessel), so the energy of the error, and how far the sum
   rises above the highest value of x (about 9 % of a jump, the Gibbs phenomenon, however large N).
   Draws into every [data-widget="c5-fourier"]. No libraries. */
(function () {
  "use strict";
  var NAME = "c5-fourier", SVGNS = "http://www.w3.org/2000/svg";
  var M = 1024, KMAX = 40, P = 520, YM = 1.6;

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
  function rich(parent, x, y, segs, cls, anchor) {   // segs = [[text], [subscript, 1], ...]
    var t = svg("text", { x: x, y: y, "class": cls || "tick", "text-anchor": anchor || "middle" }, parent), down = false;
    segs.forEach(function (sg) {
      var sp = svg("tspan", {}, t);
      if (sg[1] && !down) { sp.setAttribute("dy", 4); sp.setAttribute("font-size", "0.78em"); down = true; }
      else if (sg[1]) sp.setAttribute("font-size", "0.78em");
      else if (down) { sp.setAttribute("dy", -4); down = false; }
      sp.textContent = sg[0];
    });
    return t;
  }
  function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }

  // tables of cos and sin for the coordinates (on the M points) and for the sums (on the P + 1 points drawn)
  var TM = new Float64Array(M), C = new Float64Array((KMAX + 1) * M), S = new Float64Array((KMAX + 1) * M);
  var TP = new Float64Array(P + 1), CP = new Float64Array((KMAX + 1) * (P + 1)), SP = new Float64Array((KMAX + 1) * (P + 1));
  (function () {
    var m, k;
    for (m = 0; m < M; m++) TM[m] = -0.5 + (m + 0.5) / M;
    for (m = 0; m <= P; m++) TP[m] = -0.5 + m / P;
    for (k = 0; k <= KMAX; k++) {
      for (m = 0; m < M; m++) { C[k * M + m] = Math.cos(2 * Math.PI * k * TM[m]); S[k * M + m] = Math.sin(2 * Math.PI * k * TM[m]); }
      for (m = 0; m <= P; m++) { CP[k * (P + 1) + m] = Math.cos(2 * Math.PI * k * TP[m]); SP[k * (P + 1) + m] = Math.sin(2 * Math.PI * k * TP[m]); }
    }
  })();
  var SHAPES = {
    square: function (t) { return Math.abs(t) < 0.25 ? 1 : -1; },
    triangle: function (t) { return 1 - 4 * Math.abs(t); },
    sawtooth: function (t) { return 2 * t; },
    drawing: function (t) {   // a first drawing, to be drawn over
      return 0.9 * Math.exp(-Math.pow((t + 0.22) / 0.07, 2)) + (t > 0.12 ? 0.55 : -0.35) - 0.25 * Math.sin(6 * Math.PI * t) * (t > 0.12 ? 1 : 0);
    }
  };

  function build(root) {
    var which = "square", N = 5, x = new Float64Array(M), re = new Float64Array(KMAX + 1), im = new Float64Array(KMAX + 1), Ex = 1;
    function load(name) { for (var m = 0; m < M; m++) x[m] = SHAPES[name](TM[m]); coords(); }
    function coords() {
      var e = 0, m, k;
      for (m = 0; m < M; m++) e += x[m] * x[m];
      Ex = e / M;
      for (k = 0; k <= KMAX; k++) {
        var sr = 0, si = 0, o = k * M;
        for (m = 0; m < M; m++) { sr += x[m] * C[o + m]; si -= x[m] * S[o + m]; }
        re[k] = sr / M; im[k] = si / M;
      }
    }

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: draw a signal, watch its Fourier series"));
    var ctl = el("div", "cw-controls");
    var tg = el("span", "cw-toggle"), btn = {};
    [["square", "square"], ["triangle", "triangle"], ["sawtooth", "sawtooth"], ["drawing", "your drawing"]].forEach(function (p) {
      var b = el("button", null, p[1]); b.type = "button"; tg.appendChild(b); btn[p[0]] = b;
      b.addEventListener("click", function () { which = p[0]; load(which); draw(); });
    });
    ctl.appendChild(tg);
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "<i>N</i>"));
    var rN = el("input"); rN.type = "range"; rN.min = 0; rN.max = KMAX; rN.step = 1; rN.value = N;
    rN.setAttribute("aria-label", "number N: the sum keeps the coordinates a_k with |k| at most N");
    var vN = el("span", "cw-ctl-val"); lab.appendChild(rN); lab.appendChild(vN); ctl.appendChild(lab);
    box.appendChild(ctl);

    // the signal and its partial sum; drawing on this picture changes x
    var fA = el("div", "cw-figure");
    var W = 520, H = 232, X0 = 38, X1 = 508, YC = 112, YS = 92 / YM;
    var sA = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "cw-drag-y", style: "cursor: crosshair",
      "aria-label": "The signal x on one period, which can be drawn with the pointer, and the partial sum of its Fourier series." });
    fA.appendChild(sA); box.appendChild(fA);
    function AX(t) { return X0 + (t + 0.5) * (X1 - X0); }
    function AY(y) { return YC - y * YS; }
    [-1, 1].forEach(function (v) {
      svg("line", { x1: X0, x2: X1, y1: AY(v), y2: AY(v), "class": "grid" }, sA);
      text(sA, X0 - 5, AY(v) + 4, v < 0 ? "−1" : "1", "tick", "end");
    });
    svg("line", { x1: X0, x2: X1, y1: YC, y2: YC, "class": "ax" }, sA);
    text(sA, X0 - 5, YC + 4, "0", "tick", "end");
    [[-0.5, "−T/2"], [0, "0"], [0.5, "T/2"]].forEach(function (p) {
      svg("line", { x1: AX(p[0]), x2: AX(p[0]), y1: AY(-YM), y2: AY(YM), "class": "grid" }, sA);
      text(sA, AX(p[0]), H - 8, p[1]);
    });
    var gap = svg("path", { "class": "f-gap" }, sA);
    var px = svg("path", { "class": "c-strong", style: "stroke-opacity: 0.45; stroke-width: 3" }, sA);
    var pN = svg("path", { "class": "c-sig" }, sA);
    rich(sA, X0, 14, [["grey: x, coloured: x"], ["N", 1], ["; draw on the picture to change x"]], "lbl", "start");

    // the coordinates |a_k|
    var fB = el("div", "cw-figure");
    var sB = svg("svg", { viewBox: "0 0 520 132", role: "img", "aria-label": "The moduli of the coordinates a_k, for k from -40 to 40." });
    fB.appendChild(sB); box.appendChild(fB);
    var BX0 = 38, BX1 = 508, BY0 = 100, BY1 = 26;
    function BX(k) { return BX0 + (k + KMAX + 0.5) / (2 * KMAX + 1) * (BX1 - BX0); }
    rich(sB, BX0, 13, [["|a"], ["k", 1], ["|: the coordinates of x (coloured: those kept in x"], ["N", 1], [")"]], "lbl", "start");
    svg("line", { x1: BX0, x2: BX1, y1: BY0, y2: BY0, "class": "ax" }, sB);
    [-40, -20, 0, 20, 40].forEach(function (k) {
      svg("line", { x1: BX(k), x2: BX(k), y1: BY0, y2: BY0 + 4, "class": "ax" }, sB);
      text(sB, BX(k), BY0 + 17, k < 0 ? "−" + (-k) : String(k));
    });
    text(sB, BX1, BY0 + 30, "k", "lbl-i", "end");
    var gB = svg("g", {}, sB);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "<i>x<sub>N</sub></i> is the projection of <i>x</i> on the 2<i>N</i> + 1 signals <i>ϕ<sub>k</sub></i> with |<i>k</i>| ≤ <i>N</i> (Section 5.2): the nearest such sum in energy. " +
      "The series sees <i>x</i> repeated with the period <i>T</i>, so a signal whose end is not at the height of its start has a jump there too. " +
      "The shaded area is the error <i>x</i> − <i>x<sub>N</sub></i>."));
    root.appendChild(box);

    function sumAt(i) {
      var s = re[0];
      for (var k = 1; k <= N; k++) { var o = k * (P + 1) + i; s += 2 * (re[k] * CP[o] - im[k] * SP[o]); }
      return s;
    }
    function xAt(i) { var m = Math.min(M - 1, Math.max(0, Math.floor((TP[i] + 0.5) * M))); return x[m]; }
    function draw() {
      var dx = "", dn = "", top = "", bot = "", i, xmax = -Infinity, xmin = Infinity, smax = -Infinity;
      for (i = 0; i <= P; i++) {
        var xv = xAt(i), sv = sumAt(i), X = AX(TP[i]).toFixed(1);
        var yx = AY(Math.max(-YM, Math.min(YM, xv))).toFixed(1), ys = AY(Math.max(-YM, Math.min(YM, sv))).toFixed(1);
        dx += (i ? "L" : "M") + X + " " + yx;
        dn += (i ? "L" : "M") + X + " " + ys;
        top += (i ? "L" : "M") + X + " " + yx;
        bot = "L" + X + " " + ys + bot;
        if (xv > xmax) xmax = xv; if (xv < xmin) xmin = xv; if (sv > smax) smax = sv;
      }
      px.setAttribute("d", dx); pN.setAttribute("d", dn); gap.setAttribute("d", top + bot + "Z");
      // coordinates
      clear(gB);
      var amax = 0, k, a = [];
      for (k = -KMAX; k <= KMAX; k++) { var kk = Math.abs(k), v = Math.hypot(re[kk], im[kk]); a.push(v); if (v > amax) amax = v; }
      amax = amax || 1;
      for (k = -KMAX; k <= KMAX; k++) {
        var val = a[k + KMAX], kept = Math.abs(k) <= N, y = BY0 - val / amax * (BY0 - BY1);
        svg("line", { x1: BX(k), x2: BX(k), y1: BY0, y2: y, "class": kept ? "c-sig c-thin" : "c-stem" }, gB);
        svg("circle", { cx: BX(k), cy: y, r: kept ? 2.8 : 1.8, "class": kept ? "f-sig" : "f-erase" }, gB);
      }
      // readout
      var kept = re[0] * re[0];
      for (k = 1; k <= N; k++) kept += 2 * (re[k] * re[k] + im[k] * im[k]);
      var share = Ex > 0 ? Math.min(1, kept / Ex) : 1, err = Math.max(0, 1 - share), range = xmax - xmin;
      var pct = function (p) { p *= 100; return p >= 99.95 && p < 100 ? "99.9" : p < 0.1 && p > 0 ? p.toFixed(2) : p.toFixed(1); };
      var r = "<b><i>N</i> = " + N + "</b> (" + (2 * N + 1) + " term" + (N ? "s" : "") + "): the coordinates kept carry " + pct(share) +
        " % of the energy of <i>x</i>, so the error <i>x</i> − <i>x<sub>N</sub></i> has " + pct(err) + " % of it. ";
      if (range > 1e-9) {
        for (var m = 0; m < M; m++) {   // the highest value of the sum, on the finer grid of the M points
          var sm = re[0];
          for (k = 1; k <= N; k++) sm += 2 * (re[k] * C[k * M + m] - im[k] * S[k * M + m]);
          if (sm > smax) smax = sm;
        }
        var over = (smax - xmax) / range;
        r += over > 0.002 ? "The sum rises above the highest value of <i>x</i> by " + (100 * over).toFixed(1) + " % of the range of <i>x</i>."
          : "The sum does not rise above the highest value of <i>x</i>.";
      }
      read.innerHTML = r;
      vN.textContent = String(N);
      for (var nm in btn) btn[nm].setAttribute("aria-pressed", nm === which ? "true" : "false");
    }
    rN.addEventListener("input", function () { N = parseInt(rN.value, 10); draw(); });

    // drawing: the pointer sets x between its last two positions
    var drawing = false, last = null;
    function at(ev) {
      var r = sA.getBoundingClientRect();
      var t = ((ev.clientX - r.left) / r.width * W - X0) / (X1 - X0) - 0.5;
      var y = (YC - (ev.clientY - r.top) / r.height * H) / YS;
      return [Math.max(-0.5, Math.min(0.5, t)), Math.max(-1.5, Math.min(1.5, y))];
    }
    function paint(p, q) {
      var m0 = Math.floor((p[0] + 0.5) * M), m1 = Math.floor((q[0] + 0.5) * M);
      if (m0 > m1) { var tmp = p; p = q; q = tmp; tmp = m0; m0 = m1; m1 = tmp; }
      m0 = Math.max(0, m0); m1 = Math.min(M - 1, m1);
      for (var m = m0; m <= m1; m++) {
        var u = m1 === m0 ? 1 : (m - m0) / (m1 - m0);
        x[m] = p[1] + (q[1] - p[1]) * u;
      }
    }
    sA.addEventListener("pointerdown", function (ev) {
      drawing = true; sA.setPointerCapture(ev.pointerId);
      if (which !== "drawing") which = "drawing";
      last = at(ev); paint(last, last); coords(); draw(); ev.preventDefault();
    });
    sA.addEventListener("pointermove", function (ev) {
      if (!drawing) return;
      var p = at(ev); paint(last, p); last = p; coords(); draw();
    });
    function end() { drawing = false; last = null; }
    sA.addEventListener("pointerup", end);
    sA.addEventListener("pointercancel", end);
    load(which); draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
