/* Lecture 5, Section 5.5: the samples of a band-limited signal are its coordinates in the sinc basis.
   T = 1 (so W = 1). The signal is x(t) = sum_{|k| <= 8} x(k) sinc(t - k), shaped by dragging its 17 samples.
   The partial sum x_n keeps the samples with |k| <= n. Readout: the energy T sum |x(kT)|^2 (part (b)), the energy of
   the error x - x_n, and its largest value over t, which Step 4 bounds by sqrt(W) ||x - x_n||: in a band, a small
   error in energy is small at every time (compare the Fourier series of a square wave, Section 5.2).
   Draws into every [data-widget="c5-sinc"]. No libraries. */
(function () {
  "use strict";
  var NAME = "c5-sinc", SVGNS = "http://www.w3.org/2000/svg", K = 8, TL = 10.5, NP = 840, VMAX = 1.4;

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
  function sinc(t) { return Math.abs(t) < 1e-12 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t); }
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // sinc(t - k) on the drawing grid, once
  var TG = new Float64Array(NP + 1), SG = [];
  (function () {
    for (var i = 0; i <= NP; i++) TG[i] = -TL + 2 * TL * i / NP;
    for (var k = -K; k <= K; k++) {
      var a = new Float64Array(NP + 1);
      for (i = 0; i <= NP; i++) a[i] = sinc(TG[i] - k);
      SG.push(a);
    }
  })();
  var START = [0, 0, 0.15, -0.25, 0.1, 0.55, 1.05, 1.2, 0.6, -0.35, -0.6, -0.1, 0.5, 0.35, 0, -0.15, 0];

  function build(root) {
    var v = START.slice(), n = 4, sincs = true, seed = 5;
    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: the samples are the coordinates"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "terms |<i>k</i>| ≤ <i>n</i>"));
    var rn = el("input"); rn.type = "range"; rn.min = 0; rn.max = K; rn.step = 1; rn.value = n;
    rn.setAttribute("aria-label", "the partial sum keeps the samples with |k| at most n");
    var vn = el("span", "cw-ctl-val"); lab.appendChild(rn); lab.appendChild(vn); ctl.appendChild(lab);
    var tg = el("span", "cw-toggle"), bs = el("button", null, "show the sincs"); bs.type = "button"; tg.appendChild(bs); ctl.appendChild(tg);
    var bn = el("button", "cw-btn", "New samples"); bn.type = "button"; ctl.appendChild(bn);
    var b1 = el("button", "cw-btn", "One sample"); b1.type = "button"; ctl.appendChild(b1);
    box.appendChild(ctl);

    var fig = el("div", "cw-figure");
    var W = 560, H = 262, X0 = 34, X1 = 552, YC = 124, YS = 96 / VMAX;
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "cw-drag-y",
      "aria-label": "A band-limited signal and its 17 samples, which can be dragged up and down, with the partial sum of the sampling formula." });
    fig.appendChild(s); box.appendChild(fig);
    function X(t) { return X0 + (t + TL) / (2 * TL) * (X1 - X0); }
    function Y(y) { return YC - y * YS; }
    var cid = NAME + "-clip-" + Math.random().toString(36).slice(2, 8);
    var cp = svg("clipPath", { id: cid }, svg("defs", {}, s));
    svg("rect", { x: X0, y: Y(VMAX * 1.25), width: X1 - X0, height: Y(-VMAX * 1.25) - Y(VMAX * 1.25) }, cp);
    [-1, 1].forEach(function (y) {
      svg("line", { x1: X0, x2: X1, y1: Y(y), y2: Y(y), "class": "grid" }, s);
      text(s, X0 - 5, Y(y) + 4, y < 0 ? "−1" : "1", "tick", "end");
    });
    svg("line", { x1: X0, x2: X1, y1: YC, y2: YC, "class": "ax" }, s);
    for (var k = -K; k <= K; k += 2) {
      svg("line", { x1: X(k), x2: X(k), y1: YC, y2: YC + 4, "class": "ax" }, s);
    }
    [-8, -4, 0, 4, 8].forEach(function (k) { text(s, X(k), H - 8, k === 0 ? "0" : (k < 0 ? "−" : "") + Math.abs(k) + "T"); });
    rich(s, X0, 14, [["dashed: x; coloured: x"], ["n", 1], [" (samples |k| ≤ n); drag the samples"]], "lbl", "start");
    var gS = svg("g", { "clip-path": "url(#" + cid + ")" }, s);
    var pX = svg("path", { "class": "c-dash", "clip-path": "url(#" + cid + ")" }, s);
    var pN = svg("path", { "class": "c-sig", "clip-path": "url(#" + cid + ")" }, s);
    var gH = svg("g", {}, s), handles = [];
    for (k = -K; k <= K; k++) {
      var st = svg("line", { x1: X(k), x2: X(k), y1: YC, "class": "c-stem" }, gH);
      var h = svg("circle", { cx: X(k), r: 6.5, "class": "handle", tabindex: 0, role: "slider",
        "aria-label": "sample x(" + k + "T)", "aria-valuemin": -VMAX, "aria-valuemax": VMAX }, gH);
      handles.push({ c: h, s: st, k: k });
    }

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "Each sample is a coordinate: <i>x</i>(<i>kT</i>) = ⟨<i>x</i>, <i>ψ<sub>k</sub></i>⟩/√<i>T</i>, here with <i>T</i> = 1. " +
      "Each one carries its own sinc (thin), which vanishes at all the other sample times. Hollow samples are left out of <i>x<sub>n</sub></i>; " +
      "unlike the square wave of Section 5.2, in a band the largest error shrinks with the energy of the error."));
    root.appendChild(box);

    function value(i, upto) {   // sum over |k| <= upto at the grid point i
      var y = 0;
      for (var k = -upto; k <= upto; k++) y += v[k + K] * SG[k + K][i];
      return y;
    }
    function draw() {
      clear(gS);
      var dx = "", dn = "", emax = 0, i, k;
      if (sincs) for (k = -n; k <= n; k++) {
        if (Math.abs(v[k + K]) < 1e-9) continue;
        var d = "";
        for (i = 0; i <= NP; i += 2) d += (i ? "L" : "M") + X(TG[i]).toFixed(1) + " " + Y(v[k + K] * SG[k + K][i]).toFixed(1);
        svg("path", { d: d, "class": "c-sig", style: "stroke-width: 1; stroke-opacity: 0.45" }, gS);
      }
      for (i = 0; i <= NP; i++) {
        var xa = value(i, K), xn = value(i, n), P = X(TG[i]).toFixed(1);
        dx += (i ? "L" : "M") + P + " " + Y(xa).toFixed(1);
        dn += (i ? "L" : "M") + P + " " + Y(xn).toFixed(1);
        emax = Math.max(emax, Math.abs(xa - xn));
      }
      pX.setAttribute("d", dx); pN.setAttribute("d", dn);
      var E = 0, Eerr = 0;
      handles.forEach(function (hd) {
        var y = v[hd.k + K], kept = Math.abs(hd.k) <= n;
        hd.c.setAttribute("cy", Y(y)); hd.s.setAttribute("y2", Y(y));
        hd.c.setAttribute("aria-valuenow", y.toFixed(2));
        hd.c.style.fill = kept ? "var(--signal)" : "";
        E += y * y; if (!kept) Eerr += y * y;
      });
      var bound = Math.sqrt(Eerr);
      var r = "<b>‖<i>x</i>‖<sup>2</sup> = <i>T</i> Σ |<i>x</i>(<i>kT</i>)|<sup>2</sup> = " + E.toFixed(2) + "</b>. ";
      if (n === K) r += "With all the samples, <i>x<sub>n</sub></i> = <i>x</i>.";
      else r += "Leaving out the samples with |<i>k</i>| &gt; " + n + ": ‖<i>x</i> − <i>x<sub>n</sub></i>‖<sup>2</sup> = " + Eerr.toFixed(2) +
        ", and the largest error |<i>x</i>(<i>t</i>) − <i>x<sub>n</sub></i>(<i>t</i>)| is " + emax.toFixed(2) + " ≤ √<i>W</i> ‖<i>x</i> − <i>x<sub>n</sub></i>‖ = " + bound.toFixed(2) + " (Step 4).";
      read.innerHTML = r;
      vn.textContent = String(n);
      bs.setAttribute("aria-pressed", sincs ? "true" : "false");
    }
    rn.addEventListener("input", function () { n = parseInt(rn.value, 10); draw(); });
    bs.addEventListener("click", function () { sincs = !sincs; draw(); });
    bn.addEventListener("click", function () {
      var r = rng(seed++), prev = 0;
      for (var k = -K; k <= K; k++) {
        var edge = Math.abs(k) >= K - 1 ? 0.3 : 1;
        prev = 0.45 * prev + 0.9 * (2 * r() - 1);
        v[k + K] = Math.round(Math.max(-1.2, Math.min(1.2, prev * edge)) * 100) / 100;
      }
      draw();
    });
    b1.addEventListener("click", function () { for (var k = -K; k <= K; k++) v[k + K] = k === 0 ? 1 : 0; draw(); });

    // dragging a sample
    var cur = null;
    function setv(hd, y) { v[hd.k + K] = Math.round(Math.max(-VMAX, Math.min(VMAX, y)) * 100) / 100; draw(); }
    handles.forEach(function (hd) {
      hd.c.addEventListener("pointerdown", function (ev) { cur = hd; hd.c.setPointerCapture(ev.pointerId); ev.preventDefault(); });
      hd.c.addEventListener("pointermove", function (ev) {
        if (cur !== hd) return;
        var r = s.getBoundingClientRect();
        setv(hd, (YC - (ev.clientY - r.top) / r.height * H) / YS);
      });
      hd.c.addEventListener("pointerup", function () { cur = null; });
      hd.c.addEventListener("pointercancel", function () { cur = null; });
      hd.c.addEventListener("keydown", function (ev) {
        var stp = ev.shiftKey ? 0.25 : 0.05;
        if (ev.key === "ArrowUp" || ev.key === "ArrowRight") setv(hd, v[hd.k + K] + stp);
        else if (ev.key === "ArrowDown" || ev.key === "ArrowLeft") setv(hd, v[hd.k + K] - stp);
        else return;
        ev.preventDefault();
      });
    });
    draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
