"""Communication Theory 2026, TP2: read the QR codes that your phone cannot read.

Everything that is given to the students: finite fields (F_5 and F_7 for the examples of the notes, and the
reference F_256 against which the field of part A is checked), polynomials and a linear solver over a
field, real QR codes (versions 1 to 6: writing, reading, damage), the three levels, the checks and the
mission report.

Conventions of Lecture 4:
  RS(n, k): the message polynomial is f(z) = u_0 + u_1 z + ... + u_{k-1} z^{k-1}, and the codeword is
  x_i = f(z_i) at n different points z_i; t errors and s erasures; K = known positions;
  E = error locator, monic of degree t; Q = f E.
  A polynomial is a numpy array of its coefficients, lowest degree first: [u_0, u_1, ..., u_{k-1}].
  F_256: a byte b_7 ... b_0 is b_7 omega^7 + ... + b_1 omega + b_0, addition is XOR,
  and omega^8 = omega^4 + omega^3 + omega^2 + 1 (the rule 0x11D of QR codes).

A real QR code and Lecture 4. A block of n bytes c_1, ..., c_n of a QR code (k data bytes, then n - k
check bytes) is a Reed-Solomon codeword up to a fixed factor per position:
      c_i = v_i f(z_i),   z_i = omega^(n-i),   v_i = 1 / prod_{l != i} (z_i - z_l),   deg f < k.
(The standard describes the same code by a division: the check bytes are the remainder of the data
polynomial by (x - 1)(x - omega)...(x - omega^(n-k-1)); compare exercise 4.9.) This library divides
by v_i when it reads a code and multiplies by v_i when it writes one, so the students work with the
values x_i = f(z_i) of the notes, at the points z_i = omega^(n-i) given by points(n).
"""
import base64
import hashlib
import inspect
import io
import textwrap
import tokenize
import zlib

import numpy as np

try:
    import tp2_data as _data
except ImportError:                                    # the fields and the checks still work without the levels
    _data = None

MAGENTA, INK, GREY, GROUND = '#86144F', '#1C1722', '#706A7F', '#F5F3F6'
POLY = 0x11D                                           # omega^8 = omega^4 + omega^3 + omega^2 + 1, as in QR codes


def _i(a):
    return np.asarray(a, dtype=np.int64)


def _fmt(v):
    """A vector as (5, 0, 2), or what it is if it is not a vector of numbers."""
    try:
        return '(' + ', '.join(str(int(x)) for x in np.ravel(v)) + ')'
    except Exception:                                    # noqa: BLE001
        return repr(v)


def _todo(value, what, hint='there is still a "..." in it'):
    """Stop with a clear message when a TODO still contains `...`."""
    if value is Ellipsis or (isinstance(value, (list, tuple)) and any(v is Ellipsis for v in value)):
        raise ValueError('%s: a TODO is not done yet (%s)' % (what, hint))


# ---------------------------------------------------------------------------
# Finite fields
# ---------------------------------------------------------------------------

class Field:
    """A finite field whose q elements are named 0, 1, ..., q-1, given by its tables of + and x.

    Every operation works elementwise on numpy arrays (and on plain integers):
      F.add(a, b), F.sub(a, b), F.neg(a), F.mul(a, b), F.inv(a), F.div(a, b), F.pow(a, e), F.sum(a)
    Polynomials (arrays of coefficients, lowest degree first):
      F.poly_eval(f, x), F.poly_add(f, g), F.poly_mul(f, g), F.poly_from_roots(r), F.poly_divmod(f, g)
    Linear equations: F.solve(A, b) returns one solution of A v = b (free unknowns set to 0), or None.
    """

    def __init__(self, name, add_table, mul_table):
        self.name = name
        self.ADD = _i(add_table)
        self.MUL = _i(mul_table)
        self.q = q = self.ADD.shape[0]
        self.NEG = np.argmax(self.ADD == 0, axis=1)
        self.INV = np.zeros(q, dtype=np.int64)
        self.INV[1:] = np.argmax(self.MUL[1:] == 1, axis=1)

    def __repr__(self):
        return self.name

    # --- elements -----------------------------------------------------------
    def add(self, a, b):
        return self.ADD[_i(a), _i(b)]

    def neg(self, a):
        return self.NEG[_i(a)]

    def sub(self, a, b):
        return self.ADD[_i(a), self.NEG[_i(b)]]

    def mul(self, a, b):
        return self.MUL[_i(a), _i(b)]

    def inv(self, a):
        a = _i(a)
        if np.any(a == 0):
            raise ZeroDivisionError('0 has no inverse in %s' % self.name)
        return self.INV[a]

    def div(self, a, b):
        return self.mul(a, self.inv(b))

    def pow(self, a, e):
        """a ** e elementwise, for integers e >= 0 (and 0 ** 0 = 1)."""
        a, e = np.broadcast_arrays(_i(a), _i(e))
        r = np.ones(a.shape, dtype=np.int64)
        base, e = a.copy(), e.copy()
        while np.any(e > 0):
            r = np.where(e & 1, self.MUL[r, base], r)
            base = self.MUL[base, base]
            e = e >> 1
        return r

    def sum(self, a, axis=0):
        a = np.moveaxis(_i(a), axis, 0)
        r = np.zeros(a.shape[1:], dtype=np.int64)
        for row in a:
            r = self.ADD[r, row]
        return r

    # --- polynomials --------------------------------------------------------
    @staticmethod
    def poly_trim(f):
        f = _i(f).ravel()
        nz = np.flatnonzero(f)
        return f[: nz[-1] + 1].copy() if len(nz) else np.zeros(1, dtype=np.int64)

    def poly_eval(self, f, x):
        """The values of the polynomial f at the points x (Horner's rule)."""
        x = _i(x)
        r = np.zeros(x.shape, dtype=np.int64)
        for c in _i(f).ravel()[::-1]:
            r = self.ADD[self.MUL[r, x], c]
        return r

    def poly_add(self, f, g):
        f, g = _i(f).ravel(), _i(g).ravel()
        m = max(len(f), len(g))
        return self.ADD[np.pad(f, (0, m - len(f))), np.pad(g, (0, m - len(g)))]

    def poly_mul(self, f, g):
        f, g = _i(f).ravel(), _i(g).ravel()
        r = np.zeros(len(f) + len(g) - 1, dtype=np.int64)
        for i, c in enumerate(f):
            r[i:i + len(g)] = self.ADD[r[i:i + len(g)], self.MUL[c, g]]
        return r

    def poly_from_roots(self, roots):
        """The polynomial (z - r_1)(z - r_2)... , monic, of degree len(roots)."""
        p = np.ones(1, dtype=np.int64)
        for a in _i(roots).ravel():
            p = self.poly_mul(p, [self.NEG[a], 1])
        return p

    def poly_divmod(self, f, g):
        """Quotient and remainder of the division of f by g: f = quotient * g + remainder, deg remainder < deg g."""
        _todo(f, 'the polynomial to divide')
        _todo(g, 'the polynomial that divides')
        num = [int(v) for v in _i(f).ravel()]
        den = self.poly_trim(g)
        if len(den) == 1 and den[0] == 0:
            raise ZeroDivisionError('division by the zero polynomial')
        dl = len(den)
        if len(num) < dl:
            return np.zeros(1, dtype=np.int64), self.poly_trim(num)
        inv_lead = self.INV[den[-1]]
        quo = np.zeros(len(num) - dl + 1, dtype=np.int64)
        for i in range(len(num) - dl, -1, -1):
            c = self.MUL[num[i + dl - 1], inv_lead]
            quo[i] = c
            if c:
                for j in range(dl):
                    num[i + j] = self.ADD[num[i + j], self.NEG[self.MUL[c, den[j]]]]
        return quo, self.poly_trim(num[: dl - 1] if dl > 1 else [0])

    # --- linear equations ---------------------------------------------------
    def solve(self, A, b):
        """One solution of the linear equations with matrix A and right-hand side b, or None if there is none
        (Gauss-Jordan elimination; the free unknowns are set to 0)."""
        _todo(A, 'the matrix A')
        _todo(b, 'the right-hand side b')
        A, b = _i(A), _i(b).ravel()
        M = np.concatenate([A, b[:, None]], axis=1)
        m, nc = M.shape
        n = nc - 1
        pivots, r = [], 0
        for c in range(n):
            if r == m:
                break
            rows = np.flatnonzero(M[r:, c])
            if len(rows) == 0:
                continue
            p = r + rows[0]
            if p != r:
                M[[r, p]] = M[[p, r]]
            M[r] = self.MUL[M[r], self.INV[M[r, c]]]
            f = M[:, c].copy()
            f[r] = 0
            nz = np.flatnonzero(f)
            if len(nz):
                M[nz] = self.ADD[M[nz], self.NEG[self.MUL[f[nz, None], M[r][None, :]]]]
            pivots.append(c)
            r += 1
        if np.any(M[r:, n] != 0):
            return None
        v = np.zeros(n, dtype=np.int64)
        for i, c in enumerate(pivots):
            v[c] = M[i, n]
        return v


