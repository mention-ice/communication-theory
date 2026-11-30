/* "Viterbi live" (TP1 page, and Sections 3.5 and 3.6 of the Lecture 3 notes): the Viterbi algorithm of
   Section 3.3 at work on the (7,5) code.
   State s = (u_l, u_{l-1}), newest bit first, stored as the integer 2 u_l + u_{l-1}; rows in the order of the
   notes: 00, 10, 01, 11. Branch of input u from the state (a, b): coded bits u+a+b and u+b, next state (u, a).
   Cost of a path = sum of |L_i| over its coded bits that contradict the hard decisions (rule (1.6)).
   - "Section 3.5 example": u = 1011 and the tail 00 on a BSC (all weights 1, cost = Hamming distance);
     the received bits can be flipped by a click.
   - "Long message": 22 bits and the tail on the Gaussian channel, BPSK 0 -> +1, Es = R Eb with R = 22/48,
     L = 4 (Es/N0) y rounded to one decimal. "Hard decisions" keeps the signs only (weights 1), "LLRs" keeps |L|.
     The slider changes the noise level, not the noise sample, so the two decoders see the same noise.
   The whole run is computed at once; the buttons only move the time shown.
   Colours use the sent message, which the decoder does not know.
   Optional argument: start=long (open on the long message, with a text about error events).
   Draws into every [data-widget="tp1-viterbi"]. No libraries. */
