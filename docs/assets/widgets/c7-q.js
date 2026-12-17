/* Lecture 7, Section 7.2: the function Q of (7.4), Q(u) = P(N > u) for N ~ N(0, 1).
   Left: the density (7.3) with mu = 0, sigma = 1, and the tail beyond u (drag u). Right: Q on a logarithmic scale for
   0 <= u <= 6, with the bound of exercise 7.1 (dashed). Q is computed from erfc: a series below 2, Laplace's continued
   fraction above (relative error about 1e-14), so the values of the table of Section 7.2 come out.
   Draws into every [data-widget="c7-q"]. Optional argument: u=2. No libraries. */
(function () {
  "use strict";
  var NAME = "c7-q", SVGNS = "http://www.w3.org/2000/svg";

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
  function erfc(x) {
    if (x < 0) return 2 - erfc(-x);
    if (x < 2) {
      var s = 0, p = x, x2 = x * x;
      for (var n = 0; n < 200; n++) {
        var t = p / (2 * n + 1);
        s += t;
        if (Math.abs(t) < 1e-17 * Math.abs(s)) break;
        p *= -x2 / (n + 1);
      }
      return 1 - 2 / Math.sqrt(Math.PI) * s;
    }
    var f = 0;
    for (var m = 80; m >= 1; m--) f = (m / 2) / (x + f);
    return Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f);
  }
  function Q(u) { return 0.5 * erfc(u / Math.SQRT2); }
  function phi(x) { return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); }
  function sci(x) {   // HTML
    if (x >= 0.01) return x.toPrecision(3);
    var e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e);
    if (m >= 9.995) { m /= 10; e += 1; }
    return m.toFixed(2) + " × 10<sup>−" + (-e) + "</sup>";
  }
  function often(q) {
    var n = 1 / q;
    if (n < 999.5) return String(Math.round(n));
    var units = [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
    for (var i = 0; i < units.length; i++) if (n >= units[i][0]) return (n / units[i][0]).toPrecision(2) + " " + units[i][1];
    return String(Math.round(n));
  }

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/); if (m) arg[m[1]] = parseFloat(m[2]);
    });
    var u = isFinite(arg.u) ? Math.min(6, Math.max(0, arg.u)) : 2;
    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: the tail of a Gaussian"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "<i>u</i>"));
    var ru = el("input"); ru.type = "range"; ru.min = 0; ru.max = 6; ru.step = 0.05; ru.value = u;
    ru.setAttribute("aria-label", "threshold u, in standard deviations");
    var vu = el("span", "cw-ctl-val"); lab.appendChild(ru); lab.appendChild(vu); ctl.appendChild(lab);
    box.appendChild(ctl);

    var pair = el("div", "cw-pair");
    // left: the density and its tail
    var f1 = el("div", "cw-figure cw-half");
    var s1 = svg("svg", { viewBox: "0 0 300 232", role: "img", "aria-label": "The standard Gaussian density, with the tail beyond u shaded." });
    f1.appendChild(s1);
    var AX0 = 14, AX1 = 290, AY0 = 194, AY1 = 30;
    function AX(x) { return AX0 + (x + 4) / 8 * (AX1 - AX0); }
    function AY(y) { return AY0 - y / 0.42 * (AY0 - AY1); }
    text(s1, AX0, 14, "density of N(0, 1)", "lbl", "start");
    var tail = svg("path", { "class": "f-sig", style: "fill-opacity: 0.3" }, s1);
    var dd = "";
    for (var i = 0; i <= 240; i++) { var x = -4 + 8 * i / 240; dd += (i ? "L" : "M") + AX(x).toFixed(1) + " " + AY(phi(x)).toFixed(1); }
    svg("path", { d: dd, "class": "c-strong" }, s1);
    svg("line", { x1: AX0, x2: AX1, y1: AY0, y2: AY0, "class": "ax" }, s1);
    for (var n = -3; n <= 3; n++) {
      svg("line", { x1: AX(n), x2: AX(n), y1: AY0, y2: AY0 + 4, "class": "ax" }, s1);
      text(s1, AX(n), AY0 + 17, n < 0 ? "−" + (-n) : String(n));
    }
    var edge = svg("line", { "class": "c-sig" }, s1);
    var qlab = text(s1, 0, 0, "Q(u)", "lbl t-sig", "start");
    var handle = svg("circle", { cy: AY0, r: 8, "class": "handle", tabindex: 0, role: "slider", "aria-label": "drag u",
      "aria-valuemin": 0, "aria-valuemax": 6 }, s1);
    var ulab = text(s1, 0, AY0 + 34, "u", "lbl-i");

    // right: Q on a logarithmic scale
    var f2 = el("div", "cw-figure cw-half");
    var s2 = svg("svg", { viewBox: "0 0 300 232", role: "img", "aria-label": "Q(u) on a logarithmic scale from u = 0 to 6, with an upper bound." });
    f2.appendChild(s2);
    var BX0 = 50, BX1 = 290, BY0 = 194, BY1 = 30, LMIN = -10;
    function BX(x) { return BX0 + x / 6 * (BX1 - BX0); }
    function BY(q) { return BY1 + Math.log10(q) / LMIN * (BY0 - BY1); }
    text(s2, BX0, 14, "Q(u), logarithmic scale", "lbl", "start");
    for (var e = 0; e >= LMIN; e -= 2) {
      svg("line", { x1: BX0, x2: BX1, y1: BY(Math.pow(10, e)), y2: BY(Math.pow(10, e)), "class": "grid" }, s2);
      var tl = text(s2, BX0 - 5, BY(Math.pow(10, e)) + 4, e === 0 ? "1" : "10", "tick", "end");
      if (e) { var sp = svg("tspan", { dy: -5, "font-size": "0.78em" }, tl); sp.textContent = "−" + (-e); }
    }
    svg("line", { x1: BX0, x2: BX1, y1: BY0, y2: BY0, "class": "ax" }, s2);
    for (n = 0; n <= 6; n++) {
      svg("line", { x1: BX(n), x2: BX(n), y1: BY0, y2: BY0 + 4, "class": "ax" }, s2);
      text(s2, BX(n), BY0 + 17, String(n));
    }
    text(s2, BX1, BY0 + 34, "u", "lbl-i", "end");
    var db = "", dq = "";
    for (i = 0; i <= 240; i++) {
      var w = 6 * i / 240;
      dq += (i ? "L" : "M") + BX(w).toFixed(1) + " " + BY(Q(w)).toFixed(1);
      db += (i ? "L" : "M") + BX(w).toFixed(1) + " " + BY(0.5 * Math.exp(-w * w / 2)).toFixed(1);
    }
    svg("path", { d: db, "class": "c-faint" }, s2);
    svg("path", { d: dq, "class": "c-sig" }, s2);
    text(s2, BX(0.15), BY(1e-9) - 4, "dashed: bound of exercise 7.1", "tick", "start");
    var guide = svg("line", { y1: BY0, "class": "c-stem" }, s2);
    var dot = svg("circle", { r: 4.5, "class": "f-sig f-dot" }, s2);
    pair.appendChild(f1); pair.appendChild(f2); box.appendChild(pair);

    var read = el("p", "cw-readout"); box.appendChild(read);
    box.appendChild(el("p", "cw-note", "If <i>Z</i> ~ N(<i>μ</i>, <i>σ</i><sup>2</sup>), <i>Q</i>(<i>u</i>) is also the probability that <i>Z</i> exceeds <i>μ</i> + <i>uσ</i>. " +
      "On the logarithmic scale, <i>Q</i> bends down: each extra standard deviation divides it by more than the one before."));
    root.appendChild(box);

    function draw() {
      var q = Q(u), d = "M" + AX(u).toFixed(1) + " " + AY0;
      for (var i = 0; i <= 120; i++) { var x = u + (4 - u) * i / 120; d += "L" + AX(x).toFixed(1) + " " + AY(phi(x)).toFixed(1); }
      tail.setAttribute("d", d + "L" + AX(4) + " " + AY0 + "Z");
      edge.setAttribute("x1", AX(u)); edge.setAttribute("x2", AX(u)); edge.setAttribute("y1", AY0); edge.setAttribute("y2", AY(phi(u)));
      qlab.setAttribute("x", Math.min(AX(u) + 8, 244)); qlab.setAttribute("y", Math.min(AY(phi(u)) - 8, AY0 - 26));
      handle.setAttribute("cx", AX(u)); handle.setAttribute("aria-valuenow", u.toFixed(2));
      ulab.setAttribute("x", AX(u));
      guide.setAttribute("x1", BX(u)); guide.setAttribute("x2", BX(u)); guide.setAttribute("y2", BY(q));
      dot.setAttribute("cx", BX(u)); dot.setAttribute("cy", BY(q));
      read.innerHTML = "<b><i>Q</i>(" + u.toFixed(2) + ") = " + sci(q) + "</b>: a Gaussian lands more than " + u.toFixed(2) +
        " standard deviations above its mean about once in " + often(q) + " draws.";
      vu.textContent = u.toFixed(2);
    }
    function set(x) { u = Math.round(Math.max(0, Math.min(6, x)) * 100) / 100; ru.value = u; draw(); }
    ru.addEventListener("input", function () { u = parseFloat(ru.value); draw(); });
    function fromEvent(ev, svgEl, toU) {
      var r = svgEl.getBoundingClientRect();
      set(toU((ev.clientX - r.left) / r.width * 300));
    }
    function fromA(px) { return (px - AX0) / (AX1 - AX0) * 8 - 4; }
    function fromB(px) { return (px - BX0) / (BX1 - BX0) * 6; }
    var drag = false;
    handle.addEventListener("pointerdown", function (ev) { drag = true; handle.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    handle.addEventListener("pointermove", function (ev) { if (drag) fromEvent(ev, s1, fromA); });
    handle.addEventListener("pointerup", function () { drag = false; });
    s1.addEventListener("click", function (ev) { if (ev.target !== handle) fromEvent(ev, s1, fromA); });
    s2.addEventListener("click", function (ev) { fromEvent(ev, s2, fromB); });
    handle.addEventListener("keydown", function (ev) {
      var st = ev.shiftKey ? 0.5 : 0.05;
      if (ev.key === "ArrowRight" || ev.key === "ArrowUp") set(u + st);
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") set(u - st);
      else return;
      ev.preventDefault();
    });
    draw();
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { Q: Q };
  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  }
})();