def prime_field(p):
    """F_p: the integers modulo the prime p."""
    a = np.arange(p)
    return Field('F_%d' % p, (a[:, None] + a[None, :]) % p, (a[:, None] * a[None, :]) % p)


def _reference_mul256():
    a = np.arange(256)[:, None] * np.ones(256, dtype=np.int64)[None, :]
    b = np.arange(256)[None, :] * np.ones(256, dtype=np.int64)[:, None]
    r = np.zeros((256, 256), dtype=np.int64)
    for j in range(8):
        r ^= np.where((b >> j) & 1, a, 0)
        a = a << 1
        a = np.where(a & 0x100, a ^ POLY, a)
    return r


_XOR = np.arange(256)[:, None] ^ np.arange(256)[None, :]
F7 = prime_field(7)
F256_REFERENCE = Field('F_256', _XOR, _reference_mul256())


_FIELD = {'ok': False}                                 # set by field_256: is the field of part A the students' own?


def field_256(mul):
    """Build F_256 from your function mul(a, b) and check it against the reference.

    Returns the field. If your table is not right yet, it says so and returns the reference field,
    so that you can go on with the other parts meanwhile."""
    _FIELD['ok'] = False
    if _unfinished(mul):
        print('         (the next parts use the reference field meanwhile)')
        return F256_REFERENCE
    try:
        _todo(mul(3, 3), 'mul')
        table = np.array([[mul(a, b) for b in range(256)] for a in range(256)], dtype=np.int64)
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        print('         (the next parts use the reference field meanwhile)')
        return F256_REFERENCE
    wrong = np.argwhere(table != F256_REFERENCE.MUL)
    if len(wrong):
        a, b = wrong[0]
        print('NOT YET: mul(%d, %d) returns %d, and in F_256 the product is %d (%d products of 65536 differ)'
              % (a, b, table[a, b], F256_REFERENCE.MUL[a, b], len(wrong)))
        print('         (the next parts use the reference field meanwhile)')
        return F256_REFERENCE
    F = Field('F_256', _XOR, table)
    _FIELD['ok'] = True
    print('OK: your 65536 products are those of F_256; every nonzero byte has an inverse, for example 1/2 = %d' % F.inv(2))
    return F


F5 = prime_field(5)


# ---------------------------------------------------------------------------
# Real QR codes (versions 1 to 6, text as bytes)
# ---------------------------------------------------------------------------

UNKNOWN = 2                                            # a module that the camera could not read

