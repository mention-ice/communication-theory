/* Lecture 6, Section 6.4 ("What the extra band buys"): the eye diagram.
   A burst of 240 random symbols a_k (BPSK, or 4-PAM with the levels -1, -1/3, 1/3, 1) goes through the root raised
   cosine g_alpha and the filter g_alpha(-t) of the receiver, which gives r(t) = sum_k a_k v_alpha(t - kT) with v_alpha of
   (6.10) (Lecture 7 adds the noise). The pieces of r around 160 sampling times, r(kT + s) for -T <= s <= T, are drawn
   on top of each other. At s = 0 each piece passes through its symbol (Nyquist): the eye is open. Moving the sampling
   time to kT + tau adds the interference of the other symbols; the dots are the samples r(kT + tau), and the bars
   beside them show what is left of the eye between neighbouring levels (green) or how far it is closed (red).
   Draws into every [data-widget="c6-eye"]. Optional arguments: alpha=0.5 M=2 (2: BPSK, 4: 4-PAM). No libraries. */
(function () {
  "use strict";
  var NAME = "c6-eye", SVGNS = "http://www.w3.org/2000/svg";
  var N = 240, K0 = 40, K1 = 200, STEP = 32, HALF = 200, YR = 2;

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
  function sinc(x) { if (Math.abs(x) < 1e-12) return 1; var p = Math.PI * x; return Math.sin(p) / p; }
  function v(t, a) {   // (6.10) with T = 1
    var d = 1 - 4 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return Math.PI / 4 * sinc(1 / (2 * a));
    return sinc(t) * Math.cos(Math.PI * a * t) / d;
  }
  function rng(seed) {   // mulberry32: the same symbols at every visit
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
    var a = isFinite(arg.alpha) ? Math.min(1, Math.max(0, arg.alpha)) : 0.5, M = arg.M === 4 ? 4 : 2, tau = 0;
    var syms = {};
    function symbols() {
      if (!syms[M]) {
        var r = rng(M === 2 ? 20261210 : 20261214), out = [];
        for (var j = 0; j < N; j++) { var u = Math.floor(r() * M); out.push(M === 2 ? 2 * u - 1 : (2 * u - 3) / 3); }
        syms[M] = out;
      }
      return syms[M];
    }
    function levels() { return M === 2 ? [-1, 1] : [-1, -1 / 3, 1 / 3, 1]; }

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: the eye diagram"));
    var ctl = el("div", "cw-controls");
    function slider(label, min, max, step, val, aria) {
      var lab = el("label", "cw-ctl");
      lab.appendChild(el("span", null, label));
      var r = el("input"); r.type = "range"; r.min = min; r.max = max; r.step = step; r.value = val;
      r.setAttribute("aria-label", aria);
      var out = el("span", "cw-ctl-val");
      lab.appendChild(r); lab.appendChild(out); ctl.appendChild(lab);
      return { r: r, out: out };
    }
    var sa = slider("roll-off <i>α</i>", 0, 1, 0.05, a, "roll-off alpha");
    var st = slider("sampling delay <i>τ</i>", -0.5, 0.5, 0.01, tau, "sampling delay tau, in units of T");
    var tg = el("span", "cw-toggle");
    var bB = el("button", null, "BPSK"), bP = el("button", null, "4-PAM");
    bB.type = bP.type = "button"; tg.appendChild(bB); tg.appendChild(bP); ctl.appendChild(tg);
    box.appendChild(ctl);

    var fig = el("div", "cw-figure");
    var s = svg("svg", { viewBox: "0 0 600 372", role: "img",
      "aria-label": "Eye diagram: the output of the receiver's filter around each sampling time, drawn on top of each other, with the samples at the chosen delay." });
    fig.appendChild(s); box.appendChild(fig);
    var X0 = 52, X1 = 584, Y0 = 18, Y1 = 318;
    function X(u) { return X0 + (u + 1) / 2 * (X1 - X0); }
    function Y(y) { return Y0 + (YR - y) / (2 * YR) * (Y1 - Y0); }
    var cid = NAME + "-clip-" + Math.random().toString(36).slice(2, 8);
    var defs = svg("defs", {}, s), cp = svg("clipPath", { id: cid }, defs);
    svg("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0 }, cp);
    svg("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, "class": "grid", fill: "none" }, s);
    var gLev = svg("g", {}, s);
    svg("line", { x1: X(0), x2: X(0), y1: Y0, y2: Y1, "class": "grid" }, s);
    text(s, X(-1), Y1 + 18, "kT − T", "tick", "start"); text(s, X(0), Y1 + 18, "kT"); text(s, X(1), Y1 + 18, "kT + T", "tick", "end");
    var gTr = svg("g", { "clip-path": "url(#" + cid + ")" }, s);
    var paths = [];
    for (var k = K0; k < K1; k++) paths.push(svg("path", { "class": "c-trace" }, gTr));
    var line = svg("line", { y1: Y0, y2: Y1, "class": "c-mark" }, s);
    var gDots = svg("g", { "clip-path": "url(#" + cid + ")" }, s);
    var gBars = svg("g", {}, s);
    var handle = svg("circle", { cy: Y1, r: 8, "class": "handle", tabindex: 0, role: "slider",
      "aria-label": "drag to move the sampling time", "aria-valuemin": -0.5, "aria-valuemax": 0.5 }, s);
    var tlab = text(s, 0, Y1 + 40, "", "lbl-i");

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "160 pieces of a burst of 240 random symbols, after the pulse <i>g<sub>α</sub></i> and the filter <i>g<sub>α</sub></i>(−<i>t</i>): " +
      "<i>r</i>(<i>t</i>) = Σ<sub><i>k</i></sub> <i>a<sub>k</sub></i> <i>v<sub>α</sub></i>(<i>t</i> − <i>kT</i>), without noise. " +
      "Bars at the dots: what is left of the eye between neighbouring levels (green), or by how much it is closed (red)."));
    root.appendChild(box);

    var traces = null, tabA = null, tab = new Float64Array(2 * HALF * STEP + 1);
    function compute() {
      if (tabA !== a) { for (var i = 0; i < tab.length; i++) tab[i] = v(i / STEP - HALF, a); tabA = a; }
      var A = symbols();
      traces = [];
      for (var k = K0; k < K1; k++) {
        var tr = new Float64Array(2 * STEP + 1);
        for (var j = 0; j < N; j++) {
          var base = (k - j - 1 + HALF) * STEP, aj = A[j];
          for (var i2 = 0; i2 <= 2 * STEP; i2++) tr[i2] += aj * tab[base + i2];
        }
        traces.push(tr);
      }
      traces.forEach(function (tr, n) {
        var d = "";
        for (var i3 = 0; i3 <= 2 * STEP; i3++) d += (i3 ? "L" : "M") + X(-1 + i3 / STEP).toFixed(1) + " " + Y(tr[i3]).toFixed(1);
        paths[n].setAttribute("d", d);
      });
      clear(gLev);
      levels().forEach(function (lv) {
        svg("line", { x1: X0, x2: X1, y1: Y(lv), y2: Y(lv), "class": "c-level" }, gLev);
        text(gLev, X0 - 6, Y(lv) + 4, lv === 1 ? "1" : lv === -1 ? "−1" : lv > 0 ? "1/3" : "−1/3", "tick", "end");
      });
    }

    function sample() {
      var A = symbols(), lv = levels(), lo = {}, hi = {}, spread = 0, x = X(tau);
      clear(gDots); clear(gBars);
      lv.forEach(function (l) { lo[l] = Infinity; hi[l] = -Infinity; });
      for (var k = K0; k < K1; k++) {
        var r = 0;
        for (var j = 0; j < N; j++) r += A[j] * v(k - j + tau, a);
        lo[A[k]] = Math.min(lo[A[k]], r); hi[A[k]] = Math.max(hi[A[k]], r);
        spread = Math.max(spread, Math.abs(r - A[k]));
        svg("circle", { cx: x, cy: Y(r), r: 2.6, "class": "f-ink" }, gDots);
      }
      var d = lv[1] - lv[0], open = Infinity;
      for (var i = 0; i + 1 < lv.length; i++) {
        var gap = lo[lv[i + 1]] - hi[lv[i]];
        open = Math.min(open, gap / d);
        var bx = x + (tau > 0.3 ? -11 : 11);
        svg("line", { x1: bx, x2: bx, y1: Y(Math.min(YR, Math.max(-YR, hi[lv[i]]))), y2: Y(Math.min(YR, Math.max(-YR, lo[lv[i + 1]]))),
          "class": gap > 0 ? "c-open" : "c-closed" }, gBars);
      }
      line.setAttribute("x1", x); line.setAttribute("x2", x);
      handle.setAttribute("cx", x); handle.setAttribute("aria-valuenow", tau.toFixed(2));
      tlab.setAttribute("x", x); tlab.textContent = tau === 0 ? "" : "kT + τ";
      var r2;
      if (Math.abs(tau) < 1e-9) r2 = "<b>At the times <i>kT</i></b>: every piece passes exactly through its symbol, whatever <i>α</i>: no interference, by Nyquist's criterion.";
      else {
        r2 = "<b>Sampling at <i>kT</i> + <i>τ</i>, <i>τ</i> = " + num(tau, 2) + " <i>T</i></b>: the samples stray from their symbols by up to " + spread.toFixed(2);
        r2 += open > 0 ? ", and the eye keeps " + Math.round(100 * open) + " % of its height."
          : ": the eye is closed. Some samples of one symbol fall beyond samples of its neighbour, so even without noise no threshold separates them.";
      }
      read.innerHTML = r2;
      sa.out.textContent = a.toFixed(2);
      st.out.innerHTML = num(tau, 2) + " <i>T</i>";
      bB.setAttribute("aria-pressed", M === 2 ? "true" : "false");
      bP.setAttribute("aria-pressed", M === 4 ? "true" : "false");
    }

    sa.r.addEventListener("input", function () { a = parseFloat(sa.r.value); compute(); sample(); });
    st.r.addEventListener("input", function () { tau = parseFloat(st.r.value); sample(); });
    bB.addEventListener("click", function () { M = 2; compute(); sample(); });
    bP.addEventListener("click", function () { M = 4; compute(); sample(); });
    function fromEvent(ev) {
      var r = s.getBoundingClientRect(), u = ((ev.clientX - r.left) / r.width * 600 - X0) / (X1 - X0) * 2 - 1;
      tau = Math.round(Math.max(-0.5, Math.min(0.5, u)) * 100) / 100; st.r.value = tau; sample();
    }
    var drag = false;
    handle.addEventListener("pointerdown", function (ev) { drag = true; handle.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    handle.addEventListener("pointermove", function (ev) { if (drag) fromEvent(ev); });
    handle.addEventListener("pointerup", function () { drag = false; });
    s.addEventListener("click", function (ev) { if (ev.target !== handle) fromEvent(ev); });
    handle.addEventListener("keydown", function (ev) {
      var d = ev.shiftKey ? 0.1 : 0.01;
      if (ev.key === "ArrowRight" || ev.key === "ArrowUp") tau = Math.min(0.5, Math.round((tau + d) * 100) / 100);
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") tau = Math.max(-0.5, Math.round((tau - d) * 100) / 100);
      else return;
      st.r.value = tau; sample(); ev.preventDefault();
    });
    compute(); sample();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
