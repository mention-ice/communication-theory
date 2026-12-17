/* Lecture 6 (after the raised cosine) and Lecture 7 (the receiver with noise): the whole chain as an animation, from the
   symbols to the samples. T = 1. Symbols a_k = a_{k,I} + j a_{k,Q} (QPSK: +-1 +- j; 16-QAM: levels +-1, +-3), one every T.
   The pulse g is the root raised cosine with alpha = 1/2, cut to |t| <= 8T and scaled back to unit energy. The modulator
   forms x(t) = sum_k (a_{k,I} phi_{k,I}(t) + a_{k,Q} phi_{k,Q}(t)), phi_{k,I}(t) = sqrt2 g(t - kT) cos(2 pi fc t),
   phi_{k,Q}(t) = -sqrt2 g(t - kT) sin(2 pi fc t). The channel adds a white Gaussian noise of PSD N0/2, drawn on a grid of
   FS = 32 points per T as independent N(0, (N0/2) FS) values: the white noise through an ideal low-pass filter on
   [-16/T, 16/T]. The receiver multiplies by sqrt2 cos and by -sqrt2 sin, filters with g(-t) (sums on the same grid) and
   samples at kT: y_k = a_k + z_k, z_k ~ CN(0, N0). Es = E|a_k|^2: 2 for QPSK, 10 for 16-QAM.
   Strips, top to bottom: the symbols, x_I and x_Q, x, Y, the two products, the outputs of the filters, the samples; then
   the samples in the plane. Time view: an oscilloscope, the newest time at the right, all strips on one time axis.
   Spectrum view: Welch averages over the last 96 T, Hann windows of 16 T. "Follow one symbol" starts a walk of one symbol
   through the seven stages (and stops it; with reduced motion the animation starts paused, and the walk is the way in);
   the words of each stage, with back, next and end buttons and the count of the stages, sit under the row of that stage. The carrier and the noise have
   their knobs on blocks 3 and 4. Strips 4 to 7 and the plane zoom out when the noise grows, so that the traces stay inside.
   The button with a note on blocks 2 to 6 plays the strip as a sound (Web Audio), at 400 symbols per second: 1/T = 400 Hz,
   the grid gives 12 800 samples per second. The words of what is heard sit under that row; the sound follows the knobs,
   and stops after 45 s, when the widget leaves the screen or when the page is hidden.
   Draws into every [data-widget="c6-chain"]; data-args "snr=off fc=3 qam=4 speed=normal view=time seed=7"
   (snr: Es/N0 in dB, 0 to 20, or off). No libraries. Under node it exports the simulation, for the tests. */
