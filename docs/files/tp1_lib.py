"""Communication Theory 2026, TP1: the pictures of a space probe.

Everything that is given to the students: the probe (encoders and channel), the Hamming code of
Lecture 2, the trellis of a convolutional code, a fast Viterbi decoder for the measurements,
and the display functions.

Conventions of the course:
  bits are 0 and 1; the bit x is sent as the level (-1)^x sqrt(Es) in Gaussian noise of variance N0/2
  LLR  L = ln p(y|0) / p(y|1) = 4 sqrt(Es) y / N0, so L > 0 favours 0 and the hard decision is (L < 0)
  ML decoding minimises the cost (1.6): the sum of |L_i| over the positions where x_i contradicts the hard decision
  convolutional codes: state s_l = (u_l, u_{l-1}, ...), newest bit first, as in the notes of Lecture 3;
  as an integer, the newest bit is the most significant one (for the (7,5)₈ code: 0 = 00, 1 = 01, 2 = 10, 3 = 11)
"""
import base64
import math
import time
import zlib

import numpy as np

try:
    import tp1_data as _data
except ImportError:                                    # the library still works for send() without the pictures
    _data = None

# ---------------------------------------------------------------------------
# The mission
# ---------------------------------------------------------------------------

LEVELS = {'jupiter': 6.0, 'saturn': 4.0, 'neptune': 3.0, 'beyond': 1.5}     # Eb/N0 in dB
ROWS, COLS = 192, 192                                   # the pictures: 192 x 192 pixels, 8 bits per pixel
KBITS = 8 * COLS                                        # one row of the picture = one frame of 1536 bits
CODES = ('none', 'hamming', 'conv75', 'conv171', 'ldpc')
GENS = {'conv75': ((0o7, 0o5), 3), 'conv171': ((0o171, 0o133), 7)}

MAGENTA, INK, GREY = '#86144F', '#1C1722', '#706A7F'


def Q(x):
    """Tail of the Gaussian law: P(N(0,1) > x)."""
    return 0.5 * math.erfc(x / math.sqrt(2))


def _picture(level):
    if _data is None:
        raise RuntimeError('tp1_data.py is missing: put it next to tp1_lib.py')
    raw = np.frombuffer(base64.b64decode(_data.PICTURES[level]), dtype=np.uint8)
    mask = np.random.default_rng(_data.KEY).integers(0, 256, raw.size, dtype=np.uint8)
    return np.frombuffer(zlib.decompress((raw ^ mask).tobytes()), dtype=np.uint8).reshape(ROWS, COLS)


def to_bits(picture):
    """Picture (rows x cols, values 0..255) -> bits, one row of 8 * cols bits per row of the picture."""
    p = np.asarray(picture, dtype=np.uint8)
    return np.unpackbits(p[:, :, None], axis=2).reshape(p.shape[0], -1)


def to_picture(bits, cols=None):
    """Bits (any shape, rows * cols * 8 of them) -> picture."""
    b = np.asarray(bits).astype(np.uint8).ravel()
    cols = cols or COLS
    return np.packbits(b.reshape(-1, cols, 8), axis=2).reshape(-1, cols)


def _frames(u, code):
    """Message bits (rows, k) -> coded bits, one frame per row (ldpc: frames of 3 rows)."""
    if code == 'none':
        return u
    if code == 'hamming':
        return hamming_encode(u)
    if code in GENS:
        return conv_encode(u, *GENS[code])
    if code == 'ldpc':
        return ldpc_encode(u.reshape(-1, LDPC_K))
    raise ValueError('code must be one of %s' % (CODES,))


def send(picture, code='none', ebn0_dB=6.0, seed=None):
    """The probe: encode the picture with `code` and send it at the given Eb/N0.

    Returns the recording: the LLR of every coded bit, one frame per row.
    The energy per information bit is the same for every code: Es = R Eb, with R the rate of the code.
    """
    u = to_bits(picture)
    x = _frames(u, code)
    rate = u.size / x.size
    rng = np.random.default_rng(seed)
    return gauss_llr(x, ebn0_dB + 10 * math.log10(rate), rng)


def receive(level, code='none'):
    """The recording of one picture of the mission: LLRs, one frame per row.

    level: 'jupiter' (6 dB), 'saturn' (4 dB), 'neptune' (3 dB) or 'beyond' (1.5 dB)
    code:  'none', 'hamming', 'conv75', 'conv171' or 'ldpc'
    """
    seed = [sorted(LEVELS).index(level), CODES.index(code), 2026]
    return send(_picture(level), code, LEVELS[level], seed)


