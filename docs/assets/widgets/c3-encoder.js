/* Lecture 3, Sections 3.1 and 3.2: the encoder of the (7,5) code, drawn three times at once.
   - Register: the last three message bits (u_l, u_{l-1}, u_{l-2}); the first coded bit adds the three of them
     (generator 111 = 7), the second one adds the first and the last (generator 101 = 5).
   - State diagram: the state s_l = (u_l, u_{l-1}), newest bit first, stored as the integer 2 u_l + u_{l-1}.
   - Trellis: the same moves, one section per message bit, rows in the order of the notes: 00, 10, 01, 11.
   The reader sends bits one at a time (at most 8, then the tail 00) and sees the path grow: a message, a path
   and a codeword are the same thing (box "Paths and codewords" of Section 3.2).
   Optional argument: msg=1011 (start with this message, terminated).
   Draws into every [data-widget="c3-encoder"]. No libraries. */
(function () {
  "use strict";
  var NAME = "c3-encoder", SVGNS = "http://www.w3.org/2000/svg";
  var CODE = "(7,5)<sub>8</sub>";      // the name of the code, as in the notes
  var ROWS = [0, 2, 1, 3];            // the states from top to bottom: 00, 10, 01, 11
  var ROWOF = [0, 2, 1, 3];           // the row of the state s
  var SNAME = ["00", "01", "10", "11"];
  var KMAX = 8, TMAX = KMAX + 2;      // message bits at most, and sections with the tail

  function nextState(s, u) { return (u << 1) | (s >> 1); }
  function branchBits(s, u) { var a = s >> 1, b = s & 1; return [u ^ a ^ b, u ^ b]; }
  function walk(bits, term) {   // the inputs (with the tail if term), the states and the coded pairs
    var u = bits.concat(term ? [0, 0] : []), st = [0], x = [], s = 0;
    u.forEach(function (b) { x.push(branchBits(s, b)); s = nextState(s, b); st.push(s); });
    return { u: u, states: st, pairs: x, k: bits.length };
  }

  if (typeof document === "undefined") {   // for tests outside a browser
    if (typeof module !== "undefined") module.exports = { walk: walk, nextState: nextState, branchBits: branchBits };
    return;
  }

  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function svg(tag, attrs, parent) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function txt(parent, x, y, s, cls, anchor) { var t = svg("text", { x: x, y: y, "class": cls, "text-anchor": anchor || "middle" }, parent); t.textContent = s; return t; }
  // a letter with a subscript, then plain text: u, "l-1", " = 1"
  function sub(parent, x, y, base, idx, tail, cls, anchor) {
    var t = svg("text", { x: x, y: y, "class": cls, "text-anchor": anchor || "middle" }, parent);
    var b = svg("tspan", { "class": "ce-it" }, t); b.textContent = base;
    if (idx !== "") { var i = svg("tspan", { dy: 4, "font-size": "74%" }, t); i.textContent = idx; }
    if (tail) { var r = svg("tspan", { dy: idx !== "" ? -4 : 0, "class": "ce-up" }, t); r.textContent = tail; }
    return t;
  }
  function minus(n) { return n < 0 ? "−" + (-n) : String(n); }
  function arrow(g, x, y, dx, dy, cls) {   // a small arrowhead with its tip at (x, y), pointing along (dx, dy)
    var n = Math.sqrt(dx * dx + dy * dy) || 1; dx /= n; dy /= n;
    var L = 9, Wd = 4.2, bx = x - L * dx, by = y - L * dy;
    return svg("polygon", { points: x + "," + y + " " + (bx - Wd * dy) + "," + (by + Wd * dx) + " " + (bx + Wd * dy) + "," + (by - Wd * dx), "class": cls }, g);
  }

  function build(root) {
    var args = root.getAttribute("data-args") || "";
    var S = { bits: [], term: false };
    var m0 = /msg=([01]+)/.exec(args);
    if (m0) { S.bits = m0[1].split("").map(Number).slice(0, KMAX); S.term = true; }
    root.innerHTML = "";
    var box = el("div", "cw ce");
    box.appendChild(el("p", "cw-title", "The encoder, three times: register, state diagram, trellis"));
    box.appendChild(el("p", "cw-readout ce-lead", "Feed the encoder of the " + CODE + " code one bit at a time. The same step is drawn three times: " +
      "in the register, in the state diagram and on the trellis."));

    var row = el("div", "cw-controls");
    function btn(label, cls, fn) { var b = el("button", "cw-btn" + (cls ? " " + cls : ""), label); b.type = "button"; b.addEventListener("click", fn); row.appendChild(b); return b; }
    var b0 = btn("Send 0", "cw-primary", function () { push(0); });
    var b1 = btn("Send 1", "cw-primary", function () { push(1); });
    var bTail = btn("Send the tail 00", "", function () { if (!S.term && S.bits.length) { S.term = true; render(true); } });
    var bUndo = btn("Undo", "", function () { if (S.term) S.term = false; else S.bits.pop(); render(false); });
    var bClear = btn("Clear", "", function () { S.bits = []; S.term = false; render(false); });
    btn("Message 1011", "", function () { S.bits = [1, 0, 1, 1]; S.term = true; render(false); });
    box.appendChild(row);
    function push(u) { if (S.term || S.bits.length >= KMAX) return; S.bits.push(u); render(true); }

    var views = el("div", "ce-views");
    var reg = el("div", "cw-figure ce-reg"), dia = el("div", "cw-figure ce-dia");
    views.appendChild(reg); views.appendChild(dia); box.appendChild(views);
    var trel = el("div", "cw-figure ce-trel"); box.appendChild(trel);
    var read = el("p", "cw-readout"); read.setAttribute("aria-live", "polite"); box.appendChild(read);
    var stats = el("dl", "cw-stats"); box.appendChild(stats);
    box.appendChild(el("p", "cw-note", "Solid branch: input 0. Dashed branch: input 1. Each branch carries its two coded bits. " +
      "A tap of the register is coloured when it carries a 1."));
    root.appendChild(box);

    // ---------------------------------------------------------------- the register
    function drawRegister(W) {
      var T = W.u.length;
      reg.innerHTML = "";
      var c = [T > 0 ? W.u[T - 1] : 0, T > 1 ? W.u[T - 2] : 0, T > 2 ? W.u[T - 3] : 0];
      var o = T ? W.pairs[T - 1] : null;
      var g = svg("svg", { viewBox: "0 0 440 226", role: "img",
        "aria-label": "Shift register holding " + c.join(", ") + (o ? ", coded bits " + o.join("") : "") }, reg);
      var CX = [150, 210, 270], CY = 88, CH = 52, CW = 60, YT = 36, YB = 190, XA = 330;
      function on(i) { return T > 0 && c[i] === 1; }
      // taps and buses: the first coded bit takes the three cells, the second one the first and the last
      [0, 1, 2].forEach(function (i) { svg("line", { x1: CX[i], y1: CY, x2: CX[i], y2: YT, "class": "wire" + (on(i) ? " is-on" : "") }, g); });
      [0, 2].forEach(function (i) { svg("line", { x1: CX[i], y1: CY + CH, x2: CX[i], y2: YB, "class": "wire" + (on(i) ? " is-on" : "") }, g); });
      svg("line", { x1: CX[0], y1: YT, x2: XA - 12, y2: YT, "class": "wire" }, g);
      svg("line", { x1: CX[0], y1: YB, x2: XA - 12, y2: YB, "class": "wire" }, g);
      [[CX[1], YT], [CX[2], YT], [CX[2], YB]].forEach(function (p) { svg("circle", { cx: p[0], cy: p[1], r: 2.6, "class": "dot" }, g); });
      [YT, YB].forEach(function (y, j) {
        svg("circle", { cx: XA, cy: y, r: 12, "class": "adder" }, g);
        svg("path", { d: "M" + (XA - 7) + " " + y + "H" + (XA + 7) + "M" + XA + " " + (y - 7) + "V" + (y + 7), "class": "wire" }, g);
        svg("line", { x1: XA + 12, y1: y, x2: XA + 30, y2: y, "class": "wire" }, g);
        arrow(g, XA + 34, y, 1, 0, "head");
        sub(g, XA + 40, y + 5, "x", j ? String(2 * Math.max(T, 1)) : String(2 * Math.max(T, 1) - 1), " = " + (o ? o[j] : "–"), "out" + (o && o[j] ? " is-one" : ""), "start");
      });
      // the input
      svg("line", { x1: 44, y1: CY + CH / 2, x2: CX[0] - CW / 2 - 6, y2: CY + CH / 2, "class": "wire" + (on(0) ? " is-on" : "") }, g);
      arrow(g, CX[0] - CW / 2 - 1, CY + CH / 2, 1, 0, "head" + (on(0) ? " is-on" : ""));
      txt(g, 76, CY + CH / 2 - 9, "input", "tick");
      // the cells
      svg("rect", { x: CX[0] - CW / 2 - 4, y: CY - 4, width: 2 * CW + 8, height: CH + 8, rx: 7, "class": "state-box" }, g);
      [0, 1, 2].forEach(function (i) {
        svg("rect", { x: CX[i] - CW / 2, y: CY, width: CW, height: CH, "class": "cell" + (i < 2 ? " is-state" : "") }, g);
        sub(g, CX[i], CY + 16, "u", minus(T - i), "", "cell-lbl");
        txt(g, CX[i], CY + 42, String(c[i]), "val" + (T - i < 1 ? " is-zero" : ""));
      });
      sub(g, CX[0] + 12, CY + CH + 24, "s", String(T), " = " + SNAME[W.states[T]], "state-lbl", "start");
    }

    // ---------------------------------------------------------------- the state diagram
    var P = { 0: [86, 122], 2: [190, 46], 1: [190, 198], 3: [294, 122] }, RN = 21, CEN = [190, 122];
    function drawDiagram(W, fresh) {
      var T = W.u.length, cur = W.states[T], prev = T ? W.states[T - 1] : -1, lastU = T ? W.u[T - 1] : -1;
      dia.innerHTML = "";
      var g = svg("svg", { viewBox: "0 0 380 244", role: "img", "aria-label": "State diagram, the encoder is in the state " + SNAME[cur] }, dia);
      for (var s = 0; s < 4; s++) for (var u = 0; u < 2; u++) {
        var to = nextState(s, u), bits = branchBits(s, u).join("");
        var last = s === prev && u === lastU, out = !last && s === cur && !S.term && S.bits.length < KMAX;
        var cls = (last ? " is-last" : out ? " is-out" : ""), A = P[s], B = P[to], d, lx, ly, e, ax, ay;
        if (s === to) {            // a loop, on the outer side of the node
          var sg = A[0] < CEN[0] ? -1 : 1, x0 = A[0] + sg * RN * 0.87, yA = A[1] - RN * 0.5, yB = A[1] + RN * 0.5 + 2;
          d = "M" + x0 + " " + yA + "C" + (A[0] + sg * 66) + " " + (A[1] - 34) + "," + (A[0] + sg * 66) + " " + (A[1] + 34) + "," + (x0 + sg * 2) + " " + yB;
          ax = -sg * 40; ay = -18; e = [x0 + sg * 2, yB]; lx = A[0] + sg * 64; ly = A[1] + 4;
        } else if (A[0] === B[0]) { // 10 and 01: two curved branches, one on each side
          var side = A[1] < B[1] ? 1 : -1, C = [A[0] + side * 40, CEN[1]];
          var n1 = Math.hypot(C[0] - A[0], C[1] - A[1]), n2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
          var st = [A[0] + RN * (C[0] - A[0]) / n1, A[1] + RN * (C[1] - A[1]) / n1];
          e = [B[0] + (RN + 2) * (C[0] - B[0]) / n2, B[1] + (RN + 2) * (C[1] - B[1]) / n2];
          d = "M" + st[0] + " " + st[1] + "Q" + C[0] + " " + C[1] + "," + e[0] + " " + e[1];
          ax = e[0] - C[0]; ay = e[1] - C[1]; lx = A[0] + side * 36; ly = CEN[1] + 4;
        } else {                    // a straight branch
          var vx = B[0] - A[0], vy = B[1] - A[1], n = Math.hypot(vx, vy); vx /= n; vy /= n;
          var st2 = [A[0] + RN * vx, A[1] + RN * vy]; e = [B[0] - (RN + 2) * vx, B[1] - (RN + 2) * vy];
          d = "M" + st2[0] + " " + st2[1] + "L" + e[0] + " " + e[1];
          ax = vx; ay = vy;
          var mx = (st2[0] + e[0]) / 2, my = (st2[1] + e[1]) / 2, nx = -vy, ny = vx;
          if ((mx + nx - CEN[0]) * (mx + nx - CEN[0]) + (my + ny - CEN[1]) * (my + ny - CEN[1]) < (mx - nx - CEN[0]) * (mx - nx - CEN[0]) + (my - ny - CEN[1]) * (my - ny - CEN[1])) { nx = -nx; ny = -ny; }
          lx = mx + 15 * nx; ly = my + 15 * ny + 4;
        }
        // shorten the line a little so that it ends under the arrowhead
        var pa = svg("path", { d: d, "class": "edge" + cls }, g);
        if (u) pa.setAttribute("stroke-dasharray", "5 4");
        if (last && fresh && !REDUCED) pa.classList.add("is-new");
        arrow(g, e[0], e[1], ax, ay, "head" + cls);
        txt(g, lx, ly, bits, "elab" + cls);
      }
      for (s = 0; s < 4; s++) {
        svg("circle", { cx: P[s][0], cy: P[s][1], r: RN, "class": "st" + (s === cur ? " is-now" : "") }, g);
        txt(g, P[s][0], P[s][1] + 5, SNAME[s], "st-lbl" + (s === cur ? " is-now" : ""));
      }
    }

    // ---------------------------------------------------------------- the trellis
    function drawTrellis(W, fresh) {
      var T = W.u.length, cur = W.states[T];
      trel.innerHTML = "";
      var Wd = 780, XL = 92, XR = 46, XT = XL - 28, dx = (Wd - XL - XR) / TMAX, Y0 = 70, DY = 44;
      var yLast = Y0 + 3 * DY, yTime = yLast + 32, yU = yTime + 26, H = yU + 12;
      var X = function (t) { return XL + t * dx; }, Y = function (s) { return Y0 + ROWOF[s] * DY; };
      var g = svg("svg", { viewBox: "0 0 " + Wd + " " + H, role: "img", "aria-label": "Trellis with the path of the message so far, " + T + " sections" }, trel);
      function branch(t, from, to, u, cls) {
        var a = { x1: X(t - 1), y1: Y(from), x2: X(t), y2: Y(to), "class": cls };
        if (u) a["stroke-dasharray"] = "7 5";
        return svg("line", a, g);
      }
      // all the branches of the sections drawn so far
      var reach = [[true, false, false, false]];
      for (var t = 1; t <= T; t++) {
        var nx = [false, false, false, false];
        for (var s = 0; s < 4; s++) if (reach[t - 1][s]) (t <= W.k ? [0, 1] : [0]).forEach(function (u) { nx[nextState(s, u)] = true; branch(t, s, nextState(s, u), u, "bg"); });
        reach.push(nx);
      }
      // the two branches that can come next
      var open = !S.term && S.bits.length < KMAX;
      if (open) [0, 1].forEach(function (u) {
        var to = nextState(cur, u);
        branch(T + 1, cur, to, u, "next");
        txt(g, X(T + 1) + 9, Y(to) + 4, branchBits(cur, u).join(""), "next-lbl", "start");
      });
      // the path
      for (t = 1; t <= T; t++) {
        var ln = branch(t, W.states[t - 1], W.states[t], W.u[t - 1], "path");
        if (t === T && fresh && !REDUCED) ln.classList.add("is-new");
      }
      for (t = 0; t <= T; t++) for (s = 0; s < 4; s++) if (reach[t][s]) {
        var onp = W.states[t] === s;
        svg("circle", { cx: X(t), cy: Y(s), r: onp ? 6.5 : 4.5, "class": "node" + (onp ? " is-path" : "") + (onp && t === T ? " is-now" : "") }, g);
      }
      ROWS.forEach(function (s2) { txt(g, XT, Y(s2) + 5, SNAME[s2], "lbl", "end"); });
      sub(g, XT, 36, "x", "", ":", "lbl row-lbl", "end");
      txt(g, XT, yTime, "time", "tick", "end");
      sub(g, XT, yU, "u", "", ":", "lbl row-lbl", "end");
      for (t = 0; t <= TMAX; t++) txt(g, X(t), yTime, String(t), "tick" + (t > T ? " is-far" : ""));
      for (t = 1; t <= T; t++) {
        txt(g, X(t - 0.5), 36, W.pairs[t - 1].join(""), "pair");
        txt(g, X(t - 0.5), yU, String(W.u[t - 1]), "ubit" + (t > W.k ? " is-tail" : ""));
      }
      // on a narrow screen, keep the front in view, and the names of the states as long as possible
      if (trel.scrollWidth > trel.clientWidth + 2) trel.scrollLeft = Math.max(0, (X(T + 1) + 40) / Wd * trel.scrollWidth - trel.clientWidth);
    }

    function render(fresh) {
      var W = walk(S.bits, S.term), T = W.u.length, full = S.bits.length >= KMAX;
      b0.disabled = b1.disabled = S.term || full;
      bTail.disabled = S.term || !S.bits.length;
      bUndo.disabled = bClear.disabled = !T;
      drawRegister(W); drawDiagram(W, fresh); drawTrellis(W, fresh);
      var h;
      if (!T) h = "The register holds zeros: the encoder is in the state <b>00</b>. Send a bit: every bit that enters gives two coded bits.";
      else {
        var u = W.u[T - 1], a = T > 1 ? W.u[T - 2] : 0, b = T > 2 ? W.u[T - 3] : 0, o = W.pairs[T - 1];
        h = "Section " + T + (T > W.k ? ", in the tail" : "") + ": the bit <b>" + u + "</b> enters, and the register holds " + u + ", " + a + ", " + b + ". " +
          "First coded bit: " + u + " + " + a + " + " + b + " = <b>" + o[0] + "</b>. Second coded bit: " + u + " + " + b + " = <b>" + o[1] + "</b> (sums modulo 2). " +
          "The encoder emits <b>" + o.join("") + "</b> and moves from the state " + SNAME[W.states[T - 1]] + " to the state <b>" + SNAME[W.states[T]] + "</b>.";
        if (S.term) h += " The tail has brought it back to 00: the path of the message <b>" + S.bits.join("") + "</b> is complete, and the labels of its branches spell the codeword. " +
          "Another message gives another path and another codeword.";
        else if (full) h += " This page stops at " + KMAX + " message bits: send the tail.";
      }
      read.innerHTML = h;
      stats.innerHTML = "";
      function stat(name, val) { var dv = el("div"); dv.appendChild(el("dt", null, name)); dv.appendChild(el("dd", null, val)); stats.appendChild(dv); }
      stat("message", S.bits.length ? S.bits.join("") + (S.term ? " + tail 00" : "") : "–");
      stat("coded bits", T ? W.pairs.map(function (p) { return p.join(""); }).join(" ") + (S.term ? "" : " …") : "–");
      stat("length n", S.term ? "2 × (" + W.k + " + 2) = " + 2 * T : "–");
      stat("rate k/n", S.term ? W.k + "/" + 2 * T + " = " + (W.k / (2 * T)).toFixed(2) : "–");
    }
    render(false);
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-widget="' + NAME + '"]'), function (r) { if (!r.getAttribute("data-ready")) { r.setAttribute("data-ready", "1"); build(r); } }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