# version: (number of bytes, {level: (check bytes per block, [(blocks, data bytes per block), ...])})
_BLOCKS = {
    1: (26, {'L': (7, [(1, 19)]), 'M': (10, [(1, 16)]), 'Q': (13, [(1, 13)]), 'H': (17, [(1, 9)])}),
    2: (44, {'L': (10, [(1, 34)]), 'M': (16, [(1, 28)]), 'Q': (22, [(1, 22)]), 'H': (28, [(1, 16)])}),
    3: (70, {'L': (15, [(1, 55)]), 'M': (26, [(1, 44)]), 'Q': (18, [(2, 17)]), 'H': (22, [(2, 13)])}),
    4: (100, {'L': (20, [(1, 80)]), 'M': (18, [(2, 32)]), 'Q': (26, [(2, 24)]), 'H': (16, [(4, 9)])}),
    5: (134, {'L': (26, [(1, 108)]), 'M': (24, [(2, 43)]), 'Q': (18, [(2, 15), (2, 16)]), 'H': (22, [(2, 11), (2, 12)])}),
    6: (172, {'L': (18, [(2, 68)]), 'M': (16, [(4, 27)]), 'Q': (24, [(4, 19)]), 'H': (28, [(4, 15)])}),
}
_ALIGN = {1: None, 2: 18, 3: 22, 4: 26, 5: 30, 6: 34}       # centre of the small square of versions 2 to 6
_LEVEL_BITS = {'L': 1, 'M': 0, 'Q': 3, 'H': 2}
_LEVEL_OF = {v: k for k, v in _LEVEL_BITS.items()}
_MASKS = [
    lambda i, j: (i + j) % 2 == 0,
    lambda i, j: i % 2 == 0,
    lambda i, j: j % 3 == 0,
    lambda i, j: (i + j) % 3 == 0,
    lambda i, j: (i // 2 + j // 3) % 2 == 0,
    lambda i, j: (i * j) % 2 + (i * j) % 3 == 0,
    lambda i, j: ((i * j) % 2 + (i * j) % 3) % 2 == 0,
    lambda i, j: ((i + j) % 2 + (i * j) % 3) % 2 == 0,
]
_R = F256_REFERENCE


def _size(version):
    return 17 + 4 * version


def blocks_of(version, level):
    """The Reed-Solomon codes of a QR code: the list of the (n, k) of its blocks."""
    r, groups = _BLOCKS[version][1][level]
    return [(k + r, k) for count, k in groups for _ in range(count)]


def _format_codewords():
    """The 32 words of 15 bits that a QR code can carry as its format: a (15, 5) code with minimum distance 7."""
    out = []
    for m in range(32):
        r = m << 10
        for s in range(14, 9, -1):
            if r >> s & 1:
                r ^= 0x537 << (s - 10)
        w = ((m << 10) | r) ^ 0x5412
        out.append([(w >> (14 - b)) & 1 for b in range(15)])
    return np.array(out, dtype=np.int64)


FORMAT_CODEWORDS = _format_codewords()                 # FORMAT_CODEWORDS[m]: the 15 bits of the format number m


def format_name(m):
    """Format number m (0 to 31) -> its meaning: the level of protection and the mask."""
    return 'level %s, mask %d' % (_LEVEL_OF[int(m) >> 3], int(m) & 7)


def _format_positions(version):
    N = _size(version)
    first = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8), (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
    second = [(N - 1, 8), (N - 2, 8), (N - 3, 8), (N - 4, 8), (N - 5, 8), (N - 6, 8), (N - 7, 8),
              (8, N - 8), (8, N - 7), (8, N - 6), (8, N - 5), (8, N - 4), (8, N - 3), (8, N - 2), (8, N - 1)]
    return first, second


_CACHE = {}


def _function_modules(version):
    """(M, fixed): the fixed patterns of a version (format bits left white), and True where a module is not data."""
    if ('fm', version) in _CACHE:
        M, fixed = _CACHE[('fm', version)]
        return M.copy(), fixed.copy()
    N = _size(version)
    M = np.zeros((N, N), dtype=np.int64)
    fixed = np.zeros((N, N), dtype=bool)
    for (r, c) in ((0, 0), (0, N - 7), (N - 7, 0)):               # the three big corner squares and their white border
        for i in range(-1, 8):
            for j in range(-1, 8):
                if 0 <= r + i < N and 0 <= c + j < N:
                    M[r + i, c + j] = 1 if max(abs(i - 3), abs(j - 3)) in (0, 1, 3) else 0
                    fixed[r + i, c + j] = True
    for i in range(8, N - 8):                                     # the two dotted lines
        M[6, i] = M[i, 6] = (i + 1) % 2
        fixed[6, i] = fixed[i, 6] = True
    a = _ALIGN[version]
    if a is not None:                                             # the small square
        for i in range(-2, 3):
            for j in range(-2, 3):
                M[a + i, a + j] = 1 if max(abs(i), abs(j)) != 1 else 0
                fixed[a + i, a + j] = True
    for copy in _format_positions(version):
        for (r, c) in copy:
            fixed[r, c] = True
    M[N - 8, 8] = 1
    fixed[N - 8, 8] = True
    _CACHE[('fm', version)] = (M, fixed)
    return M.copy(), fixed.copy()


def _data_positions(version):
    """The (row, column) of the data modules, in the order in which the bits are written."""
    if ('dp', version) in _CACHE:
        return _CACHE[('dp', version)]
    N = _size(version)
    _, fixed = _function_modules(version)
    out, c, up = [], N - 1, True
    while c > 0:
        if c == 6:
            c -= 1
        for r in (range(N - 1, -1, -1) if up else range(N)):
            for cc in (c, c - 1):
                if not fixed[r, cc]:
                    out.append((r, cc))
        up = not up
        c -= 2
    _CACHE[('dp', version)] = out
    return out


def byte_modules(version):
    """byte_modules(version)[p]: the 8 (row, column) of the modules of the byte p of the picture."""
    pos = _data_positions(version)
    return [pos[8 * p:8 * p + 8] for p in range(_BLOCKS[version][0])]


def points(n):
    """The evaluation points z_1, ..., z_n of a block of n bytes of a QR code: omega^(n-1), ..., omega, 1."""
    return _R.pow(2, np.arange(n - 1, -1, -1))


def _factors(n):
    """v_1, ..., v_n: the byte i of a block of a QR code is v_i f(z_i)."""
    if ('v', n) not in _CACHE:
        z = points(n)
        v = np.ones(n, dtype=np.int64)
        for i in range(n):
            p = 1
            for d in _R.add(z[i], np.delete(z, i)):
                p = _R.mul(p, d)
            v[i] = _R.inv(p)
        _CACHE[('v', n)] = v
    return _CACHE[('v', n)]


def _stream_index(version, level):
    """index[b][i]: the place in the picture of the byte i of the block b."""
    shape = blocks_of(version, level)
    kmax = max(k for n, k in shape)
    r = shape[0][0] - shape[0][1]
    index = [np.zeros(n, dtype=np.int64) for n, k in shape]
    pos = 0
    for i in range(kmax):
        for b, (n, k) in enumerate(shape):
            if i < k:
                index[b][i] = pos
                pos += 1
    for i in range(r):
        for b, (n, k) in enumerate(shape):
            index[b][k + i] = pos
            pos += 1
    return index


def _data_bytes(payload, version, level):
    """The data bytes of a QR code: 4 bits for 'bytes', the length on 8 bits, the text, the end mark, the padding."""
    total = sum(k for n, k in blocks_of(version, level))
    if len(payload) > total - 2:
        raise ValueError('%d bytes do not fit: version %d-%s holds %d' % (len(payload), version, level, total - 2))
    bits = [0, 1, 0, 0] + [(len(payload) >> (7 - b)) & 1 for b in range(8)]
    for byte in payload:
        bits += [(byte >> (7 - b)) & 1 for b in range(8)]
    bits += [0] * min(4, 8 * total - len(bits))
    bits += [0] * (-len(bits) % 8)
    out = [sum(bit << (7 - j) for j, bit in enumerate(bits[i:i + 8])) for i in range(0, len(bits), 8)]
    filled = len(out)
    while len(out) < total:
        out.append((0xEC, 0x11)[(len(out) - filled) % 2])
    return np.array(out, dtype=np.int64)


def _payload(data):
    """The text bytes of the data bytes of a QR code, or None if they do not start as text of this kind."""
    bits = ((_i(data)[:, None] >> (7 - np.arange(8))[None, :]) & 1).ravel()
    if len(bits) < 12 or list(bits[:4]) != [0, 1, 0, 0]:
        return None
    length = int(sum(int(b) << (7 - j) for j, b in enumerate(bits[4:12])))
    body = bits[12:12 + 8 * length]
    if len(body) < 8 * length:
        return None
    return bytes(int(sum(int(b) << (7 - j) for j, b in enumerate(body[i:i + 8]))) for i in range(0, 8 * length, 8))


def _reference_block(data, n):
    """The n bytes of the block whose data bytes are `data` (the reference encoder, by interpolation)."""
    k = len(data)
    z, v = points(n), _factors(n)
    w = _R.div(data, v[:k])
    f = np.zeros(k, dtype=np.int64)
    for j in range(k):
        num = _R.poly_from_roots(np.delete(z[:k], j))
        f = _R.add(f, _R.mul(_R.div(w[j], _R.poly_eval(num, z[j])), num))
    return _R.mul(v, _R.poly_eval(f, z))


def _draw(blocks, version, level, mask):
    """The picture of a QR code (1 = black) from its blocks of bytes."""
    M, fixed = _function_modules(version)
    index = _stream_index(version, level)
    stream = np.zeros(_BLOCKS[version][0], dtype=np.int64)
    for b, idx in enumerate(index):
        stream[idx] = _i(blocks[b])
    pos = _data_positions(version)
    bits = np.zeros(len(pos), dtype=np.int64)
    bits[:8 * len(stream)] = ((stream[:, None] >> (7 - np.arange(8))[None, :]) & 1).ravel()
    for (r, c), bit in zip(pos, bits):
        M[r, c] = bit ^ int(_MASKS[mask](r, c))
    word = FORMAT_CODEWORDS[(_LEVEL_BITS[level] << 3) | mask]
    for copy in _format_positions(version):
        for (r, c), bit in zip(copy, word):
            M[r, c] = bit
    return M


def _penalty(M):
    """The score of the standard for a mask: the lower, the easier the picture is for a camera."""
    N = M.shape[0]
    score = 0
    for A in (M, M.T):
        for row in A:
            run = 1
            for a, b in zip(row[:-1], row[1:]):
                if a == b:
                    run += 1
                else:
                    score += run - 2 if run >= 5 else 0
                    run = 1
            score += run - 2 if run >= 5 else 0
            s = ''.join(map(str, row))
            score += 40 * (s.count('10111010000') + s.count('00001011101'))
    same = (M[:-1, :-1] == M[1:, :-1]) & (M[:-1, :-1] == M[:-1, 1:]) & (M[:-1, :-1] == M[1:, 1:])
    score += 3 * int(same.sum())
    score += 10 * int(abs(100 * M.sum() / N ** 2 - 50) // 5)
    return score


def _stream_of(M, version, mask):
    """The bytes of a picture M (0, 1 or UNKNOWN), in the order of the picture, and True where a module is unknown."""
    total = _BLOCKS[version][0]
    pos = _data_positions(version)[:8 * total]
    raw = np.array([M[r, c] for (r, c) in pos], dtype=np.int64)
    unknown = (raw == UNKNOWN).reshape(total, 8).any(axis=1)
    flip = np.array([int(_MASKS[mask](r, c)) for (r, c) in pos], dtype=np.int64)
    bits = np.where(raw == UNKNOWN, 0, raw ^ flip)
    stream = (bits.reshape(total, 8) << (7 - np.arange(8))[None, :]).sum(axis=1)
    stream[unknown] = 0
    return stream, unknown


class QR:
    """A QR code: its version (the size), its level of protection (L, M, Q or H), its mask and its blocks of bytes.

    qr.picture: the modules (1 = black); qr.codes: the (n, k) of its Reed-Solomon blocks; qr.t: how many
    wrong bytes per block a reader corrects; qr.text: what it says; qr.show() draws it for a phone."""

    def __init__(self, version, level, mask, blocks):
        self.version, self.level, self.mask = version, level, mask
        self.blocks = [_i(b) for b in blocks]
        self.codes = blocks_of(version, level)
        self.picture = _draw(self.blocks, version, level, mask)
        self.N = _size(version)

    @property
    def text(self):
        data = np.concatenate([b[:k] for b, (n, k) in zip(self.blocks, self.codes)])
        p = _payload(data)
        return None if p is None else p.decode('utf-8', errors='replace')

    @property
    def t(self):
        return [(n - k) // 2 for n, k in self.codes]

    def __repr__(self):
        (n, k), nb = self.codes[0], len(self.codes)
        same = all(c == self.codes[0] for c in self.codes)
        code = '%d block%s of RS(%d, %d)' % (nb, 's' if nb > 1 else '', n, k) if same else \
            'blocks ' + ', '.join('RS(%d, %d)' % c for c in self.codes)
        return 'QR code, version %d-%s: %d x %d modules, %s, mask %d' % (self.version, self.level, self.N, self.N, code, self.mask)

    def show(self, title=None):
        show_pictures([(title or repr(self), self.picture)])


def _best_mask(blocks, version, level):
    return int(np.argmin([_penalty(_draw(blocks, version, level, m)) for m in range(8)]))


def reference_qr(text, level='H', version=None, mask=None):
    """The QR code of a text, made with the reference functions of this library."""
    payload = text if isinstance(text, bytes) else text.encode('utf-8')
    if version is None:
        fits = [v for v in _BLOCKS if len(payload) <= sum(k for n, k in blocks_of(v, level)) - 2]
        if not fits:
            raise ValueError('%d bytes are too many for level %s: at most %d (version 6)'
                             % (len(payload), level, sum(k for n, k in blocks_of(6, level)) - 2))
        version = fits[0]
    data = _data_bytes(payload, version, level)
    blocks, pos = [], 0
    for n, k in blocks_of(version, level):
        blocks.append(_reference_block(data[pos:pos + k], n))
        pos += k
    return QR(version, level, _best_mask(blocks, version, level) if mask is None else mask, blocks)


# --- drawing ---------------------------------------------------------------

def _hex(c):
    return tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))


_WHITE, _BLACK = (1.0, 1.0, 1.0), _hex(INK)
_TABLE = (0.93, 0.92, 0.95)                            # what shows where the paper is missing
_TAN, _BROWN = (0.95, 0.87, 0.72), (0.20, 0.11, 0.05)  # a coffee stain: on white paper, and where it is dark
# a marked module, now white or now black: a pale yellow and a dark red, which a camera turns into nearly the
# same greys as white paper and black ink (their difference is in the blue, which counts least)
_PINK, _PLUM = (1.00, 0.97, 0.70), (0.42, 0.06, 0.25)


def _rgb(M, style=None, overlay=None, marks=None, quiet=4):
    """Colours for a picture M (0 white, 1 black, UNKNOWN), with a white margin of `quiet` modules.

    Every colour is either light or dark, so that a phone pointed at the screen sees the same black and
    white modules as the arrays do. style 'torn': unknown modules are the table under the paper;
    'scratch': unknown modules are a grey groove. overlay: True under a stain. marks: True for modules to point out."""
    M = np.asarray(M)
    N = M.shape[0]
    rgb = np.ones((N, N, 3))
    rgb[M == 1] = _BLACK
    if overlay is not None:
        ov = np.asarray(overlay, dtype=bool)
        rgb[ov & (M == 0)] = _TAN
        rgb[ov & (M == 1)] = _BROWN
    unknown = M == UNKNOWN
    if unknown.any():
        if style == 'scratch':
            rng = np.random.default_rng(5)
            shade = 0.50 + 0.14 * rng.random((N, N))
            rgb[unknown] = np.stack([shade, shade * 0.98, shade * 1.05], axis=-1)[unknown].clip(0, 1)
        else:
            rgb[unknown] = _TABLE
    if marks is not None:
        mk = np.asarray(marks, dtype=bool)
        rgb[mk & (M == 0)] = _PINK
        rgb[mk & (M == 1)] = _PLUM
    out = np.ones((N + 2 * quiet, N + 2 * quiet, 3))
    out[quiet:quiet + N, quiet:quiet + N] = rgb
    return out


def show_pictures(panels, suptitle=None, width=3.9):
    """panels: a list of (title, picture) or (title, picture, options for the colours). Draws them side by side,
    large enough for a phone to scan them on the screen."""
    import matplotlib.pyplot as plt
    fig, axes = plt.subplots(1, len(panels), figsize=(width * len(panels), width + 0.6), squeeze=False, facecolor='white')
    for ax, panel in zip(axes[0], panels):
        title, M = panel[0], panel[1]
        opts = panel[2] if len(panel) > 2 else {}
        ax.imshow(M if np.ndim(M) == 3 else _rgb(M, **opts), interpolation='nearest')
        ax.set_xticks([]); ax.set_yticks([])
        ax.set_title(title, fontsize=10, color=INK)
        for sp in ax.spines.values():
            sp.set_visible(False)
    if suptitle:
        fig.suptitle(suptitle, fontsize=12, color=MAGENTA, fontweight='bold')
    fig.tight_layout(pad=0.6)
    plt.show()


# ---------------------------------------------------------------------------
# The three levels
# ---------------------------------------------------------------------------

LEVELS = {
    'ticket':  dict(title='Level 1: the torn ticket', style='torn', token='T'),
    'coffee':  dict(title='Level 2: the coffee stain', style=None, token='C'),
    'sticker': dict(title='Level 3: the scratched sticker', style='scratch', token='S'),
}


def _unpack(s, shape, dtype=np.uint8):
    return np.frombuffer(zlib.decompress(base64.b64decode(s)), dtype=dtype).reshape(shape).copy()


def _level(name):
    if _data is None:
        raise RuntimeError('tp2_data.py is missing: put it next to tp2_lib.py')
    if name not in LEVELS:
        raise ValueError("the levels are 'ticket', 'coffee' and 'sticker'")
    d = dict(LEVELS[name])
    d.update(_data.LEVELS[name])
    N = _size(d['version'])
    d['seen'] = _unpack(d['seen'], (N, N)).astype(np.int64)
    d['overlay'] = _unpack(d['overlay'], (N, N)).astype(bool) if d.get('overlay') else None
    d['codes'] = blocks_of(d['version'], d['level'])
    return d


def picture(name):
    """The damaged code of a level, as the camera sees it: 0 white, 1 black, 2 unreadable."""
    return _level(name)['seen']


def _colours(d):
    return dict(style=d['style'], overlay=d['overlay'])


def show_levels():
    """The three damaged codes, side by side. Point your phone at each of them."""
    panels = []
    for name in LEVELS:
        d = _level(name)
        (n, k), nb = d['codes'][0], len(d['codes'])
        panels.append(('%s\n%d block%s of RS(%d, %d)' % (d['title'], nb, 's' if nb > 1 else '', n, k), d['seen'], _colours(d)))
    show_pictures(panels)


def read(name):
    """What the camera reads on the damaged code of a level, byte by byte, as values of f (see the top of this file).

    Levels 'ticket' and 'coffee' (one block): returns y and erased, two arrays of n values: the received
    symbols y_1, ..., y_n, and True where a module of the byte is unreadable (y is then 0).
    Level 'sticker' (four blocks, interleaved): the same two arrays for the 4 n bytes in the order of the
    picture: undoing the interleaving is your job (part C)."""
    d = _level(name)
    stream, unknown = _stream_of(d['seen'], d['version'], d['mask'])
    nb, n = len(d['codes']), d['codes'][0][0]
    v = _factors(n)
    y = _R.div(stream, np.repeat(v, nb))
    y[unknown] = 0
    return y, unknown


def under_stain():
    """For level 2: True for the bytes that have at least one module under the stain (an array of n flags)."""
    d = _level('coffee')
    return np.array([any(d['overlay'][r, c] for (r, c) in m) for m in byte_modules(d['version'])])


def format_bits(name='ticket'):
    """The two copies of the 15 format bits of a level, as the camera reads them (most significant bit first)."""
    d = _level(name)
    return tuple(np.array([d['seen'][r, c] for (r, c) in copy], dtype=np.int64) for copy in _format_positions(d['version']))


def show_format(name='ticket'):
    """The damaged code of a level with its two copies of the format bits marked."""
    d = _level(name)
    N = _size(d['version'])
    first, second = _format_positions(d['version'])
    marks = np.zeros((N, N), dtype=bool)
    for (r, c) in first + second:
        marks[r, c] = True
    show_pictures([('the two copies of the 15 format bits, in colour', d['seen'], dict(_colours(d), marks=marks))])


def _as_blocks(X, d):
    """What the student gives (one codeword, or one row per codeword, None for a failure) -> a list of arrays or None."""
    _todo(X, 'the codewords', 'the function that made them still returns "..."')
    nb, n = len(d['codes']), d['codes'][0][0]
    if X is None:
        X = [None] * nb
    elif nb == 1 and not (isinstance(X, (list, tuple)) and len(X) == 1 and (X[0] is None or np.ndim(X[0]) == 1)):
        X = [X]
    out = []
    for x in X:
        _todo(x, 'a codeword', 'the function that made it still returns "..."')
        if x is None:
            out.append(None)
            continue
        x = _i(x).ravel()
        if len(x) != n:
            raise ValueError('a codeword of this level has n = %d symbols, and %d were given%s' % (n, len(x), ' (the message polynomial f? give its codeword: rs_encode(f, z, F))' if len(x) < n else ''))
        out.append(x)
    if len(out) != nb:
        raise ValueError('this level has %d codewords, and %d were given' % (nb, len(out)))
    return out


def _good(name, j, c):
    h = hashlib.sha256(('%s:%d:' % (name, j)).encode() + bytes(int(a) & 255 for a in c)).hexdigest()[:16]
    return h == _data.LEVELS[name]['hashes'][j]


def _check_level(name, X):
    """(bytes of each block or None, number of right blocks, the level) for the codewords X of the student."""
    d = _level(name)
    xs = _as_blocks(X, d)
    n = d['codes'][0][0]
    v = _factors(n)
    blocks = [None if x is None else _R.mul(v, x) for x in xs]
    good = [b is not None and _good(name, j, b) for j, b in enumerate(blocks)]
    return blocks, good, d


def repair(name, X):
    """repair(level, X): X is the codeword that your decoder found for the level (its n symbols x_i = f(z_i)),
    or one codeword per row for a code with several blocks; None for a codeword that your decoder gave up.

    Shows the damaged code and the repaired one, and prints what the code says."""
    blocks, good, d = _check_level(name, X)
    nb, n, k = len(d['codes']), d['codes'][0][0], d['codes'][0][1]
    stream, unknown = _stream_of(d['seen'], d['version'], d['mask'])
    index = _stream_index(d['version'], d['level'])
    shown = [b if g else stream[index[j]] for j, (b, g) in enumerate(zip(blocks, good))]
    panels = [('as the camera sees it', d['seen'], _colours(d))]
    rep = _draw(shown, d['version'], d['level'], d['mask'])
    if all(good):
        panels.append(('repaired by your decoder', rep))
    else:
        bad = np.zeros_like(rep, dtype=bool)
        mods = byte_modules(d['version'])
        for j, g in enumerate(good):
            if not g:
                for p in index[j]:
                    for (r, c) in mods[p]:
                        bad[r, c] = True
        panels.append(('not repaired yet (in colour: the bytes of the blocks that are not right)', rep, dict(marks=bad)))
    show_pictures(panels, suptitle=d['title'])
    print('%d of %d codeword%s right.' % (sum(good), nb, 's' if nb > 1 else ''), end=' ')
    if all(good):
        data = np.concatenate([b[:k] for b in blocks])
        print('The code says:\n\n    %s\n' % _payload(data).decode('utf-8', errors='replace'))
        print('Point your phone at the repaired code: it reads the same text.')
    else:
        for j, (b, g) in enumerate(zip(blocks, good)):
            if b is None:
                print('\n  codeword %d: your decoder gave up (None)' % (j + 1), end='')
            elif not g:
                print('\n  codeword %d: this is not the codeword that was printed' % (j + 1), end='')
        print()


# ---------------------------------------------------------------------------
# Your own QR code
# ---------------------------------------------------------------------------

def my_qr(text, rs_encode, erasure_decode, F, level='H'):
    """Your own QR code, with the check bytes computed by YOUR functions (exercise 4.4 (e)): for each block, the
    polynomial f through the k data bytes is found by erasure_decode, with the n - k check bytes as erasures,
    and rs_encode gives its values at the n points."""
    _require(rs_encode, erasure_decode)
    ref = reference_qr(text, level)
    blocks = []
    for b, (n, k) in zip(ref.blocks, ref.codes):
        z, v = points(n), _factors(n)
        y = np.zeros(n, dtype=np.int64)
        y[:k] = _R.div(b[:k], v[:k])                              # the data bytes, as values of f at the first k points
        erased = np.arange(n) >= k
        try:
            f = erasure_decode(y, erased, z, k, F)
            _todo(f, 'erasure_decode')
            x = _i(rs_encode(f, z, F)).ravel()
        except Exception as e:                                    # noqa: BLE001
            _fail(e)
            x = None
        if x is None or len(x) != n or not np.array_equal(_R.mul(v, x), b):
            print('NOT YET: your rs_encode and erasure_decode do not give the check bytes of RS(%d, %d).' % (n, k))
            print('         The code below is made with the reference functions meanwhile.')
            _STATE['mine'] = None
            return ref
        blocks.append(_R.mul(v, x))
    qr = QR(ref.version, level, ref.mask, blocks)
    _STATE['mine'] = text
    print('OK: the check bytes are those of the standard, computed by your functions.')
    print(qr)
    return qr


_LOGOS = {
    'heart': ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'],
    'smiley': ['0111110', '1000001', '1010101', '1000001', '1011101', '1000001', '0111110'],
    'star': ['0001000', '0001000', '1111111', '0111110', '0111110', '1110111', '1100011'],
    'note': ['0011111', '0010001', '0010001', '0010001', '0110011', '1110111', '0100010'],
}


def _logo_bitmap(logo, size):
    """A square bitmap of size x size modules (0 or 1): a white border of one module around the drawing."""
    if isinstance(logo, str) and logo in _LOGOS:
        base = np.array([[int(ch) for ch in row] for row in _LOGOS[logo]])
    elif isinstance(logo, str):
        import matplotlib.image as mpimg
        img = np.asarray(mpimg.imread(logo), dtype=float)
        if img.ndim == 3:
            alpha = img[..., 3] if img.shape[2] == 4 else 1.0
            img = img[..., :3].mean(axis=2) * alpha + (1 - alpha)
        if img.max() > 1.5:
            img = img / 255
        base = (img < 0.5).astype(int)
    else:
        base = (np.asarray(logo) > 0).astype(int)
    out = np.zeros((size, size), dtype=np.int64)
    inner = size - 2
    if inner >= 1:
        rr = (np.arange(inner) + 0.5) * base.shape[0] / inner
        cc = (np.arange(inner) + 0.5) * base.shape[1] / inner
        out[1:-1, 1:-1] = base[rr.astype(int)][:, cc.astype(int)]
    return out


def add_logo(qr, logo='heart', size=7):
    """Draw a logo in the middle of a QR code, over size x size modules: 'heart', 'smiley', 'star', 'note', the
    name of a PNG file, or an array of 0 and 1. Returns the picture and the square (True where the logo is)."""
    N = qr.N
    size = int(size)
    if size < 3 or size > N - 18:
        raise ValueError('for this code the size of the logo goes from 3 to %d modules' % (N - 18))
    top = (N - size) // 2
    img = qr.picture.copy()
    covered = np.zeros((N, N), dtype=bool)
    covered[top:top + size, top:top + size] = True
    _, fixed = _function_modules(qr.version)
    covered &= ~fixed                                             # the logo leaves the fixed patterns alone
    bitmap = np.zeros((N, N), dtype=np.int64)
    bitmap[top:top + size, top:top + size] = _logo_bitmap(logo, size)
    img[covered] = bitmap[covered]
    return img, covered


def count_damage(qr, img, known=None):
    """For each block of the code qr: how many bytes of the picture img are wrong, and how many are known to be
    damaged (the bytes with a module in `known`). Returns two lists."""
    stream, _ = _stream_of(np.where(np.asarray(img) == UNKNOWN, 0, img), qr.version, qr.mask)
    index = _stream_index(qr.version, qr.level)
    mods = byte_modules(qr.version)
    kn = np.zeros(len(mods), dtype=bool)
    if known is not None:
        kn = np.array([any(known[r, c] for (r, c) in m) for m in mods])
    unk = np.array([any(img[r, c] == UNKNOWN for (r, c) in m) for m in mods]) | kn
    wrong, erased = [], []
    for b, idx in zip(qr.blocks, index):
        erased.append(int(unk[idx].sum()))
        wrong.append(int(((stream[idx] != b) & ~unk[idx]).sum()))
    return wrong, erased


def decode_qr(qr, img, rs_decode, F, known=None):
    """Read the damaged picture img of your code qr with your rs_decode. known: True where the reader knows that
    the picture is damaged (these bytes are erasures); without it, every byte is taken as it is.
    Returns the text, or None if a block is not read."""
    _require(rs_decode)
    img = np.asarray(img)
    stream, unknown = _stream_of(img, qr.version, qr.mask)
    mods = byte_modules(qr.version)
    if known is not None:
        unknown = unknown | np.array([any(known[r, c] for (r, c) in m) for m in mods])
    index = _stream_index(qr.version, qr.level)
    data = []
    for b, idx, (n, k) in zip(qr.blocks, index, qr.codes):
        z, v = points(n), _factors(n)
        y = _R.div(stream[idx], v)
        f = rs_decode(y, unknown[idx], z, k, F)
        _todo(f, 'rs_decode')
        if f is None:
            return None
        c = _R.mul(v, F256_REFERENCE.poly_eval(np.pad(_i(f).ravel(), (0, max(0, k - np.size(f))))[:k], z))
        if not np.array_equal(c, b):
            return None
        data.append(c[:k])
    p = _payload(np.concatenate(data))
    return None if p is None else p.decode('utf-8', errors='replace')


def logo_test(qr, logo='heart', size=7, rs_decode=None, F=None):
    """Your code with a logo of size x size modules in the middle. Shows it for your phone and counts, for each
    block, the bytes that the logo spoiled. With your rs_decode, also says what two readers do:
    one that does not know where the logo is (as a phone), and one that does."""
    img, covered = add_logo(qr, logo, size)
    wrong, _ = count_damage(qr, img)
    _, touched = count_damage(qr, img, covered)
    show_pictures([('a logo of %d x %d modules: can your phone read it?' % (size, size), img, dict(marks=covered))])
    print('%s' % qr)
    print('wrong bytes per block   :', wrong, '  (a reader that does not know where the logo is corrects t =', qr.t[0], ')')
    print('bytes under the logo    :', touched, '  (a reader that knows it can lose n - k =', qr.codes[0][0] - qr.codes[0][1], ')')
    if rs_decode is not None:
        blind = decode_qr(qr, img, rs_decode, F)
        aware = decode_qr(qr, img, rs_decode, F, known=covered)
        print('your rs_decode, logo not known (errors):  ', 'reads it' if blind is not None else 'failure')
        print('your rs_decode, logo known (erasures)  :  ', 'reads it' if aware is not None else 'failure')
    return img, covered


# ---------------------------------------------------------------------------
# The decoder of your phone
# ---------------------------------------------------------------------------

def _phone_picture(wrong, seed=0):
    qr = reference_qr('%2d wrong bytes' % wrong, 'H', version=2)
    rng = np.random.default_rng(1000 * seed + wrong)
    img = qr.picture.copy()
    marks = np.zeros_like(img, dtype=bool)
    mods = byte_modules(2)
    for p in rng.choice(44, wrong, replace=False):
        for i in rng.choice(8, 3, replace=False):                 # three modules of the byte, so that it is surely wrong
            r, c = mods[p][i]
            img[r, c] ^= 1
            marks[r, c] = True
    return qr, img, marks


def phone_test(wrong, bw_decode=None, F=None, seed=0):
    """A QR code of one block of RS(44, 16) with exactly `wrong` wrong bytes: three modules are flipped in each
    of them (in colour: pale yellow = was black, dark red = was white). Point your phone at it. If it is read, it says how
    many bytes were wrong. With your bw_decode, also says what your decoder does with the same bytes."""
    wrong = int(wrong)
    if not 0 <= wrong <= 44:
        raise ValueError('choose a number of wrong bytes from 0 to 44')
    qr, img, marks = _phone_picture(wrong, seed)
    show_pictures([('%d wrong byte%s of 44 (in colour: the flipped modules)' % (wrong, '' if wrong == 1 else 's'), img, dict(marks=marks))])
    if bw_decode is not None:
        _require(bw_decode)
        z, v = points(44), _factors(44)
        stream, _ = _stream_of(img, 2, qr.mask)
        f = bw_decode(_R.div(stream, v), z, 16, F)
        _todo(f, 'bw_decode')
        if f is None:
            print('your bw_decode: failure seen')
        else:
            c = _R.mul(v, _R.poly_eval(np.pad(_i(f).ravel(), (0, max(0, 16 - np.size(f))))[:16], z))
            print('your bw_decode:', 'reads it' if np.array_equal(c, qr.blocks[0]) else 'returns ANOTHER codeword')
    return img


# ---------------------------------------------------------------------------
# The mission report
# ---------------------------------------------------------------------------

_STATE = {'format': False, 'mine': None}


def mission_report(ticket=None, coffee=None, sticker=None, phone=None, logo=None):
    """mission_report(ticket=X1, coffee=X2, phone=..., sticker=X3, logo=...): the line to hand in at the end of
    the session. X1, X2, X3: the codewords that your decoders found; phone: the largest number of wrong bytes
    that your phone read in B3; logo: the size of the largest logo that your phone read (part D)."""
    complete = _FIELD['ok']
    print('%-8s %s' % ('field', 'your F_256 is right' if complete else 'not yet: run part A1 with your own mul'))
    parts = ['field OK' if complete else 'field NOT YET']
    print('%-8s %s' % ('format', 'found' if _STATE['format'] else 'not yet: the warm-up'))
    parts.append('format OK' if _STATE['format'] else 'format NOT YET')
    complete = complete and _STATE['format']
    for name, X in (('ticket', ticket), ('coffee', coffee), ('sticker', sticker)):
        if X is None or X is Ellipsis:
            print('%-8s no codeword yet' % name)
            if name != 'sticker':
                complete = False
            continue
        blocks, good, d = _check_level(name, X)
        print('%-8s %d of %d codeword%s right' % (name, sum(good), len(good), 's' if len(good) > 1 else ''))
        parts.append('%s%d/%d' % (d['token'], sum(good), len(good)))
        if name != 'sticker':
            complete = complete and all(good)
    bonus = sticker is not None and sticker is not Ellipsis and all(_check_level('sticker', sticker)[1])
    if phone is not None and phone is not Ellipsis:
        parts.append('phone t=%d' % int(phone))
        print('%-8s reads up to %d wrong bytes of 44' % ('phone', int(phone)))
    else:
        print('%-8s not measured yet: part B3' % 'phone')
        complete = False
    if _STATE['mine']:
        print('%-8s %r' % ('my code', _STATE['mine']))
        parts.append('mine %r' % (_STATE['mine'][:24] + ('...' if len(_STATE['mine']) > 24 else '')))
    else:
        print('%-8s not made yet: part A5' % 'my code')
        complete = False
    if logo is not None and logo is not Ellipsis:
        parts.append('logo %d' % int(logo))
    print('\nTP2 mission report: %s  %s' % (', '.join(parts),
          ('MISSION COMPLETE' + (', with level 3' if bonus else '')) if complete else 'not complete'))


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

def _fail(e):
    msg = str(e)
    if 'TODO' in msg:
        print('NOT YET: ' + msg)
    elif 'ellipsis' in msg.lower():
        print('NOT YET: a TODO is not done yet somewhere (a "..." was used as a value: %s)' % msg)
    else:
        print('NOT YET: the function stops with %s: %s' % (type(e).__name__, msg))


def _todo_line(fn):
    """The first line of the code of fn (comments and strings aside) that still has `...`, or None."""
    try:
        src = textwrap.dedent(inspect.getsource(fn))
        for tok in tokenize.generate_tokens(io.StringIO(src).readline):
            if tok.type == tokenize.OP and tok.string == '...':
                return tok.line.split('#')[0].strip()
    except Exception:                                    # noqa: BLE001  (no source: just run the function)
        return None
    return None


def _unfinished(fn):
    """True (and a message) if the code of fn still has a `...`."""
    line = _todo_line(fn)
    if line is None:
        return False
    print('NOT YET: %s still has a TODO, in the line   %s' % (getattr(fn, '__name__', 'the function'), line))
    return True


def _require(*functions):
    """Stop with a clear message if one of your functions still has a TODO."""
    for fn in functions:
        line = _todo_line(fn)
        if line is not None:
            raise ValueError('%s still has a TODO, in the line   %s   (finish it first)' % (getattr(fn, '__name__', 'a function'), line))


def _same(got, want):
    try:
        g = Field.poly_trim(got)
    except Exception:                                    # noqa: BLE001
        return
    return np.array_equal(g, Field.poly_trim(want))


def check_format(distance):
    """A0: the 32 distances between the format bits of the torn ticket and the 32 codewords."""
    _STATE['format'] = False
    try:
        _todo(distance, 'distance')
        d = _i(distance).ravel()
        r1, r2 = format_bits('ticket')
        want = (FORMAT_CODEWORDS != r1).sum(axis=1) + (FORMAT_CODEWORDS != r2).sum(axis=1)
        if d.shape != (32,):
            print('NOT YET: distance should hold 32 numbers, one per codeword; it has the shape %s' % (np.shape(distance),))
            return
        one = (FORMAT_CODEWORDS != r1).sum(axis=1)
        if np.array_equal(d, one) or np.array_equal(d, want - one):
            print('NOT YET: these are the distances to one copy only; add those to the other copy')
            return
        if not np.array_equal(d, want):
            print('NOT YET: for the codeword 0 the distance is %d (%d wrong bits in the first copy, %d in the second), and yours is %d'
                  % (want[0], one[0], want[0] - one[0], d[0]))
            return
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return
    m = int(np.argmin(want))
    lev = _level('ticket')
    if m != ((_LEVEL_BITS[lev['level']] << 3) | lev['mask']):
        print('NOT YET: the nearest codeword is not the right one')
        return
    _STATE['format'] = True
    print('OK: the nearest codeword is number %d, at distance %d: %s. The next one is at distance %d.'
          % (m, want[m], format_name(m), np.sort(want)[1]))


def check_times_omega(times_omega):
    """omega times each byte, against the reference."""
    if _unfinished(times_omega):
        return
    try:
        for a in range(256):
            got = times_omega(a)
            _todo(got, 'times_omega')
            if int(got) != F256_REFERENCE.MUL[a, 2]:
                print('NOT YET: times_omega(%d) returns %s, and omega times %d is %d' % (a, got, a, F256_REFERENCE.MUL[a, 2]))
                return
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return
    print('OK: times_omega is right for the 256 bytes; for example omega^8 = times_omega(128) = %d' % times_omega(128))


def _points7(n):
    return np.arange(1, n + 1, dtype=np.int64)


def check_encode(rs_encode):
    """The example of Section 4.4 over F_7, then random polynomials over F_256."""
    if _unfinished(rs_encode):
        return
    try:
        got = rs_encode(np.array([3, 2]), _points7(6), F7)
        _todo(got, 'rs_encode')
        if not np.array_equal(_i(got), [5, 0, 2, 4, 6, 1]):
            print('NOT YET: over F_7, the message (3, 2) of the notes gives %s at the points 1, ..., 6, and the notes find (5, 0, 2, 4, 6, 1)' % _fmt(got))
            return
        print('OK: the example of the notes, 3 + 2z over F_7, gives (5, 0, 2, 4, 6, 1)')
        rng = np.random.default_rng(1)
        for n, k in ((44, 16), (255, 223), (10, 1)):
            u = rng.integers(0, 256, k)
            if not np.array_equal(_i(rs_encode(u, points(n), F256_REFERENCE)), _R.poly_eval(u, points(n))):
                print('NOT YET: a random message of RS(%d, %d) over F_256 is not encoded right' % (n, k))
                return
        print('OK: random messages of RS(44, 16), RS(255, 223) and RS(10, 1) over F_256, at the points of QR codes')
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return


def check_erasures(erasure_decode):
    """The example of Section 4.5 over F_7, then random erasures over F_256."""
    if _unfinished(erasure_decode):
        return
    try:
        y = np.array([0, 0, 0, 0, 6, 0])
        er = np.array([True, False, True, True, False, True])
        got = erasure_decode(y, er, _points7(6), 2, F7)
        _todo(got, 'erasure_decode')
        if got is None or not _same(got, [3, 2]):
            print('NOT YET: for y = (?, 0, ?, ?, 6, ?) over F_7 the function returns %s, and the notes find f = 3 + 2z, that is (3, 2)' % _fmt(got))
            return
        print('OK: the example of the notes, y = (?, 0, ?, ?, 6, ?) over F_7, gives f = 3 + 2z')
        rng = np.random.default_rng(2)
        for n, k in ((44, 16), (43, 15), (20, 5)):
            z = points(n)
            for s in (0, 1, (n - k) // 2, n - k):
                u = rng.integers(0, 256, k)
                y = _R.poly_eval(u, z)
                er = np.zeros(n, dtype=bool)
                er[rng.choice(n, s, replace=False)] = True
                y[er] = rng.integers(0, 256, s)                       # whatever the camera returns there
                got = erasure_decode(y, er, z, k, F256_REFERENCE)
                if got is None or not _same(got, u):
                    print('NOT YET: RS(%d, %d) over F_256 with %d erasures is not decoded right' % (n, k, s))
                    return
        print('OK: RS(44, 16), RS(43, 15) and RS(20, 5) over F_256, with up to n - k erasures')
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return


def check_bw(bw_decode):
    """The two examples of Section 4.6, the three words of TD2, then random errors over F_256."""
    if _unfinished(bw_decode):
        return
    try:
        got = bw_decode(np.array([0, 0, 4, 1]), _points7(4), 2, F5)
        _todo(got, 'bw_decode')
        if got is None or not _same(got, [3, 2]):
            print('NOT YET: Example 1 of the notes, y = (0, 0, 4, 1) over F_5: the function returns %s, and the notes find f = 3 + 2z' % _fmt(got))
            return
        print('OK: Example 1 of the notes, y = (0, 0, 4, 1) over F_5, gives f = 3 + 2z')
        got = bw_decode(np.array([0, 3, 3, 2, 4, 3]), _points7(6), 4, F7)
        if got is None or not _same(got, [2, 1, 3, 1]):
            print('NOT YET: Example 2 of the notes, y = (0, 3, 3, 2, 4, 3) over F_7: the function returns %s, and the notes find (2, 1, 3, 1)' % _fmt(got))
            return
        print('OK: Example 2 of the notes, y = (0, 3, 3, 2, 4, 3) over F_7, gives f = 2 + z + 3z^2 + z^3')
        for y, want, what in (((5, 0, 6, 4), [3, 2], 'one wrong symbol'), ((5, 0, 2, 4), [3, 2], 'no wrong symbol'),
                              ((4, 0, 3, 4), [1, 3], 'two wrong symbols: another codeword is nearer'), ((5, 0, 6, 1), None, 'two wrong symbols')):
            got = bw_decode(np.array(y), _points7(4), 2, F7)
            if want is None and got is not None:
                print('NOT YET: TD2, y = %s over F_7 (%s): the function returns %s, and by hand the division left a remainder: failure, None' % (_fmt(y), what, _fmt(got)))
                return
            if want is not None and (got is None or not _same(got, want)):
                print('NOT YET: TD2, y = %s over F_7 (%s): the function returns %s, and by hand you found %s' % (_fmt(y), what, _fmt(got), _fmt(want)))
                return
        print('OK: the words of TD2 over F_7: (5,0,6,4) and (5,0,2,4) give 3 + 2z, (4,0,3,4) gives 1 + 3z, (5,0,6,1) is a failure')
        rng = np.random.default_rng(3)
        for n, k in ((44, 16), (43, 15), (21, 5)):
            t, z = (n - k) // 2, points(n)
            for e in (0, 1, t // 2, t):
                u = rng.integers(0, 256, k)
                y = _R.poly_eval(u, z)
                pos = rng.choice(n, e, replace=False)
                y[pos] ^= rng.integers(1, 256, e)                     # a wrong byte: XOR with a nonzero byte
                got = bw_decode(y, z, k, F256_REFERENCE)
                if got is None or not _same(got, u):
                    print('NOT YET: RS(%d, %d) over F_256 with %d wrong bytes (t = %d) is not decoded right' % (n, k, e, t))
                    return
        print('OK: RS(44, 16), RS(43, 15) and RS(21, 5) over F_256, with up to t wrong bytes')
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return


def check_rs_decode(rs_decode):
    """Errors and erasures together: every (t, s) tried with 2t + s <= n - k."""
    if _unfinished(rs_decode):
        return
    try:
        rng = np.random.default_rng(4)
        n, k = 32, 16
        z = points(n)
        u = rng.integers(0, 256, k)
        x = _R.poly_eval(u, z)
        for s in range(0, n - k + 1, 3):
            for t in range(0, (n - k - s) // 2 + 1):
                pos = rng.permutation(n)
                er = np.zeros(n, dtype=bool)
                er[pos[:s]] = True
                y = x.copy()
                y[pos[:s]] = 0
                y[pos[s:s + t]] ^= rng.integers(1, 256, t)
                got = rs_decode(y, er, z, k, F256_REFERENCE)
                _todo(got, 'rs_decode')
                if got is None or not _same(got, u):
                    print('NOT YET: RS(32, 16) with %d errors and %d erasures (2t + s = %d <= 16) is not decoded right' % (t, s, 2 * t + s))
                    return
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return
    print('OK: RS(32, 16) with t errors and s erasures, for all the pairs tried with 2t + s <= n - k')


def _interleaved(X):
    return _i(X).T.ravel()


def check_deinterleave(deinterleave):
    if _unfinished(deinterleave):
        return
    try:
        X = np.arange(12).reshape(3, 4)
        got = deinterleave(_interleaved(X), 3, 4)
        _todo(got, 'deinterleave')
        if np.shape(got) != (3, 4) or not np.array_equal(_i(got), X):
            print('NOT YET: the codewords\n%s\nare written as %s; the function gives back\n%s' % (X, _interleaved(X), np.asarray(got)))
            return
    except Exception as e:                               # noqa: BLE001
        _fail(e)
        return
    print('OK: the function undoes the interleaving')


# ---------------------------------------------------------------------------
# Part C: four ways to meet the same scratch
# ---------------------------------------------------------------------------

def four_cases(X, rs_decode):
    """Level 3 again, with its codewords X (found in C3): the same scratch and the same dirt on the code as it
    is (interleaved) or with its blocks written one after the other (in order), seen by a reader that knows
    where the scratch is (erasures) or not (errors). Prints the table of C4."""
    _require(rs_decode)
    blocks, good, d = _check_level('sticker', X)
    if not all(good):
        print('Decode level 3 first: the experiment rebuilds the code from its codewords.')
        return
    version, level, mask = d['version'], d['level'], d['mask']
    nb, (n, k) = len(d['codes']), d['codes'][0]
    z, v = points(n), _factors(n)
    N = _size(version)
    clean = _draw(blocks, version, level, mask)
    seen = d['seen']
    scratch = seen == UNKNOWN
    dirt = (seen != clean) & ~scratch
    pos = _data_positions(version)[:8 * nb * n]
    flip = np.array([int(_MASKS[mask](r, c)) for (r, c) in pos])
    rng = np.random.default_rng(6)
    noise = rng.integers(0, 2, (N, N))
    X = np.array(blocks)
    rows = []
    for interleave in (False, True):
        stream = X.T.ravel() if interleave else X.ravel()
        bits = ((stream[:, None] >> (7 - np.arange(8))[None, :]) & 1).ravel() ^ flip
        img = clean.copy()
        for (r, c), bit in zip(pos, bits):
            img[r, c] = bit
        img = img ^ dirt.astype(np.int64)
        row = []
        for known in (False, True):
            M = img.copy()
            M[scratch] = UNKNOWN if known else noise[scratch]
            got_stream, unknown = _stream_of(M, version, mask)
            if interleave:
                Y, ER = got_stream.reshape(n, nb).T, unknown.reshape(n, nb).T
            else:
                Y, ER = got_stream.reshape(nb, n), unknown.reshape(nb, n)
            right, worst = 0, 0
            for j in range(nb):
                wrong = int(np.sum((Y[j] != X[j]) & ~ER[j]))
                worst = max(worst, 2 * wrong + int(ER[j].sum()))
                f = rs_decode(_R.div(Y[j], v), ER[j].copy(), z, k, F256_REFERENCE)
                right += f is not None and np.array_equal(_R.mul(v, _R.poly_eval(np.pad(_i(f).ravel(), (0, max(0, k - np.size(f))))[:k], z)), X[j])
            row.append('%d of %d (largest 2t + s = %d)' % (right, nb, worst))
        rows.append(row)
    print('RS(%d, %d): a codeword is read when 2t + s <= n - k = %d\n' % (n, k, n - k))
    print('%-13s | %-34s | %s' % ('', 'scratch unknown: errors', 'scratch known: erasures'))
    print('-' * 13 + '-+-' + '-' * 34 + '-+-' + '-' * 30)
    for name, row in zip(('in order', 'interleaved'), rows):
        print('%-13s | %-34s | %s' % (name, row[0], row[1]))
