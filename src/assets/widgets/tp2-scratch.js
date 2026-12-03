/* "Scratch the QR" (TP2 page): a real QR code, painted on with a finger or the mouse and read again after every stroke.
   A phone pointed at the screen is the judge: the page says what a reader that corrects errors only will do.
   - The code: versions 1 to 6 of the standard (21 to 41 modules a side), text as bytes, levels L, M, Q, H, the 8 masks
     with the penalty rules, the 15 format bits printed twice. It is the writer of tp2_lib.py (TP2), module for module.
   - F_256: the bytes, XOR, and omega^8 = omega^4 + omega^3 + omega^2 + 1 (0x11D).
   - A block of n bytes c_1, ..., c_n (the k data bytes first) is a Reed-Solomon codeword in the sense of Lecture 4:
     c_i = v_i f(z_i) with deg f < k, at the points z_i = omega^(n-i), with v_i = 1 / prod_{l != i} (z_i - z_l).
     The check bytes are written as the standard does, by a division by (x - 1)(x - omega)...(x - omega^(n-k-1)).
   - The reader deletes the s erased bytes of a block and runs Berlekamp-Welch (Section 4.6) on the others with
     t = floor((n - s - k) / 2): E of degree t with leading coefficient 1, Q of degree at most k + t - 1,
     Q(z_i) = y_i E(z_i) solved by Gauss-Jordan elimination, then Q / E. A block is read when 2t + s <= n - k.
   - Paint: white or black. "hidden": the reader takes the paint for modules (a phone); a byte with a wrong module is
     a wrong byte. "seen": the reader erases every byte that the paint touches.
   - The paint does not stick to the fixed patterns (the three big squares, the dotted lines, the small square).
     The format bits can be painted: the reader of hidden paint needs one of the two copies within 3 bits of a
     format codeword (the rule of the ZXing reader); the reader of seen paint needs the bits that are left to
     agree with one codeword only.
   Draws into every [data-widget="tp2-scratch"]. No libraries. */
