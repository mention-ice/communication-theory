/* Lecture 6, opening of Section 6.6 (keep the architecture, change the pulse): what the slow decay of the sinc pulse costs.
   T = 1. The receiver samples the output of its filter, sum_l a_l v(t - l), at the time tau instead of 0. v is the
   answer of the filter g(-t) to one pulse: sinc(t) for the sinc pulse, the raised cosine v_alpha for the root raised
   cosine (Section 6.7). Top: v and its values at the times tau + k; the one at tau is the symbol itself, the others
   are what the other symbols add. Bottom: the worst sample v(tau) - sum_{0<|l|<=N} |v(tau - l)| against N on a log
   scale (a_0 = +1, every other symbol +-1 with the sign that pushes the sample down, as in exercise 6.5). For the
   sinc pulse the terms decay like 1/|l| and the worst sample goes down like -(2 sin(pi tau)/pi) ln N, without bound;
   for the raised cosine they decay like 1/|l|^3 and it stops.
   Draws into every [data-widget="c6-tails"]; data-args "tau=0.25 alpha=0.5". No libraries. */
(function () {
  "use strict";
  var NAME = "c6-tails", SVGNS = "http://www.w3.org/2000/svg", NMAX = 10000, TL = 8.6, NP = 688, K = 8;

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
  function clamp(x, a, b) { return isNaN(x) ? a : Math.max(a, Math.min(b, x)); }
  function sinc(t) { return Math.abs(t) < 1e-12 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t); }
  function rc(t, a) {   // the raised cosine v_alpha(t), T = 1, with its limit at |t| = 1/(2 alpha)
    var d = 1 - 4 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return Math.PI / 4 * sinc(1 / (2 * a));
    return sinc(t) * Math.cos(Math.PI * a * t) / d;
  }
  // C[n] = sum over 0 < |l| <= n of |v(tau - l)|: the worst interference from n symbols on each side
  function worst(f, tau) {
    var c = new Float64Array(NMAX + 1);
    for (var l = 1; l <= NMAX; l++) c[l] = c[l - 1] + Math.abs(f(tau - l)) + Math.abs(f(tau + l));
    return c;
  }
  function num(x, d) { var s = Math.abs(x).toFixed(d); return (x < 0 && Number(s) !== 0 ? "−" : "") + s; }
  function big(n) {   // 23000 -> "23 000"
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  }
  // the N where the worst sample turns negative: "N = 4", or an estimate beyond NMAX for the sinc pulse
  function flipN(v0, c, tau, sincPulse) {
    for (var n = 1; n <= NMAX; n++) if (v0 - c[n] < -1e-9) return { n: n, txt: "<i>N</i>&nbsp;=&nbsp;" + big(n) };
    if (!sincPulse || tau <= 0) return null;
    // beyond NMAX the sum grows like (2 sin(pi tau)/pi) ln N
    var lg = Math.log10(NMAX) + (v0 - c[NMAX]) * Math.PI / (2 * Math.sin(Math.PI * tau)) / Math.LN10;
    if (lg < 6) {
      var e = Math.pow(10, lg), p = Math.pow(10, Math.floor(Math.log10(e)) - 1);
      return { n: null, txt: "about <i>N</i>&nbsp;=&nbsp;" + big(Math.round(e / p) * p) };
    }
    return { n: null, txt: "about <i>N</i>&nbsp;=&nbsp;10<sup>" + Math.round(lg) + "</sup>" };
  }

  // the points of the bottom curves: N = 1, 2, ... up to 10 000, about 40 per decade
  var NS = (function () {
    var a = [], last = 0;
    for (var i = 0; i <= 160; i++) {
      var n = Math.round(Math.pow(10, i / 40));
      if (n > last) { a.push(n); last = n; }
    }
    return a;
  })();

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/);
      if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var tau = clamp(arg.tau == null ? 0.25 : arg.tau, 0, 0.5), alpha = clamp(arg.alpha == null ? 0.5 : arg.alpha, 0.05, 1);
    tau = Math.round(tau * 100) / 100; alpha = Math.round(alpha * 20) / 20;
    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: sample late, and the tails of the other pulses add up"));
    var ctl = el("div", "cw-controls");
    function slider(label, min, max, step, value, aria) {
      var lab = el("label", "cw-ctl");
      lab.appendChild(el("span", null, label));
      var r = el("input"); r.type = "range"; r.min = min; r.max = max; r.step = step; r.value = value;
      r.setAttribute("aria-label", aria);
      var v = el("span", "cw-ctl-val");
      lab.appendChild(r); lab.appendChild(v); ctl.appendChild(lab);
      return { r: r, v: v };
    }
    var sT = slider("late by <i>τ</i>", 0, 0.5, 0.01, tau, "the receiver samples late by tau, in symbol periods");
    var sA = slider("roll-off <i>α</i>", 0.05, 1, 0.05, alpha, "roll-off of the root raised cosine");
    box.appendChild(ctl);

    // legend and captions in HTML, so that they wrap on a phone; the drawings keep short labels only
    var leg = el("div", null), sw = "display:inline-block;width:1.4rem;vertical-align:middle;margin-right:0.4rem;border-top:2.4px solid ";
    leg.style.cssText = "display:flex;flex-wrap:wrap;gap:0.2rem 1.4rem;font-family:var(--mono);font-size:0.8rem;color:var(--ink-2);margin:0 0 0.4rem";
    leg.innerHTML = '<span><span style="' + sw + 'var(--ink)"></span>sinc pulse</span><span><span style="' + sw + 'var(--signal)"></span><span class="legR"></span></span>';
    var legR = leg.querySelector(".legR");
    box.appendChild(leg);
    function cap(html) { var p = el("p", "cw-note", html); p.style.margin = "0.2rem 0 0.3rem"; p.style.color = "var(--ink-2)"; box.appendChild(p); return p; }
    cap("<b>Top.</b> <i>v</i>(<i>t</i>), the answer of the filter to one pulse. The dots are its values at the times <i>τ</i> + <i>kT</i>: " +
      "the one at <i>τ</i> is the symbol itself, the others are what the other symbols add.");
    var figA = el("div", "cw-figure"); box.appendChild(figA);
    cap("<b>Bottom.</b> The worst sample: <i>v</i>(<i>τ</i>) minus the sizes of what the <i>N</i> symbols on each side add.");
    var figB = el("div", "cw-figure"); box.appendChild(figB);

    // the numbers
    var tw = el("div", "cw-table-wrap"), table = el("table", "cw-table");
    tw.appendChild(table); box.appendChild(tw);
    table.innerHTML = "<thead><tr><th></th><th>sinc pulse</th><th>root raised cosine</th></tr></thead><tbody></tbody>";
    var thR = table.querySelectorAll("th")[2], tb = table.querySelector("tbody"), cells = [];
    ["the symbol itself, <i>v</i>(<i>τ</i>)", "worst interference, <i>N</i>&nbsp;=&nbsp;10", "worst interference, <i>N</i>&nbsp;=&nbsp;10&nbsp;000",
     "worst interference, all the symbols", "the worst sample is negative from"].forEach(function (lb) {
      var tr = el("tr"), th = el("td", null, lb), a = el("td"), b = el("td");
      th.style.cssText = "text-align:left;font-family:var(--serif);white-space:normal;min-width:9rem";
      a.style.whiteSpace = b.style.whiteSpace = "normal";
      tr.appendChild(th); tr.appendChild(a); tr.appendChild(b); tb.appendChild(tr);
      cells.push([a, b]);
    });
    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "The receiver samples the output of its filter, Σ<sub><i>l</i></sub> <i>a<sub>l</sub></i> <i>v</i>(<i>t</i> − <i>lT</i>), " +
      "at the time <i>τ</i> instead of 0. The filter <i>g</i>(−<i>t</i>) answers one pulse with <i>v</i>: sinc(<i>t</i>/<i>T</i>) for the sinc pulse, " +
      "the raised cosine of Section 6.7 for the root raised cosine. The symbol itself is <i>a</i><sub>0</sub> = +1; each other symbol is ±1, " +
      "with the sign that pushes the sample down. Such symbols are rare among random ones, but a long transmission meets them. Exercise 6.5 proves what the picture shows."));
    root.appendChild(box);

    // the drawings are 560 wide; on a narrow screen their text is enlarged by f, so that it stays about 9.5 px
    var f = 1;
    function factor() {
      var w = figA.clientWidth || 560;
      return Math.round(Math.max(1, Math.min(1.9, 560 / w * 9.5 / 11)) * 20) / 20;
    }
    function T(parent, x, y, str, cls, anchor) {
      var t = text(parent, x, y, str, cls, anchor);
      t.style.fontSize = ((cls === "lbl" ? 12 : 11) * f).toFixed(1) + "px";
      return t;
    }

    function draw() {
      var fS = sinc, fR = function (t) { return rc(t, alpha); }, i, k, t;
      f = factor();
      sT.v.innerHTML = tau.toFixed(2) + " <i>T</i>";
      sA.v.textContent = alpha.toFixed(2);
      legR.textContent = "root raised cosine, α = " + alpha.toFixed(2) + " (its v: the raised cosine)";
      thR.textContent = "root raised cosine, α = " + alpha.toFixed(2);
      var fs = 11 * f;

      // top: v for both pulses, and its values at the times tau + k
      var XA0 = 46, XA1 = 546, SA = 96, YA1 = 8 + fs;
      function XA(t) { return XA0 + (t + TL) / (2 * TL) * (XA1 - XA0); }
      function YA(v) { return YA1 + (1 - v) * SA; }
      var HA = Math.ceil(YA(-0.3) + 8 + fs);
      clear(figA);
      var sa = svg("svg", { viewBox: "0 0 560 " + HA, role: "img",
        "aria-label": "The answer of the filter to one pulse, for the sinc pulse and for the root raised cosine, with its values at the late sampling times." }, figA);
      [1, 0.5].forEach(function (y) {
        svg("line", { x1: XA0, x2: XA1, y1: YA(y), y2: YA(y), "class": "grid" }, sa);
        T(sa, XA0 - 6, YA(y) + 4, String(y), "tick", "end");
      });
      svg("line", { x1: XA0, x2: XA1, y1: YA(0), y2: YA(0), "class": "ax" }, sa);
      T(sa, XA0 - 6, YA(0) + 4, "0", "tick", "end");
      for (k = -K; k <= K; k++) svg("line", { x1: XA(k), x2: XA(k), y1: YA(0), y2: YA(0) + 4, "class": "ax" }, sa);
      [-8, -4, 0, 4, 8].forEach(function (k) { T(sa, XA(k), YA(-0.3) + 4 + fs, k === 0 ? "0" : (k < 0 ? "−" : "") + Math.abs(k) + "T"); });
      svg("line", { x1: XA(tau), x2: XA(tau), y1: YA(1) - fs, y2: YA(0), "class": "c-level" }, sa);
      T(sa, XA(tau) + 7, YA(1) - 2, "the symbol itself", "tick", "start");
      var ds = "", dr = "";
      for (i = 0; i <= NP; i++) {
        t = -TL + 2 * TL * i / NP;
        var P = (i ? "L" : "M") + XA(t).toFixed(1) + " ";
        ds += P + YA(fS(t)).toFixed(1);
        dr += P + YA(fR(t)).toFixed(1);
      }
      svg("path", { d: ds, "class": "c-strong c-thin" }, sa);
      svg("path", { d: dr, "class": "c-sig c-thin" }, sa);
      for (k = -K; k <= K; k++) {
        t = tau + k;
        if (t > TL) continue;
        svg("circle", { cx: XA(t), cy: YA(fS(t)), r: 3.4, "class": "f-ink f-dot" }, sa);
        svg("circle", { cx: XA(t), cy: YA(fR(t)), r: 3.4, "class": "f-sig f-dot" }, sa);
      }

      // bottom: the worst sample against N
      var XB0 = 46, XB1 = 546, SB = 23, VBOT = -7, YBT = 6, VTOP = 1 + (12 * f + 8) / SB;
      function XB(n) { return XB0 + Math.log10(n) / 4 * (XB1 - XB0); }
      function YB(v) { return YBT + (VTOP - v) * SB; }
      var HB = Math.ceil(YB(VBOT) + 2 * fs + 14);
      clear(figB);
      var sb = svg("svg", { viewBox: "0 0 560 " + HB, role: "img",
        "aria-label": "The worst sample against the number of symbols on each side, on a log scale, for both pulses; below zero its sign is wrong." }, figB);
      var cid = NAME + "-clip-" + Math.random().toString(36).slice(2, 8);
      var cp = svg("clipPath", { id: cid }, svg("defs", {}, sb));
      svg("rect", { x: XB0, y: YB(VTOP), width: XB1 - XB0, height: YB(VBOT) - YB(VTOP) }, cp);
      svg("rect", { x: XB0, y: YB(0), width: XB1 - XB0, height: YB(VBOT) - YB(0), "class": "f-gap", style: "fill-opacity: 0.12" }, sb);
      T(sb, XB0 + 8, YB(VBOT) - 8, "below 0: wrong sign", "lbl", "start");
      [1, -2, -4, -6, -7].forEach(function (y) {
        svg("line", { x1: XB0, x2: XB1, y1: YB(y), y2: YB(y), "class": "grid" }, sb);
        if (y !== -7) T(sb, XB0 - 6, YB(y) + 4, y < 0 ? "−" + Math.abs(y) : String(y), "tick", "end");
      });
      svg("line", { x1: XB0, x2: XB1, y1: YB(0), y2: YB(0), "class": "ax" }, sb);
      T(sb, XB0 - 6, YB(0) + 4, "0", "tick", "end");
      for (var d = 0; d < 4; d++) for (var m = 2; m <= 9; m++) {
        var xm = XB(m * Math.pow(10, d));
        svg("line", { x1: xm, x2: xm, y1: YB(VBOT), y2: YB(VBOT) + 3, "class": "ax" }, sb);
      }
      ["1", "10", "100", "1 000", "10 000"].forEach(function (lb, i) {
        var x = XB(Math.pow(10, i));
        svg("line", { x1: x, x2: x, y1: YB(VBOT), y2: YB(VBOT) + 5, "class": "ax" }, sb);
        T(sb, i === 4 ? x + 2 : x, YB(VBOT) + 4 + fs, lb, "tick", i === 4 ? "end" : "middle");
      });
      T(sb, (XB0 + XB1) / 2, YB(VBOT) + 8 + 2 * fs, "N, symbols on each side (log scale)", "tick");
      var vS = fS(tau), vR = fR(tau), cS = worst(fS, tau), cR = worst(fR, tau), a = "", b = "";
      NS.forEach(function (n, j) {
        var P = (j ? "L" : "M") + XB(n).toFixed(1) + " ";
        a += P + YB(vS - cS[n]).toFixed(1);
        b += P + YB(vR - cR[n]).toFixed(1);
      });
      var gB = svg("g", { "clip-path": "url(#" + cid + ")" }, sb);
      svg("path", { d: a, "class": "c-strong" }, gB);
      svg("path", { d: b, "class": "c-sig" }, gB);
      var flS = tau > 0 ? flipN(vS, cS, tau, true) : null, flR = tau > 0 ? flipN(vR, cR, tau, false) : null;
      // where the worst sample turns negative: a circle, and its N below on the left when it fits
      var marks = [];
      [[flS, cS, vS], [flR, cR, vR]].forEach(function (q) {
        if (!q[0] || !q[0].n) return;
        var x = XB(q[0].n), y = YB(q[2] - q[1][q[0].n]), lb = "N = " + big(q[0].n);
        svg("circle", { cx: x, cy: y, r: 5, "class": "f-hollow" }, sb);
        if (x - 8 - 0.62 * fs * lb.length < XB0 + 2) return;
        if (marks.some(function (m) { return Math.abs(m[0] - x) < 1 && Math.abs(m[1] - y) < fs; })) return;
        marks.push([x, y]);
        T(sb, x - 8, y + 4 + fs, lb, "tick", "end");
      });
      // direct labels at the right end: the upper curve's above it (there is always room above 1), the lower one's below it
      var lf = 12 * f, ends = [[YB(vS - cS[NMAX]), "sinc pulse"], [YB(vR - cR[NMAX]), "root raised cosine"]];
      ends.sort(function (p, q) { return p[0] - q[0]; });
      T(sb, XB1 - 2, ends[0][0] - 6, ends[0][1], "lbl", "end");
      T(sb, XB1 - 2, Math.min(ends[1][0] + 4 + lf, YB(VBOT) - 4), ends[1][1], "lbl", "end");

      // the table
      var inf = tau > 0 ? "∞" : "0";
      [[num(vS, 3), num(vR, 3)], [num(cS[10], 2), num(cR[10], 2)], [num(cS[NMAX], 2), num(cR[NMAX], 2)], [inf, num(cR[NMAX], 2)],
       [flS ? flS.txt : "never", flR ? flR.txt : (tau > 0 && Math.abs(vR - cR[NMAX]) < 1e-6 ? "never (it reaches 0)" : "never")]].forEach(function (row, j) {
        cells[j][0].innerHTML = row[0]; cells[j][1].innerHTML = row[1];
      });

      // what it means
      var r;
      if (tau === 0) {
        r = "At <i>τ</i> = 0 every other value is 0, for both pulses: this is what orthonormal shifts mean (Nyquist's criterion, this section). Move <i>τ</i>.";
      } else {
        r = "<b>Sinc pulse:</b> the values decay like 1/|<i>t</i>|, and their sum grows like " + (2 * Math.sin(Math.PI * tau) / Math.PI).toFixed(2) +
          " ln <i>N</i>, without bound: well-chosen symbols turn the sample negative, with no noise at all, from " + flS.txt + ". ";
        var gap = vR - cR[NMAX];
        r += "<b>Root raised cosine:</b> they decay like 1/|<i>t</i>|<sup>3</sup>, and their sum stops at " + num(cR[NMAX], 2);
        if (gap > 1e-6) r += ", below <i>v</i>(<i>τ</i>) = " + num(vR, 2) + ": the sign is always right.";
        else if (gap > -1e-6) r += ", equal to <i>v</i>(<i>τ</i>): the worst sample is 0.";
        else r += ", above <i>v</i>(<i>τ</i>) = " + num(vR, 2) + ": even this pulse fails when the receiver is this late" + (alpha < 1 ? " (a larger <i>α</i> helps)." : ".");
      }
      read.innerHTML = r;
    }
    sT.r.addEventListener("input", function () { tau = Math.round(parseFloat(sT.r.value) * 100) / 100; draw(); });
    sA.r.addEventListener("input", function () { alpha = Math.round(parseFloat(sA.r.value) * 20) / 20; draw(); });
    draw();
    if (window.ResizeObserver) new ResizeObserver(function () { if (factor() !== f) draw(); }).observe(figA);
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
