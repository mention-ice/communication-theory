/* Lecture 6, Sections 6.6 and 6.7: Nyquist's criterion at work.
   The pulse is the root raised cosine made for the period T0 with the roll-off alpha: |g^(f)|^2 is the raised cosine
   v^_alpha of (6.16) and v is v_alpha of (6.17), with T0 in the place of T. The transmitter sends its shifts with the
   period T. Top: the copies |g^(f + l/T)|^2 (l = 0 thick) and their sum, the folded spectrum F(f) of (6.15), against
   the level T; the difference is shaded. Bottom: v(t) and its values at the times kT, as in (6.14). The two pictures
   agree: F = T at every frequency exactly when v(kT) = 0 for every k != 0.
   Draws into every [data-widget="c6-nyquist"]. Optional arguments: alpha=0.5 T=1 (T in units of T0). No libraries. */
(function () {
  "use strict";
  var NAME = "c6-nyquist", SVGNS = "http://www.w3.org/2000/svg";
  var FMAX = 1.75, TMAX = 4.6;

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
  // the raised cosine (6.16) and its pulse (6.17), with T0 = 1
  function vhat(f, a) {
    f = Math.abs(f);
    var lo = (1 - a) / 2, hi = (1 + a) / 2;
    if (f < lo) return 1;
    if (f > hi) return 0;
    if (a <= 0) return 0.5;            // f = 1/2 exactly: a set of measure zero
    return 0.5 * (1 + Math.cos(Math.PI / a * (f - lo)));
  }
  function v(t, a) {
    var d = 1 - 4 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return Math.PI / 4 * sinc(1 / (2 * a));
    return sinc(t) * Math.cos(Math.PI * a * t) / d;
  }
  function folded(f, a, T) {
    var s = 0, L = Math.ceil((Math.abs(f) + 1) * T) + 1;
    for (var l = -L; l <= L; l++) s += vhat(f + l / T, a);
    return s;
  }
  var T0 = "<i>T</i><sub>0</sub>";

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/); if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var a = isFinite(arg.alpha) ? Math.min(1, Math.max(0, arg.alpha)) : 0.5;
    var T = isFinite(arg.T) ? Math.min(2.2, Math.max(0.6, arg.T)) : 1;
    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: fold the spectrum"));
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
    var st = slider("period <i>T</i>", 0.6, 2.2, 0.01, T, "symbol period T, in units of T0");
    var tg = el("span", "cw-toggle");
    var b1 = el("button", null, "<i>T</i> = " + T0), b2 = el("button", null, "<i>T</i> = 2" + T0);
    b1.type = b2.type = "button"; tg.appendChild(b1); tg.appendChild(b2); ctl.appendChild(tg);
    box.appendChild(ctl);

    var fig = el("div", "cw-figure");
    var s = svg("svg", { viewBox: "0 0 600 468", role: "img",
      "aria-label": "Top: the spectrum of the pulse, its copies shifted by the multiples of 1/T, and their sum. Bottom: the pulse v and its values at the multiples of T." });
    fig.appendChild(s); box.appendChild(fig);
    var X0 = 44, X1 = 588;

    // frequency panel
    var FY0 = 196, FY1 = 40, ymax = 2;
    function FX(f) { return X0 + (f + FMAX) / (2 * FMAX) * (X1 - X0); }
    function FY(y) { return FY0 - y / ymax * (FY0 - FY1); }
    text(s, X0, 16, "|ĝ(f + l/T)|²: the copies (l = 0 thick) and their sum F(f)", "lbl", "start");
    var gF = svg("g", {}, s);
    svg("line", { x1: X0, x2: X1, y1: FY0, y2: FY0, "class": "ax" }, s);
    [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].forEach(function (f) {
      svg("line", { x1: FX(f), x2: FX(f), y1: FY0, y2: FY0 + 4, "class": "ax" }, s);
      var m = Math.abs(f), lab = m === 0 ? "0" : (f < 0 ? "−" : "") + (m === 1 ? "1/T₀" : m === 0.5 ? "1/(2T₀)" : "3/(2T₀)");
      text(s, FX(f), FY0 + 17, lab);
    });
    text(s, X1, FY0 + 36, "f", "lbl-i", "end");

    // time panel
    var TT = 262, TB = 424;
    function TX(t) { return X0 + (t + TMAX) / (2 * TMAX) * (X1 - X0); }
    function TY(y) { return TB - (y + 0.3) / 1.38 * (TB - TT); }
    text(s, X0, TT - 18, "v(t), and its values at the times kT (dots)", "lbl", "start");
    for (var n = -4; n <= 4; n++) {
      svg("line", { x1: TX(n), x2: TX(n), y1: TT, y2: TB, "class": "grid" }, s);
      text(s, TX(n), TB + 18, n === 0 ? "0" : (n < 0 ? "−" : "") + (Math.abs(n) === 1 ? "" : Math.abs(n)) + "T₀");
    }
    svg("line", { x1: X0, x2: X1, y1: TY(0), y2: TY(0), "class": "ax" }, s);
    text(s, X0 - 5, TY(1) + 4, "1", "tick", "end");
    text(s, X0 - 5, TY(0) + 4, "0", "tick", "end");
    text(s, X1, TB + 36, "t", "lbl-i", "end");
    var gT = svg("g", {}, s);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "The pulse is the root raised cosine made for the period " + T0 +
      ": with <i>T</i> = " + T0 + " the copies are those of the picture above. Shaded: where <i>F</i> differs from <i>T</i>." +
      " Red dots: values <i>v</i>(<i>kT</i>), <i>k</i> ≠ 0, that are not zero."));
    root.appendChild(box);

    function draw() {
      var N = 700, i, f, Fs = [], Fmax = 0, hi = (1 + a) / 2;
      for (i = 0; i <= N; i++) {
        f = -FMAX + (i + 0.5) / (N + 1) * 2 * FMAX;
        var F = folded(f, a, T);
        Fs.push([f, F]); if (F > Fmax) Fmax = F;
      }
      ymax = Math.max(1.25, Math.ceil(Math.max(Fmax, T) * 1.12 * 4) / 4);
      clear(gF);
      for (var y = 1; y < ymax; y++) {
        svg("line", { x1: X0, x2: X1, y1: FY(y), y2: FY(y), "class": "grid" }, gF);
        text(gF, X0 - 5, FY(y) + 4, (y === 1 ? "" : y) + "T₀", "tick", "end");
      }
      var d = "";
      for (i = 0; i <= N; i++) d += (i ? "L" : "M") + FX(Fs[i][0]).toFixed(1) + " " + FY(Fs[i][1]).toFixed(1);
      svg("path", { d: d + "L" + FX(Fs[N][0]).toFixed(1) + " " + FY(T).toFixed(1) + "L" + FX(Fs[0][0]).toFixed(1) + " " + FY(T).toFixed(1) + "Z",
        "class": "f-gap" }, gF);
      // the copies |g^(f + l/T)|^2, centred at -l/T
      var L = Math.ceil((FMAX + 1) * T) + 1, copies = [];
      for (var l = -L; l <= L; l++) {
        var c = -l / T, lo = Math.max(-FMAX, c - hi), up = Math.min(FMAX, c + hi);
        if (lo >= up) continue;
        var dd = lo > -FMAX ? "M" + FX(lo).toFixed(1) + " " + FY(0).toFixed(1) : "", M = 180;
        for (var j = 0; j <= M; j++) {
          f = lo + (up - lo) * j / M;
          dd += (dd ? "L" : "M") + FX(f).toFixed(1) + " " + FY(vhat(f - c, a)).toFixed(1);
        }
        if (up < FMAX) dd += "L" + FX(up).toFixed(1) + " " + FY(0).toFixed(1);
        copies.push([l, dd]);
      }
      copies.forEach(function (cp) { if (cp[0] !== 0) svg("path", { d: cp[1], "class": "c-faint" }, gF); });
      svg("path", { d: d, "class": "c-strong" }, gF);
      copies.forEach(function (cp) { if (cp[0] === 0) svg("path", { d: cp[1], "class": "c-sig" }, gF); });
      svg("line", { x1: X0, x2: X1, y1: FY(T), y2: FY(T), "class": "c-level" }, gF);
      text(gF, X1, FY(T) - 6, "T", "lbl-i", "end");

      // time panel
      clear(gT);
      var dv = "", K = 460;
      for (i = 0; i <= K; i++) {
        var t = -TMAX + 2 * TMAX * i / K;
        dv += (i ? "L" : "M") + TX(t).toFixed(1) + " " + TY(v(t, a)).toFixed(1);
      }
      svg("path", { d: dv, "class": "c-sig" }, gT);
      var kk = Math.floor(TMAX / T + 1e-9);
      for (var k = -kk; k <= kk; k++) {
        var val = k === 0 ? 1 : v(k * T, a), x = TX(k * T);
        svg("line", { x1: x, x2: x, y1: TY(0), y2: TY(val), "class": "c-stem" }, gT);
        svg("circle", { cx: x, cy: TY(val), r: 4.5,
          "class": "f-dot " + (k === 0 ? "f-ink" : Math.abs(val) < 5e-3 ? "f-ok" : "f-bad-solid") }, gT);
      }

      // readout
      var M2 = 720, dev = 0, minF = Infinity;
      for (i = 0; i < M2; i++) {
        var F2 = folded((i + 0.5) / (M2 * T), a, T);
        dev = Math.max(dev, Math.abs(F2 - T)); minF = Math.min(minF, F2);
      }
      var isi = 0, kmax = 1;
      for (k = 1; k <= 400; k++) { var z = Math.abs(v(k * T, a)); if (z > isi) { isi = z; kmax = k; } }
      var flat = dev < 2e-3 * T, W = (1 + a).toFixed(2) + "/" + T0, r;
      var head = "<b><i>T</i> = " + T.toFixed(2) + " " + T0 + "</b>: ";
      if (flat) {
        r = head + "the copies add up to <i>T</i> at every frequency, and <i>v</i>(<i>kT</i>) = 0 for every <i>k</i> ≠ 0: the shifts are orthonormal. ";
        r += Math.abs(T - 1) < 1e-9
          ? "The pulse carries 1/" + T0 + " symbols per second in the band <i>W</i> = (1 + <i>α</i>)/" + T0 + " = " + W + "."
          : "But they carry only 1/<i>T</i> = " + (1 / T).toFixed(2) + "/" + T0 + " symbols per second in the band <i>W</i> = " + W + ".";
      } else {
        var pct = 100 * dev / T;
        r = head + "the folded spectrum strays from <i>T</i> by up to " + (pct < 10 ? pct.toFixed(1) : Math.round(pct)) +
          " % (shaded), and <i>v</i>(<i>kT</i>) is not zero for all <i>k</i> ≠ 0: |<i>v</i>(" + (kmax === 1 ? "" : kmax) + "<i>T</i>)| = " +
          isi.toFixed(isi < 0.1 ? 3 : 2) + ". The shifts are not orthonormal: each symbol leaks into the coordinates of the others.";
        if (minF < 1e-9) r += " The copies even leave gaps, where <i>F</i> = 0: 1/<i>T</i> = " + (1 / T).toFixed(2) + "/" + T0 +
          " symbols per second is more than the band <i>W</i> = " + W + " can carry.";
      }
      read.innerHTML = r;
      sa.out.textContent = a.toFixed(2);
      st.out.innerHTML = T.toFixed(2) + " " + T0;
      b1.setAttribute("aria-pressed", Math.abs(T - 1) < 1e-9 ? "true" : "false");
      b2.setAttribute("aria-pressed", Math.abs(T - 2) < 1e-9 ? "true" : "false");
    }
    sa.r.addEventListener("input", function () { a = parseFloat(sa.r.value); draw(); });
    st.r.addEventListener("input", function () { T = parseFloat(st.r.value); draw(); });
    b1.addEventListener("click", function () { T = 1; st.r.value = 1; draw(); });
    b2.addEventListener("click", function () { T = 2; st.r.value = 2; draw(); });
    draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