(function () {
  "use strict";
  var NAME = "tp2-scratch";
  var MSG = "Communication Theory 2026";
  var QUIET = 4;                                      // the white margin, in modules
  var LEVELS = ["L", "M", "Q", "H"];
  var INK = "#1c1722", PAINT_WHITE = "#fff7b3", PAINT_BLACK = "#6b0f40", SHOW_LIGHT = "#dfeaff", SHOW_DARK = "#14246e";

  // ---------------------------------------------------------------- F_256 and Berlekamp–Welch
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function inv(a) { return EXP[255 - LOG[a]]; }
  function pEval(c, x) { var y = 0; for (var i = c.length - 1; i >= 0; i--) y = mul(y, x) ^ c[i]; return y; }   // Horner's rule
  function solve(A, b, ncol) {   // Gauss–Jordan elimination over F_256: one solution (free unknowns 0), or null
    var m = A.length, M = [], piv = [], r = 0, i, j;
    for (i = 0; i < m; i++) { var row = new Uint8Array(ncol + 1); row.set(A[i]); row[ncol] = b[i]; M.push(row); }
    for (var c = 0; c < ncol && r < m; c++) {
      var p = -1;
      for (i = r; i < m; i++) if (M[i][c]) { p = i; break; }
      if (p < 0) continue;
      var tmp = M[r]; M[r] = M[p]; M[p] = tmp;
      var iv = inv(M[r][c]);
      for (j = c; j <= ncol; j++) M[r][j] = mul(M[r][j], iv);
      for (i = 0; i < m; i++) if (i !== r && M[i][c]) { var f = M[i][c]; for (j = c; j <= ncol; j++) M[i][j] ^= mul(f, M[r][j]); }
      piv.push(c); r++;
    }
    for (i = r; i < m; i++) if (M[i][ncol]) return null;
    var x = new Uint8Array(ncol);
    piv.forEach(function (c2, i2) { x[c2] = M[i2][ncol]; });
    return x;
  }
  function pDiv(num, den) {   // quotient and remainder; coefficients from the lowest degree
    num = Array.prototype.slice.call(num); den = Array.prototype.slice.call(den);
    while (den.length > 1 && den[den.length - 1] === 0) den.pop();
    var q = [], il = inv(den[den.length - 1]), i, j;
    for (i = 0; i < Math.max(num.length - den.length + 1, 1); i++) q.push(0);
    for (i = num.length - den.length; i >= 0; i--) {
      var c = mul(num[i + den.length - 1], il);
      q[i] = c;
      if (c) for (j = 0; j < den.length; j++) num[i + j] ^= mul(c, den[j]);
    }
    return { q: q, r: num.slice(0, den.length - 1) };
  }
  function bw(y, pts, k, t) {   // Berlekamp–Welch: the message polynomial, or null when the decoder sees a failure
    var nc = k + 2 * t, A = [], b = [], i, j;
    for (i = 0; i < y.length; i++) {   // over F_256, -y_i = y_i
      var row = new Uint8Array(nc), pwr = 1;
      for (j = 0; j < k + t; j++) { row[j] = pwr; if (j < t) row[k + t + j] = mul(y[i], pwr); if (j === t) b.push(mul(y[i], pwr)); pwr = mul(pwr, pts[i]); }
      A.push(row);
    }
    var s = solve(A, b, nc);
    if (!s) return null;
    var Q = Array.prototype.slice.call(s, 0, k + t), E = Array.prototype.slice.call(s, k + t).concat([1]);
    var d = pDiv(Q, E);
    for (i = 0; i < d.r.length; i++) if (d.r[i]) return null;
    var u = d.q.slice(0, k);
    while (u.length < k) u.push(0);
    return u;
  }

  // ---------------------------------------------------------------- the QR code
  // version: [number of bytes, {level: [check bytes per block, [[blocks, data bytes per block], ...]]}]
  var BLOCKS = {
    1: [26, { L: [7, [[1, 19]]], M: [10, [[1, 16]]], Q: [13, [[1, 13]]], H: [17, [[1, 9]]] }],
    2: [44, { L: [10, [[1, 34]]], M: [16, [[1, 28]]], Q: [22, [[1, 22]]], H: [28, [[1, 16]]] }],
    3: [70, { L: [15, [[1, 55]]], M: [26, [[1, 44]]], Q: [18, [[2, 17]]], H: [22, [[2, 13]]] }],
    4: [100, { L: [20, [[1, 80]]], M: [18, [[2, 32]]], Q: [26, [[2, 24]]], H: [16, [[4, 9]]] }],
    5: [134, { L: [26, [[1, 108]]], M: [24, [[2, 43]]], Q: [18, [[2, 15], [2, 16]]], H: [22, [[2, 11], [2, 12]]] }],
    6: [172, { L: [18, [[2, 68]]], M: [16, [[4, 27]]], Q: [24, [[4, 19]]], H: [28, [[4, 15]]] }]
  };
  var ALIGN = [0, 0, 18, 22, 26, 30, 34];             // centre of the small square of versions 2 to 6
  var LEVEL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  function maskBit(m, i, j) {
    switch (m) {
      case 0: return (i + j) % 2 === 0;
      case 1: return i % 2 === 0;
      case 2: return j % 3 === 0;
      case 3: return (i + j) % 3 === 0;
      case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
      case 5: return (i * j) % 2 + (i * j) % 3 === 0;
      case 6: return ((i * j) % 2 + (i * j) % 3) % 2 === 0;
      default: return ((i + j) % 2 + (i * j) % 3) % 2 === 0;
    }
  }
  function blocksOf(v, level) {   // the (n, k) of the Reed–Solomon blocks
    var e = BLOCKS[v][1][level], out = [];
    e[1].forEach(function (g) { for (var i = 0; i < g[0]; i++) out.push([g[1] + e[0], g[1]]); });
    return out;
  }
  function capacity(v, level) { var s = 0; blocksOf(v, level).forEach(function (c) { s += c[1]; }); return s - 2; }   // bytes of text
  var FORMAT = (function () {   // the 32 format words of 15 bits: a (15, 5) code with minimum distance 7
    var out = [];
    for (var m = 0; m < 32; m++) {
      var r = m << 10;
      for (var s = 14; s >= 10; s--) if ((r >> s) & 1) r ^= 0x537 << (s - 10);
      var w = ((m << 10) | r) ^ 0x5412, bits = [];
      for (var b = 0; b < 15; b++) bits.push((w >> (14 - b)) & 1);
      out.push(bits);
    }
    return out;
  })();
  function formatPositions(N) {   // the two copies, as lists of [row, column]
    var first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    var second = [], i;
    for (i = 1; i <= 7; i++) second.push([N - i, 8]);
    for (i = 8; i >= 1; i--) second.push([8, N - i]);
    return [first, second];
  }
  var cacheFM = {};
  function functionModules(v) {   // M: the fixed patterns; fixed: 1 where a module is not data; frozen: 1 where paint does not stick
    if (cacheFM[v]) return cacheFM[v];
    var N = 17 + 4 * v, M = new Uint8Array(N * N), fixed = new Uint8Array(N * N), frozen = new Uint8Array(N * N), i, j;
    [[0, 0], [0, N - 7], [N - 7, 0]].forEach(function (rc) {
      for (i = -1; i < 8; i++) for (j = -1; j < 8; j++) {
        var r = rc[0] + i, c = rc[1] + j;
        if (r < 0 || c < 0 || r >= N || c >= N) continue;
        var d = Math.max(Math.abs(i - 3), Math.abs(j - 3));
        M[r * N + c] = d === 0 || d === 1 || d === 3 ? 1 : 0;
        fixed[r * N + c] = frozen[r * N + c] = 1;
      }
    });
    for (i = 8; i < N - 8; i++) {
      M[6 * N + i] = M[i * N + 6] = (i + 1) % 2;
      fixed[6 * N + i] = fixed[i * N + 6] = frozen[6 * N + i] = frozen[i * N + 6] = 1;
    }
    var a = ALIGN[v];
    if (a) for (i = -2; i <= 2; i++) for (j = -2; j <= 2; j++) {
      M[(a + i) * N + a + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0;
      fixed[(a + i) * N + a + j] = frozen[(a + i) * N + a + j] = 1;
    }
    formatPositions(N).forEach(function (copy) { copy.forEach(function (rc) { fixed[rc[0] * N + rc[1]] = 1; }); });
    M[(N - 8) * N + 8] = 1; fixed[(N - 8) * N + 8] = frozen[(N - 8) * N + 8] = 1;
    return (cacheFM[v] = { N: N, M: M, fixed: fixed, frozen: frozen });
  }
  var cacheDP = {};
  function dataPositions(v) {   // the places r N + c of the data modules, in the order in which the bits are written
    if (cacheDP[v]) return cacheDP[v];
    var fm = functionModules(v), N = fm.N, out = [], c = N - 1, up = true, r, d;
    while (c > 0) {
      if (c === 6) c--;
      for (var s = 0; s < N; s++) {
        r = up ? N - 1 - s : s;
        for (d = 0; d < 2; d++) if (!fm.fixed[r * N + c - d]) out.push(r * N + c - d);
      }
      up = !up; c -= 2;
    }
    return (cacheDP[v] = out);
  }
  function streamIndex(v, level) {   // index[b][i]: the place in the picture of the byte i of the block b
    var shape = blocksOf(v, level), kmax = 0, r = shape[0][0] - shape[0][1], index = [], pos = 0, i, b;
    shape.forEach(function (c) { kmax = Math.max(kmax, c[1]); index.push(new Array(c[0])); });
    for (i = 0; i < kmax; i++) for (b = 0; b < shape.length; b++) if (i < shape[b][1]) index[b][i] = pos++;
    for (i = 0; i < r; i++) for (b = 0; b < shape.length; b++) index[b][shape[b][1] + i] = pos++;
    return index;
  }
  function dataBytes(payload, v, level) {   // 4 bits for "bytes", the length on 8 bits, the text, the end mark, the padding
    var total = capacity(v, level) + 2, bits = [0, 1, 0, 0], b, i;
    for (b = 0; b < 8; b++) bits.push((payload.length >> (7 - b)) & 1);
    payload.forEach(function (byte) { for (b = 0; b < 8; b++) bits.push((byte >> (7 - b)) & 1); });
    for (i = Math.min(4, 8 * total - bits.length); i > 0; i--) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var out = [];
    for (i = 0; i < bits.length; i += 8) { var x = 0; for (b = 0; b < 8; b++) x = (x << 1) | bits[i + b]; out.push(x); }
    var filled = out.length;
    while (out.length < total) out.push((out.length - filled) % 2 ? 0x11 : 0xEC);
    return out;
  }
  function payloadOf(data) {   // the text bytes of the data bytes, or null
    var bits = [], b, i;
    data.forEach(function (x) { for (b = 0; b < 8; b++) bits.push((x >> (7 - b)) & 1); });
    if (bits.length < 12 || bits[0] !== 0 || bits[1] !== 1 || bits[2] !== 0 || bits[3] !== 0) return null;
    var len = 0;
    for (i = 4; i < 12; i++) len = (len << 1) | bits[i];
    if (bits.length < 12 + 8 * len) return null;
    var out = new Uint8Array(len);
    for (i = 0; i < len; i++) { var x = 0; for (b = 0; b < 8; b++) x = (x << 1) | bits[12 + 8 * i + b]; out[i] = x; }
    return out;
  }
  function checkBytes(data, r) {   // the remainder of data(x) x^r by (x - 1)(x - omega)...(x - omega^(r-1))
    var g = [1], i, j;
    for (i = 0; i < r; i++) { var ng = new Array(g.length + 1).fill(0); for (j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; }
    var rem = new Array(r).fill(0);
    data.forEach(function (d) {
      var f = d ^ rem[0];
      rem.shift(); rem.push(0);
      if (f) for (j = 0; j < r; j++) rem[j] ^= mul(g[j + 1], f);
    });
    return rem;
  }
  function drawCode(blocks, v, level, mask) {   // the picture (1 = black) from the blocks of bytes
    var fm = functionModules(v), N = fm.N, M = new Uint8Array(fm.M), index = streamIndex(v, level), total = BLOCKS[v][0];
    var stream = new Uint8Array(total), pos = dataPositions(v), i;
    index.forEach(function (idx, b) { idx.forEach(function (p, i2) { stream[p] = blocks[b][i2]; }); });
    for (i = 0; i < pos.length; i++) {
      var bit = i < 8 * total ? (stream[i >> 3] >> (7 - (i & 7))) & 1 : 0, r = Math.floor(pos[i] / N), c = pos[i] % N;
      M[pos[i]] = bit ^ (maskBit(mask, r, c) ? 1 : 0);
    }
    var word = FORMAT[(LEVEL_BITS[level] << 3) | mask];
    formatPositions(N).forEach(function (copy) { copy.forEach(function (rc, b) { M[rc[0] * N + rc[1]] = word[b]; }); });
    return M;
  }
  function count(s, pat) { var n = 0, i = 0; while ((i = s.indexOf(pat, i)) >= 0) { n++; i += pat.length; } return n; }
  function penalty(M, N) {   // the score of the standard for a mask: the lower, the easier the picture is for a camera
    var score = 0, r, c, dir, dark = 0;
    for (dir = 0; dir < 2; dir++) for (r = 0; r < N; r++) {
      var run = 1, s = "";
      for (c = 0; c < N; c++) {
        var x = dir ? M[c * N + r] : M[r * N + c];
        s += x;
        if (c) { var prev = dir ? M[(c - 1) * N + r] : M[r * N + c - 1]; if (x === prev) run++; else { if (run >= 5) score += run - 2; run = 1; } }
      }
      if (run >= 5) score += run - 2;
      score += 40 * (count(s, "10111010000") + count(s, "00001011101"));
    }
    for (r = 0; r < N - 1; r++) for (c = 0; c < N - 1; c++) {
      var a = M[r * N + c];
      if (a === M[(r + 1) * N + c] && a === M[r * N + c + 1] && a === M[(r + 1) * N + c + 1]) score += 3;
    }
    for (r = 0; r < N * N; r++) dark += M[r];
    return score + 10 * Math.floor(Math.abs(100 * dark / (N * N) - 50) / 5);
  }
  function makeQR(payload, level) {   // payload: an array of bytes that fits in version 6 at this level
    var v = 1;
    while (v < 6 && payload.length > capacity(v, level)) v++;
    var data = dataBytes(payload, v, level), codes = blocksOf(v, level), blocks = [], pos = 0, best = 0, bestScore = Infinity, m;
    codes.forEach(function (c) { var d = data.slice(pos, pos + c[1]); pos += c[1]; blocks.push(d.concat(checkBytes(d, c[0] - c[1]))); });
    var fm = functionModules(v);
    for (m = 0; m < 8; m++) { var sc = penalty(drawCode(blocks, v, level, m), fm.N); if (sc < bestScore) { bestScore = sc; best = m; } }
    var dp = dataPositions(v), total = BLOCKS[v][0], owner = new Array(total);
    streamIndex(v, level).forEach(function (idx, b) { idx.forEach(function (p, i) { owner[p] = [b, i]; }); });
    return { version: v, level: level, mask: best, N: fm.N, codes: codes, blocks: blocks, img: drawCode(blocks, v, level, best), total: total,
      owner: owner, mods: dp, frozen: fm.frozen, format: (LEVEL_BITS[level] << 3) | best, fpos: formatPositions(fm.N) };
  }

  // ---------------------------------------------------------------- the reader
  var cachePts = {};
  function pointsOf(n) {   // z_i = omega^(n-i) and v_i, for i = 1, ..., n
    if (cachePts[n]) return cachePts[n];
    var z = [], v = [], i, l;
    for (i = 0; i < n; i++) z.push(EXP[n - 1 - i]);
    for (i = 0; i < n; i++) { var p = 1; for (l = 0; l < n; l++) if (l !== i) p = mul(p, z[i] ^ z[l]); v.push(inv(p)); }
    return (cachePts[n] = { z: z, v: v });
  }
  function rsDecode(y, er, k) {   // errors and erasures: delete the erased bytes, then Berlekamp–Welch; the codeword, or null
    var n = y.length, P = pointsOf(n), pts = [], yy = [], i;
    for (i = 0; i < n; i++) if (!er[i]) { pts.push(P.z[i]); yy.push(mul(y[i], inv(P.v[i]))); }
    if (yy.length < k) return null;
    var f = bw(yy, pts, k, Math.floor((yy.length - k) / 2));
    if (!f) return null;
    var c = [];
    for (i = 0; i < n; i++) c.push(mul(P.v[i], pEval(f, P.z[i])));
    return c;
  }
  function readFormat(seen, painted, qr, known) {   // the format number that the reader finds, or -1
    var N = qr.N, best = -1, bestD = 99, ties = 0, m;
    for (m = 0; m < 32; m++) {
      var d = 99;
      if (known) {   // the bits that are left must agree with the word
        d = 0;
        qr.fpos.forEach(function (copy) { copy.forEach(function (rc, b) { var p = rc[0] * N + rc[1]; if (!painted[p] && seen[p] !== FORMAT[m][b]) d++; }); });
        if (d) continue;
        ties++; best = m;
      } else {
        qr.fpos.forEach(function (copy) { var dd = 0; copy.forEach(function (rc, b) { if (seen[rc[0] * N + rc[1]] !== FORMAT[m][b]) dd++; }); d = Math.min(d, dd); });
        if (d < bestD) { bestD = d; best = m; }
      }
    }
    if (known) return ties === 1 ? best : -1;
    return bestD <= 3 ? best : -1;
  }

  if (typeof document === "undefined") {   // for tests outside a browser
    if (typeof module !== "undefined") module.exports = { mul: mul, inv: inv, makeQR: makeQR, rsDecode: rsDecode, pointsOf: pointsOf, payloadOf: payloadOf,
      capacity: capacity, readFormat: readFormat, FORMAT: FORMAT, blocksOf: blocksOf, maskBit: maskBit };
    return;
  }

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function word(n) { return ["no", "one", "two", "three", "four"][n] || String(n); }
  function list(a) { return a.length === 1 ? String(a[0]) : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  var MATH = function (s) { return '<span class="cw-math">' + s + "</span>"; };

  function build(root) {
    var S = { text: MSG, level: "H", pen: 1, known: false, brush: 3, paint: null, show: -1, cache: {}, ncache: 0 };
    var P = null;   // the code of the current text and level
    root.innerHTML = "";
    var box = el("div", "cw qs");
    box.appendChild(el("p", "cw-title", "Scratch the QR"));
    box.appendChild(el("p", "cw-readout qs-lead", "This is a real QR code: point your phone at it. Then paint on it with your finger or the mouse, " +
      "and point again. After every stroke the page reads the modules as a reader does, and decodes each block. The bar of a block is its budget, " +
      MATH("2t") + " + " + MATH("s") + " ≤ " + MATH("n") + " − " + MATH("k") + "."));

    var row0 = el("div", "cw-controls qs-row-msg");
    var msgWrap = el("label", "cw-ctl qs-msg-wrap", "<span>text</span>");
    var msg = el("input", "qs-msg"); msg.type = "text"; msg.maxLength = 134; msg.value = S.text; msg.spellcheck = false;
    msg.setAttribute("autocomplete", "off");
    msgWrap.appendChild(msg); row0.appendChild(msgWrap); box.appendChild(row0);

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
    var tL = toggle("<span>level of protection</span>", LEVELS.map(function (l) { return [l, l]; }),
      function () { return S.level; }, function (v) { if (v !== S.level) { S.level = v; rebuild(); } });
    var tE = toggle("<span>the paint is</span>", [[false, "hidden"], [true, "seen"]], function () { return S.known; }, function (v) { if (v !== S.known) { S.known = v; update(); } });
    row1.appendChild(tL); row1.appendChild(tE); box.appendChild(row1);

    var main = el("div", "qs-main");
    var cbox = el("div", "cw-figure qs-canvasbox");
    var cv = el("canvas", "qs-canvas");
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", "The QR code. Paint on it to damage it, or use the buttons beside it.");
    cbox.appendChild(cv);
    var cap = el("p", "qs-label qs-cap-code"); cbox.appendChild(cap);
    main.appendChild(cbox);
    var side = el("div", "qs-side");
    var stats = el("dl", "cw-stats qs-stats"); side.appendChild(stats);
    var tP = toggle("<span>paint</span>", [[1, "white"], [2, "black"]], function () { return S.pen; }, function (v) { S.pen = v; tP.sync(); });
    side.appendChild(tP);
    var brWrap = el("label", "cw-ctl", "<span>brush</span>");
    var br = el("input"); br.type = "range"; br.min = "1"; br.max = "6"; br.step = "1"; br.value = String(S.brush);
    brWrap.appendChild(br); side.appendChild(brWrap);
    var btns = el("div", "qs-btns");
    var bScratch = el("button", "cw-btn cw-primary", "Add a scratch"); bScratch.type = "button";
    var bSpecks = el("button", "cw-btn", "Add 5 specks"); bSpecks.type = "button";
    var bClean = el("button", "cw-btn", "Clean the code"); bClean.type = "button";
    [bScratch, bSpecks, bClean].forEach(function (b) { btns.appendChild(b); });
    side.appendChild(btns);
    main.appendChild(side); box.appendChild(main);

    var read = el("p", "cw-readout"); read.setAttribute("aria-live", "polite"); box.appendChild(read);
    box.appendChild(el("p", "qs-label", "what the reader prints"));
    var out = el("p", "qs-out"); box.appendChild(out);
    box.appendChild(el("p", "qs-label", "budget of each block: " + MATH("2t") + " + " + MATH("s") + " ≤ " + MATH("n") + " − " + MATH("k") +
      " (tap a bar to see where the bytes of the block are)"));
    var bars = el("div", "qs-bars"); box.appendChild(bars);
    box.appendChild(el("p", "cw-note", "Hidden paint: the reader takes the paint for modules, as your phone does. A byte with one wrong module is a wrong byte, " +
      "an error. Seen paint: the reader erases every byte that the paint touches. Each error costs 2 and each erasure costs 1; the vertical line is the budget " +
      MATH("n") + " − " + MATH("k") + ". White paint shows as pale yellow and black paint as dark red; a speck is one module of the wrong colour. " +
      "The paint does not stick to the three big squares and to the other fixed patterns: a reader needs them to find the code, and no code protects them. " +
      "The 15 format bits beside the big squares say which level and which mask the code uses. They are printed twice, and the reader of hidden paint needs " +
      "one copy with at most 3 wrong bits."));
    root.appendChild(box);

    // ---------------------------------------------------------------- the code
    function fit(text, level) {   // the bytes of the text, cut to what version 6 holds at this level
      var enc = new TextEncoder(), max = capacity(6, level), chars = Array.from(text || " "), bytes = enc.encode(chars.join(""));
      var cut = false;
      while (bytes.length > max) { chars.pop(); bytes = enc.encode(chars.join("")); cut = true; }
      return { bytes: Array.prototype.slice.call(bytes), cut: cut, max: max };
    }
    function rebuild() {
      var f = fit(S.text, S.level), old = P;
      P = makeQR(f.bytes, S.level);
      P.cut = f.cut; P.max = f.max;
      if (!S.paint || !old || old.N !== P.N) { S.paint = new Uint8Array(P.N * P.N); S.show = -1; }
      if (S.show >= P.codes.length) S.show = -1;
      S.cache = {}; S.ncache = 0;
      var c0 = P.codes[0], same = P.codes.every(function (c) { return c[0] === c0[0] && c[1] === c0[1]; });
      var nb = P.codes.length, t = Math.floor((c0[0] - c0[1]) / 2);
      cap.innerHTML = "version " + P.version + "-" + P.level + ": " + P.N + " × " + P.N + " modules, " + P.total + " bytes in " +
        (same ? (nb === 1 ? "one block" : nb + " blocks") + " of RS(" + c0[0] + ", " + c0[1] + ")"
              : "blocks " + P.codes.map(function (c) { return "RS(" + c[0] + ", " + c[1] + ")"; }).join(", ")) +
        ". " + (nb === 1 ? "The block" : "Each block") + " stands " + MATH("t") + " = " + t + " wrong bytes, or " + (c0[0] - c0[1]) + " erased ones." +
        (P.cut ? " The text was cut: at level " + P.level + " this page holds " + P.max + " bytes." : "");
      resize(); update();
    }

    // ---------------------------------------------------------------- reading and decoding
    function decode(j, y, er) {
      var key = j + ":" + y.join(",") + ":" + er.map(function (e) { return e ? 1 : 0; }).join("");
      if (key in S.cache) return S.cache[key];
      if (S.ncache > 300) { S.cache = {}; S.ncache = 0; }
      S.ncache++;
      return (S.cache[key] = rsDecode(y, er, P.codes[j][1]));
    }
    var lastSeen = null;
    function update() {
      var N = P.N, nb = P.codes.length, p, j, i;
      var seen = new Uint8Array(N * N);
      for (i = 0; i < seen.length; i++) seen[i] = S.paint[i] ? S.paint[i] - 1 : P.img[i];
      lastSeen = seen;
      var fmt = readFormat(seen, S.paint, P, S.known), fmtOk = fmt === P.format;
      var Y = [], ER = [], wrong = [], erased = [], touchedAll = 0, wrongAll = 0;
      for (j = 0; j < nb; j++) { Y.push(new Array(P.codes[j][0])); ER.push(new Array(P.codes[j][0])); wrong.push(0); erased.push(0); }
      for (p = 0; p < P.total; p++) {
        var v = 0, touched = false;
        for (i = 0; i < 8; i++) {
          var q = P.mods[8 * p + i], r = Math.floor(q / N), c = q % N;
          v |= (seen[q] ^ (maskBit(P.mask, r, c) ? 1 : 0)) << (7 - i);
          if (S.paint[q]) touched = true;
        }
        var o = P.owner[p];
        if (touched) touchedAll++;
        Y[o[0]][o[1]] = v; ER[o[0]][o[1]] = S.known && touched;
        if (ER[o[0]][o[1]]) erased[o[0]]++; else if (v !== P.blocks[o[0]][o[1]]) { wrong[o[0]]++; wrongAll++; }
      }
      var res = [], nread = 0;
      for (j = 0; j < nb; j++) {
        var cw = fmtOk ? decode(j, Y[j], ER[j]) : null, good = !!cw;
        if (cw) for (i = 0; i < cw.length; i++) if (cw[i] !== P.blocks[j][i]) { good = false; break; }
        if (good) nread++;
        res.push({ cw: cw, good: good, t: wrong[j], s: erased[j], used: 2 * wrong[j] + erased[j], bud: P.codes[j][0] - P.codes[j][1] });
      }
      var all = fmtOk && nread === nb;
      // what the reader prints: a QR code is read whole, or not at all
      out.classList.toggle("is-empty", !all);
      if (all) {
        var data = [];
        for (j = 0; j < nb; j++) data = data.concat(P.blocks[j].slice(0, P.codes[j][1]));
        out.textContent = new TextDecoder("utf-8").decode(payloadOf(data));
      } else out.textContent = "nothing";
      // the bars
      bars.innerHTML = "";
      res.forEach(function (R, j2) {
        var d = el("button", "qs-bar"); d.type = "button";
        var scale = 1.5 * R.bud;
        var what = S.known ? MATH("t") + " = " + R.t + ", " + MATH("s") + " = " + R.s : MATH("t") + " = " + R.t;
        var state = !fmtOk ? ["not read", "is-bad"] : R.good ? ["read", "is-ok"] : R.cw ? ["wrong", "is-bad"] : ["failed", "is-bad"];
        d.innerHTML = '<span class="qs-bl">' + (j2 + 1) + "</span>" +
          '<span class="qs-track"><span class="qs-fill' + (R.used > R.bud ? " is-over" : "") + '" style="width:' + (100 * Math.min(R.used, scale) / scale).toFixed(1) + '%"></span>' +
          '<span class="qs-cap" style="left:' + (100 * R.bud / scale).toFixed(1) + '%"></span></span>' +
          '<span class="qs-bt">' + what + " · " + R.used + "/" + R.bud + "</span>" +
          '<span class="qs-pill ' + state[1] + '">' + state[0] + "</span>";
        d.setAttribute("aria-pressed", String(S.show === j2));
        d.setAttribute("aria-label", "block " + (j2 + 1) + ": " + R.t + " wrong " + plural(R.t, "byte", "bytes") + (S.known ? " and " + R.s + " erased" : "") +
          ", 2t + s = " + R.used + " for a budget of " + R.bud + ", " + state[0] + ". Show where its bytes are.");
        d.addEventListener("click", function () { S.show = S.show === j2 ? -1 : j2; update(); });
        bars.appendChild(d);
      });
      // the numbers and the sentence
      var area = 0, paintable = 0;
      for (i = 0; i < S.paint.length; i++) { if (S.paint[i]) area++; if (!P.frozen[i]) paintable++; }
      stats.innerHTML = "";
      function stat(name, val, cls) { var dv = el("div"); dv.appendChild(el("dt", null, name)); dv.appendChild(el("dd", cls || null, val)); stats.appendChild(dv); }
      stat("area painted", (100 * area / (N * N)).toFixed(1) + " %");
      stat("bytes touched", touchedAll + " of " + P.total);
      stat(S.known ? "wrong bytes left" : "wrong bytes", String(wrongAll));
      stat("blocks read", (fmtOk ? nread : 0) + " of " + nb, all ? "cw-ok" : "cw-bad");
      var bad = [], fooled = [], h, who = S.known ? "A reader that sees the paint" : "A phone";
      res.forEach(function (R, j3) { if (!R.good) bad.push(j3 + 1); if (R.cw && !R.good) fooled.push(j3 + 1); });
      var t0 = Math.floor(res[0].bud / 2);
      if (!area) h = "The code is clean, and a phone reads it. Paint on it, then point your phone again.";
      else if (!fmtOk) h = '<span class="cw-bad">The format bits are lost</span>: ' + (S.known ? "the bits that the paint left fit more than one format" :
        "both copies have more than 3 wrong bits") + ". The reader does not know the mask, and reads nothing.";
      else if (all) h = (S.known ? "The paint touches " + touchedAll + " of the " + P.total + " bytes, and they are erased: " :
        "The paint makes " + wrongAll + " wrong " + plural(wrongAll, "byte", "bytes") + " in " + touchedAll + " touched: ") +
        (nb === 1 ? "the block stays" : "every block stays") + " inside its budget. " + who + " reads this code." + (S.known ? "" : " Check with yours.");
      else h = '<span class="cw-bad">' + (bad.length === 1 ? "Block " + bad[0] + " is" : "Blocks " + list(bad) + " are") + " over the budget</span>" +
        (S.known ? " " + MATH("n") + " − " + MATH("k") + " = " + res[bad[0] - 1].bud : ": more than " + MATH("t") + " = " + t0 + " wrong bytes") +
        ". A QR code is read whole or not at all: " + who.charAt(0).toLowerCase() + who.slice(1) + " cannot read this one." + (S.known ? "" : " Check with yours.");
      if (S.known && area) h += " No phone does this: yours takes the paint for modules.";
      if (fooled.length) h += " " + (fooled.length === 1 ? "Block " + fooled[0] + " is" : "Blocks " + list(fooled) + " are") +
        " decoded to another codeword: the reader returns bytes, and they are not those that were printed.";
      if (S.show >= 0) h += " The blue modules are the " + P.codes[S.show][0] + " bytes of block " + (S.show + 1) + ".";
      read.innerHTML = h;
      tL.sync(); tE.sync(); tP.sync();
      draw();
    }

    // ---------------------------------------------------------------- drawing
    var ctx = cv.getContext("2d"), cell = 8, dpr = 1;
    function resize() {   // the cell (one module) need not be a whole number of screen pixels
      var w = cbox.clientWidth || 360, T = P.N + 2 * QUIET;
      cell = Math.max(3, Math.min(w, 520) / T);
      dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(T * cell * dpr); cv.height = Math.round(T * cell * dpr);
      cv.style.width = T * cell + "px"; cv.style.height = T * cell + "px";
    }
    function draw() {   // in device pixels, each module between rounded edges: no seams between neighbours
      if (!lastSeen) return;
      var N = P.N, r, c, k = cell * dpr, X = [], i;
      for (c = 0; c <= N + 2 * QUIET; c++) X.push(Math.round(c * k));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#ffffff";   // a QR code is printed on white paper
      ctx.fillRect(0, 0, cv.width, cv.height);
      // Every colour is nearly as light as the paper or nearly as dark as the ink, and differs from them in the blue,
      // which counts least in the grey of a camera: a phone sees the same modules as the reader of this page.
      var tint = new Uint8Array(N * N);   // the modules of the bytes of the block that is shown
      if (S.show >= 0) for (var p = 0; p < P.total; p++) if (P.owner[p][0] === S.show) for (i = 0; i < 8; i++) tint[P.mods[8 * p + i]] = 1;
      for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
        var q = r * N + c, col = S.paint[q] === 1 ? PAINT_WHITE : S.paint[q] === 2 ? PAINT_BLACK :
          lastSeen[q] ? (tint[q] ? SHOW_DARK : INK) : (tint[q] ? SHOW_LIGHT : null);
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(X[c + QUIET], X[r + QUIET], X[c + QUIET + 1] - X[c + QUIET], X[r + QUIET + 1] - X[r + QUIET]);
      }
    }
    function stamp(x, y, pen) {   // x, y in modules of the code
      var R = S.brush / 2 + 0.3, hit = false, N = P.N;
      for (var r = Math.floor(y - R); r <= Math.ceil(y + R); r++) for (var c = Math.floor(x - R); c <= Math.ceil(x + R); c++) {
        if (r < 0 || c < 0 || r >= N || c >= N || P.frozen[r * N + c]) continue;
        if ((r + 0.5 - y) * (r + 0.5 - y) + (c + 0.5 - x) * (c + 0.5 - x) <= R * R && S.paint[r * N + c] !== pen) { S.paint[r * N + c] = pen; hit = true; }
      }
      return hit;
    }
    var drawing = false, last = null, pending = false;
    function later() { if (!pending) { pending = true; window.requestAnimationFrame(function () { pending = false; update(); }); } }
    function at(ev) { var rect = cv.getBoundingClientRect(), k = rect.width / (P.N + 2 * QUIET); return [(ev.clientX - rect.left) / k - QUIET, (ev.clientY - rect.top) / k - QUIET]; }
    function paint(ev) {
      var q = at(ev), hit = false;
      if (last) {   // fill the gap between two pointer events
        var dx = q[0] - last[0], dy = q[1] - last[1], steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.5);
        for (var i = 1; i <= steps; i++) hit = stamp(last[0] + dx * i / steps, last[1] + dy * i / steps, S.pen) || hit;
      } else hit = stamp(q[0], q[1], S.pen);
      last = q;
      if (hit) later();
    }
    cv.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      drawing = true; last = null;
      try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* not captured: painting still works inside the code */ }
      paint(ev); ev.preventDefault();
    });
    cv.addEventListener("pointermove", function (ev) { if (drawing) paint(ev); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) { cv.addEventListener(t, function () { drawing = false; last = null; }); });
    // a finger on the code paints: no scroll, no fling, and so no tap swallowed after a quick stroke
    ["touchstart", "touchmove"].forEach(function (t) { cv.addEventListener(t, function (ev) { ev.preventDefault(); }, { passive: false }); });

    function scratchLine() {   // a stroke across the code, from the left edge to the right edge
      var N = P.N, y0 = N * (0.25 + 0.5 * Math.random()), y1 = N * (0.25 + 0.5 * Math.random()), wave = 1 + 1.5 * Math.random(), ph = 6 * Math.random();
      for (var x = -1; x <= N + 1; x += 0.4) stamp(x, y0 + (y1 - y0) * x / N + wave * Math.sin(x / 5 + ph), S.pen);
    }
    function sampleScratch() {   // the paint of the page at its start: a short white stroke that the code survives
      var N = P.N;
      for (var s = 0; s <= 1; s += 0.02) { var x = N * (0.34 + 0.4 * s), y = N * (0.42 + 0.22 * s), R = 0.9, r, c;
        for (r = Math.floor(y - R); r <= Math.ceil(y + R); r++) for (c = Math.floor(x - R); c <= Math.ceil(x + R); c++)
          if (r >= 0 && c >= 0 && r < N && c < N && !P.frozen[r * N + c] && (r + 0.5 - y) * (r + 0.5 - y) + (c + 0.5 - x) * (c + 0.5 - x) <= R * R) S.paint[r * N + c] = 1;
      }
    }
    br.addEventListener("input", function () { S.brush = parseInt(br.value, 10); });
    bScratch.addEventListener("click", function () { scratchLine(); update(); });
    bSpecks.addEventListener("click", function () {   // five data modules get the wrong colour
      var n = 0, guard = 0;
      while (n < 5 && guard++ < 500) {
        var q = P.mods[Math.floor(Math.random() * 8 * P.total)];
        if (S.paint[q]) continue;
        S.paint[q] = P.img[q] ? 1 : 2; n++;
      }
      update();
    });
    bClean.addEventListener("click", function () { S.paint.fill(0); update(); });
    msg.addEventListener("input", function () { S.text = msg.value; rebuild(); });
    var lastW = 0;
    window.addEventListener("resize", function () { var w = cbox.clientWidth; if (w !== lastW) { lastW = w; resize(); draw(); } });

    rebuild();
    sampleScratch();
    update();
    lastW = cbox.clientWidth;
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-widget="' + NAME + '"]'), function (r) { if (!r.getAttribute("data-ready")) { r.setAttribute("data-ready", "1"); build(r); } }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
