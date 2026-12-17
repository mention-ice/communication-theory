/* Lecture 6, Section 6.2 ("In-phase and quadrature"): a complex number is a cosine and a sine.
   One symbol a = a_I + j a_Q on the root raised cosine g (roll-off 1/2, Section 6.7) and the carrier f_c:
     x(t) = sqrt2 Re{a g(t) e^{j2 pi f_c t}} = sqrt2 a_I g(t) cos(2 pi f_c t) - sqrt2 a_Q g(t) sin(2 pi f_c t)
          = sqrt2 |a| g(t) cos(2 pi f_c t + arg a),
   by (6.1) and (6.3). Left: the plane of a, with the 16-QAM points as guides (drag the point; it snaps to a guide
   nearby). Right: x(t), its envelope +-sqrt2 |a| g(t), and on demand its two parts. The slider sets f_c.
   Draws into every [data-widget="c6-passband"]. Optional argument: fc=2 (in units of 1/T). No libraries. */
(function () {
  "use strict";
  var NAME = "c6-passband", SVGNS = "http://www.w3.org/2000/svg";
  var ALPHA = 0.5, R = 1.3, TM = 3, YM = 3;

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
  // a label with subscripts: segs = [[text], [text, 1 for a subscript], ...], anchored at its end
  function rich(parent, x, y, segs, cls) {
    var t = svg("text", { x: x, y: y, "class": cls, "text-anchor": "end" }, parent), down = false;
    segs.forEach(function (sg) {
      var sp = svg("tspan", {}, t);
      if (sg[1] && !down) { sp.setAttribute("dy", 4); sp.setAttribute("font-size", "0.78em"); down = true; }
      else if (sg[1]) sp.setAttribute("font-size", "0.78em");
      else if (down) { sp.setAttribute("dy", -4); down = false; }
      sp.textContent = sg[0];
    });
    return t;
  }
  function g(t) {   // root raised cosine (Section 6.7), T = 1, alpha = 1/2, with its limits
    var a = ALPHA;
    if (Math.abs(t) < 1e-9) return 1 - a + 4 * a / Math.PI;
    var d = 1 - 16 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return a / Math.SQRT2 * ((1 + 2 / Math.PI) * Math.sin(Math.PI / (4 * a)) + (1 - 2 / Math.PI) * Math.cos(Math.PI / (4 * a)));
    return (Math.sin(Math.PI * (1 - a) * t) + 4 * a * t * Math.cos(Math.PI * (1 + a) * t)) / (Math.PI * t * d);
  }
  function num(x, d) { return (x < 0 ? "−" : "") + Math.abs(x).toFixed(d); }
  function pn(x) { return x < 0 ? "(" + num(x, 2) + ")" : num(x, 2); }
  var GUIDES = [];
  [-1, -1 / 3, 1 / 3, 1].forEach(function (u) { [-1, -1 / 3, 1 / 3, 1].forEach(function (w) { GUIDES.push([u, w]); }); });

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/); if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var fc = isFinite(arg.fc) ? Math.min(6, Math.max(1, arg.fc)) : 2, aI = 1, aQ = 1 / 3, parts = false;

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: a complex symbol on a carrier"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "carrier <i>f<sub>c</sub></i>"));
    var rf = el("input"); rf.type = "range"; rf.min = 1; rf.max = 6; rf.step = 0.5; rf.value = fc;
    rf.setAttribute("aria-label", "carrier frequency, in units of 1/T");
    var vf = el("span", "cw-ctl-val"); lab.appendChild(rf); lab.appendChild(vf); ctl.appendChild(lab);
    var tg = el("span", "cw-toggle"), bp = el("button", null, "show the cosine and sine parts");
    bp.type = "button"; tg.appendChild(bp); ctl.appendChild(tg);
    box.appendChild(ctl);

    var pair = el("div", "cw-pair");
    // the plane of a
    var f1 = el("div", "cw-figure cw-side");
    var P = 280, C = 140, S = 100;
    var sp = svg("svg", { viewBox: "0 0 " + P + " " + P, role: "img", "class": "cw-drag-y",
      "aria-label": "The complex plane of the symbol a, with the 16-QAM points as guides; drag the point." });
    f1.appendChild(sp);
    function PX(u) { return C + u * S; }
    function PY(w) { return C - w * S; }
    svg("line", { x1: PX(-R), x2: PX(R), y1: PY(0), y2: PY(0), "class": "ax" }, sp);
    svg("line", { x1: PX(0), x2: PX(0), y1: PY(-R), y2: PY(R), "class": "ax" }, sp);
    [-1, 1].forEach(function (u) {
      svg("line", { x1: PX(u), x2: PX(u), y1: PY(0) - 3, y2: PY(0) + 3, "class": "ax" }, sp);
      svg("line", { x1: PX(0) - 3, x2: PX(0) + 3, y1: PY(u), y2: PY(u), "class": "ax" }, sp);
      text(sp, PX(u), PY(0) + 15, u > 0 ? "1" : "−1");
      text(sp, PX(0) - 6, PY(u) + 4, u > 0 ? "1" : "−1", "tick", "end");
    });
    text(sp, PX(R), PY(0) - 6, "Re", "lbl", "end");
    text(sp, PX(0) + 6, PY(R) + 10, "Im", "lbl", "start");
    GUIDES.forEach(function (p) { svg("circle", { cx: PX(p[0]), cy: PY(p[1]), r: 2.6, "class": "f-erase" }, sp); });
    var projI = svg("line", { "class": "c-ok c-thin", "stroke-dasharray": "4 3" }, sp);
    var projQ = svg("line", { "class": "c-noise c-thin", "stroke-dasharray": "4 3" }, sp);
    var arm = svg("line", { x1: PX(0), y1: PY(0), "class": "c-sig" }, sp);
    var handle = svg("circle", { r: 8, "class": "handle", tabindex: 0, role: "slider", "aria-label": "drag the symbol a" }, sp);
    var alab = text(sp, 0, 0, "a", "lbl-i", "start");

    // the waveform
    var f2 = el("div", "cw-figure cw-main");
    var W = 470, H = 240, X0 = 30, X1 = 460, YC = 124, YS = 100 / YM;
    var sw = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "The passband signal of one symbol, with its envelope and, on demand, its in-phase and quadrature parts." });
    f2.appendChild(sw);
    function WX(t) { return X0 + (t + TM) / (2 * TM) * (X1 - X0); }
    function WY(y) { return YC - y * YS; }
    svg("line", { x1: X0, x2: X1, y1: YC, y2: YC, "class": "ax" }, sw);
    for (var n = -TM; n <= TM; n++) {
      svg("line", { x1: WX(n), x2: WX(n), y1: YC - 3, y2: YC + 3, "class": "ax" }, sw);
      text(sw, WX(n), H - 6, n === 0 ? "0" : (n < 0 ? "−" : "") + (Math.abs(n) === 1 ? "" : Math.abs(n)) + "T");
    }
    text(sw, X1, YC - 8, "t", "lbl-i", "end");
    var envU = svg("path", { "class": "c-faint" }, sw), envL = svg("path", { "class": "c-faint" }, sw);
    var pI = svg("path", { "class": "c-ok c-thin" }, sw), pQ = svg("path", { "class": "c-noise c-thin" }, sw);
    var px = svg("path", { "class": "c-sig" }, sw);
    text(sw, X0, 14, "x(t), and its envelope ±√2 |a| g(t)", "lbl", "start");
    var legend = svg("g", {}, sw);
    rich(legend, X1, 34, [["√2 a"], ["I", 1], [" g(t) cos(2πf"], ["c", 1], ["t)"]], "lbl t-ok");
    rich(legend, X1, 51, [["−√2 a"], ["Q", 1], [" g(t) sin(2πf"], ["c", 1], ["t)"]], "lbl t-noise");
    pair.appendChild(f1); pair.appendChild(f2); box.appendChild(pair);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "The pulse <i>g</i> is the root raised cosine with <i>α</i> = 1/2. Drag the point <i>a</i>: its length sets the envelope (dashed), its angle slides the carrier under the envelope. " +
      "The receiver of Section 6.4 finds <i>a<sub>I</sub></i> and <i>a<sub>Q</sub></i> again as the inner products of <i>x</i> with <i>ϕ</i><sub>0,<i>I</i></sub> and <i>ϕ</i><sub>0,<i>Q</i></sub>."));
    root.appendChild(box);

    var GS = [];
    function draw() {
      var mag = Math.hypot(aI, aQ), ph = Math.atan2(aQ, aI), K = Math.round(2 * TM * fc * 28), du = "", dl = "", di = "", dq = "", dx = "";
      for (var i = 0; i <= K; i++) {
        var t = -TM + 2 * TM * i / K, gt = g(t), c = Math.cos(2 * Math.PI * fc * t), sn = Math.sin(2 * Math.PI * fc * t);
        var L = (i ? "L" : "M") + WX(t).toFixed(1) + " ";
        du += L + WY(Math.SQRT2 * mag * gt).toFixed(1);
        dl += L + WY(-Math.SQRT2 * mag * gt).toFixed(1);
        di += L + WY(Math.SQRT2 * aI * gt * c).toFixed(1);
        dq += L + WY(-Math.SQRT2 * aQ * gt * sn).toFixed(1);
        dx += L + WY(Math.SQRT2 * gt * (aI * c - aQ * sn)).toFixed(1);
      }
      envU.setAttribute("d", du); envL.setAttribute("d", dl); px.setAttribute("d", dx);
      pI.setAttribute("d", parts ? di : ""); pQ.setAttribute("d", parts ? dq : "");
      legend.style.display = parts ? "" : "none";
      handle.setAttribute("cx", PX(aI)); handle.setAttribute("cy", PY(aQ));
      arm.setAttribute("x2", PX(aI)); arm.setAttribute("y2", PY(aQ));
      projI.setAttribute("x1", PX(aI)); projI.setAttribute("x2", PX(aI)); projI.setAttribute("y1", PY(aQ)); projI.setAttribute("y2", PY(0));
      projQ.setAttribute("x1", PX(aI)); projQ.setAttribute("x2", PX(0)); projQ.setAttribute("y1", PY(aQ)); projQ.setAttribute("y2", PY(aQ));
      alab.setAttribute("x", PX(aI) + 10); alab.setAttribute("y", PY(aQ) - 10);
      handle.setAttribute("aria-valuetext", "a = " + aI.toFixed(2) + (aQ < 0 ? " − " : " + ") + Math.abs(aQ).toFixed(2) + " j");
      var r;
      if (mag < 1e-9) r = "<b><i>a</i> = 0</b>: nothing is sent.";
      else {
        var deg = ph * 180 / Math.PI;
        r = "<b><i>a</i> = " + num(aI, 2) + (aQ < 0 ? " − " : " + ") + Math.abs(aQ).toFixed(2) + "<i>j</i></b>: |<i>a</i>| = " + mag.toFixed(2) +
          " and arg <i>a</i> = " + num(deg, 1) + "°, so <i>x</i>(<i>t</i>) = √2 · " + mag.toFixed(2) + " · <i>g</i>(<i>t</i>) cos(2π<i>f<sub>c</sub>t</i> " +
          (deg < 0 ? "− " : "+ ") + Math.abs(deg).toFixed(1) + "°). It is the sum of the in-phase part √2 · " + pn(aI) +
          " · <i>g</i>(<i>t</i>) cos(2π<i>f<sub>c</sub>t</i>) and the quadrature part −√2 · " + pn(aQ) + " · <i>g</i>(<i>t</i>) sin(2π<i>f<sub>c</sub>t</i>).";
      }
      read.innerHTML = r;
      vf.innerHTML = fc.toFixed(1) + "/<i>T</i>";
      bp.setAttribute("aria-pressed", parts ? "true" : "false");
    }
    function setA(u, w) {
      u = Math.max(-R, Math.min(R, u)); w = Math.max(-R, Math.min(R, w));
      for (var i = 0; i < GUIDES.length; i++) {
        if (Math.hypot(u - GUIDES[i][0], w - GUIDES[i][1]) < 0.09) { u = GUIDES[i][0]; w = GUIDES[i][1]; break; }
      }
      if (Math.abs(u) < 0.03) u = 0;
      if (Math.abs(w) < 0.03) w = 0;
      aI = u; aQ = w; draw();
    }
    function fromEvent(ev) {
      var r = sp.getBoundingClientRect();
      setA(((ev.clientX - r.left) / r.width * P - C) / S, (C - (ev.clientY - r.top) / r.height * P) / S);
    }
    var drag = false;
    sp.addEventListener("pointerdown", function (ev) { drag = true; sp.setPointerCapture(ev.pointerId); fromEvent(ev); ev.preventDefault(); });
    sp.addEventListener("pointermove", function (ev) { if (drag) fromEvent(ev); });
    sp.addEventListener("pointerup", function () { drag = false; });
    sp.addEventListener("pointercancel", function () { drag = false; });
    handle.addEventListener("keydown", function (ev) {
      var d = ev.shiftKey ? 0.2 : 0.05, u = aI, w = aQ;
      if (ev.key === "ArrowRight") u += d; else if (ev.key === "ArrowLeft") u -= d;
      else if (ev.key === "ArrowUp") w += d; else if (ev.key === "ArrowDown") w -= d; else return;
      aI = Math.round(u * 100) / 100; aQ = Math.round(w * 100) / 100;
      aI = Math.max(-R, Math.min(R, aI)); aQ = Math.max(-R, Math.min(R, aQ));
      draw(); ev.preventDefault();
    });
    rf.addEventListener("input", function () { fc = parseFloat(rf.value); draw(); });
    bp.addEventListener("click", function () { parts = !parts; draw(); });
    draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