(function () {
  "use strict";
  var NAME = "tp1-viterbi", SVGNS = "http://www.w3.org/2000/svg";
  var CODE = "(7,5)<sub>8</sub>";      // the name of the code, as in the notes
  var ROWS = [0, 2, 1, 3];            // the states from top to bottom: 00, 10, 01, 11
  var ROWOF = [0, 2, 1, 3];           // the row of the state s
  var SNAME = ["00", "01", "10", "11"];
  var INF = Infinity;
  var EX_U = [1, 0, 1, 1], EX_FLIPS = [2, 9];   // Section 3.5: y = 11 00 00 01 00 11
  var LONG_K = 22, LONG_SEED = 20261122, LONG_U_SEED = 1967;

  function nextState(s, u) { return (u << 1) | (s >> 1); }
  function branchBits(s, u) { var a = s >> 1, b = s & 1; return [u ^ a ^ b, u ^ b]; }
  function encode(msg) {   // msg without the tail; returns the inputs with the tail, the coded bits and the states
    var u = msg.concat([0, 0]), x = [], st = [0], s = 0;
    u.forEach(function (b) { var o = branchBits(s, b); x.push(o[0], o[1]); s = nextState(s, b); st.push(s); });
    return { u: u, x: x, states: st };
  }
  function viterbi(W, H, k) {   // W: weights, H: hard decisions, k: message bits (the tail has 2 more sections)
    var T = W.length / 2, G = [[0, INF, INF, INF]], back = [null];
    for (var l = 1; l <= T; l++) {
      var arr = [[], [], [], []], g = [INF, INF, INF, INF], bk = [null, null, null, null];
      ROWS.forEach(function (sp) {
        if (G[l - 1][sp] === INF) return;
        (l <= k ? [0, 1] : [0]).forEach(function (u) {
          var o = branchBits(sp, u);
          var mu = (o[0] !== H[2 * l - 2] ? W[2 * l - 2] : 0) + (o[1] !== H[2 * l - 1] ? W[2 * l - 1] : 0);
          arr[nextState(sp, u)].push({ from: sp, u: u, bits: o, mu: mu, sum: G[l - 1][sp] + mu });
        });
      });
      for (var s = 0; s < 4; s++) {
        if (!arr[s].length) continue;
        var best = arr[s][0];
        if (arr[s][1] && arr[s][1].sum < best.sum) best = arr[s][1];
        g[s] = best.sum;
        bk[s] = { from: best.from, u: best.u, cands: arr[s], tie: arr[s].length === 2 && arr[s][0].sum === arr[s][1].sum };
      }
      G.push(g); back.push(bk);
    }
    return { G: G, back: back, T: T };
  }
  function survivors(hist, l) {   // the kept paths at time l: one list of states (times 0 to l) per reachable state
    var out = [];
    ROWS.forEach(function (s) {
      if (hist.G[l][s] === INF) return;
      var st = [s], c = s;
      for (var t = l; t >= 1; t--) { c = hist.back[t][c].from; st.unshift(c); }
      out.push(st);
    });
    return out;
  }
  function merged(surv, l) {   // the last time at which all the survivors are in the same state
    for (var t = l; t >= 0; t--) {
      var same = true;
      for (var i = 1; i < surv.length; i++) if (surv[i][t] !== surv[0][t]) { same = false; break; }
      if (same) return t;
    }
    return 0;
  }
  function rng32(seed) {   // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normals(seed, n) {
    var r = rng32(seed), z = [];
    while (z.length < n) {
      var u1 = Math.max(r(), 1e-12), u2 = r(), m = Math.sqrt(-2 * Math.log(u1));
      z.push(m * Math.cos(2 * Math.PI * u2), m * Math.sin(2 * Math.PI * u2));
    }
    return z.slice(0, n);
  }
  function randomBits(seed, n) { var r = rng32(seed), b = []; for (var i = 0; i < n; i++) b.push(r() < 0.5 ? 0 : 1); return b; }
  function gaussLLR(x, z, ebn0, k) {   // LLRs in tenths (integers)
    var esn0 = Math.pow(10, ebn0 / 10) * k / x.length, sigma = Math.sqrt(1 / (2 * esn0));
    return x.map(function (b, i) { return Math.round(40 * esn0 * ((1 - 2 * b) + sigma * z[i])); });
  }
  function run(S) {   // everything that depends on the settings
    var R = { mode: S.mode };
    if (S.mode === "ex") {
      var e = encode(EX_U);
      R.k = 4; R.enc = e; R.unit = 1; R.soft = false;
      R.H = e.x.map(function (b, i) { return b ^ (S.flips[i] ? 1 : 0); });
      R.W = e.x.map(function () { return 1; });
      R.mag = null;
    } else {
      var e2 = encode(S.msg), Lq = gaussLLR(e2.x, S.z, S.snr, LONG_K);
      R.k = LONG_K; R.enc = e2; R.soft = S.soft; R.unit = S.soft ? 10 : 1;
      R.H = Lq.map(function (v) { return v < 0 ? 1 : 0; });
      R.W = Lq.map(function (v) { return S.soft ? Math.abs(v) : 1; });
      R.mag = Lq.map(function (v) { return Math.abs(v) / 10; });
    }
    R.hist = viterbi(R.W, R.H, R.k);
    R.T = R.hist.T;
    R.bad = R.enc.x.map(function (b, i) { return b !== R.H[i]; });
    R.nbad = R.bad.filter(Boolean).length;
    R.sentCost = R.enc.x.reduce(function (a, b, i) { return a + (b !== R.H[i] ? R.W[i] : 0); }, 0);
    var dec = survivors(R.hist, R.T)[0];
    R.dec = dec;
    R.decU = []; for (var l = 1; l <= R.T; l++) R.decU.push(R.hist.back[l][dec[l]].u);
    R.wrongBits = 0; for (var j = 0; j < R.k; j++) if (R.decU[j] !== R.enc.u[j]) R.wrongBits++;
    R.tied = false; for (var q = 1; q <= R.T; q++) if (R.hist.back[q][dec[q]].tie) R.tied = true;
    R.detours = 0; for (var t = 1; t <= R.T; t++) if (dec[t] !== R.enc.states[t] && dec[t - 1] === R.enc.states[t - 1]) R.detours++;
    return R;
  }

  if (typeof document === "undefined") {   // for tests outside a browser
    if (typeof module !== "undefined") module.exports = { encode: encode, viterbi: viterbi, survivors: survivors, merged: merged, normals: normals, randomBits: randomBits, run: run, LONG_K: LONG_K, LONG_U_SEED: LONG_U_SEED };
    return;
  }

  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function svg(tag, attrs, parent) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function txt(parent, x, y, s, cls, anchor) { var t = svg("text", { x: x, y: y, "class": cls, "text-anchor": anchor || "middle" }, parent); t.textContent = s; return t; }
  function plural(n, one, many) { return n === 1 ? one : many; }

  function build(root) {
    var LONG = /(^|\s)start=long(\s|$)/.test(root.getAttribute("data-args") || "");
    var S = { mode: LONG ? "long" : "ex", soft: false, snr: 3, flips: [], msg: randomBits(LONG_U_SEED, LONG_K), z: normals(LONG_SEED, 2 * (LONG_K + 2)),
      l: 0, playing: false, timer: 0 };
    EX_FLIPS.forEach(function (i) { S.flips[i] = true; });
    var R = run(S);
    root.innerHTML = "";
    var box = el("div", "cw vl");
    box.appendChild(el("p", "cw-title", LONG ? "Viterbi live: an error event" : "Viterbi live: the " + CODE + " code"));
    box.appendChild(el("p", "cw-readout vl-lead", LONG
      ? "A message of " + LONG_K + " bits, sent with the " + CODE + " code on the Gaussian channel. Press <b>Play</b>. Where the decided path leaves the sent path and " +
        "comes back to it, the decoder has made an <b>error event</b>: a detour. Then give the decoder the LLRs of the same noise, and move the noise level."
      : "The algorithm of Section 3.3, one section at a time. In each section, every state adds, compares and keeps " +
        "its cheapest arrival: the kept paths are the <b>survivors</b>. Watch them merge behind the front: where a single path is left, the message bits are decided."));

    function toggle(label, items, get, set) {
      var wrap = el("span", "cw-ctl", label), tg = el("span", "cw-toggle"), bs = [];
      items.forEach(function (it) {
        var b = el("button", null, it[1]); b.type = "button";
        b.addEventListener("click", function () { set(it[0]); });
        tg.appendChild(b); bs.push([it[0], b]);
      });
      wrap.appendChild(tg);
      wrap.sync = function () { bs.forEach(function (p) { p[1].setAttribute("aria-pressed", String(p[0] === get())); }); };
      return wrap;
    }
    var row1 = el("div", "cw-controls");
    var tMode = toggle("", [["ex", "Section 3.5 example"], ["long", "Long message, with noise"]], function () { return S.mode; },
      function (v) { if (v === S.mode) return; stop(); S.mode = v; S.l = 0; update(); });
    row1.appendChild(tMode);
    var exReset = el("button", "cw-btn", "Flips of the notes"); exReset.type = "button";
    exReset.addEventListener("click", function () { S.flips = []; EX_FLIPS.forEach(function (i) { S.flips[i] = true; }); update(); });
    row1.appendChild(exReset);
    box.appendChild(row1);

    var row2 = el("div", "cw-controls");
    var tSoft = toggle("the decoder uses", [[false, "hard decisions"], [true, "LLRs"]], function () { return S.soft; },
      function (v) { S.soft = v; update(); });
    row2.appendChild(tSoft);
    var snrWrap = el("label", "cw-ctl", "<span>E<sub>b</sub>/N<sub>0</sub></span>");
    var snr = el("input"); snr.type = "range"; snr.min = "0"; snr.max = "8"; snr.step = "0.5"; snr.value = String(S.snr);
    var snrVal = el("span", "cw-ctl-val", "");
    snr.addEventListener("input", function () { S.snr = parseFloat(snr.value); update(); });
    snrWrap.appendChild(snr); snrWrap.appendChild(snrVal); row2.appendChild(snrWrap);
    var redraw = el("button", "cw-btn", "New noise"); redraw.type = "button";
    redraw.addEventListener("click", function () { S.z = normals((Math.random() * 4294967296) >>> 0, 2 * (LONG_K + 2)); update(); });
    row2.appendChild(redraw);
    box.appendChild(row2);

    var row3 = el("div", "cw-controls");
    var bBack = el("button", "cw-btn", "Back"); bBack.type = "button";
    var bStep = el("button", "cw-btn cw-primary", "Step"); bStep.type = "button";
    var bPlay = el("button", "cw-btn", "Play"); bPlay.type = "button";
    var bReset = el("button", "cw-btn", "Restart"); bReset.type = "button";
    var where = el("span", "cw-ctl vl-where", "");
    bBack.addEventListener("click", function () { stop(); if (S.l > 0) { S.l--; render(); } });
    bStep.addEventListener("click", function () { stop(); if (S.l < R.T) { S.l++; render(); } });
    bReset.addEventListener("click", function () { stop(); S.l = 0; render(); });
    bPlay.addEventListener("click", function () { if (S.playing) stop(); else play(); });
    [bBack, bStep, bPlay, bReset, where].forEach(function (b) { row3.appendChild(b); });
    box.appendChild(row3);

    var fig = el("div", "cw-figure vl-fig"); box.appendChild(fig);
    var read = el("p", "cw-readout"); read.setAttribute("aria-live", "polite"); box.appendChild(read);
    var stats = el("dl", "cw-stats"); box.appendChild(stats);
    var tableBox = el("div", "cw-table-wrap"); box.appendChild(tableBox);
    var costNote = el("p", "cw-note"); box.appendChild(costNote);
    box.appendChild(el("p", "cw-note", '<span class="vl-key vl-key-sent"></span> sent path &nbsp; <span class="vl-key vl-key-surv"></span> survivors &nbsp; ' +
      '<span class="vl-key vl-key-trunk"></span> decided &nbsp; <span class="vl-key vl-key-wrong"></span> decided and wrong. ' +
      "Solid branch: input 0. Dashed branch: input 1. The colours use the sent message, which the decoder does not know."));
    root.appendChild(box);

    function stop() { S.playing = false; clearTimeout(S.timer); bPlay.textContent = "Play"; }
    function play() {
      if (S.l >= R.T) S.l = 0;
      S.playing = true; bPlay.textContent = "Pause";
      (function tick() {
        if (!S.playing) return;
        if (S.l >= R.T) { stop(); return; }
        S.l++; render();
        S.timer = setTimeout(tick, S.mode === "ex" ? 1300 : 420);
      })();
    }
    function update() { R = run(S); if (S.l > R.T) S.l = R.T; render(); }
    function cost(c) { return R.unit === 10 ? (c / 10).toFixed(1) : String(c); }

    function render() {
      var ex = S.mode === "ex", T = R.T, l = S.l, hist = R.hist, enc = R.enc;
      tMode.sync(); tSoft.sync();
      row2.style.display = ex ? "none" : "";
      exReset.style.display = ex ? "" : "none";
      snrVal.textContent = S.snr.toFixed(1) + " dB";
      bBack.disabled = l === 0; bStep.disabled = l === T;
      where.textContent = "time " + l + " of " + T;

      var surv = survivors(hist, l), m = merged(surv, l);
      // ---- figure
      var W = 780, XL = 92, XR = ex ? 40 : 50, XT = XL - (ex ? 28 : 18), dx = (W - XL - XR) / T, Y0 = ex ? 84 : 92, DY = ex ? 56 : 44;
      var yLast = Y0 + 3 * DY, yTime = yLast + (ex ? 36 : 28), yU = yTime + 26, yD = yU + 22, Hh = yD + 12;
      var X = function (t) { return XL + t * dx; }, Y = function (s) { return Y0 + ROWOF[s] * DY; };
      var focus = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-bit");
      fig.innerHTML = "";
      var g = svg("svg", { viewBox: "0 0 " + W + " " + Hh, role: "img", "aria-label": "Trellis of the (7,5) code with the survivors at time " + l }, fig);
      var dash = ex ? "7 5" : "3.5 3";
      function branch(t, from, to, u, cls) {
        var a = { x1: X(t - 1), y1: Y(from), x2: X(t), y2: Y(to), "class": cls };
        if (u && cls !== "sent") a["stroke-dasharray"] = dash;
        return svg("line", a, g);
      }
      var r = ex ? 15 : 3.2;
      svg("rect", { x: X(l) - (ex ? 22 : 9), y: Y0 - (ex ? 26 : 14), width: ex ? 44 : 18, height: 3 * DY + (ex ? 52 : 28), rx: 9, "class": "front" }, g);
      for (var t = 1; t <= T; t++) for (var s = 0; s < 4; s++) if (hist.back[t][s]) hist.back[t][s].cands.forEach(function (c) { branch(t, c.from, s, c.u, "bg"); });
      for (t = 1; t <= T; t++) branch(t, enc.states[t - 1], enc.states[t], enc.u[t - 1], "sent");
      var seen = {};
      surv.forEach(function (st) {
        for (var q = 1; q <= l; q++) {
          var key = q + ":" + st[q - 1] + ":" + st[q];
          if (seen[key]) continue;
          seen[key] = true;
          var trunk = q <= m, wrong = trunk && (st[q - 1] !== enc.states[q - 1] || st[q] !== enc.states[q]);
          var ln = branch(q, st[q - 1], st[q], hist.back[q][st[q]].u, trunk ? (wrong ? "trunk wrong" : "trunk") : "surv");
          if (q === l && !REDUCED) ln.classList.add("is-new");
        }
      });
      for (t = 0; t <= T; t++) for (s = 0; s < 4; s++) {
        if (hist.G[t][s] === INF) continue;
        var on = t <= l;
        svg("circle", { cx: X(t), cy: Y(s), r: ex ? (on ? r : 4) : r, "class": "node" + (on ? " is-on" : "") + (t === l ? " is-front" : "") }, g);
        if (ex && on) txt(g, X(t), Y(s) + 5, cost(hist.G[t][s]), "cost");
        if (!ex && t === l) txt(g, X(t) + 8, Y(s) + 4, cost(hist.G[t][s]), "cost cost-f", "start");
      }
      ROWS.forEach(function (s2) { txt(g, XT, Y(s2) + 5, SNAME[s2], "lbl", "end"); });
      // received bits
      if (ex) txt(g, XT, 46, "y:", "lbl", "end");
      else { txt(g, XT, 32, R.soft ? "|L|" : "weight", "tick", "end"); txt(g, XT, 62, "hard dec.", "tick", "end"); }
      var cap = 0;
      if (R.mag) { cap = Math.max.apply(null, R.mag); if (cap < 1) cap = 1; }
      for (var i = 0; i < 2 * T; i++) {
        var sec = i >> 1, xc = X(sec + 0.5) + (i % 2 ? 1 : -1) * (ex ? 8 : 5);
        if (ex) {
          var d = txt(g, xc, 46, String(R.H[i]), "ybit" + (R.bad[i] ? " is-flip" : ""));
          d.setAttribute("aria-hidden", "true");
          var hit = svg("rect", { x: xc - 8, y: 26, width: 16, height: 28, "class": "hit", tabindex: "0", role: "button", "data-bit": String(i),
            "aria-label": "received bit " + (i + 1) + " is " + R.H[i] + ": flip it" }, g);
          (function (idx) {
            var flip = function () { S.flips[idx] = !S.flips[idx]; update(); };
            hit.addEventListener("click", flip);
            hit.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); flip(); } });
          })(i);
        } else {
          var hgt = R.soft ? Math.max(1.5, 30 * R.mag[i] / cap) : 12;
          svg("rect", { x: xc - 3.5, y: 42 - hgt, width: 7, height: hgt, rx: 1.5, "class": "bar" + (R.bad[i] ? " is-bad" : "") }, g);
          txt(g, xc, 62, String(R.H[i]), "ybit-s" + (R.bad[i] ? " is-flip" : ""));
        }
      }
      // time axis and message rows
      txt(g, XT, yTime, "time l", "tick", "end");
      for (t = 0; t <= T; t++) if (ex || t % 4 === 0) txt(g, X(t), yTime, String(t), "tick");
      txt(g, XT, yU, "sent u", "tick", "end");
      txt(g, XT, yD, "decoded", "tick", "end");
      var nd = Math.min(m, R.k), wrongNow = 0;
      for (t = 1; t <= T; t++) {
        txt(g, X(t - 0.5), yU, String(enc.u[t - 1]), "ubit" + (t > R.k ? " is-tail" : ""));
        if (t <= nd) {
          var ub = hist.back[t][surv[0][t]].u, bad = ub !== enc.u[t - 1];
          if (bad) wrongNow++;
          txt(g, X(t - 0.5), yD, String(ub), "ubit is-dec" + (bad ? " is-flip" : ""));
        } else if (t <= R.k) txt(g, X(t - 0.5), yD, "·", "ubit is-tail");
      }
      if (focus != null) { var f = fig.querySelector('[data-bit="' + focus + '"]'); if (f) f.focus(); }
      if (fig.scrollWidth > fig.clientWidth + 2) fig.scrollLeft = Math.max(0, X(l) / W * fig.scrollWidth - 0.6 * fig.clientWidth);

      // ---- sentence
      var h;
      if (l === 0) {
        h = ex ? "The message 1011 and its tail 00 were sent, and <b>" + R.nbad + "</b> of the 12 received bits " + plural(R.nbad, "is", "are") + " wrong (in red). " +
            "The decoder starts in the state 00 with the cost 0. Press <b>Step</b>: one section at a time. You can click a received bit to flip it."
          : "A message of " + R.k + " bits and its tail: " + T + " sections and " + (2 * T) + " coded bits, of which <b>" + R.nbad + "</b> " +
            plural(R.nbad, "has a wrong hard decision", "have a wrong hard decision") + " (in red). Press <b>Play</b>.";
      } else if (l < T) {
        h = "Section " + l + (ex ? ", received <b>" + R.H[2 * l - 2] + R.H[2 * l - 1] + "</b>" : "") + ": " +
          (surv.length === 1 ? "one survivor" : surv.length + " survivors") + (l > R.k ? " (tail: only the input 0 is allowed)" : "") + ". ";
        if (surv.length === 1) h += "";
        else if (m === 0) h += "They leave each other in the first section: nothing is decided yet.";
        else h += "They all share their first <b>" + m + "</b> " + plural(m, "branch", "branches") + ": <b>" + nd + "</b> message " + plural(nd, "bit is", "bits are") +
          " decided, " + (l - m) + " " + plural(l - m, "section", "sections") + " behind the front.";
        if (wrongNow) h += ' <span class="cw-bad">' + wrongNow + " of them " + plural(wrongNow, "is", "are") + " wrong</span>, and nothing that comes later can repair it.";
      } else {
        h = "Time " + T + ": only the state 00 is left, with the cost <b>" + cost(hist.G[T][0]) + "</b>. Its kept branches, followed backwards, give the decoded message" +
          (ex ? " <b>" + R.decU.slice(0, R.k).join("") + "</b>" : "") + ": ";
        if (!R.wrongBits) h += '<span class="cw-ok">the sent message</span>' + (R.nbad ? ". The " + R.nbad + " wrong " + plural(R.nbad, "bit", "bits") + " of the channel " + plural(R.nbad, "is", "are") + " corrected." : ".") +
          (R.tied ? " But the decoder was lucky: a state of this path had a tie, so another codeword has the same cost." : "");
        else {
          h += '<span class="cw-bad">' + R.wrongBits + " wrong message " + plural(R.wrongBits, "bit", "bits") + ", in " + R.detours + " " + plural(R.detours, "detour", "detours") + "</span>. ";
          h += hist.G[T][0] < R.sentCost ? "The decoded path costs " + cost(hist.G[T][0]) + " and the sent path costs " + cost(R.sentCost) +
            ": the noise has made another codeword more likely than the sent one, and no decoder can do better with these numbers." +
            (!ex && !R.soft ? " Give it the LLRs of the same noise." : "")
            : "The decoded path and the sent path have the same cost, " + cost(R.sentCost) + ": a tie, which ML cannot break.";
        }
      }
      read.innerHTML = h;

      // ---- numbers
      stats.innerHTML = "";
      function stat(name, val, cls) { var dv = el("div"); dv.appendChild(el("dt", null, name)); var dd = el("dd", cls || null, val); dv.appendChild(dd); stats.appendChild(dv); }
      stat("wrong hard decisions", R.nbad + " of " + (2 * T));
      stat("cost of the sent path", cost(R.sentCost));
      stat("cost of the decoded path", l === T ? cost(hist.G[T][0]) : "–");
      stat("wrong message bits", l === T ? String(R.wrongBits) : "–", l === T ? (R.wrongBits ? "cw-bad" : "cw-ok") : null);

      // ---- add, compare, select of the current section
      tableBox.innerHTML = "";
      if (l >= 1) {
        var tb = el("table", "cw-table vl-table");
        tb.appendChild(el("caption", null, "Section " + l + ": add, compare, select" + (ex ? "" : " (received hard decisions " + R.H[2 * l - 2] + R.H[2 * l - 1] + ")")));
        var hd = el("thead"), hr = el("tr");
        ["state", "arrival", "arrival", "kept: Γ<sub>" + l + "</sub>"].forEach(function (c2) { hr.appendChild(el("th", null, c2)); });
        hd.appendChild(hr); tb.appendChild(hd);
        var bd = el("tbody");
        ROWS.forEach(function (s3) {
          var bk = hist.back[l][s3];
          if (!bk) return;
          var tr = el("tr");
          tr.appendChild(el("td", null, SNAME[s3]));
          for (var c3 = 0; c3 < 2; c3++) {
            var cd = bk.cands[c3];
            if (!cd) { tr.appendChild(el("td", "vl-none", "–")); continue; }
            var win = cd.from === bk.from;
            tr.appendChild(el("td", win ? "is-win" : null, "from " + SNAME[cd.from] + " (" + cd.bits.join("") + "): " + cost(hist.G[l - 1][cd.from]) + " + " + cost(cd.mu) + " = " + cost(cd.sum)));
          }
          tr.appendChild(el("td", null, "<b>" + cost(hist.G[l][s3]) + "</b>" + (bk.tie ? " (tie)" : "")));
          bd.appendChild(tr);
        });
        tb.appendChild(bd); tableBox.appendChild(tb);
      }
      costNote.innerHTML = ex ? "Binary symmetric channel: every coded bit of a branch that differs from the received bit costs 1, so the cost of a path is its Hamming distance to <i>y</i>."
        : R.soft ? "Gaussian channel, LLRs: a coded bit that contradicts the hard decision costs its reliability |<i>L</i>| (the height of its bar), as in rule (1.6)."
          : "Gaussian channel, hard decisions: the decoder keeps the signs and forgets the reliabilities, so every contradicted bit costs 1, the weak ones as much as the strong ones.";
    }
    render();
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-widget="' + NAME + '"]'), function (r) { if (!r.getAttribute("data-ready")) { r.setAttribute("data-ready", "1"); build(r); } }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