def _done(bits):
    if bits is Ellipsis or np.size(bits) == 0:
        raise ValueError('nothing to show yet: complete the TODO above this cell (a "..." is still there)')


def wrong_bits(level, bits):
    """Number of wrong bits in a decoded picture of the mission."""
    _done(bits)
    ref = to_bits(_picture(level))
    b = np.asarray(bits).astype(np.uint8).reshape(ref.shape)
    return int((b != ref).sum())


def error_map(level, bits):
    """Picture-sized map of the mistakes: for each pixel, the number of wrong bits (0 to 8)."""
    ref = to_bits(_picture(level))
    b = np.asarray(bits).astype(np.uint8).reshape(ref.shape)
    return (b != ref).reshape(ROWS, COLS, 8).sum(axis=2)


def error_bursts(level, bits, gap=8):
    """Lengths, in bits, of the bursts of wrong bits (wrong bits less than `gap` bits apart are one burst)."""
    ref = to_bits(_picture(level))
    b = np.asarray(bits).astype(np.uint8).reshape(ref.shape)
    out = []
    for row in (b != ref):
        pos = np.flatnonzero(row)
        if len(pos) == 0:
            continue
        start = prev = pos[0]
        for p in pos[1:]:
            if p - prev >= gap:
                out.append(int(prev - start + 1))
                start = p
            prev = p
        out.append(int(prev - start + 1))
    return out


def show(level, results, errors=False):
    """Show decoded pictures side by side. results: {'title': bits, ...}. errors=True shows where the wrong bits are."""
    import matplotlib.pyplot as plt
    for bits in results.values():
        _done(bits)
    n = len(results)
    fig, axes = plt.subplots(1, n, figsize=(3.6 * n, 4.0), squeeze=False)
    for ax, (title, bits) in zip(axes[0], results.items()):
        if errors:
            ax.imshow(error_map(level, bits) > 0, cmap='gray_r', vmin=0, vmax=1, interpolation='nearest')
        else:
            ax.imshow(to_picture(bits), cmap='gray', vmin=0, vmax=255, interpolation='nearest')
        ax.set_xticks([]); ax.set_yticks([])
        ax.set_title(title, fontsize=11, color=INK)
        if level in LEVELS and _data is not None:
            ax.set_xlabel('%d wrong bits' % wrong_bits(level, bits), fontsize=10, color=GREY)
        for s in ax.spines.values():
            s.set_color(GREY)
    if level in LEVELS:
        fig.suptitle('%s, Eb/N0 = %g dB' % (level.capitalize(), LEVELS[level]), fontsize=12, color=MAGENTA, fontweight='bold')
    fig.tight_layout()
    plt.show()


def mission_report(**decoded):
    """mission_report(jupiter=bits, saturn=bits, neptune=bits): the line to hand in at the end of the session."""
    limits = {'jupiter': 300, 'saturn': 500, 'neptune': 300, 'beyond': 100}
    ok = True
    parts = []
    for level in ('jupiter', 'saturn', 'neptune', 'beyond'):
        if level not in decoded:
            if level != 'beyond':
                ok = False
                print('%-8s  no picture yet' % level)
            continue
        n = wrong_bits(level, decoded[level])
        good = n < limits[level]
        ok = ok and (good or level == 'beyond')
        parts.append('%s%d' % (level[0].upper(), n))
        print('%-8s  %6d wrong bits of %d   %s' % (level, n, ROWS * KBITS, 'received' if good else 'not yet (fewer than %d needed)' % limits[level]))
    print('TP1 mission report: %s  %s' % (' '.join(parts), 'MISSION COMPLETE' if ok else 'not complete'))


# ---------------------------------------------------------------------------
# The channel
# ---------------------------------------------------------------------------

def gauss_llr(x, EsN0_dB, rng):
    """Send the bits x as (-1)^x sqrt(Es) in Gaussian noise of variance N0/2 (Es = 1) and return L = 4 y / N0."""
    N0 = 10 ** (-EsN0_dB / 10)
    y = (1.0 - 2.0 * x) + rng.normal(0.0, math.sqrt(N0 / 2), np.shape(x))
    return 4 * y / N0


# ---------------------------------------------------------------------------
# The (7,4) Hamming code of Lecture 2: G = [I A], H = [A^T I]
# ---------------------------------------------------------------------------