(function () {
  "use strict";
  var NAME = "c6-chain", SVGNS = "http://www.w3.org/2000/svg";
  var FS = 32, SPAN = 8, NT = SPAN * FS, ALPHA = 0.5, RES = 256, H = 96, LSEG = 512, WV = 8, R2 = Math.SQRT2;
  var SPEEDS = [0.35, 1, 3];

  // ---------- the pulse: g on the grid (G), on a fine table (GF), and v = g * g(-.) on the grid (V) ----------
  function rrc(t) {
    var a = ALPHA;
    if (Math.abs(t) < 1e-12) return 1 - a + 4 * a / Math.PI;
    var d = 1 - 16 * a * a * t * t;
    if (Math.abs(d) < 1e-9) return a / R2 * ((1 + 2 / Math.PI) * Math.sin(Math.PI / (4 * a)) + (1 - 2 / Math.PI) * Math.cos(Math.PI / (4 * a)));
    return (Math.sin(Math.PI * t * (1 - a)) + 4 * a * t * Math.cos(Math.PI * t * (1 + a))) / (Math.PI * t * d);
  }
  var G = new Float64Array(2 * NT + 1), GF = new Float64Array(2 * SPAN * RES + 1), V = new Float64Array(4 * NT + 1);
  (function () {
    var e = 0, i, j;
    for (j = -NT; j <= NT; j++) { G[j + NT] = rrc(j / FS); e += G[j + NT] * G[j + NT] / FS; }
    var c = 1 / Math.sqrt(e);
    for (j = 0; j < G.length; j++) G[j] *= c;
    for (i = 0; i < GF.length; i++) GF[i] = c * rrc(i / RES - SPAN);
    for (j = -2 * NT; j <= 2 * NT; j++) {
      var s = 0, lo = Math.max(-NT, j - NT), hi = Math.min(NT, j + NT);
      for (i = lo; i <= hi; i++) s += G[i + NT] * G[i - j + NT];
      V[j + 2 * NT] = s / FS;
    }
  })();
  function gAt(t) {
    var u = (t + SPAN) * RES;
    if (!(u > 0 && u < GF.length - 1)) return 0;
    var i = u | 0, f = u - i;
    return GF[i] + f * (GF[i + 1] - GF[i]);
  }

  // ---------- seeded random numbers: one generator per symbol and per block of noise, so the order does not matter ----------
  function hash(a, b) {
    var h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15 | 0, 0x85ebca77);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return h | 0;
  }
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ---------- the chain. Block k holds the grid times k + i/FS, i = 0 .. FS-1. The noise part is kept apart, for unit
  // noise, so that Es/N0 only scales it: Y = xP + sigma U, products dI = dIs + sigma dIu, filter outputs mI = mIs + sigma mIu ----------
  function Chain(seed, M, fc) {
    this.seed = seed | 0; this.M = M; this.fc = fc;
    this.A = M === 16 ? 3 : 1; this.Es = M === 16 ? 10 : 2;
    this.syms = new Map(); this.b1 = new Map(); this.b2 = new Map(); this.smp = new Map();
    this.N0 = 0; this.sigma = 0;
  }
  Chain.prototype.setNoise = function (snr) {   // Es/N0 in dB, or null: no noise
    this.N0 = snr == null ? 0 : this.Es / Math.pow(10, snr / 10);
    this.sigma = Math.sqrt(this.N0 / 2 * FS);
  };
  Chain.prototype.sym = function (k) {
    var s = this.syms.get(k);
    if (!s) {
      var r = rng(hash(this.seed, k)), L = this.M === 16 ? [-3, -1, 1, 3] : [-1, 1];
      s = [L[Math.floor(r() * L.length)], L[Math.floor(r() * L.length)]];
      this.syms.set(k, s);
    }
    return s;
  };
  Chain.prototype.turns = function (n) {   // the carrier phase at the grid time n/FS, in turns (exact when fc is a multiple of 1/2)
    var p = (this.fc * n) % FS;
    return (p < 0 ? p + FS : p) / FS;
  };
  Chain.prototype.blk1 = function (k) {
    var b = this.b1.get(k);
    if (b) return b;
    var xI = new Float64Array(FS), xQ = new Float64Array(FS), xP = new Float64Array(FS), U = new Float64Array(FS),
      dIs = new Float64Array(FS), dQs = new Float64Array(FS), dIu = new Float64Array(FS), dQu = new Float64Array(FS);
    var r = rng(hash(this.seed ^ 0x2545f491, k)), i, l;
    for (i = 0; i < FS; i += 2) {
      var rad = Math.sqrt(-2 * Math.log(1 - r())), th = 2 * Math.PI * r();
      U[i] = rad * Math.cos(th); U[i + 1] = rad * Math.sin(th);
    }
    for (l = k - SPAN; l <= k + SPAN; l++) {
      var a = this.sym(l), base = (k - l) * FS + NT;   // index in G of the grid time k + i/FS, for the pulse of symbol l
      for (i = 0; i < FS; i++) {
        var j = base + i;
        if (j < 0 || j > 2 * NT) continue;
        xI[i] += a[0] * G[j]; xQ[i] += a[1] * G[j];
      }
    }
    for (i = 0; i < FS; i++) {
      var w = 2 * Math.PI * this.turns(k * FS + i), c = R2 * Math.cos(w), s = R2 * Math.sin(w);
      xP[i] = xI[i] * c - xQ[i] * s;
      dIs[i] = xP[i] * c; dQs[i] = -xP[i] * s; dIu[i] = U[i] * c; dQu[i] = -U[i] * s;
    }
    b = { xI: xI, xQ: xQ, xP: xP, U: U, dIs: dIs, dQs: dQs, dIu: dIu, dQu: dQu };
    this.b1.set(k, b);
    return b;
  };
  Chain.prototype.u = function (n) { var k = Math.floor(n / FS); return this.blk1(k).U[n - k * FS]; };
  Chain.prototype.blk2 = function (k) {   // the outputs of the filters g(-t) at the grid times of block k
    var b = this.b2.get(k);
    if (b) return b;
    var L = FS + 2 * NT, dIs = new Float64Array(L), dQs = new Float64Array(L), dIu = new Float64Array(L), dQu = new Float64Array(L), q, i, j;
    for (q = -SPAN; q <= SPAN; q++) {
      var c = this.blk1(k + q), o = (q + SPAN) * FS;
      dIs.set(c.dIs, o); dQs.set(c.dQs, o); dIu.set(c.dIu, o); dQu.set(c.dQu, o);
    }
    var mIs = new Float64Array(FS), mQs = new Float64Array(FS), mIu = new Float64Array(FS), mQu = new Float64Array(FS);
    for (i = 0; i < FS; i++) {
      var a1 = 0, a2 = 0, a3 = 0, a4 = 0;
      for (j = 0; j <= 2 * NT; j++) {
        var gj = G[j], p = i + j;
        a1 += dIs[p] * gj; a2 += dQs[p] * gj; a3 += dIu[p] * gj; a4 += dQu[p] * gj;
      }
      mIs[i] = a1 / FS; mQs[i] = a2 / FS; mIu[i] = a3 / FS; mQu[i] = a4 / FS;
    }
    b = { mIs: mIs, mQs: mQs, mIu: mIu, mQu: mQu };
    this.b2.set(k, b);
    return b;
  };
  Chain.prototype.sample = function (k) {   // the outputs of the filters at kT only: [signal I, signal Q, unit noise I, unit noise Q]
    var s = this.smp.get(k);
    if (s) return s;
    var b = this.b2.get(k);
    if (b) s = [b.mIs[0], b.mQs[0], b.mIu[0], b.mQu[0]];
    else {
      var a1 = 0, a2 = 0, a3 = 0, a4 = 0;
      for (var q = -SPAN; q <= SPAN; q++) {
        var c = this.blk1(k + q), o = (q + SPAN) * FS;
        for (var i = 0; i < FS && o + i <= 2 * NT; i++) {
          var gj = G[o + i];
          a1 += c.dIs[i] * gj; a2 += c.dQs[i] * gj; a3 += c.dIu[i] * gj; a4 += c.dQu[i] * gj;
        }
      }
      s = [a1 / FS, a2 / FS, a3 / FS, a4 / FS];
    }
    this.smp.set(k, s);
    return s;
  };
  Chain.prototype.y = function (k) { var s = this.sample(k); return [s[0] + this.sigma * s[2], s[1] + this.sigma * s[3]]; };
  Chain.prototype.purge = function (kmin) {   // forget what the history of H symbols no longer needs
    function cut(m, kk) { m.forEach(function (v, k) { if (k < kk) m.delete(k); }); }
    cut(this.b2, kmin); cut(this.smp, kmin); cut(this.b1, kmin - SPAN - 1); cut(this.syms, kmin - 2 * SPAN - 2);
  };

  // ---------- spectra: radix-2 FFT, Welch average of Hann-windowed segments, two-sided PSD at b FS/LSEG ----------
  function fft(re, im) {
    var n = re.length, i, j, k, len, t;
    for (i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (len = 2; len <= n; len <<= 1) {
      var h = len >> 1, ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < h; k++) {
          var p = i + k, q = p + h, br = re[q] * cr - im[q] * ci, bi = re[q] * ci + im[q] * cr;
          re[q] = re[p] - br; im[q] = im[p] - bi; re[p] += br; im[p] += bi;
          t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }
  var HANN = new Float64Array(LSEG), HANN_E = 0;
  (function () { for (var i = 0; i < LSEG; i++) { HANN[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / LSEG); HANN_E += HANN[i] * HANN[i]; } })();
  function psd(x) {
    var nb = LSEG / 2 + 1, P = new Float64Array(nb), re = new Float64Array(LSEG), im = new Float64Array(LSEG), cnt = 0, b;
    for (var o = 0; o + LSEG <= x.length; o += LSEG / 2) {
      for (var i = 0; i < LSEG; i++) { re[i] = x[o + i] * HANN[i]; im[i] = 0; }
      fft(re, im);
      for (b = 0; b < nb; b++) P[b] += re[b] * re[b] + im[b] * im[b];
      cnt++;
    }
    for (b = 0; b < nb; b++) P[b] /= cnt * FS * HANN_E;
    return P;
  }

  // ---------- the sound: a strip of the chain as audio samples. One symbol lasts 1/RATE s, so the grid gives FS * RATE
  // samples per second and 1/T is RATE Hz. All the strips share one gain, AG / sqrt(Es): x(t) has the same loudness for
  // every constellation, and the loudness is true from strip to strip. r = 1: x_I; 2: x; 3: Y; 4: the in-phase product;
  // 5: the in-phase output of the filter. Writes n symbols from k0 into out (n * FS samples), cut to [-1, 1]. ----------
  var RATE = 400, AG = 0.05;
  function tone(ch, r, k0, n, out) {
    var g = AG / Math.sqrt(ch.Es), sg = ch.sigma, o = 0, k, i, v;
    for (k = k0; k < k0 + n; k++) {
      var b = ch.blk1(k), m = r === 5 ? ch.blk2(k) : null;
      for (i = 0; i < FS; i++) {
        v = r === 1 ? b.xI[i] : r === 2 ? b.xP[i] : r === 3 ? b.xP[i] + sg * b.U[i] : r === 4 ? b.dIs[i] + sg * b.dIu[i] : m.mIs[i] + sg * m.mIu[i];
        v *= g;
        out[o++] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
    return out;
  }

  // For a loudspeaker that does not run at the rate of the grid: nOut samples from one chunk, by Lanczos interpolation on
  // 8 points. tail holds the last 8 samples of the chunk before (zeros at the start), so that the chunks join without a
  // click; the output is late by 4 samples of the grid.
  var LA = 4;
  function lanczos(u) {
    if (u < 0) u = -u;
    if (u < 1e-9) return 1;
    if (u >= LA) return 0;
    var a = Math.PI * u;
    return LA * Math.sin(a) * Math.sin(a / LA) / (a * a);
  }
  function resample(data, tail, nOut) {
    var out = new Float32Array(nOut), step = data.length / nOut, m, j;
    for (m = 0; m < nOut; m++) {
      var tau = m * step - LA, i0 = Math.floor(tau), f = tau - i0, s = 0, w = 0;
      for (j = 1 - LA; j <= LA; j++) {
        var q = i0 + j, kk = lanczos(j - f);
        s += kk * (q < 0 ? tail[q + 2 * LA] : data[q]); w += kk;
      }
      out[m] = s / w;
    }
    return out;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { Chain: Chain, psd: psd, gAt: gAt, G: G, V: V, FS: FS, SPAN: SPAN, H: H, LSEG: LSEG, tone: tone, RATE: RATE, AG: AG, resample: resample, LA: LA };
    return;
  }

  // ======================================== the page ========================================
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }
  function clamp(x, a, b) { return isNaN(x) ? a : Math.max(a, Math.min(b, x)); }
  function num(x, d) { var s = Math.abs(x).toFixed(d); return (x < 0 && Number(s) !== 0 ? "−" : "") + s; }
  function cplx(re, im, d) {   // "1 − j", "−3 + 3j", "0.98 − 1.02j"
    var a = d == null ? String(Math.abs(re)) : Math.abs(re).toFixed(d), b = d == null ? String(Math.abs(im)) : Math.abs(im).toFixed(d);
    var sa = re < 0 && Number(a) !== 0 ? "−" : "", sb = im < 0 && Number(b) !== 0 ? " − " : " + ";
    if (d == null && b === "1") b = "";
    return sa + a + sb + b + "j";
  }
  function f2(x) { return x.toFixed(1); }
  function dot(x, y, r) { return "M" + f2(x - r) + " " + f2(y) + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + (-2 * r) + " 0"; }

  var I_ = "<i>I</i>", Q_ = "<i>Q</i>";
  var aKI = "<i>a</i><sub><i>k</i>," + I_ + "</sub>", aKQ = "<i>a</i><sub><i>k</i>," + Q_ + "</sub>", AK = "<i>a<sub>k</sub></i>", YK = "<i>y<sub>k</sub></i>";
  var XI = "<i>x<sub>I</sub></i>", XQ = "<i>x<sub>Q</sub></i>", FC = "<i>f<sub>c</sub></i>", ESN0 = "<i>E<sub>s</sub></i>/<i>N</i><sub>0</sub>", N02 = "<i>N</i><sub>0</sub>/2";
  var COS = "√2&nbsp;cos&nbsp;2π" + FC + "<i>t</i>", SIN = "−√2&nbsp;sin&nbsp;2π" + FC + "<i>t</i>";
  var STAGES = [
    ["symbols", AK + " = " + aKI + " + j" + aKQ + ", one every <i>T</i>"],
    ["pulses <i>g</i>", XI + "(<i>t</i>) = Σ<sub><i>k</i></sub> " + aKI + "<i>g</i>(<i>t</i> − <i>kT</i>), and " + XQ + "(<i>t</i>); <i>g</i>: root raised cosine, <i>α</i>&nbsp;=&nbsp;1/2"],
    ["carrier", "× " + COS + " and × (" + SIN + "), added: <i>x</i>(<i>t</i>)"],
    ["channel", "<i>Y</i>(<i>t</i>) = <i>x</i>(<i>t</i>) + <i>Z</i>(<i>t</i>), white noise of PSD " + N02],
    ["down-conversion", "top: × " + COS + " (in-phase); bottom: × (" + SIN + ") (quadrature)"],
    ["filter <i>g</i>(−<i>t</i>)", "on each branch: the matched filter"],
    ["sampler", "at every <i>kT</i>: " + YK + " = <i>y</i><sub><i>k</i>," + I_ + "</sub> + j<i>y</i><sub><i>k</i>," + Q_ + "</sub>"]
  ];
  var HT = [44, 64, 64, 64, 104, 64, 44], HS = [0, 56, 56, 56, 104, 56, 0], RG = [1.35, 1.6, 3, 3, 3.4, 1.6, 1.35];
  var X0 = 4, X1 = 436;

  function build(root) {
    var arg = {};
    (root.getAttribute("data-args") || "").split(/\s+/).forEach(function (kv) {
      var m = kv.match(/^(\w+)=(.*)$/);
      if (m) arg[m[1]] = m[2];
    });
    var snr = arg.snr == null || isNaN(parseFloat(arg.snr)) ? null : Math.round(clamp(parseFloat(arg.snr), 0, 20));
    var fc = Math.round(clamp(parseFloat(arg.fc == null ? "3" : arg.fc), 1, 6) * 2) / 2;
    var M = arg.qam === "16" ? 16 : 4;
    var speed = ["slow", "normal", "fast"].indexOf(arg.speed); if (speed < 0) speed = 1;
    var view = arg.view === "spectrum" ? "spectrum" : "time";
    var seed = parseInt(arg.seed, 10) || 7;
    var ch, gen = 0;
    function newChain() { ch = new Chain(seed, M, fc); ch.setNoise(snr); gen++; spec = null; statsDirty = true; }

    root.innerHTML = "";
    var box = el("div", "cw");
    box.appendChild(el("p", "cw-title", "Try it: from the symbols to the samples, through the carrier and the noise"));
    var c1 = el("div", "cw-controls");
    function btn(cls, parent, html) { var b = el("button", cls, html); b.type = "button"; parent.appendChild(b); return b; }
    function toggle(labels, aria, parent) {
      var t = el("span", "cw-toggle");
      t.setAttribute("role", "group"); t.setAttribute("aria-label", aria);
      parent.appendChild(t);
      return labels.map(function (s) { return btn(null, t, s); });
    }
    function knob(bx, label, min, max, step, value, aria) {   // a slider inside the block it acts on
      var lab = el("label");
      lab.style.cssText = "display:flex;align-items:center;gap:0.4rem;margin-top:0.35rem;font:400 0.74rem/1.2 var(--mono);color:var(--ink-2)";
      lab.appendChild(el("span", null, label)).style.cssText = "flex:none;font-family:var(--serif);font-size:0.86rem";
      var r = el("input"); r.type = "range"; r.min = min; r.max = max; r.step = step; r.value = value;
      r.setAttribute("aria-label", aria);
      r.style.cssText = "flex:1 1 3rem;min-width:0;width:100%;margin:0;accent-color:var(--signal)";
      var v = el("span");
      v.style.cssText = "flex:none;min-width:2.6rem;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums";
      lab.appendChild(r); lab.appendChild(v); bx.appendChild(lab);
      return { r: r, v: v };
    }
    var bPlay = btn("cw-btn cw-primary", c1), bFollow = btn("cw-btn", c1);
    var tSpeed = toggle(["slow", "normal", "fast"], "speed of the animation", c1);
    var tView = toggle(["time", "spectrum"], "what the strips show", c1);
    var tConst = toggle(["QPSK", "16-QAM"], "constellation", c1);
    box.appendChild(c1);

    var leg = el("div");
    leg.style.cssText = "display:flex;flex-wrap:wrap;gap:0.2rem 1.2rem;font-family:var(--mono);font-size:0.78rem;color:var(--ink-2);margin:0 0 0.35rem";
    box.appendChild(leg);
    function sw(color, dash) { return '<span style="display:inline-block;width:1.3rem;vertical-align:middle;margin-right:0.35rem;border-top:2.4px ' + (dash ? "dashed " : "solid ") + color + '"></span>'; }
    function bead(css) { return '<span style="display:inline-block;width:0.56rem;height:0.56rem;border-radius:50%;vertical-align:middle;margin-right:0.3rem;' + css + '"></span>'; }
    var LEG_T = "<span>" + sw("var(--ok)") + "in-phase</span><span>" + sw("var(--signal)") + "quadrature</span><span>" + sw("var(--ink)") +
      "passband</span><span>" + sw("var(--noise)") + "passband with the noise</span><span>" + sw("var(--ink-3)", 1) + "envelope (strip 3); " + XI + ", " + XQ +
      " again (strip 5)</span><span>" + bead("border:1px solid var(--ink-3)") + "symbol, " + bead("background:var(--ink-2)") + "sample (strip 7)</span>";
    var LEG_S = "<span>" + sw("var(--ink)") + "power spectral density, 10 dB between grid lines</span><span>" + sw("var(--ok)") + "in-phase product</span><span>" +
      sw("var(--signal)") + "quadrature product</span><span>" + sw("var(--noise)", 1) + N02 + "</span>";

    // ---------- the rows: a block of the chain on the left, the signal at its output on the right ----------
    var rowsWrap = el("div");
    box.appendChild(rowsWrap);
    var rows = STAGES.map(function (s, r) {
      var row = el("div");
      row.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:0.2rem 0.7rem;padding:0.22rem 0.3rem;border-radius:6px;transition:background-color .25s,opacity .25s";
      var cell = el("div");
      cell.style.cssText = "flex:1 1 11.5rem;min-width:0;position:relative;align-self:stretch;display:flex;align-items:center";
      var line = el("div");
      line.style.cssText = "position:absolute;left:0.95rem;top:" + (r ? "-0.25rem" : "50%") + ";bottom:" + (r === 6 ? "50%" : "-0.25rem") + ";border-left:1.5px solid var(--rule-strong)";
      var bx = el("div");
      bx.style.cssText = "position:relative;z-index:1;flex:1;min-width:0;border:1px solid var(--rule-strong);border-radius:6px;padding:0.3rem 0.5rem;background:var(--sheet);font:400 0.74rem/1.35 var(--mono);color:var(--ink-2);overflow-wrap:anywhere;transition:border-color .25s";
      var nm = el("span", null, String(r + 1));
      nm.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:1.15rem;height:1.15rem;border-radius:50%;border:1.5px solid var(--signal);color:var(--signal);font-weight:700;font-size:0.68rem;margin-right:0.4rem;vertical-align:0.05em";
      bx.appendChild(nm);
      bx.appendChild(el("b", null, s[0])).style.cssText = "color:var(--ink);font-weight:700";
      bx.appendChild(el("br"));
      bx.appendChild(el("span", null, s[1])).style.cssText = "font-family:var(--serif);font-size:0.8rem;color:var(--ink-2)";
      cell.appendChild(line); cell.appendChild(bx);
      var fig = el("div", "cw-figure");
      fig.style.cssText = "flex:999 1 17rem;min-width:0";
      var sv = svg("svg", { viewBox: "0 0 440 " + HT[r], role: "img", "aria-label": "Stage " + (r + 1) + ", " + s[0].replace(/<[^>]+>/g, "") + ": the signal at its output." }, fig);
      row.appendChild(cell); row.appendChild(fig); rowsWrap.appendChild(row);
      var gT = svg("g", {}, sv), gS = svg("g", {}, sv), gX = svg("g", {}, sv);
      return { row: row, line: line, bx: bx, nm: nm, fig: fig, sv: sv, gT: gT, gS: gS, gX: gX, p: {}, s: {} };
    });
    function P(g, cls, extra) { var a = { "class": cls, d: "" }; for (var k in extra) a[k] = extra[k]; return svg("path", a, g); }
    rows.forEach(function (R, r) {
      var p = R.p, g = R.gT;
      p.grid = P(g, "grid"); p.ax = P(g, "ax");
      if (r === 0 || r >= 5) p.lv = P(g, "c-level");   // the levels of the symbols
      if (r === 0 || r === 6) {
        if (r === 6) p.ringI = P(g, "c-stem"), p.ringQ = P(g, "c-stem");
        p.stI = P(g, "c-ok c-thin"); p.stQ = P(g, "c-sig c-thin"); p.dI = P(g, "f-ok f-dot"); p.dQ = P(g, "f-sig f-dot"); p.fr = P(g, "c-strong c-thin");
      } else if (r === 1) {
        p.oI = P(g, "f-ok-soft"); p.oQ = P(g, "f-sig-bar"); p.xI = P(g, "c-ok c-thin"); p.xQ = P(g, "c-sig c-thin");
      } else if (r === 2) {
        p.own = P(g, "f-cloud"); p.env = P(g, "c-faint"); p.x = P(g, "c-strong c-thin");
      } else if (r === 3) {
        p.y = P(g, "c-noise c-thin"); p.x = P(g, "c-strong c-thin");
      } else if (r === 4) {
        p.wI = P(g, "f-ok-soft"); p.wQ = P(g, "f-sig-bar");   // the weights g(t - kT) of the followed sample
        p.rI = P(g, "c-faint"); p.rQ = P(g, "c-faint"); p.pI = P(g, "c-ok c-thin"); p.pQ = P(g, "c-sig c-thin");
      } else if (r === 5) {
        p.oI = P(g, "f-ok-soft"); p.oQ = P(g, "f-sig-bar"); p.mI = P(g, "c-ok"); p.mQ = P(g, "c-sig"); p.dI = P(g, "f-ok f-dot"); p.dQ = P(g, "f-sig f-dot");
      }
      p.kl = P(g, "c-mark");
      if (r >= 1 && r <= 5) {
        var q = R.s, h = R.gS;
        q.grid = P(h, "grid"); q.fl = P(h, "c-level");
        q.n0 = P(h, "c-noise c-thin", { "stroke-dasharray": "5 4" });
        if (r === 4) { q.pI = P(h, "c-ok c-thin"); q.pQ = P(h, "c-sig c-thin"); } else q.p = P(h, "c-strong c-thin");
      }
    });
    // the knobs sit on the blocks they act on
    var sF = knob(rows[2].bx, FC, 1, 6, 0.5, fc, "carrier frequency, in multiples of 1/T");
    var sN = knob(rows[3].bx, ESN0, 0, 21, 1, snr == null ? 21 : snr, "Es over N0 in decibels; the right end turns the noise off");
    // the words of the followed stage, with its buttons: placed under the row of that stage
    var call = el("div", "c6-chain-call");
    call.style.cssText = "display:none;margin:0.1rem 0.3rem 0.45rem;padding:0.5rem 0.75rem 0.6rem;border-left:3px solid var(--signal);border-radius:0 6px 6px 0;background:var(--sheet)";
    var callText = el("p", "cw-readout c6-chain-stage");
    callText.style.margin = "0";
    callText.setAttribute("aria-live", "polite");
    var callBtns = el("div");
    callBtns.style.cssText = "display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem";
    call.appendChild(callText); call.appendChild(callBtns);
    var bBack = btn("cw-btn", callBtns, "◂ back"), bNext = btn("cw-btn cw-primary", callBtns), bEnd = btn("cw-btn", callBtns, "end");
    var callCount = el("span");   // where the walk stands
    callCount.style.cssText = "align-self:center;margin-left:auto;color:var(--ink-3);font-size:0.8rem;white-space:nowrap";
    callBtns.appendChild(callCount);
    rowsWrap.appendChild(call);
    // the ear: blocks 2 to 6 can play their strip as a sound; the words of what is heard sit under that row
    var AC = window.AudioContext || window.webkitAudioContext, actx = null, ear = null;
    var EAR_NAME = [null, "x_I(t), the in-phase pulses", "x(t), the passband signal", "Y(t), the passband signal with the noise", "the in-phase product", "the in-phase output of the filter"];
    var bEar = rows.map(function (R, r) {
      if (!AC || r < 1 || r > 5) return null;
      var b = el("button", "cw-btn", "♪");
      b.type = "button";
      b.style.cssText = "float:right;margin:0 0 0.1rem 0.35rem;padding:0.22rem 0.5rem;font-size:0.74rem;line-height:1";
      b.title = "listen to this strip";
      b.setAttribute("aria-label", "listen to " + EAR_NAME[r]);
      b.setAttribute("aria-pressed", "false");
      R.bx.insertBefore(b, R.bx.firstChild);
      return b;
    });
    var earBox = el("div", "c6-chain-ear");
    earBox.style.cssText = "display:none;margin:0.1rem 0.3rem 0.45rem;padding:0.5rem 0.75rem 0.6rem;border-left:3px solid var(--ink-3);border-radius:0 6px 6px 0;background:var(--sheet)";
    var earText = el("p", "cw-readout c6-chain-heard");
    earText.style.margin = "0";
    earText.setAttribute("aria-live", "polite");
    var earBtns = el("div");
    earBtns.style.cssText = "display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem";
    earBox.appendChild(earText); earBox.appendChild(earBtns);
    var bEarStop = btn("cw-btn", earBtns, "■ stop the sound");
    rowsWrap.appendChild(earBox);
    // the ruler under the strips: the time, or the frequency
    var rulerRow = el("div");
    rulerRow.style.cssText = "display:flex;flex-wrap:wrap;gap:0 0.7rem;padding:0 0.3rem";
    var rulerCell = el("div"); rulerCell.style.cssText = "flex:1 1 11.5rem;min-width:0";
    var rulerFig = el("div", "cw-figure"); rulerFig.style.cssText = "flex:999 1 17rem;min-width:0";
    rulerRow.appendChild(rulerCell); rulerRow.appendChild(rulerFig); rowsWrap.appendChild(rulerRow);
    var rulerSv = svg("svg", { viewBox: "0 0 440 28", "aria-hidden": "true" }, rulerFig);

    // ---------- the plane, the numbers, the words ----------
    var pair = el("div", "cw-pair");
    pair.style.cssText = "margin-top:0.7rem;align-items:flex-start";
    var cfig = el("div", "cw-figure cw-side");
    var csv = svg("svg", { viewBox: "0 0 240 240", role: "img", "aria-label": "The samples y_k in the complex plane, around the points of the constellation." }, cfig);
    var cStat = svg("g", {}, csv), cP = {};
    cP.cloud = P(csv, "f-cloud"); cP.err = P(csv, "c-mark"); cP.tgt = P(csv, "c-sig c-thin"); cP.nw = P(csv, "f-sig f-dot"); cP.nwr = P(csv, "c-sig c-thin");
    var cLab = svg("g", {}, csv);   // the labels of the plane, over the samples
    var main = el("div", "cw-main");
    var stats = el("dl", "cw-stats");
    function stat(lbl) { var d = el("div"), dd = el("dd"); d.appendChild(el("dt", null, lbl)); d.appendChild(dd); stats.appendChild(d); return dd; }
    var stN = stat("samples"), stS = stat(ESN0), stE = stat(N02), stM = stat("measured: mean of <i>z</i><sub><i>k</i>," + I_ + "</sub><sup>2</sup>, <i>z</i><sub><i>k</i>," + Q_ + "</sub><sup>2</sup>");
    var read = el("p", "cw-readout");
    read.setAttribute("aria-live", "polite");
    main.appendChild(stats); main.appendChild(read);
    pair.appendChild(cfig); pair.appendChild(main); box.appendChild(pair);
    box.appendChild(el("p", "cw-note", "Here <i>T</i> = 1 and <i>g</i> is the root raised cosine with <i>α</i> = 1/2, cut to |<i>t</i>| ≤ 8<i>T</i>. " +
      "Its pulses are not causal: each begins before its symbol time. A real modem delays its output by about 8<i>T</i>; here all the strips share one time axis, as in the notes. " +
      "White noise has no values at single times: the strips draw it through an ideal low-pass filter on [−16/<i>T</i>, 16/<i>T</i>], on a grid of 32 points per <i>T</i>, " +
      "and the filters compute their integrals on the same grid. Strips 4 to 7 and the plane zoom out when the noise grows, so that the traces stay inside; " +
      "the dotted lines are the levels of the symbols. <i>E<sub>s</sub></i> is the mean of |" + AK + "|<sup>2</sup>: 2 for QPSK, 10 for 16-QAM. " +
      (AC ? "♪ plays a strip as a sound, at 400 symbols per second, so that 1/<i>T</i> is 400 Hz; all the strips share one volume, and the sound stops by itself after 45 seconds. " : "") +
      "Real carriers are much faster than 6/<i>T</i>; the sound modem of the notes is an exception, with " + FC + " = 10 kHz and 1/<i>T</i> = 9&nbsp;600 symbols per second."));
    root.appendChild(box);

    // ---------- state ----------
    var tNow = WV, playing = !REDUCED, follow = null, anim = null, spec = null, specKey = "", statsDirty = true, wantReveal = false;
    var stat0 = { n: 0, s: 0, k: 0 }, f = 1, cf = 1, layoutKey = "";
    newChain();

    function factor(w, nat) { return Math.round(Math.max(1, Math.min(1.9, nat / (w || nat) * 9.5 / 11)) * 20) / 20; }
    function T(parent, x, y, s, cls, anchor, fz) {
      var t = svg("text", { x: x, y: y, "class": cls || "tick", "text-anchor": anchor || "middle" }, parent);
      t.textContent = s;
      t.style.fontSize = ((cls === "lbl" ? 12 : cls === "lbl-i" ? 14 : 11) * fz).toFixed(1) + "px";
      return t;
    }
    function sub(parent, x, y, s, sb, cls, anchor, fz) {   // "f" with the subscript "c", and so on
      var t = T(parent, x, y, s, cls, anchor, fz), u = svg("tspan", { dy: (3 * fz).toFixed(1) }, t);
      u.textContent = sb; u.style.fontSize = (8.5 * fz).toFixed(1) + "px";
      return t;
    }
    // on a narrow screen the strips get taller, so that a strip keeps about the same height in pixels
    var hk = 1, HTk = HT, HSk = HS, LH = 48, LT = 56;
    function hfac(w) { return Math.round(clamp(440 / (w || 440), 1, 1.6) * 20) / 20; }
    function setHk(k) {
      hk = k;
      HTk = HT.map(function (h) { return Math.round(h * k); });
      HSk = HS.map(function (h) { return Math.round(h * k); });
      LH = Math.round(48 * k); LT = HTk[4] - LH;
    }
    function heights() { return view === "time" ? HTk : HSk; }
    function halo(t) { t.style.cssText += ";paint-order:stroke;stroke:var(--band);stroke-width:3px;stroke-linejoin:round"; return t; }

    // static parts: viewBoxes, lane labels, the ruler, the axes of the plane
    function layout() {
      var key = [view, f, cf, hk, ch.A, ch.fc, ch.N0].join("|");
      if (key === layoutKey) return;
      layoutKey = key;
      var Hh = heights();
      rows.forEach(function (R, r) {
        R.row.style.display = Hh[r] ? "flex" : "none";
        if (!Hh[r]) return;
        R.sv.setAttribute("viewBox", "0 0 440 " + Hh[r]);
        R.gT.style.display = view === "time" ? "" : "none";
        R.gS.style.display = view === "time" ? "none" : "";
      });
      clear(rulerSv);
      var fs = 11 * f, hR = Math.ceil(10 + fs);
      rulerSv.setAttribute("viewBox", "0 0 440 " + hR);
      svg("line", { x1: X0, x2: X1, y1: 1, y2: 1, "class": "ax" }, rulerSv);
      if (view === "time") {
        for (var m = 0; m <= WV; m++) {
          var x = X1 - (X1 - X0) * m / WV;
          svg("line", { x1: x, x2: x, y1: 1, y2: 5, "class": "ax" }, rulerSv);
          if (m % 2 === 0) T(rulerSv, x, 6 + fs, m ? "−" + m + "T" : "now", "tick", m === 0 ? "end" : m === WV ? "start" : "middle", f);
        }
      } else {
        var fm = fmax();
        for (var q = 0; q <= fm; q++) svg("line", { x1: XF(q), x2: XF(q), y1: 1, y2: 4, "class": "ax" }, rulerSv);
        T(rulerSv, XF(0), 6 + fs, "0", "tick", "start", f);
        sub(rulerSv, XF(ch.fc), 6 + fs, "f", "c", "tick", "middle", f);
        sub(rulerSv, XF(2 * ch.fc), 6 + fs, "2f", "c", "tick", "middle", f);
        T(rulerSv, XF(fm), 6 + fs, fm + "/T", "tick", "end", f);
      }
      // the plane
      clear(cStat); clear(cLab);
      var A = ch.A, sc = cscale(), Lv = A === 3 ? [-3, -1, 1, 3] : [-1, 1], cfs = 11 * cf, d = "";
      Lv.forEach(function (v) {
        svg("line", { x1: 120 + v * sc, x2: 120 + v * sc, y1: 6, y2: 234, "class": "grid" }, cStat);
        svg("line", { y1: 120 - v * sc, y2: 120 - v * sc, x1: 6, x2: 234, "class": "grid" }, cStat);
        // the values sit on the bottom and left edges, where no point of the constellation can reach them
        halo(T(cLab, 120 + v * sc, 236, v < 0 ? "−" + -v : String(v), "tick", "middle", cf));
        halo(T(cLab, 8, 120 - v * sc + 0.36 * cfs, v < 0 ? "−" + -v : String(v), "tick", "start", cf));
      });
      svg("line", { x1: 6, x2: 234, y1: 120, y2: 120, "class": "ax" }, cStat);
      svg("line", { y1: 6, y2: 234, x1: 120, x2: 120, "class": "ax" }, cStat);
      halo(T(cLab, 232, 120 - 6, "in-phase", "tick", "end", cf));
      halo(T(cLab, 126, 6 + cfs, "quadrature", "tick", "start", cf));
      Lv.forEach(function (u) { Lv.forEach(function (v) { d += dot(120 + u * sc, 120 - v * sc, 5); }); });
      P(cStat, "c-stem", { d: d });
    }
    // the half-range of strip r, in the units of the symbols: it grows with the noise, so that the trace stays inside.
    // On the wire (strips 4, 5) the noise has the standard deviation sigma of the grid; after the filter, sqrt(N0/2)
    function range(r) {
      var A = ch.A, sw = ch.sigma, sz = Math.sqrt(ch.N0 / 2);
      if (r === 3) return Math.max(RG[3] * A, 1.8 * A + 3 * sw);
      if (r === 4) return Math.max(RG[4] * A, 2 * A + 3.4 * sw);
      if (r === 5) return Math.max(RG[5] * A, 1.2 * A + 3 * sz);
      if (r === 6) return Math.max(RG[6] * A, A + 3 * sz);
      return RG[r] * A;
    }
    function cscale() { return 104 / (ch.A + Math.max(1.4, 3 * Math.sqrt(ch.N0 / 2))); }
    function fmax() { return Math.max(8, Math.ceil(2 * ch.fc + 2)); }
    function XF(q) { return X0 + (X1 - X0) * q / fmax(); }

    // ---------- the drawing ----------
    function yMap(r, lane) {
      var hh = r === 4 ? LH : HTk[r], top = r === 4 && lane ? LT : 0, mid = top + hh / 2, sc = (hh / 2 - 4) / range(r);
      return function (v) { var y = mid - v * sc; return y < top + 1 ? top + 1 : y > top + hh - 1 ? top + hh - 1 : y; };
    }
    function drawTime() {
      var t0 = tNow - WV, NP = 880, i, k, l, sg = ch.sigma, fcv = ch.fc;
      function X(t) { return X0 + (X1 - X0) * (t - t0) / WV; }
      var xs = new Float64Array(NP + 1), ts = new Float64Array(NP + 1), xi = new Float64Array(NP + 1), xq = new Float64Array(NP + 1),
        cc = new Float64Array(NP + 1), ss = new Float64Array(NP + 1), xp = new Float64Array(NP + 1), yy = new Float64Array(NP + 1);
      for (i = 0; i <= NP; i++) {
        var t = t0 + WV * i / NP, sI = 0, sQ = 0, l1 = Math.floor(t + SPAN);
        for (l = Math.ceil(t - SPAN); l <= l1; l++) {
          var gv = gAt(t - l);
          if (gv !== 0) { var a = ch.sym(l); sI += a[0] * gv; sQ += a[1] * gv; }
        }
        var tr = fcv * t; tr -= Math.floor(tr);
        var c = R2 * Math.cos(2 * Math.PI * tr), s = R2 * Math.sin(2 * Math.PI * tr);
        ts[i] = t; xs[i] = X0 + (X1 - X0) * i / NP; xi[i] = sI; xq[i] = sQ; cc[i] = c; ss[i] = s; xp[i] = sI * c - sQ * s;
        var z = 0;
        if (sg) { var u = t * FS, n0 = Math.floor(u), fr = u - n0; z = sg * (ch.u(n0) * (1 - fr) + ch.u(n0 + 1) * fr); }
        yy[i] = xp[i] + z;
      }
      function path(vals, Y, step, from, to) {
        var s = "", a = from || 0, b = to == null ? NP : to;
        for (i = a; i <= b; i += step || 1) s += (s ? "L" : "M") + f2(xs[i]) + " " + f2(Y(vals[i]));
        return s;
      }
      var kA = Math.ceil(t0 - 1e-9), kB = Math.floor(tNow + 1e-9), stage = follow ? follow.stage : 0, k0 = follow ? follow.k0 : null;
      rows.forEach(function (R, r) {
        var h = HTk[r], g = "";
        for (k = kA; k <= kB; k++) g += "M" + f2(X(k)) + " 0V" + h;
        R.p.grid.setAttribute("d", g);
        var Yr = yMap(r, 0);
        R.p.ax.setAttribute("d", r === 4 ? "M" + X0 + " " + f2(yMap(4, 0)(0)) + "H" + X1 + "M" + X0 + " " + f2(yMap(4, 1)(0)) + "H" + X1 : "M" + X0 + " " + f2(Yr(0)) + "H" + X1);
        R.p.kl.setAttribute("d", k0 != null && stage > r && k0 >= t0 && k0 <= tNow ? "M" + f2(X(k0)) + " 0V" + h : "");
        if (R.p.lv) {
          var lv = "";
          (ch.A === 3 ? [-3, -1, 1, 3] : [-1, 1]).forEach(function (v) { lv += "M" + X0 + " " + f2(Yr(v)) + "H" + X1; });
          R.p.lv.setAttribute("d", lv);
        }
      });
      var DX = (X1 - X0) / WV * 0.1;
      // 1. the symbols, 7. the samples
      [0, 6].forEach(function (r) {
        var Y = yMap(r), p = rows[r].p, a1 = "", a2 = "", d1 = "", d2 = "", r1 = "", r2 = "", fr = "";
        for (k = kA; k <= kB; k++) {
          var a = ch.sym(k), v = r === 0 ? a : ch.y(k), x = X(k), y0 = f2(Y(0));
          a1 += "M" + f2(x - DX) + " " + y0 + "V" + f2(Y(v[0]));
          a2 += "M" + f2(x + DX) + " " + y0 + "V" + f2(Y(v[1]));
          d1 += dot(x - DX, Y(v[0]), 3.2); d2 += dot(x + DX, Y(v[1]), 3.2);
          if (r === 6) { r1 += dot(x - DX, Y(a[0]), 4.5); r2 += dot(x + DX, Y(a[1]), 4.5); }
          if (k === k0 && stage > r) fr = dot(x - DX, Y(v[0]), 7) + dot(x + DX, Y(v[1]), 7);
        }
        p.stI.setAttribute("d", a1); p.stQ.setAttribute("d", a2); p.dI.setAttribute("d", d1); p.dQ.setAttribute("d", d2); p.fr.setAttribute("d", fr);
        if (r === 6) { p.ringI.setAttribute("d", r1); p.ringQ.setAttribute("d", r2); }
      });
      // 2. the pulses
      var Y1 = yMap(1), p1 = rows[1].p;
      p1.xI.setAttribute("d", path(xi, Y1, 2)); p1.xQ.setAttribute("d", path(xq, Y1, 2));
      // 3. the passband signal and its envelope
      var Y2 = yMap(2), p2 = rows[2].p, ev = new Float64Array(NP + 1);
      for (i = 0; i <= NP; i++) ev[i] = R2 * Math.sqrt(xi[i] * xi[i] + xq[i] * xq[i]);
      p2.x.setAttribute("d", path(xp, Y2));
      p2.env.setAttribute("d", path(ev, Y2, 2) + path(ev, function (v) { return Y2(-v); }, 2));
      // 4. the channel
      var Y3 = yMap(3), p3 = rows[3].p;
      p3.y.setAttribute("d", sg ? path(yy, Y3) : "");
      p3.x.setAttribute("d", path(xp, Y3));
      // 5. the products
      var YI = yMap(4, 0), YQ = yMap(4, 1), p4 = rows[4].p, pi = new Float64Array(NP + 1), pq = new Float64Array(NP + 1);
      for (i = 0; i <= NP; i++) { pi[i] = yy[i] * cc[i]; pq[i] = -yy[i] * ss[i]; }
      p4.pI.setAttribute("d", path(pi, YI)); p4.pQ.setAttribute("d", path(pq, YQ));
      p4.rI.setAttribute("d", path(xi, YI, 2)); p4.rQ.setAttribute("d", path(xq, YQ, 2));
      // 6. the outputs of the filters, on the grid
      var Y5 = yMap(5), p5 = rows[5].p, nA = Math.ceil(t0 * FS - 1e-6), nB = Math.floor(tNow * FS + 1e-6), mi = "", mq = "", n;
      for (n = nA; n <= nB; n++) {
        var kk = Math.floor(n / FS), b = ch.blk2(kk), ii = n - kk * FS, xx = f2(X(n / FS));
        mi += (mi ? "L" : "M") + xx + " " + f2(Y5(b.mIs[ii] + sg * b.mIu[ii]));
        mq += (mq ? "L" : "M") + xx + " " + f2(Y5(b.mQs[ii] + sg * b.mQu[ii]));
      }
      var e1 = "", e2 = "";
      for (k = kA; k <= kB; k++) { var yk = ch.y(k); e1 += dot(X(k), Y5(yk[0]), 3.2); e2 += dot(X(k), Y5(yk[1]), 3.2); }
      p5.mI.setAttribute("d", mi); p5.mQ.setAttribute("d", mq); p5.dI.setAttribute("d", e1); p5.dQ.setAttribute("d", e2);
      // the followed symbol: its own pulses, its passband pulse, the answer of the filter to it
      var oI = "", oQ = "", ow = "", fI = "", fQ = "", wI = "", wQ = "";
      if (follow) {
        var a0 = ch.sym(k0), i0 = -1, i1 = -1;
        for (i = 0; i <= NP; i++) if (Math.abs(ts[i] - k0) < SPAN) { if (i0 < 0) i0 = i; i1 = i; }
        if (i0 >= 0) {
          var gI = new Float64Array(NP + 1), gQ = new Float64Array(NP + 1), gp = new Float64Array(NP + 1);
          for (i = i0; i <= i1; i++) { var gg = gAt(ts[i] - k0); gI[i] = a0[0] * gg; gQ[i] = a0[1] * gg; gp[i] = gg * (a0[0] * cc[i] - a0[1] * ss[i]); }
          var close = function (Y) { return "L" + f2(xs[i1]) + " " + f2(Y(0)) + "L" + f2(xs[i0]) + " " + f2(Y(0)) + "Z"; };
          if (stage >= 2) { oI = path(gI, Y1, 1, i0, i1) + close(Y1); oQ = path(gQ, Y1, 1, i0, i1) + close(Y1); }
          if (stage >= 3) ow = path(gp, Y2, 1, i0, i1) + close(Y2);
          if (stage >= 6) {   // on the products: how much each time counts in the sample at kT, |g(t - kT)|
            var wt = new Float64Array(NP + 1), amp = 0.92 * range(4) / gAt(0);
            for (i = i0; i <= i1; i++) wt[i] = amp * Math.abs(gAt(ts[i] - k0));
            var lens = function (Y) {
              var s = "", q;
              for (q = i0; q <= i1; q += 2) s += (s ? "L" : "M") + f2(xs[q]) + " " + f2(Y(wt[q]));
              for (q -= 2; q >= i0; q -= 2) s += "L" + f2(xs[q]) + " " + f2(Y(-wt[q]));
              return s + "Z";
            };
            wI = lens(YI); wQ = lens(YQ);
          }
        }
        if (stage >= 6) {
          var s1 = "", s2 = "", nn0 = Math.max(nA, k0 * FS - 2 * NT), nn1 = Math.min(nB, k0 * FS + 2 * NT);
          for (n = nn0; n <= nn1; n++) {
            var vv = V[n - k0 * FS + 2 * NT], xx2 = f2(X(n / FS));
            s1 += (s1 ? "L" : "M") + xx2 + " " + f2(Y5(a0[0] * vv)); s2 += (s2 ? "L" : "M") + xx2 + " " + f2(Y5(a0[1] * vv));
          }
          if (s1) {
            var cl = "L" + f2(X(nn1 / FS)) + " " + f2(Y5(0)) + "L" + f2(X(nn0 / FS)) + " " + f2(Y5(0)) + "Z";
            fI = s1 + cl; fQ = s2 + cl;
          }
        }
      }
      p1.oI.setAttribute("d", oI); p1.oQ.setAttribute("d", oQ); p2.own.setAttribute("d", ow); p5.oI.setAttribute("d", fI); p5.oQ.setAttribute("d", fQ);
      p4.wI.setAttribute("d", wI); p4.wQ.setAttribute("d", wQ);
    }

    function computeSpec() {
      var kE = Math.floor(tNow), L = H * FS, sg = ch.sigma, names = ["xI", "xQ", "x", "Y", "dI", "dQ", "mI", "mQ"], A = {};
      names.forEach(function (nm) { A[nm] = new Float64Array(L); });
      for (var q = 0; q < H; q++) {
        var k = kE - H + 1 + q, b = ch.blk1(k), c = ch.blk2(k), o = q * FS;
        for (var i = 0; i < FS; i++) {
          A.xI[o + i] = b.xI[i]; A.xQ[o + i] = b.xQ[i]; A.x[o + i] = b.xP[i]; A.Y[o + i] = b.xP[i] + sg * b.U[i];
          A.dI[o + i] = b.dIs[i] + sg * b.dIu[i]; A.dQ[o + i] = b.dQs[i] + sg * b.dQu[i];
          A.mI[o + i] = c.mIs[i] + sg * c.mIu[i]; A.mQ[o + i] = c.mQs[i] + sg * c.mQu[i];
        }
      }
      var Pw = {};
      names.forEach(function (nm) { Pw[nm] = psd(A[nm]); });
      function avg(a, b) { var r = new Float64Array(a.length); for (var i = 0; i < a.length; i++) r[i] = (a[i] + b[i]) / 2; return r; }
      spec = { b: avg(Pw.xI, Pw.xQ), x: Pw.x, Y: Pw.Y, dI: Pw.dI, dQ: Pw.dQ, m: avg(Pw.mI, Pw.mQ) };
    }
    function drawSpec() {
      var key = gen + ":" + Math.floor(tNow);
      if (!spec || key !== specKey) { computeSpec(); specKey = key; }
      var fm = fmax(), nb = Math.round(fm * LSEG / FS), top = 10 * Math.log10(ch.Es / 2) + 6, span = 50;
      function YS(r, lane) {
        var hh = r === 4 ? LH : HSk[r], t0 = r === 4 && lane ? LT : 0;
        return function (db) { var y = t0 + 3 + (top - db) / span * (hh - 6); return y < t0 + 1 ? t0 + 1 : y > t0 + hh - 1 ? t0 + hh - 1 : y; };
      }
      function line(Pv, Y) {
        var s = "";
        for (var b = 0; b <= nb; b++) s += (b ? "L" : "M") + f2(XF(b * FS / LSEG)) + " " + f2(Y(10 * Math.log10(Pv[b] + 1e-30)));
        return s;
      }
      var n0db = ch.N0 ? 10 * Math.log10(ch.N0 / 2) : null;
      [1, 2, 3, 4, 5].forEach(function (r) {
        var q = rows[r].s, lanes = r === 4 ? [0, 1] : [0], g = "", fl = "", nz = "";
        lanes.forEach(function (ln) {
          var Y = YS(r, ln), y0 = Y(top + 20), y1 = Y(top - span + 1);
          for (var db = top - 10; db > top - span; db -= 10) g += "M" + X0 + " " + f2(Y(db)) + "H" + X1;
          fl += "M" + f2(XF(ch.fc)) + " " + f2(y0) + "V" + f2(y1) + "M" + f2(XF(2 * ch.fc)) + " " + f2(y0) + "V" + f2(y1);
          if (n0db != null && r >= 3) nz += "M" + X0 + " " + f2(Y(n0db)) + "H" + X1;
        });
        q.grid.setAttribute("d", g); q.fl.setAttribute("d", fl); q.n0.setAttribute("d", nz);
        if (r === 4) { q.pI.setAttribute("d", line(spec.dI, YS(4, 0))); q.pQ.setAttribute("d", line(spec.dQ, YS(4, 1))); }
        else q.p.setAttribute("d", line(r === 1 ? spec.b : r === 2 ? spec.x : r === 3 ? spec.Y : spec.m, YS(r, 0)));
      });
    }

    // the samples: running statistics since the last change, the plane
    function samples() {
      var kE = Math.floor(tNow), k;
      if (statsDirty) { stat0 = { n: 0, s: 0, k: kE - H }; statsDirty = false; }
      for (k = stat0.k + 1; k <= kE; k++) {
        var y = ch.y(k), a = ch.sym(k);
        stat0.n++; stat0.s += (y[0] - a[0]) * (y[0] - a[0]) + (y[1] - a[1]) * (y[1] - a[1]);
      }
      if (kE > stat0.k) ch.purge(kE - H - 2);
      stat0.k = Math.max(stat0.k, kE);
      var sc = cscale(), cl = "", k0 = follow ? follow.k0 : null, stage = follow ? follow.stage : 0;
      function CX(v) { return clamp(120 + v * sc, 3, 237); }
      function CY(v) { return clamp(120 - v * sc, 3, 237); }
      for (k = kE - H + 1; k <= kE; k++) {
        if (k === kE && !follow) continue;
        if (follow && k === k0 && stage >= 7) continue;
        var yy = ch.y(k);
        cl += dot(CX(yy[0]), CY(yy[1]), 2.3);
      }
      cP.cloud.setAttribute("d", cl);
      var nw = "", nwr = "", tg = "", er = "";
      if (follow) {
        var a0 = ch.sym(k0);
        tg = dot(120 + a0[0] * sc, 120 - a0[1] * sc, 8.5);
        if (stage >= 7) {
          var y0 = ch.y(k0);
          nw = dot(CX(y0[0]), CY(y0[1]), 3.8);
          er = "M" + f2(120 + a0[0] * sc) + " " + f2(120 - a0[1] * sc) + "L" + f2(CX(y0[0])) + " " + f2(CY(y0[1]));
        }
      } else {
        var yn = ch.y(kE);
        nw = dot(CX(yn[0]), CY(yn[1]), 3.8); nwr = dot(CX(yn[0]), CY(yn[1]), 7.5);
      }
      cP.nw.setAttribute("d", nw); cP.nwr.setAttribute("d", nwr); cP.tgt.setAttribute("d", tg); cP.err.setAttribute("d", er);
      setHTML(stN, String(stat0.n));
      setHTML(stS, snr == null ? "off" : snr + " dB");
      setHTML(stE, ch.N0 ? (ch.N0 / 2).toPrecision(3) : "0");
      setHTML(stM, (stat0.s / (2 * Math.max(1, stat0.n))).toFixed(ch.N0 && ch.N0 / 2 < 0.05 ? 4 : 3));
    }

    var PHI_I = "<i>φ</i><sub><i>k</i>," + I_ + "</sub>", PHI_Q = "<i>φ</i><sub><i>k</i>," + Q_ + "</sub>";
    function stageWords() {   // the words of the followed stage, shown under its row
      var noise = !!ch.N0;
      {
        var k0 = follow.k0, a = ch.sym(k0), y = ch.y(k0), s = follow.stage, x0 = 0;
        for (var l = k0 - SPAN; l <= k0 + SPAN; l++) x0 += ch.sym(l)[0] * gAt(k0 - l);
        var txt = [
          "<b>1. Symbols.</b> The followed symbol is " + AK + " = " + cplx(a[0], a[1]) + ": " + aKI + " = " + num(a[0], 0) + " goes to the in-phase branch, " +
            aKQ + " = " + num(a[1], 0) + " to the quadrature branch. A new symbol comes every <i>T</i>; its point is ringed in the plane.",
          "<b>2. Pulses <i>g</i>.</b> It starts the pulses " + aKI + "<i>g</i>(<i>t</i> − <i>kT</i>) and " + aKQ + "<i>g</i>(<i>t</i> − <i>kT</i>) (shaded). " +
            XI + "(<i>t</i>) adds the pulses of all the symbols. At <i>kT</i> it is " + num(x0, 2) + ", not " + num(a[0], 0) +
            ": the pulse <i>g</i> is neither 1 at 0 nor 0 at the other multiples of <i>T</i>.",
          "<b>3. Carrier.</b> Its passband pulse " + aKI + "<i>φ</i><sub><i>k</i>," + I_ + "</sub>(<i>t</i>) + " + aKQ + "<i>φ</i><sub><i>k</i>," + Q_ +
            "</sub>(<i>t</i>) (shaded) oscillates at " + FC + " = " + ch.fc + "/<i>T</i> inside ±√2|" + AK + "| |<i>g</i>(<i>t</i> − <i>kT</i>)|. <i>x</i>(<i>t</i>) adds the passband pulses of all the symbols; " +
            "the dashed lines are ±√2|" + XI + "(<i>t</i>) + j" + XQ + "(<i>t</i>)|.",
          noise ? "<b>4. Channel.</b> The channel adds the white noise <i>Z</i>(<i>t</i>) (orange) to all the pulses alike; <i>x</i>(<i>t</i>) is drawn over it. " +
            "On the wire the noise looks large: here it fills the frequencies up to 16/<i>T</i>, about ten times the band <i>W</i> = 1.5/<i>T</i> of the signal. " +
            "The strip zooms out to hold it, so <i>x</i>(<i>t</i>) looks smaller than on strip 3."
            : "<b>4. Channel.</b> The noise is off: <i>Y</i>(<i>t</i>) = <i>x</i>(<i>t</i>). Move " + ESN0 + " to add a white noise.",
          "<b>5. Down-conversion.</b> The product with " + COS + " is " + XI + "(<i>t</i>) (dashed) plus parts around 2" + FC + (noise ? ", plus noise" : "") +
            ". The quadrature branch, with " + SIN + ", gives " + XQ + "(<i>t</i>) in the same way.",
          "<b>6. Filter.</b> The filter <i>g</i>(−<i>t</i>) answers each pulse with the raised cosine <i>v</i> (shaded: its answer to the followed symbol), " +
            "which is 0 at every other multiple of <i>T</i>. It also removes the parts around 2" + FC + (noise ? " and the noise outside the band" : "") +
            ". Its output at <i>kT</i> is the integral of the product of strip 5, weighted by <i>g</i>(<i>t</i> − <i>kT</i>): the shading there shows how much each time counts.",
          "<b>7. Sampler.</b> At <i>kT</i>, " + YK + " = " + cplx(y[0], y[1], 2) + (noise ? ", so <i>z<sub>k</sub></i> = " + YK + " − " + AK + " = " +
            cplx(y[0] - a[0], y[1] - a[1], 2) + ": in the plane, " + YK + " lands near " + AK + " = " + cplx(a[0], a[1]) + "."
            : ": without noise, the sample is the symbol " + AK + " = " + cplx(a[0], a[1]) + ".") +
            " Blocks 5 to 7 have computed the inner products <i>y</i><sub><i>k</i>," + I_ + "</sub> = ⟨<i>Y</i>, " + PHI_I + "⟩ and <i>y</i><sub><i>k</i>," + Q_ +
            "</sub> = ⟨<i>Y</i>, " + PHI_Q + "⟩, for every <i>k</i> with one filter on each branch."
        ];
        return txt[s - 1];
      }
    }
    function words() {
      var noise = !!ch.N0;
      if (follow && view === "time") {
        var a = ch.sym(follow.k0), y = ch.y(follow.k0);
        return "In the plane, the ring marks the followed symbol " + AK + " = " + cplx(a[0], a[1]) +
          (follow.stage >= 7 ? "; the dot is its sample " + YK + " = " + cplx(y[0], y[1], 2) + "." : "; its sample arrives at stage 7.");
      }
      if (view === "spectrum") {
        return "Each strip shows the power spectral density of its signal, averaged over the last 96<i>T</i>. The pulses keep the baseband below <i>W</i>/2 = 0.75/<i>T</i>; " +
          "the carrier moves it around " + FC + (noise ? "; the white noise is flat, at " + N02 + ", over the band of the receiver, and here at all the frequencies shown" : "") +
          "; down-conversion brings the signal back to 0, with a copy around 2" + FC + "; the filter <i>g</i>(−<i>t</i>) keeps only the band" + (noise ? ", with the noise in it" : "") + ".";
      }
      return ("The newest time is at the right, and the strips share one time axis. Each symbol starts a pulse on each branch, the pulses ride on the carrier, and the channel adds the noise" + (noise ? "" : ", turned off for now") + ". " +
        "The receiver multiplies by the carrier again, filters with <i>g</i>(−<i>t</i>) and samples at every <i>kT</i>. " +
        (noise ? "Each sample lands near its symbol: " + YK + " = " + AK + " + <i>z<sub>k</sub></i>, a cloud in the plane." : "Without noise, every sample lands on its symbol.") +
        " Move the carrier on block 3: strips 3 to 5 change with " + FC + ", " + (noise ? "but the cloud keeps its size." : "but the samples stay on the symbols.") +
        " <i>Follow one symbol</i> walks through the seven stages" + (AC ? ", and ♪ on a block plays its strip as a sound." : "."));
    }

    function hz(q) { return Math.round(q * RATE) + " Hz"; }
    function earWords() {   // the words of the strip that plays, with its frequencies in hertz
      var noise = !!ch.N0, r = ear.r, c = ch.fc, lead = ", at 400 symbols per second (1/<i>T</i> = 400 Hz)", ratio = 16 * ch.N0 / ch.Es;
      var rs = ratio >= 10 ? String(Math.round(ratio)) : ratio.toPrecision(2);
      if (r === 1) return "<b>You hear " + XI + "(<i>t</i>)</b>" + lead + ". Its frequencies stay below <i>W</i>/2 = " + hz(0.75) +
        ": a low rumble, which small loudspeakers hardly play. Headphones help.";
      if (r === 2) return "<b>You hear <i>x</i>(<i>t</i>)</b>" + lead + ". The carrier moved the pulses around " + FC + " = " + hz(c) + ": the signal fills " +
        Math.round((c - 0.75) * RATE) + " to " + hz(c + 0.75) + ". With random symbols it sounds like a hiss around one pitch. Move " + FC + ": the pitch follows.";
      if (r === 3) return "<b>You hear <i>Y</i>(<i>t</i>)</b>" + lead + (noise ? ": the signal around " + hz(c) + ", and the white noise at all the frequencies up to " + hz(16) +
        " here. So the noise carries " + rs + " times the power of the signal. The filter <i>g</i>(−<i>t</i>) will keep only the frequencies of the pulse: listen to strip 6."
        : ". The noise is off: <i>Y</i>(<i>t</i>) = <i>x</i>(<i>t</i>). Move " + ESN0 + " to add the white noise, at all the frequencies up to " + hz(16) + " here.");
      if (r === 4) return "<b>You hear the in-phase product</b>" + lead + ". The multiplication by the carrier brings " + XI + "(<i>t</i>) back below " + hz(0.75) +
        " and leaves a copy around 2" + FC + " = " + hz(2 * c) + ", a higher hiss" + (noise ? ", under the noise." : ".");
      return "<b>You hear the in-phase output of the filter <i>g</i>(−<i>t</i>)</b>" + lead + ". Only the frequencies below " + hz(0.75) + " are left: the rumble of strip 2" +
        (noise ? ", with the little noise that shares its band. The hiss around 2" + FC + " and the rest of the noise are gone." : ". The hiss around 2" + FC + " is gone.");
    }

    var ctlKey = "", narrow = false;
    function setHTML(e, h) { if (e._h !== h) { e._h = h; e.innerHTML = h; } }
    function measure() {
      var a = rows[1].fig.getBoundingClientRect(), b = rows[1].bx.getBoundingClientRect();
      narrow = a.top >= b.bottom - 1;
    }
    function controls() {
      var key = [playing, follow ? follow.stage + "/" + follow.k0 : "", speed, view, M, ch.fc, snr, narrow, ear ? ear.r : ""].join("|");
      if (key === ctlKey) return;
      ctlKey = key;
      bPlay.innerHTML = playing ? "❚❚ pause" : "▶ play";
      bPlay.setAttribute("aria-label", playing ? "pause the animation" : "play the animation");
      bFollow.innerHTML = follow ? "■ stop following" : "follow one symbol ▸";   // the walk itself has its buttons under the stage
      bFollow.setAttribute("aria-pressed", follow ? "true" : "false");
      tSpeed.forEach(function (b, i) { b.setAttribute("aria-pressed", i === speed ? "true" : "false"); });
      tView.forEach(function (b, i) { b.setAttribute("aria-pressed", (i === 1) === (view === "spectrum") ? "true" : "false"); });
      tConst.forEach(function (b, i) { b.setAttribute("aria-pressed", (i === 1) === (M === 16) ? "true" : "false"); });
      sF.v.innerHTML = ch.fc + "/<i>T</i>";
      sN.v.textContent = snr == null ? "off" : snr + " dB";
      sN.r.setAttribute("aria-valuetext", snr == null ? "off: no noise" : snr + " decibels");
      setHTML(leg, view === "time" ? LEG_T : LEG_S);
      var showCall = !!follow && view === "time";
      if (showCall) {
        var Ra = rows[follow.stage - 1].row;
        if (call.previousSibling !== Ra) Ra.after(call);
        bNext.innerHTML = follow.stage < 7 ? "next stage ▸" : "next symbol ▸";
        bBack.disabled = follow.stage <= 1;
        callCount.textContent = "stage " + follow.stage + " of 7";
      }
      call.style.display = showCall ? "" : "none";
      if (ear) {   // under the row that plays, after the words of the walk when they sit there too
        var Rb = rows[ear.r].row, anchor = showCall && call.previousSibling === Rb ? call : Rb;
        if (earBox.previousSibling !== anchor) anchor.after(earBox);
      }
      earBox.style.display = ear ? "" : "none";
      bEar.forEach(function (b, r) {
        if (!b) return;
        var on = !!ear && ear.r === r;
        b.innerHTML = on ? "■" : "♪";
        b.className = on ? "cw-btn cw-primary" : "cw-btn";
        b.title = on ? "stop the sound" : "listen to this strip";
        b.style.padding = narrow ? "0.4rem 0.75rem" : "0.22rem 0.5rem";   // a larger target for a finger
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      rows.forEach(function (R, r) {
        var on = follow && view === "time" && follow.stage === r + 1, dim = follow && view === "time" && follow.stage < r + 1;
        R.row.style.backgroundColor = on ? "var(--signal-soft)" : "";
        R.row.style.opacity = dim ? "0.35" : "";
        R.bx.style.borderColor = on ? "var(--signal)" : "";
        R.nm.style.background = on ? "var(--signal)" : "";
        R.nm.style.color = on ? "var(--on-accent)" : "";
        R.line.style.display = narrow ? "none" : "";
      });
      rulerCell.style.display = narrow ? "none" : "";
    }

    function draw() {
      var w = rows[1].fig.clientWidth, k2 = hfac(w);
      f = factor(w, 440); cf = factor(cfig.clientWidth, 240);
      if (k2 !== hk) setHk(k2);
      var lk = layoutKey;
      layout();
      if (lk !== layoutKey) measure();
      if (view === "time") drawTime(); else drawSpec();
      samples();
      setHTML(read, words());
      if (follow && view === "time") setHTML(callText, stageWords());
      if (ear) setHTML(earText, earWords());
      controls();
      if (wantReveal) { wantReveal = false; reveal(); }
    }
    function reveal() {   // after a click on back or next: keep the row of the stage and its words on the screen
      if (!follow || view !== "time") return;
      var a = rows[follow.stage - 1].row.getBoundingClientRect(), b = call.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight, top = Math.min(a.top, b.top), bot = Math.max(a.bottom, b.bottom), d = 0;
      if (top < 64) d = top - 64; else if (bot > vh - 12) d = Math.min(bot - vh + 12, top - 64);
      if (Math.abs(d) > 1) window.scrollBy({ top: d, left: 0, behavior: REDUCED ? "auto" : "smooth" });
    }

    // ---------- time ----------
    var raf = 0, last = null, lastDraw = -1e9, pending = false, visible = true, acc = 0;
    function frame(ts) {
      raf = 0;
      var dt = last == null ? 0 : Math.min(0.1, (ts - last) / 1000);
      last = ts;
      if (playing) {
        if (REDUCED) { acc += SPEEDS[speed] * dt; if (acc >= 1) { acc -= 1; tNow = Math.floor(tNow) + 1; pending = true; } }
        else { tNow += SPEEDS[speed] * dt; pending = true; }
      }
      if (anim) {
        if (anim.s == null) anim.s = ts;
        var u = Math.min(1, (ts - anim.s) / anim.dur), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
        tNow = anim.from + (anim.to - anim.from) * e; pending = true;
        if (u >= 1) anim = null;
      }
      if (pending && (ts - lastDraw >= 30 || !playing)) { pending = false; lastDraw = ts; draw(); }
      if (visible && (playing || anim || pending)) raf = requestAnimationFrame(frame);
      else last = null;
    }
    function kick() { pending = true; if (!raf && visible) raf = requestAnimationFrame(frame); }
    function goTo(t) {
      if (REDUCED || Math.abs(t - tNow) < 1e-9) { tNow = t; anim = null; kick(); }
      else { anim = { from: tNow, to: t, s: null, dur: 450 }; kick(); }
    }

    // ---------- the sound: chunks of EAR_CH symbols, scheduled a little ahead, made with the knobs as they stand ----------
    var EAR_CH = 48, EAR_MAX = 45, SR = FS * RATE;
    function earBuffer(data) {   // one chunk as a buffer at the rate of the context
      var rate = actx.sampleRate, d = data;
      if (rate !== SR) { d = resample(data, ear.tail, ear.nOut); ear.tail = data.slice(data.length - 2 * LA); }
      var b = actx.createBuffer(1, d.length, rate);
      b.getChannelData(0).set(d);
      return b;
    }
    function earGrid(t) { var sr = actx.sampleRate; return Math.ceil(t * sr) / sr; }   // on a sample of the context: the chunks then join exactly
    function earStop() {
      if (!ear) return;
      clearInterval(ear.timer);
      var o = ear.out;
      try { o.gain.setTargetAtTime(0, actx.currentTime, 0.012); } catch (e) { /* the context is closed */ }
      setTimeout(function () { try { o.disconnect(); } catch (e) { /* already gone */ } }, 400);
      ear = null; kick();
    }
    function earPump() {
      if (!ear) return;
      var now = actx.currentTime;
      if (now - ear.t0 > EAR_MAX || !visible || document.hidden) { earStop(); return; }
      if (ear.base + ear.n * ear.dt < now + 0.02) { ear.base = earGrid(now + 0.05); ear.n = 0; }   // fell behind: start again from now
      while (ear.base + ear.n * ear.dt < now + 0.32) {
        var key = M + "|" + fc;
        if (key !== ear.key) { ear.ach = new Chain(seed + 101, M, fc); ear.key = key; ear.k = 0; ear.fresh = true; }
        ear.ach.setNoise(snr);
        var data = tone(ear.ach, ear.r, ear.k, EAR_CH, new Float32Array(EAR_CH * FS)), m = Math.round(0.004 * SR), i;
        if (ear.fresh) { for (i = 0; i < m; i++) data[i] *= i / m; ear.fresh = false; }
        ear.k += EAR_CH; ear.ach.purge(ear.k);
        var src = actx.createBufferSource();
        src.buffer = earBuffer(data); src.connect(ear.out); src.start(ear.base + ear.n * ear.dt);
        ear.n++;
      }
    }
    function earStart(r) {
      if (!actx) {   // at the rate of the grid when the browser allows it; at another rate the chunks are resampled here
        try { actx = new AC({ sampleRate: SR }); } catch (e) { try { actx = new AC(); } catch (e2) { actx = null; } }
      }
      if (!actx) return;
      if (actx.state === "suspended" && actx.resume) actx.resume();
      earStop();
      var out = actx.createGain();
      out.gain.value = 1; out.connect(actx.destination);
      var nOut = Math.round(EAR_CH / RATE * actx.sampleRate);   // a chunk in samples of the context: 1536 at the rate of the grid
      ear = { r: r, out: out, ach: null, key: "", k: 0, n: 0, nOut: nOut, dt: nOut / actx.sampleRate, tail: new Float32Array(2 * LA),
        base: earGrid(actx.currentTime + 0.06), t0: actx.currentTime, fresh: true, timer: 0 };
      ear.timer = setInterval(earPump, 70);
      earPump(); kick();
    }
    bEar.forEach(function (b, r) { if (b) b.addEventListener("click", function () { if (ear && ear.r === r) earStop(); else earStart(r); }); });
    bEarStop.addEventListener("click", earStop);
    document.addEventListener("visibilitychange", function () { if (document.hidden) earStop(); });

    bPlay.addEventListener("click", function () {
      if (playing) playing = false;
      else { follow = null; anim = null; playing = true; last = null; acc = 0; }
      kick();
    });
    function step(dir) {   // start the walk, or go one stage on or back
      playing = false;
      if (view !== "time") { view = "time"; }
      wantReveal = true;
      if (!follow) { var k0 = Math.round(tNow - 0.45 * WV); follow = { k0: k0, stage: 1 }; goTo(k0 + 0.45 * WV); return; }
      if (dir < 0) { if (follow.stage > 1) follow.stage--; kick(); return; }
      if (follow.stage < 7) follow.stage++;
      else { follow.k0++; follow.stage = 1; goTo(follow.k0 + 0.45 * WV); return; }
      kick();
    }
    bFollow.addEventListener("click", function () { if (follow) { follow = null; kick(); } else step(1); });
    bNext.addEventListener("click", function () { step(1); });
    bBack.addEventListener("click", function () { step(-1); });
    bEnd.addEventListener("click", function () { follow = null; kick(); });
    tSpeed.forEach(function (b, i) { b.addEventListener("click", function () { speed = i; kick(); }); });
    tView.forEach(function (b, i) { b.addEventListener("click", function () { view = i ? "spectrum" : "time"; if (i) follow = null; kick(); }); });
    tConst.forEach(function (b, i) { b.addEventListener("click", function () { var m = i ? 16 : 4; if (m !== M) { M = m; newChain(); } kick(); }); });
    sF.r.addEventListener("input", function () { var v = Math.round(parseFloat(sF.r.value) * 2) / 2; if (v !== fc) { fc = v; newChain(); } kick(); });
    sN.r.addEventListener("input", function () {
      var v = parseInt(sN.r.value, 10), s = v >= 21 ? null : v;
      if (s !== snr) { snr = s; ch.setNoise(snr); gen++; statsDirty = true; }
      kick();
    });

    draw();
    if (window.IntersectionObserver) new IntersectionObserver(function (es) {
      visible = es[es.length - 1].isIntersecting;
      if (visible && (playing || pending || anim)) kick();
    }).observe(box);
    if (window.ResizeObserver) new ResizeObserver(function () {
      measure();
      var w = rows[1].fig.clientWidth;
      if (factor(w, 440) !== f || hfac(w) !== hk || factor(cfig.clientWidth, 240) !== cf) kick(); else controls();
    }).observe(box);
    if (playing) kick();
  }

  function init() { document.querySelectorAll('[data-widget="' + NAME + '"]').forEach(build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
