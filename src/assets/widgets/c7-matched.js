/* Lecture 7, after Remark 7.2 (end of Section 7.6): the matched filter at work. Sixteen BPSK symbols a_k = +-sqrt(Es), sqrt(Es) = 1, on the root
   raised cosine g (roll-off 1/2, Section 6.7), and a white Gaussian noise with PSD N0/2. The computation is done on a grid
   of FS = 24 points per symbol period: the noise is a sequence of independent N(0, (N0/2) FS), which is white noise
   seen in the band [-FS/2, FS/2] (16 times the band of the signal), and the filter computes the inner products
   (h * Y)(t) = int Y(u) g(u - t) du as Riemann sums. Top: x(t) and the received Y(t) as drawn. Middle: the output of the
   matched filter g(-t), without noise (dashed: sum_k a_k v(t - kT)) and with it; its samples at the times kT are
   y_k = a_k + z_k, z_k ~ N(0, N0/2) (7.9). Bottom: the samples on a line, with the two laws N(+-1, N0/2).
   Draws into every [data-widget="c7-matched"]. Optional argument: snr=8 (Es/N0 in dB). No libraries. */
(function () {
  "use strict";
  var NAME = "c7-matched", SVGNS = "http://www.w3.org/2000/svg";
  var FS = 24, K = 16, ALPHA = 0.5, SPAN = 6, TA = -8, TB = K + 8, VA = -1.5, VB = K + 0.5;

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
  function rich(parent, x, y, segs, cls, anchor) {   // text with subscripts: segs = [[text], [subscript, 1], ...]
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
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function g(t) {   // root raised cosine (Section 6.7), T = 1, with its limits
    var a = ALPHA;
    if (Math.abs(t) < 1e-9) return 1 - a + 4 * a / Math.PI;
    var d = 1 - 16 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return a / Math.SQRT2 * ((1 + 2 / Math.PI) * Math.sin(Math.PI / (4 * a)) + (1 - 2 / Math.PI) * Math.cos(Math.PI / (4 * a)));
    return (Math.sin(Math.PI * (1 - a) * t) + 4 * a * t * Math.cos(Math.PI * (1 + a) * t)) / (Math.PI * t * d);
  }
  var NI = (TB - TA) * FS + 1, GH = SPAN * FS, GT = [];
  for (var j = -GH; j <= GH; j++) GT.push(g(j / FS));
  function idx(t) { return Math.round((t - TA) * FS); }

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/); if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var snr = isFinite(arg.snr) ? Math.min(16, Math.max(-2, arg.snr)) : 8, seed = 1729;
    var A, Xs, U, YS, YN;   // symbols, x on the grid, unit noise, filter outputs of x and of the unit noise

    function draw_new() {
      var r = rng(seed++);
      A = []; for (var k = 0; k < K; k++) A.push(r() < 0.5 ? -1 : 1);
      Xs = new Float64Array(NI); U = new Float64Array(NI);
      for (var i = 0; i < NI; i++) {
        var t = TA + i / FS, x = 0;
        for (k = 0; k < K; k++) { var d = Math.round((t - k) * FS); if (Math.abs(d) <= GH) x += A[k] * GT[d + GH]; }
        Xs[i] = x;
        var a = Math.sqrt(-2 * Math.log(1 - r())), b = 2 * Math.PI * r();
        U[i] = a * Math.cos(b);
      }
      YS = new Float64Array(NI); YN = new Float64Array(NI);
      var m0 = idx(VA), m1 = idx(VB);
      for (var m = m0; m <= m1; m++) {
        var s1 = 0, s2 = 0;
        for (var jj = -GH; jj <= GH; jj++) { var ii = m + jj; if (ii >= 0 && ii < NI) { s1 += Xs[ii] * GT[jj + GH]; s2 += U[ii] * GT[jj + GH]; } }
        YS[m] = s1 / FS; YN[m] = s2 / FS;
      }
    }

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: from the waveform to the numbers"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "<i>E<sub>s</sub></i>/<i>N</i><sub>0</sub>"));
    var rs = el("input"); rs.type = "range"; rs.min = -2; rs.max = 16; rs.step = 0.5; rs.value = snr;
    rs.setAttribute("aria-label", "signal-to-noise ratio Es/N0 in decibels");
    var vs = el("span", "cw-ctl-val"); lab.appendChild(rs); lab.appendChild(vs); ctl.appendChild(lab);
    var again = el("button", "cw-btn cw-primary", "Send again"); again.type = "button"; ctl.appendChild(again);
    box.appendChild(ctl);

    var fig = el("div", "cw-figure");
    var s = svg("svg", { viewBox: "0 0 600 470", role: "img",
      "aria-label": "Top: the received noisy signal. Middle: the output of the matched filter and its samples. Bottom: the samples on a line with the two Gaussian laws." });
    fig.appendChild(s); box.appendChild(fig);
    var X0 = 30, X1 = 590;
    function X(t) { return X0 + (t - VA) / (VB - VA) * (X1 - X0); }
    var cid = NAME + "-clip-" + Math.random().toString(36).slice(2, 8);
    var defs = svg("defs", {}, s);
    function clip(y0, y1, n) { var c = svg("clipPath", { id: cid + n }, defs); svg("rect", { x: X0, y: y0, width: X1 - X0, height: y1 - y0 }, c); return "url(#" + cid + n + ")"; }
    // panel 1: the received signal
    var P1 = [30, 150], C1 = 90, S1 = 60 / 4.2;
    text(s, X0, 16, "received: Y(t) = x(t) + noise, as drawn; thick: x(t); hollow dots: Y(kT)", "lbl", "start");
    svg("line", { x1: X0, x2: X1, y1: C1, y2: C1, "class": "ax" }, s);
    var g1 = svg("g", { "clip-path": clip(P1[0], P1[1], 1) }, s);
    var pY = svg("path", { "class": "c-noise c-thin", style: "stroke-opacity: 0.75" }, g1), pX = svg("path", { "class": "c-sig" }, g1);
    var gH = svg("g", {}, g1);
    // panel 2: after the matched filter
    var P2 = [194, 314], C2 = 254, S2 = 60 / 2.4;
    rich(s, X0, 180, [["after the matched filter g(−t); dashed: without noise; dots: y"], ["k", 1]], "lbl", "start");
    svg("line", { x1: X0, x2: X1, y1: C2, y2: C2, "class": "ax" }, s);
    [-1, 1].forEach(function (lv) { svg("line", { x1: X0, x2: X1, y1: C2 - lv * S2, y2: C2 - lv * S2, "class": "c-level" }, s); });
    text(s, X0 - 4, C2 - S2 + 4, "1", "tick", "end"); text(s, X0 - 4, C2 + S2 + 4, "−1", "tick", "end");
    for (var k = 0; k < K; k += 5) {
      svg("line", { x1: X(k), x2: X(k), y1: P2[1], y2: P2[1] + 4, "class": "ax" }, s);
      text(s, X(k), P2[1] + 17, k === 0 ? "0" : k + "T");
    }
    var g2 = svg("g", { "clip-path": clip(P2[0], P2[1], 2) }, s);
    var pS = svg("path", { "class": "c-faint" }, g2), pR = svg("path", { "class": "c-strong" }, g2);
    var gD = svg("g", {}, g2);
    // panel 3: the samples on a line
    var LX0 = 44, LX1 = 576, LY = 444, LH = 70;
    function LXf(y) { return LX0 + (y + 3) / 6 * (LX1 - LX0); }
    rich(s, X0, 352, [["the samples y"], ["k", 1], [", and the laws N(±√E"], ["s", 1], [", N"], ["0", 1], ["/2) of y"], ["k", 1], [" given a"], ["k", 1]], "lbl", "start");
    svg("line", { x1: LX0, x2: LX1, y1: LY, y2: LY, "class": "ax" }, s);
    [[-1, "−√E"], [0, ""], [1, "+√E"]].forEach(function (tk) {
      svg("line", { x1: LXf(tk[0]), x2: LXf(tk[0]), y1: LY, y2: LY + 4, "class": "ax" }, s);
      rich(s, LXf(tk[0]), LY + 17, tk[1] ? [[tk[1]], ["s", 1]] : [["0"]]);
    });
    var bm = svg("path", { "class": "c-ink c-thin" }, s), bp = svg("path", { "class": "c-sig c-thin" }, s);
    var gL = svg("g", {}, s);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "The noise is drawn with 24 values per symbol period, in a band 16 times as wide as that of the signal: white noise itself has no value at a time <i>t</i>, " +
      "and the wider the band of the drawing, the wilder the top curve. The samples of the matched filter do not depend on this choice: they are inner products. " +
      "Pulse: the root raised cosine with <i>α</i> = 1/2. Dots in the colour of the signal: <i>a<sub>k</sub></i> = +√<i>E<sub>s</sub></i>; dark dots: <i>a<sub>k</sub></i> = −√<i>E<sub>s</sub></i>."));
    root.appendChild(box);

    function draw() {
      var N0 = Math.pow(10, -snr / 10), sd = Math.sqrt(N0 / 2 * FS), sn = Math.sqrt(N0 / 2);
      var i0 = idx(VA), i1 = idx(VB), dx = "", dy = "", ds = "", dr = "", i, t;
      for (i = i0; i <= i1; i++) {
        t = TA + i / FS;
        var L = (i > i0 ? "L" : "M") + X(t).toFixed(1) + " ";
        dx += L + (C1 - Xs[i] * S1).toFixed(1);
        dy += L + (C1 - (Xs[i] + sd * U[i]) * S1).toFixed(1);
        ds += L + (C2 - YS[i] * S2).toFixed(1);
        dr += L + (C2 - (YS[i] + sd * YN[i]) * S2).toFixed(1);
      }
      pX.setAttribute("d", dx); pY.setAttribute("d", dy); pS.setAttribute("d", ds); pR.setAttribute("d", dr);
      clear(gH); clear(gD); clear(gL);
      var mse = 0;
      for (var k = 0; k < K; k++) {
        var ik = idx(k), yk = YS[ik] + sd * YN[ik];
        mse += (yk - A[k]) * (yk - A[k]);
        svg("circle", { cx: X(k), cy: C1 - (Xs[ik] + sd * U[ik]) * S1, r: 3.6, "class": "f-hollow" }, gH);
        svg("circle", { cx: X(k), cy: C2 - yk * S2, r: 4.5, "class": "f-dot " + (A[k] > 0 ? "f-sig" : "f-ink") }, gD);
        var yc = Math.max(-3, Math.min(3, yk));
        svg("circle", { cx: LXf(yc), cy: LY - 7 - (k % 2) * 7, r: 4.5, "class": "f-dot " + (A[k] > 0 ? "f-sig" : "f-ink") }, gL);
      }
      mse /= K;
      var dm = "", dp = "";
      for (i = 0; i <= 300; i++) {
        var y = -3 + 6 * i / 300, em = Math.exp(-(y + 1) * (y + 1) / N0), ep = Math.exp(-(y - 1) * (y - 1) / N0);
        dm += (i ? "L" : "M") + LXf(y).toFixed(1) + " " + (LY - em * LH).toFixed(1);
        dp += (i ? "L" : "M") + LXf(y).toFixed(1) + " " + (LY - ep * LH).toFixed(1);
      }
      bm.setAttribute("d", dm); bp.setAttribute("d", dp);
      read.innerHTML = "<b><i>E<sub>s</sub></i>/<i>N</i><sub>0</sub> = " + snr.toFixed(1) + " dB</b>, so <i>N</i><sub>0</sub>/2 = " + (N0 / 2).toFixed(3) +
        ". After the matched filter, <i>y<sub>k</sub></i> = <i>a<sub>k</sub></i> + <i>z<sub>k</sub></i> with <i>z<sub>k</sub></i> ~ N(0, <i>N</i><sub>0</sub>/2): the mean square of the 16 values of <i>z<sub>k</sub></i>, " +
        mse.toFixed(3) + " here, estimates <i>N</i><sub>0</sub>/2. The noise drawn on top has the standard deviation " + sd.toFixed(2) + ", which only measures the band of the drawing.";
      vs.textContent = snr.toFixed(1) + " dB";
    }
    rs.addEventListener("input", function () { snr = parseFloat(rs.value); draw(); });
    again.addEventListener("click", function () { draw_new(); draw(); });
    draw_new(); draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