A74 = np.array([[1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]], dtype=np.uint8)
G74 = np.hstack([np.eye(4, dtype=np.uint8), A74])
H74 = np.hstack([A74.T, np.eye(3, dtype=np.uint8)])
U16 = np.array([[(v >> (3 - i)) & 1 for i in range(4)] for v in range(16)], dtype=np.uint8)
C16 = (U16 @ G74 % 2).astype(np.uint8)                  # the 16 codewords, one per row; the message is the first 4 bits


def hamming_encode(u):
    """Message bits (rows, 4 m) -> coded bits (rows, 7 m)."""
    u = np.atleast_2d(u)
    return (u.reshape(u.shape[0], -1, 4) @ G74 % 2).astype(np.uint8).reshape(u.shape[0], -1)


def hamming_syndrome_decode(L):
    """The decoder of TD1: hard decisions, then flip the position that the syndrome points to."""
    L = np.atleast_2d(L)
    y = (L < 0).astype(np.uint8).reshape(-1, 7)
    s = (y @ H74.T % 2) @ np.array([4, 2, 1])
    position = np.full(8, -1)
    position[H74.T @ np.array([4, 2, 1])] = np.arange(7)
    r = np.flatnonzero(s)
    y[r, position[s[r]]] ^= 1
    return y[:, :4].reshape(L.shape[0], -1)


def hamming_decode_blocks(L, block_decoder):
    """Cut the LLRs into blocks of 7, give each block to block_decoder(L7) -> 4 message bits, and put the bits back in rows."""
    L = np.atleast_2d(L)
    blocks = L.reshape(-1, 7)
    out = np.zeros((len(blocks), 4), dtype=np.uint8)
    for i, L7 in enumerate(blocks):
        out[i] = block_decoder(L7)
    return out.reshape(L.shape[0], -1)


def hamming_ml_fast(L):
    """Soft ML for the Hamming code, all blocks at once (the same rule as part A, for the measurements of part D)."""
    L = np.atleast_2d(L)
    B = L.reshape(-1, 7)
    yhat = B < 0
    cost = (np.abs(B)[:, None, :] * (C16[None, :, :] != yhat[:, None, :])).sum(axis=2)
    return U16[np.argmin(cost, axis=1)].reshape(L.shape[0], -1)


# ---------------------------------------------------------------------------
# Convolutional codes of rate 1/2, generators in octal, K - 1 zeros of tail
# ---------------------------------------------------------------------------

def _taps(g, K):
    return [(g >> (K - 1 - i)) & 1 for i in range(K)]         # taps on u_l, u_{l-1}, ..., u_{l-K+1}


def trellis(gens=(0o7, 0o5), K=3):
    """The trellis section of the code.

    nxt[s][b] = the state reached from the state s with the input bit b
    out[s][b] = the two coded bits (x1, x2) on that branch
    States are integers; written in binary, the newest bit is on the left: s = (u_l, u_{l-1}, ...).
    """
    S = 1 << (K - 1)
    tp = [_taps(g, K) for g in gens]
    nxt = [[0, 0] for _ in range(S)]
    out = [[None, None] for _ in range(S)]
    for s in range(S):
        past = [(s >> (K - 2 - i)) & 1 for i in range(K - 1)]
        for b in (0, 1):
            reg = [b] + past
            nxt[s][b] = (b << (K - 2)) | (s >> 1)
            out[s][b] = tuple(sum(r & a for r, a in zip(reg, t)) & 1 for t in tp)
    return nxt, out


def state_name(s, K=3):
    return format(s, '0%db' % (K - 1))


def conv_encode(u, gens=(0o7, 0o5), K=3):
    """Message bits (rows, k) -> coded bits (rows, 2 (k + K - 1)): each row is one terminated frame."""
    u = np.atleast_2d(np.asarray(u, dtype=np.uint8))
    B, k = u.shape
    pad = np.zeros((B, K - 1), np.uint8)
    up = np.concatenate([pad, u, pad], axis=1)
    T = k + K - 1
    x = np.zeros((B, T, len(gens)), np.uint8)
    for j, g in enumerate(gens):
        for i, a in enumerate(_taps(g, K)):
            if a:
                x[:, :, j] ^= up[:, K - 1 - i: K - 1 - i + T]
    return x.reshape(B, -1)


