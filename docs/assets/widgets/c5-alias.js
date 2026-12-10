/* Lecture 5, Section 5.5, aliasing: a tone cos(2 pi f0 t) sampled at fs = 8000 samples per second (T = 1/8000 s).
   Its samples are those of the tone at fa = |f0 - m fs|, m the integer nearest to f0/fs, the only tone of the band
   [0, fs/2] with these samples, and the sum (5.10) rebuilds that tone. Top: 2 ms of the tone, its samples and the tone
   rebuilt from them. Bottom: the band [0, fs/2], the frequency f0, and an arrow from f0 to fa when they differ.
   Sound: Play plays the tone or the rebuilt tone (a sine of the browser, after a click); Sweep moves f0 from 0 to
   16 kHz in 6 s and plays either version, so the rebuilt one goes up and down.
   Draws into every [data-widget="c5-alias"]. No libraries. */
(function () {
  "use strict";
  var NAME = "c5-alias", SVGNS = "http://www.w3.org/2000/svg", FS = 8000, FMAX = 16000, WIN = 0.002, SWEEP = 6;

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
  function alias(f) { return Math.abs(f - FS * Math.round(f / FS)); }
  function hz(f) { return Math.round(f).toLocaleString("en-US").replace(/,/g, "\u00a0") + "\u00a0Hz"; }

  // one audio context for the page, made on the first click
  var AC = null;
  function audio() {
    if (!AC) {
      var C = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
      if (!C) return null;
      AC = new C();
    }
    if (AC.state === "suspended") AC.resume();
    return AC;
  }

  function build(root) {
    var f0 = 5000, heard = "tone", playing = null, raf = 0;
    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: hear the aliasing"));
    var ctl = el("div", "cw-controls");
    var lab = el("label", "cw-ctl");
    lab.appendChild(el("span", null, "tone <i>f</i><sub>0</sub>"));
    var rf = el("input"); rf.type = "range"; rf.min = 0; rf.max = FMAX; rf.step = 50; rf.value = f0;
    rf.setAttribute("aria-label", "frequency of the tone, in hertz");
    var vf = el("span", "cw-ctl-val"); vf.style.minWidth = "5.6rem";
    lab.appendChild(rf); lab.appendChild(vf); ctl.appendChild(lab);
    var hear = el("span", "cw-ctl"); hear.appendChild(el("span", null, "hear"));
    var tg = el("span", "cw-toggle"), bT = el("button", null, "the tone"), bR = el("button", null, "the rebuilt tone");
    bT.type = bR.type = "button"; tg.appendChild(bT); tg.appendChild(bR); hear.appendChild(tg); ctl.appendChild(hear);
    var bP = el("button", "cw-btn cw-primary", "Play"), bS = el("button", "cw-btn", "Sweep 0 → 16 kHz");
    bP.type = bS.type = "button"; ctl.appendChild(bP); ctl.appendChild(bS);
    box.appendChild(ctl);

    // time: 2 ms of the tone, its 17 samples and the rebuilt tone
    var fA = el("div", "cw-figure");
    var W = 560, H = 196, X0 = 34, X1 = 528, YC = 96, YS = 64;
    var sA = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "Two milliseconds of the tone, its samples, and the tone that the samples rebuild." });
    fA.appendChild(sA); box.appendChild(fA);
    function X(t) { return X0 + t / WIN * (X1 - X0); }
    function Y(y) { return YC - y * YS; }
    svg("line", { x1: X0, x2: X1, y1: YC, y2: YC, "class": "ax" }, sA);
    [-1, 1].forEach(function (y) { text(sA, X0 - 5, Y(y) + 4, y < 0 ? "−1" : "1", "tick", "end"); });
    for (var i = 0; i <= 4; i++) text(sA, X(i * WIN / 4), H - 8, (i * 0.5).toFixed(1) + " ms");
    var title = rich(sA, X0, 14, [["thin: the tone; thick: the tone that the samples rebuild"]], "lbl", "start");
    var pR = svg("path", { "class": "c-strong" }, sA), pT = svg("path", { "class": "c-sig c-thin" }, sA);
    var gD = svg("g", {}, sA);
    for (i = 0; i <= Math.round(WIN * FS); i++) svg("circle", { r: 4, "class": "f-ink f-dot", cx: X(i / FS) }, gD);

    // frequency: the band [0, fs/2], the tone f0, and the tone fa that its samples rebuild
    var fB = el("div", "cw-figure");
    var sB = svg("svg", { viewBox: "0 0 560 128", role: "img",
      "aria-label": "The frequency axis from 0 to 16 kHz, the band from 0 to fs/2, the tone and the tone that its samples rebuild." });
    fB.appendChild(sB); box.appendChild(fB);
    var FX0 = 34, FX1 = 528, FY = 92, TOP0 = 36, TOPA = 58;
    function FX(f) { return FX0 + f / FMAX * (FX1 - FX0); }
    svg("rect", { x: FX(0), y: 24, width: FX(FS / 2) - FX(0), height: FY - 24, "class": "f-sig-soft" }, sB);
    rich(sB, FX0, 14, [["shaded: the band [0, f"], ["s", 1], ["/2]"]], "lbl", "start");
    svg("line", { x1: FX0, x2: FX1 + 8, y1: FY, y2: FY, "class": "ax" }, sB);
    for (var f = 0; f <= FMAX; f += 2000) {
      svg("line", { x1: FX(f), x2: FX(f), y1: FY, y2: FY + 4, "class": "ax" }, sB);
      text(sB, FX(f), FY + 17, f % 4000 ? "" : (f / 1000) + " kHz");
    }
    rich(sB, FX(FS / 2), FY + 32, [["f"], ["s", 1], ["/2"]], "tick");
    rich(sB, FX(FS), FY + 32, [["f"], ["s", 1]], "tick");
    var fold = svg("path", { "class": "c-faint" }, sB), head = svg("polygon", { "class": "f-ink" }, sB);
    var l0 = svg("line", { y1: FY, y2: TOP0, "class": "c-sig" }, sB), la = svg("line", { y1: FY, y2: TOPA, "class": "c-strong" }, sB);
    var t0l = rich(sB, 0, TOP0 + 8, [["f"], ["0", 1]], "lbl-i t-sig", "start"), tal = rich(sB, 0, TOPA + 8, [["f"], ["a", 1]], "lbl-i", "end");

    var read = el("p", "cw-readout"); box.appendChild(read);
    var note = el("p", "cw-note", "<i>f</i><sub>s</sub> = 8&nbsp;000 samples per second, the rate of the telephone network, so <i>T</i> = 125&nbsp;μs. " +
      "The rebuilt tone is what the sum <a href=\"#eq-5-10\">(5.10)</a> gives from the samples. Loudspeakers, and ears, may not render the highest tones.");
    box.appendChild(note);
    root.appendChild(box);

    function draw() {
      var fa = alias(f0), d1 = "", d2 = "", N = 700;
      for (var i = 0; i <= N; i++) {
        var t = WIN * i / N, P = X(t).toFixed(1);
        d1 += (i ? "L" : "M") + P + " " + Y(Math.cos(2 * Math.PI * f0 * t)).toFixed(1);
        d2 += (i ? "L" : "M") + P + " " + Y(Math.cos(2 * Math.PI * fa * t)).toFixed(1);
      }
      pT.setAttribute("d", d1); pR.setAttribute("d", d2);
      var dots = gD.childNodes;
      for (i = 0; i < dots.length; i++) dots[i].setAttribute("cy", Y(Math.cos(2 * Math.PI * f0 * i / FS)).toFixed(1));
      // a dashed arrow from f0 to fa, when they differ
      var al = f0 > FS / 2, sx = FX(f0), ex = FX(fa), L = Math.hypot(sx - ex, TOP0 - TOPA);
      if (al && L > 1) {
        var ux = (ex - sx) / L, uy = (TOPA - TOP0) / L, h = Math.min(9, L * 0.5), w = h * 0.5;
        fold.setAttribute("d", "M" + sx.toFixed(1) + " " + TOP0 + "L" + (ex - ux * h).toFixed(1) + " " + (TOPA - uy * h).toFixed(1));
        head.setAttribute("points", [ex, TOPA, ex - ux * h - uy * w, TOPA - uy * h + ux * w, ex - ux * h + uy * w, TOPA - uy * h - ux * w]
          .map(function (v) { return v.toFixed(1); }).join(" "));
      } else { fold.setAttribute("d", ""); head.setAttribute("points", ""); }
      l0.setAttribute("x1", sx); l0.setAttribute("x2", sx);
      la.setAttribute("x1", ex); la.setAttribute("x2", ex);
      la.setAttribute("display", al ? "inline" : "none"); tal.setAttribute("display", al ? "inline" : "none");
      t0l.setAttribute("x", (sx + 6).toFixed(1)); tal.setAttribute("x", (ex - 6).toFixed(1));
      var r;
      if (f0 <= FS / 2) r = "<b><i>f</i><sub>0</sub> = " + hz(f0) + "</b> is in the band [0, <i>f</i><sub>s</sub>/2] = [0, 4&nbsp;000&nbsp;Hz]: " +
        "the sum <a href=\"#eq-5-10\">(5.10)</a> rebuilds the tone itself from its samples.";
      else r = "<b><i>f</i><sub>0</sub> = " + hz(f0) + "</b> is above <i>f</i><sub>s</sub>/2 = 4&nbsp;000&nbsp;Hz: its samples are also those of the tone at " +
        "<b><i>f</i><sub>a</sub> = " + hz(fa) + "</b>, and the sum <a href=\"#eq-5-10\">(5.10)</a> rebuilds that tone. The samples cannot tell the two tones apart.";
      read.innerHTML = r;
      vf.textContent = hz(f0);
      bT.setAttribute("aria-pressed", heard === "tone" ? "true" : "false");
      bR.setAttribute("aria-pressed", heard === "rebuilt" ? "true" : "false");
      bP.textContent = playing && playing.kind === "play" ? "Stop" : "Play";
      bS.textContent = playing && playing.kind === "sweep" ? "Stop" : "Sweep 0 → 16 kHz";
    }

    function stop() {
      if (playing && playing.osc) { try { playing.osc.stop(); } catch (e) { /* already stopped */ } }
      cancelAnimationFrame(raf); playing = null; draw();
    }
    // a sine with a short fade in and out; freq: [[time, frequency], ...] from the start
    function sound(freq, dur) {
      var c = audio(); if (!c) return null;
      var o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + 0.03;
      o.type = "sine";
      o.frequency.setValueAtTime(Math.max(1, freq[0][1]), t0);
      for (var i = 1; i < freq.length; i++) o.frequency.linearRampToValueAtTime(Math.max(1, freq[i][1]), t0 + freq[i][0]);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.03);
      g.gain.setValueAtTime(0.12, t0 + dur - 0.05);
      g.gain.linearRampToValueAtTime(0, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
      return { osc: o, t0: t0 };
    }
    bP.addEventListener("click", function () {
      if (playing) { var was = playing.kind; stop(); if (was === "play") return; }
      var f = heard === "tone" ? f0 : alias(f0), p = sound([[0, f]], 1.2);
      if (!p) { note.innerHTML += " This browser plays no sound here."; return; }
      playing = { kind: "play", osc: p.osc };
      p.osc.onended = function () { if (playing && playing.osc === p.osc) { playing = null; draw(); } };
      draw();
    });
    bS.addEventListener("click", function () {
      if (playing) { var was = playing.kind; stop(); if (was === "sweep") return; }
      var plan = [[0, 0], [SWEEP, FMAX]];
      if (heard === "rebuilt") {   // the alias goes up and down between 0 and fs/2
        plan = [];
        for (var j = 0; j <= FMAX / (FS / 2); j++) plan.push([SWEEP * j * (FS / 2) / FMAX, j % 2 ? FS / 2 : 0]);
      }
      var p = sound(plan, SWEEP);
      if (!p) { note.innerHTML += " This browser plays no sound here."; return; }
      playing = { kind: "sweep", osc: p.osc };
      var c = audio();
      (function frame() {
        var u = (c.currentTime - p.t0) / SWEEP;
        if (!playing || playing.osc !== p.osc) return;
        if (u >= 1) { f0 = FMAX; rf.value = f0; playing = null; draw(); return; }
        f0 = Math.max(0, Math.round(u * FMAX / 10) * 10); rf.value = f0; draw();
        raf = requestAnimationFrame(frame);
      })();
    });
    rf.addEventListener("input", function () { if (playing && playing.kind === "sweep") stop(); f0 = parseFloat(rf.value); draw(); });
    bT.addEventListener("click", function () { heard = "tone"; draw(); });
    bR.addEventListener("click", function () { heard = "rebuilt"; draw(); });
    draw();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