def fast_viterbi(L, gens=(0o7, 0o5), K=3):
    """The Viterbi algorithm of part B, written with arrays so that all the frames are decoded together.

    L: (frames, 2 T) LLRs of terminated frames. Returns the message bits, (frames, T - K + 1).
    """
    L = np.atleast_2d(np.asarray(L, dtype=float))
    B = L.shape[0]
    L = np.clip(L, -1e6, 1e6).reshape(B, -1, 2)
    T = L.shape[1]
    nxt, out = trellis(gens, K)
    S = len(nxt)
    pred = np.zeros((S, 2), dtype=int)                  # the two states that lead to each state
    pin = np.zeros((S, 2), dtype=int)                   # and the input bit on each of these branches
    pout = np.zeros((S, 2, 2), dtype=np.uint8)
    count = [0] * S
    for s in range(S):
        for b in (0, 1):
            d = nxt[s][b]
            pred[d, count[d]], pin[d, count[d]], pout[d, count[d]] = s, b, out[s][b]
            count[d] += 1
    cost1 = np.maximum(L, 0.0)                          # cost (1.6) of a coded bit 1: |L| if the hard decision is 0
    cost0 = np.maximum(-L, 0.0)                         # cost of a coded bit 0
    G = np.full((B, S), np.inf)
    G[:, 0] = 0.0
    choice = np.zeros((T, B, S), dtype=np.uint8)
    for l in range(T):
        mu = np.zeros((B, S, 2))
        for j in range(2):
            mu += np.where(pout[None, :, :, j] == 1, cost1[:, l, j][:, None, None], cost0[:, l, j][:, None, None])
        cand = G[:, pred] + mu                          # add
        choice[l] = np.argmin(cand, axis=2)             # compare
        G = np.min(cand, axis=2)                        # select
    s = np.zeros(B, dtype=int)
    bits = np.zeros((B, T), dtype=np.uint8)
    rows = np.arange(B)
    for l in range(T - 1, -1, -1):                      # trace back from the state 0
        c = choice[l, rows, s]
        bits[:, l] = pin[s, c]
        s = pred[s, c]
    return bits[:, : T - (K - 1)]


def puncture_mask(n, pattern=(1, 1, 0, 1)):
    """Which of the n coded bits are sent when the pattern is repeated (1 = sent)."""
    return np.resize(np.asarray(pattern, dtype=bool), n)


# ---------------------------------------------------------------------------
# Checks of the students' functions
# ---------------------------------------------------------------------------

EXAMPLE_Y = [1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1]         # Section 3.5 of the notes: u = 1011, two bits flipped
EXAMPLE_L = [1.0 - 2.0 * y for y in EXAMPLE_Y]
NOTES_ORDER = [0, 2, 1, 3]                               # the notes list the states as 00, 10, 01, 11


def print_costs(table, K=3):
    """Print the survivor costs Gamma_l(s), one line per time l, states in the order of the notes."""
    S = 1 << (K - 1)
    order = NOTES_ORDER if K == 3 else list(range(S))
    print('time  ' + '  '.join('%5s' % state_name(s, K) for s in order))
    for l, G in enumerate(table):
        print('%4d  ' % l + '  '.join('%5s' % ('-' if G[s] == float('inf') else '%g' % G[s]) for s in order))


def check_hamming_ml(block_decoder):
    """Check the soft ML decoder of one Hamming block against all the 16 costs."""
    rng = np.random.default_rng(7)
    try:
        for _ in range(300):
            L7 = rng.normal(1.0, 1.5, 7) * 3
            got = np.asarray(block_decoder(L7)).astype(int).ravel()
            want = hamming_ml_fast(L7)[0]
            if got.shape != (4,) or (got != want).any():
                print('NOT YET: for L =', np.round(L7, 1), 'the ML message is', want, 'and the function returns', got)
                return False
    except Exception as e:                               # noqa: BLE001
        print('NOT YET: the function stops with %s: %s' % (type(e).__name__, e))
        return False
    print('OK: the function returns the ML message on 300 random blocks')
    return True


def check_viterbi(viterbi):
    """Check a Viterbi decoder viterbi(L, gens, K) -> message bits: worked example of the notes, then random frames."""
    try:
        got = [int(b) for b in viterbi(EXAMPLE_L, (0o7, 0o5), 3)]
        if got != [1, 0, 1, 1]:
            print('NOT YET: on the worked example of Section 3.5 the function returns', got, 'and the notes find [1, 0, 1, 1]')
            return False
        print('OK: worked example of Section 3.5, message 1011')
        rng = np.random.default_rng(11)
        for gens, K in (((0o7, 0o5), 3), ((0o171, 0o133), 7)):
            for _ in range(8):
                u = rng.integers(0, 2, (1, 40), dtype=np.uint8)
                L = gauss_llr(conv_encode(u, gens, K), 0.0, rng)
                got = np.asarray(viterbi(L[0], gens, K)).astype(int)
                want = fast_viterbi(L, gens, K)[0]
                if got.shape != want.shape or (got != want).any():
                    print('NOT YET: a noisy frame of the (%o,%o) code is not decoded as ML decodes it' % gens)
                    return False
            print('OK: 8 noisy frames of the (%o,%o) code' % gens)
    except Exception as e:                               # noqa: BLE001
        print('NOT YET: the function stops with %s: %s' % (type(e).__name__, e))
        return False
    return True


# ---------------------------------------------------------------------------
# Part D: error rates
# ---------------------------------------------------------------------------

DECODERS = {
    'no code': ('none', lambda L: (L < 0).astype(np.uint8)),
    'Hamming, hard decisions': ('hamming', hamming_syndrome_decode),
    'Hamming, soft ML': ('hamming', hamming_ml_fast),
    '(7,5)₈, hard decisions': ('conv75', lambda L: fast_viterbi(np.sign(L), *GENS['conv75'])),
    '(7,5)₈, LLRs': ('conv75', lambda L: fast_viterbi(L, *GENS['conv75'])),
    '(171,133)₈, LLRs': ('conv171', lambda L: fast_viterbi(L, *GENS['conv171'])),
}


GRID = tuple(np.arange(0, 9.01, 0.5))                  # Eb/N0 in dB for the measurements of part D


def error_rate(name, ebn0_dB, frames=300, k=1024, seed=0, decoder=None, code=None):
    """Share of wrong message bits of one decoder at one Eb/N0, on random frames of k bits.

    name: a key of DECODERS, or any label together with code= and decoder= (a function LLRs -> message bits).
    """
    if decoder is None:
        code, decoder = DECODERS[name]
    rng = np.random.default_rng([seed, int(round(ebn0_dB * 100)) + 1000])
    u = rng.integers(0, 2, (frames, k), dtype=np.uint8)
    x = _frames(u, code)
    L = gauss_llr(x, ebn0_dB + 10 * math.log10(u.size / x.size), rng)
    return float((np.asarray(decoder(L)).reshape(u.shape) != u).mean())


def measure(names=None, grid=GRID, frames=500, verbose=True):
    """Error rate of each decoder on the grid of Eb/N0 (dB). Returns {name: list of error rates}."""
    names = list(names or DECODERS)
    curves = {}
    for name in names:
        t0 = time.time()
        rates = []
        for e in grid:
            if len(rates) >= 2 and rates[-1] == 0 and rates[-2] == 0:
                rates.append(0.0)                      # no error seen twice already: stop simulating this curve
                continue
            rates.append(error_rate(name, e, frames))
        curves[name] = rates
        if verbose:
            print('%-26s done in %2.0f s' % (name, time.time() - t0))
    return curves


STYLES = {
    'no code': dict(color='#1C1722', ls='-', marker='o'),
    'Hamming, hard decisions': dict(color='#B26A00', ls='--', marker='s'),
    'Hamming, soft ML': dict(color='#B26A00', ls='-', marker='s'),
    '(7,5)₈, hard decisions': dict(color='#1F6FB2', ls='--', marker='^'),
    '(7,5)₈, LLRs': dict(color='#1F6FB2', ls='-', marker='^'),
    '(171,133)₈, LLRs': dict(color='#86144F', ls='-', marker='D'),
}


def plot_curves(curves, grid=GRID, bound=None, floor=1e-5):
    """Error rate against Eb/N0. bound: optional (list of Eb/N0 in dB, list of values) drawn as a dotted line."""
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(8.2, 5.4))
    for name, rates in curves.items():
        r = np.array(rates, dtype=float)
        r[r <= 0] = np.nan
        ax.semilogy(grid, r, lw=2, ms=5, label=name, **STYLES.get(name, {}))
    if bound is not None:
        ax.semilogy(bound[0], bound[1], color='#1F6FB2', ls=':', lw=2, label='bound (3.5) for (7,5)₈')
    ax.axvline(0.19, color=GREY, lw=1.5)
    ax.text(0.3, floor * 1.4, 'Shannon limit\nat rate 1/2', color=GREY, fontsize=9, va='bottom')
    ax.set_ylim(floor, 0.5)
    ax.set_xlim(min(grid) - 0.2, max(grid) + 0.2)
    ax.set_xlabel('Eb/N0 (dB)', color=INK)
    ax.set_ylabel('share of wrong message bits', color=INK)
    ax.grid(True, which='major', color='#DDD8E2', lw=0.8)
    ax.grid(True, which='minor', color='#EEEAF1', lw=0.5)
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    ax.legend(frameon=False, fontsize=9.5, loc='upper right')
    fig.tight_layout()
    plt.show()


def crossing(grid, rates, target=1e-4):
    """Eb/N0 (dB) at which a measured curve crosses the target error rate (straight line between two points of the log plot)."""
    g = np.asarray(grid, dtype=float)
    r = np.asarray(rates, dtype=float)
    for i in range(len(g) - 1):
        if r[i] > target >= r[i + 1] > 0:
            a, b = math.log10(r[i]), math.log10(r[i + 1])
            return float(g[i] + (g[i + 1] - g[i]) * (a - math.log10(target)) / (a - b))
    return float('nan')


# ---------------------------------------------------------------------------
# Bonus: an LDPC code (Lecture 2, Section 2.7)
# ---------------------------------------------------------------------------
# Rate 1/2, length 9216: 4608 message bits u, then 4608 check bits p. Check j says
#     u[a_j] + u[b_j] + u[c_j] + u[d_j] + p[j-1] + p[j] = 0      (p[-1] = 0),
# so each check involves 6 bits, each message bit is in 4 checks, and the encoder computes
# the p[j] one after the other.

LDPC_K = 3 * KBITS                                        # 4608: three rows of the picture per codeword
LDPC_N = 2 * LDPC_K


def _ldpc_build():
    rng = np.random.default_rng(1962)                    # the year of Gallager's paper
    k = LDPC_K
    while True:
        P = np.stack([rng.permutation(k) for _ in range(4)], axis=1)        # (k, 4): the message bits of each check
        s = np.sort(P, axis=1)
        if not (s[:, 1:] == s[:, :-1]).any():
            break
    j = np.arange(k)
    prev = np.where(j == 0, LDPC_N, k + j - 1)           # index LDPC_N is a dummy bit that is always 0
    return np.column_stack([P, prev, k + j])


LDPC_CHECKS = _ldpc_build()                              # (4608, 6): the bits of each check


def ldpc_encode(u):
    """Message bits (blocks, 4608) -> codewords (blocks, 9216) = message, then check bits."""
    u = np.atleast_2d(np.asarray(u, dtype=np.uint8))
    s = u[:, LDPC_CHECKS[:, 0]] ^ u[:, LDPC_CHECKS[:, 1]] ^ u[:, LDPC_CHECKS[:, 2]] ^ u[:, LDPC_CHECKS[:, 3]]
    p = (np.cumsum(s, axis=1) % 2).astype(np.uint8)
    return np.concatenate([u, p], axis=1)


def check_update_reference(v2c, scale=0.8):
    """Min-sum check update. v2c: (checks, 6) messages from the bits; returns the messages back to the bits."""
    sgn = np.where(v2c < 0, -1.0, 1.0)
    mag = np.abs(v2c)
    order = np.argsort(mag, axis=1)
    m1 = np.take_along_axis(mag, order[:, :1], 1)
    m2 = np.take_along_axis(mag, order[:, 1:2], 1)
    others_min = np.where(np.arange(v2c.shape[1])[None, :] == order[:, :1], m2, m1)
    return scale * np.prod(sgn, axis=1, keepdims=True) * sgn * others_min


def ldpc_decode(L, check_update=None, iterations=60):
    """Message passing on the LDPC code. L: (blocks, 9216) LLRs. Returns the message bits (blocks, 4608).

    check_update(v2c) -> c2v is the rule of one check; leave it out to use the reference min-sum rule.
    """
    check_update = check_update or check_update_reference
    L = np.atleast_2d(np.asarray(L, dtype=float))
    cv = LDPC_CHECKS
    out = np.zeros((L.shape[0], LDPC_K), dtype=np.uint8)
    for i, Lb in enumerate(L):
        Lx = np.append(np.clip(Lb, -1e6, 1e6), 1e6)       # the dummy bit is known to be 0
        c2v = np.zeros(cv.shape)
        for _ in range(iterations):
            total = Lx + np.bincount(cv.ravel(), c2v.ravel(), minlength=LDPC_N + 1)
            total[LDPC_N] = 1e6
            bits = total < 0
            if not (bits[cv].sum(axis=1) & 1).any():     # every check is satisfied: a codeword
                break
            c2v = np.asarray(check_update(total[cv] - c2v), dtype=float)
        out[i] = (total[:LDPC_K] < 0)
    return out
