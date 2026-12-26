"""Doodle Diorama, the sound: effects, music and the finished mix. Everything is calculated from numbers: no sound files, no libraries apart from numpy, ffmpeg only reads the voice.

  sound.py list                                                      all effects with their length and meaning
  sound.py one NAME OUT.wav         [--seed 1] [--len .5] [--v .5]     a single effect
  sound.py music SECONDS OUT.wav    [--mood sly] [--marks 7.2,31] [--seed 1]     moods: sly wonder tense funny sad epic calm
  sound.py mix VOICE MUSIC EVENTS.json OUT.wav                       the finished sound, as long as the longer of voice and music
  sound.py check MIX VOICE [EVENTS.json]                             loudness, peak, voice against background, silence, clicks; exit 1 only for real faults

An event of EVENTS.json: { "t": 1.2, "k": "whoosh", "v": 0.42, "len": 0.53, "pan": 0.2, "seed": 3 }     t = second where it starts, k = name, v = loudness (1 = as loud as the voice), pan -1 left to 1 right; len, pan, seed may be missing
Marks: at every one of them the music changes. A plain number lets the composer choose, with a letter behind it you choose: 31r = half a bar of rest just before it (punch line), 31u = up (higher key, more players), 31n = new part.
"""
import difflib, functools, json, math, pathlib, re, subprocess, sys, time, wave, zlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); from computer import ffmpeg, own_python
if __name__ == "__main__": own_python()
import numpy as np

SR, TAU, f32 = 48000, 2 * math.pi, np.float32


# ---------- 1. tools ----------
def N(s): return max(1, int(round(s * SR)))
def tm(n): return np.arange(n, dtype=f32) / SR
def rand(*k): return np.random.default_rng([zlib.crc32(str(x).encode()) for x in k])
def db(x): return 20 * math.log10(max(1e-9, float(x)))
def lin(d): return 10 ** (d / 20)
def soft(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def arch(u, p=1.): y = np.maximum(0, np.sin(f32(np.pi) * np.clip(np.asarray(u, f32), 0, 1))); return y if p == 1 else y * y if p == 2 else y ** f32(p)  # 0, up to 1 in the middle, back to 0
def good(n): k = max(9, (int(n) - 1).bit_length()); return 3 << (k - 2) if n <= 3 << (k - 2) else 1 << k  # a length the FFT likes


@functools.lru_cache(10)
def zed(m): return np.exp(-2j * np.pi * np.arange(m // 2 + 1) / m)  # one sample of delay, for every line of the spectrum


def resp(m, F):
    """What a chain of filters does to every line of the spectrum. ('lp', Hz, q) ('hp', Hz, q) ('bp', Hz, q) ('pk', Hz, q, dB) ('ls', Hz, dB) ('hs', Hz, dB) ('l1', Hz) soft low pass ('bank', [Hz], [q], [loudness], dry)"""
    z = zed(m); H = np.ones(len(z), complex)
    for k, f, *p in F:
        if k == "bank":
            q, a, dry = np.broadcast_to(p[0], np.shape(f)), np.broadcast_to(p[1], np.shape(f)), p[2] if len(p) > 2 else 0; S = np.full(len(z), dry, complex)
            for F0, Q, A in zip(f, q, a): S += A * resp(m, (("bp", F0, Q),))
            H = H * S; continue
        w = TAU * min(f, SR * .49) / SR; c, s = math.cos(w), math.sin(w)
        if k == "l1": e = math.exp(-w); H = H * (1 - e) / (1 - e * z); continue
        if k in ("ls", "hs"):
            A = 10 ** (p[0] / 40); g = 2 * math.sqrt(A) * s / math.sqrt(2); u = 1 if k == "ls" else -1
            b = (A * (A + 1 - u * (A - 1) * c + g), u * 2 * A * (A - 1 - u * (A + 1) * c), A * (A + 1 - u * (A - 1) * c - g)); a = (A + 1 + u * (A - 1) * c + g, -2 * u * (A - 1 + u * (A + 1) * c), A + 1 + u * (A - 1) * c - g)
        else:
            q = p[0] if p else .707; al = s / (2 * q); a = (1 + al, -2 * c, 1 - al)
            if k == "lp": b = ((1 - c) / 2, 1 - c, (1 - c) / 2)
            elif k == "hp": b = ((1 + c) / 2, -1 - c, (1 + c) / 2)
            elif k == "bp": b = (al, 0, -al)
            else: A = 10 ** (p[1] / 40); b, a = (1 + al * A, -2 * c, 1 - al * A), (1 + al / A, -2 * c, 1 - al / A)
        H = H * (b[0] + z * (b[1] + z * b[2])) / (a[0] + z * (a[1] + z * a[2]))
    return H.astype(np.complex64)


def ringing(F): return max([.02] + [min(1.2, 2.6 * max(np.atleast_1d(p[0] if k != "bank" else p[0]).max(), .7) / np.min(f)) for k, f, *p in F if k in ("lp", "hp", "bp", "pk", "bank") and p] or [.02])


def filt(x, *F, tail=0.):
    """causal filters in one step"""
    n = x.shape[-1]; k = n + N(tail) if tail else n; m = good(n + N(min(1.2, ringing(F) + tail))); return np.fft.irfft(np.fft.rfft(x, m) * resp(m, F), m)[..., :k].astype(f32)


def hiss(r, n, *F, ch=0, tilt=0.):
    """noise with a colour that stays; tilt in dB for each octave; ch=2 two independent sides"""
    m = good(n); s = (ch, m // 2 + 1) if ch else (m // 2 + 1,); X = (r.standard_normal(s, f32) + 1j * r.standard_normal(s, f32)) * f32(math.sqrt(m / 2))
    if tilt: X *= (np.maximum(np.arange(m // 2 + 1), 20 * m / SR) * SR / m / 1000) ** f32(tilt / 6.0206)
    if F: X *= resp(m, F)
    X[..., 0] = 0; return np.fft.irfft(X.astype(np.complex64), m)[..., :n].astype(f32)


def bell(f, c, o): return np.exp(-.5 * (np.log2(f / c) / o) ** 2)
def under(f, c, k=1): return 1 / np.sqrt(1 + (f / c) ** (2 * k))
def over(f, c, k=1): return 1 / np.sqrt(1 + (c / f) ** (2 * k))


def _lap(Y, n, nf):  # frames with half overlap back into a line
    h = nf // 2; K = Y.shape[-2]; o = np.zeros(Y.shape[:-2] + ((K + 1) * h,), f32); a = Y[..., 0::2, :]; b = Y[..., 1::2, :]
    o[..., :a.shape[-2] * nf] += a.reshape(a.shape[:-2] + (-1,)); o[..., h:h + b.shape[-2] * nf] += b.reshape(b.shape[:-2] + (-1,)); return o[..., h:h + n]


@functools.lru_cache(4)
def _win(nf): return np.sin(np.pi * (np.arange(nf) + .5) / nf).astype(f32), np.maximum(np.arange(nf // 2 + 1) * SR / nf, 5.).astype(f32)


def _at(n, nf): K = n // (nf // 2) + 2; i = np.clip(np.arange(K) * (nf // 2), 0, n - 1); return K, lambda c: np.asarray(c, f32)[i][:, None]


def gust(r, n, G, ch=0, nf=1024):
    """noise with a colour that moves: G(f, at) = loudness for every frequency f; at(curve) = a curve of n values at the moments that are asked for"""
    w, f = _win(nf); K, at = _at(n, nf); s = (ch, K, nf // 2 + 1) if ch else (K, nf // 2 + 1); X = (r.standard_normal(s, f32) + 1j * r.standard_normal(s, f32)) * f32(math.sqrt(nf / 2)); X *= G(f, at).astype(f32); X[..., 0] = 0
    return _lap(np.fft.irfft(X, axis=-1).astype(f32) * w, n, nf)


def morph(x, G, nf=1024):
    """any sound through a filter that moves, G as in gust"""
    w, f = _win(nf); n = x.shape[-1]; K, at = _at(n, nf); h = nf // 2; p = np.concatenate([np.zeros(x.shape[:-1] + (h,), f32), x, np.zeros(x.shape[:-1] + (nf + h,), f32)], -1); X = np.lib.stride_tricks.sliding_window_view(p, nf, -1)[..., ::h, :][..., :K, :] * w
    return _lap(np.fft.irfft(np.fft.rfft(X, axis=-1) * G(f, at).astype(f32), axis=-1).astype(f32) * w, n, nf)


def decay(n, t60, att=.0008, at=0.):
    """dies away by 60 dB in t60 seconds"""
    t = tm(n) - f32(at); e = np.exp(-6.9078 / t60 * np.maximum(t, 0)); return e * np.clip(t / att, 0, 1) if att else e * (t >= 0)


def line(n, *p): p = np.array(p, float); return np.interp(np.arange(n) / SR, p[:, 0], p[:, 1]).astype(f32)  # straight lines between (second, value)


def slow(r, n, hz, lo=-1., hi=1.):  # a smooth random curve that changes about hz times a second
    k = int(n / SR * hz) + 4; p = r.uniform(lo, hi, k); x = np.arange(n, dtype=f32) * f32(hz / SR) + f32(r.uniform(0, 1)); i = x.astype(np.int32); u = x - i; u = u * u * (3 - 2 * u); return (p[i] * (1 - u) + p[i + 1] * u).astype(f32)


def turn(f, n=None): f = np.asarray(f, float); return np.cumsum(np.full(n, float(f)) if f.ndim == 0 else f) / SR  # how many turns an oscillator has made
def osc(f, n=None, ph=0.): p = turn(f, n) + ph; return np.sin(f32(TAU) * (p - np.floor(p)).astype(f32))


CT = 64  # things that move slowly are calculated for every 64th sample only
def ct(n): return np.arange(n // CT + 2, dtype=f32) * f32(CT / SR)
def glide(c, n): c = np.asarray(c, f32); return (c[:-1, None] + (c[1:] - c[:-1])[:, None] * (np.arange(CT, dtype=f32) / CT)).reshape(-1)[:n]
def wob(r, n, hz): return slow(r, n // CT + 2, hz * CT)


def pulses(f, top=14000., n=None):
    """sharp pulses with the pitch curve f, all harmonics up to top equally strong, no aliasing"""
    p = turn(f, n); a = f32(np.pi) * (p - np.round(p)).astype(f32); K = max(1, int(top / max(20., float(np.max(f))))); s = np.sin(a); s = np.where(np.abs(s) < 1e-5, f32(1e-5), s); y = np.sin((2 * K + 1) * a); y[np.abs(a) < 1e-5] = (2 * K + 1) * f32(1e-5); return (y / s - 1) * f32(1 / (3 * K ** .5) * 2 ** .5)


def modal(n, f, a, t60, ph=0.):
    """a struck body: many tones (Hz, loudness, seconds until silent) at once"""
    f = np.atleast_1d(np.asarray(f, float)); k = f < SR * .46; f = f[k]; a, t60, ph = (np.broadcast_to(np.asarray(v, float), k.shape)[k] for v in (a, t60, ph)); B = 512; s = (-6.9078 / np.maximum(t60, 1e-3) + 1j * TAU * f) / SR
    P = (np.exp(np.outer(np.arange(-(-n // B)) * B, s)) * (a * np.exp(1j * (ph - np.pi / 2)))); Q = np.exp(np.outer(s, np.arange(B)))
    return (P.real.astype(f32) @ Q.real.astype(f32) - P.imag.astype(f32) @ Q.imag.astype(f32)).reshape(-1)[:n]


def put(y, x, at=0., g=1., pan=None):
    """lays a sound into a longer one"""
    i = int(round(at * SR)); j = max(0, -i); i = max(0, i); k = min(x.shape[-1] - j, y.shape[-1] - i)
    if k <= 0: return y
    if y.ndim == 2 and x.ndim == 1: a, b = sides(pan or 0.); y[0, i:i + k] += x[j:j + k] * f32(g * a); y[1, i:i + k] += x[j:j + k] * f32(g * b)
    elif y.ndim == 1 and x.ndim == 2: y[i:i + k] += x.mean(0)[j:j + k] * f32(g)
    else: y[..., i:i + k] += (x if not pan else pan2(x, pan))[..., j:j + k] * f32(g)
    return y


def sides(p): a = (np.clip(p, -1, 1) + 1) * np.pi / 4; return np.sqrt(2) * np.cos(a), np.sqrt(2) * np.sin(a)
def pan2(x, p): a, b = sides(p); return np.stack([(x if x.ndim == 1 else x[0]) * a, (x if x.ndim == 1 else x[1]) * b]).astype(f32)
def dirt(x, g): return np.tanh(x * g) / math.tanh(g)  # warm saturation


ROOMS = {"small": (.32, .003, 9, .55), "room": (.6, .007, 9, .5), "hall": (1.7, .018, 11, .42), "cave": (2.4, .04, 7, .3), "out": (1., .07, 3, .22), "plate": (1.15, .012, 6, .7)}  # seconds until silent, first echo, number of early echoes, how long highs last


@functools.lru_cache(None)
def ir(kind):
    """the answer of a room, two different sides, made of noise that dies away faster in the highs"""
    T, pre, k, hi = ROOMS[kind]; r = rand("room", kind); n = N(T * .92 + pre); t = tm(n); p = N(pre)
    x = gust(r, n, lambda f, at: 10 ** (-3 * at(t) / (T * (hi + (1 - hi) / (1 + (f / 2600) ** 2)) * (1 - .3 * under(f, 140, 2)))) * over(f, 110, 2) * under(f, 9000 if kind != "out" else 3800), ch=2, nf=512)
    x[:, :p] = 0; g = N(.012 if kind != "out" else .09); x[:, p:p + g] *= np.linspace(0, 1, g, dtype=f32)[: x.shape[1] - p] ** .5; e = math.sqrt(float((x ** 2).sum()) / 2)
    for c in (0, 1):
        for j in range(k): i = N(pre + (r.uniform(0, 1) ** 1.2) * (.035 if kind != "out" else .21) + c * .0007); w = N(.0004 if kind != "out" else .002); x[c, i:i + w] += e * .38 * (.86 ** j) * (1 if r.random() < .6 else -1) / math.sqrt(w) * np.hanning(w + 2)[1:-1].astype(f32) * 1.6
    return x / math.sqrt(float((x ** 2).sum()) / 2)


@functools.lru_cache(12)
def _irf(kind, m): return np.fft.rfft(ir(kind), m)


def room(x, kind="small", wet=.2, tail=1.):
    """puts a sound into a room; comes back with two sides"""
    I = ir(kind); n = x.shape[-1]; k = n + int(I.shape[1] * tail); m = good(k); w = np.fft.irfft(np.fft.rfft(x, m) * _irf(kind, m), m)[:, :k].astype(f32) * f32(wet); w[:, :n] += x; return w


# things that are struck: ratios of their tones, ring of the lowest in seconds, how much faster the upper ones die, how much weaker they are, share and colour of the blow itself
MAT = {"wood": ([1, 1.71, 2.43, 3.34, 4.6, 6.2, 8.1], .12, .8, .75, .5, 2600), "metal": ([1, 1.51, 1.98, 2.44, 3.03, 3.77, 4.52, 5.61, 6.93, 8.35], .9, .5, .3, .3, 6500), "glass": ([1, 2.32, 4.25, 6.63, 9.38], .7, .75, .5, .25, 9000),
       "stone": ([1, 1.58, 2.21, 2.95, 3.9, 5.3, 7.1], .05, .6, .35, .7, 4200), "plastic": ([1, 1.83, 2.74, 3.9, 5.5, 7.4], .028, .6, .3, .7, 5200), "skin": ([1, 1.59, 2.14, 2.3, 2.65, 3.16], .3, 1.1, .9, .5, 1800)}


def struck(r, n, what, f, ring=1., hard=1., blow=1.):
    """one blow on wood, metal, glass, stone, plastic or a skin with the lowest tone f"""
    q, T, d, l, b, c = MAT[what]; q = np.array(q) * (1 + .035 * r.uniform(-1, 1, len(q))); a = q ** -l * r.uniform(.55, 1, len(q)) * np.exp(-q * f / (7000 * hard)); a /= math.sqrt((a ** 2).sum()); x = modal(n, f * q, a, T * ring * q ** -d); k = min(n, N(.03))
    x[:k] += hiss(r, k, ("lp", min(16000, c * hard), .6), ("hp", max(60, f * .7), .7)) * decay(k, .007 / hard ** .5 + 1.2 / max(f, 60) * .5, .0002) * f32(b * blow * 1.6); return x


def burst(r, n, t60, *F, att=.0004): k = min(n, N(t60 * 1.15 + .004)); y = np.zeros(n, f32); y[:k] = hiss(r, k, *F) * decay(k, t60, att); return y
def thump(n, f0, f1, fall, t60, att=.0012): t = tm(n); return osc(f1 + (f0 - f1) * np.exp(-t / fall)) * decay(n, t60, att)  # a tone that drops: bodies, drums, blasts


def crackle(n, at, amp, f, t60):
    """hundreds of tiny blips: seconds, loudness, pitch, ring"""
    y = np.zeros(n, f32); K = tm(N(.3))
    for a, g, q, d in zip(np.atleast_1d(at), np.broadcast_to(amp, np.shape(at)), np.broadcast_to(f, np.shape(at)), np.broadcast_to(t60, np.shape(at))):
        i = int(a * SR); k = min(int(d * SR * 1.1) + 8, n - i, len(K))
        if k > 8 and i >= 0 and q < 21000: t = K[:k]; y[i:i + k] += f32(g) * np.exp(f32(-6.9 / d) * t) * np.sin(f32(TAU * q) * t)
    return y


def times(r, rate, sec, a=0.): k = r.poisson(max(.01, rate * sec)); return np.sort(r.uniform(a, a + sec, k))  # moments that come by chance, rate a second
def blub(f, up, t60): n = N(t60 * 1.2); t = tm(n); return np.sin(TAU * f * (t + up * t * t / 2)) * decay(n, t60, .0015)  # a bubble or a drop: a short tone that rises
def beats(r, a, step, n, jit=.05): return np.array([a + i * step + r.normal(0, jit * step) * (i > 0) for i in range(n)])


def grind(r, n, rate, jit=.08, rough=.35):
    """stick and slip: pulses with the speed curve rate, never quite regular"""
    p = turn(rate, n); k = np.arange(1, int(p[-1])); y = np.zeros(n, f32)
    if len(k): i = np.searchsorted(p, k + jit * r.normal(size=len(k))); np.add.at(y, np.clip(i, 0, n - 1), 1 + rough * r.normal(size=len(k)))
    return y


V = {"a": (740, 1180, 2500), "ae": (670, 1650, 2450), "e": (500, 1800, 2500), "i": (300, 2250, 3000), "o": (520, 860, 2450), "u": (330, 850, 2300), "er": (490, 1350, 1750), "uh": (620, 1200, 2450), "m": (260, 1000, 2200)}  # mouth shapes


def throat(src, forms, size=1., width=1., bright=1.):
    """sends a source through a mouth: forms = [(share of the time, shape or (F1, F2, F3)), ...]; size 1 man, 1.17 woman, 1.35 child; bright: how hard the voice presses"""
    n = src.shape[-1]; K = n // 512 + 2; w = np.arange(K) * 512 / n; u = [p[0] for p in forms]; S = np.array([V[p[1]] if isinstance(p[1], str) else p[1] for p in forms], float) * size; C = [np.interp(w, u, S[:, k])[:, None].astype(f32) for k in range(3)]

    def G(f, at):
        q = f * f; H = (f / 500 + .3) / (1 + f / 900) / np.sqrt(1 + q / f32(420 * bright) ** 2); P = 1.
        for c, B, k in ((C[0], 90, .06), (C[1], 110, .05), (C[2], 170, .05), (3500 * size, 320, 0), (4600 * size, 480, 0), (5700 * size, 700, 0), (6900 * size, 900, 0)): b = (B + k * c) * width; c2 = c * c; d = c2 - q; P = P * np.sqrt(d * d + b * b * q) / c2
        return np.minimum(1 / P, 40) * H
    return morph(src, G)


@functools.lru_cache(1)
def _air(): return hiss(rand("air"), 3 << 17, ("hp", 500, .6), ("lp", 7500, .7), tilt=6.)
def air(r, n): a = _air(); i = int(r.integers(0, len(a) - 1)); return np.take(a, np.arange(i, i + n), mode="wrap")  # breath


def cords(r, n, f0, a, breath=.08, bright=1., rough=0.):
    """what comes out of the throat before the mouth shapes it: f0 pitch curve and a loudness curve, one value for every 64 samples (ct)"""
    f = glide(f0 * (1 + .012 * wob(r, n, 28) + .008 * wob(r, n, 6)), n); a = glide(a, n); x = pulses(f, 9000)
    if rough: x = x * (1 - f32(rough * .5) * (1 + .6 * np.sign(osc(f / 2))) * glide(soft(-.6, .6, wob(r, n, 14)), n))
    return (x + air(r, n) * f32(breath * 2.4 / bright)) * a


# ---------- 2. effects ----------
FX, ALIAS = {}, {}
plain = lambda s: re.sub(r"[^a-z0-9]", "", str(s).lower())


def snd(name, sec, group, text, also="", tone=False, swell=False, lev=0.):
    """registers an effect: usual length, group, meaning, other names; tone: a pure pitch is right here; swell: it is meant to begin softly; lev: dB louder or softer than the others at the same v"""
    def deco(f):
        FX[name] = dict(f=f, sec=sec, group=group, text=text, tone=tone, swell=swell, lev=lev, also=also.split())
        for a in [name, *also.split()]: ALIAS[plain(a)] = name
        return f
    return deco


def part(name, r, L, v=.5): y = FX[name]["f"](r, L, v); return y / f32(max(1e-9, np.abs(y).max()))  # one effect inside another, peak 1


# --- movement
def flight(r, L, v, lo, hi, tail=.16, air=1., push=1., wet=.14):
    """something flies past: the colour climbs until it is beside us, then drops, and it crosses from one side to the other"""
    n = N(L + tail); t = tm(n); c = L * r.uniform(.36, .45); a = np.clip(t / c, 0, 1); b = np.clip((t - c) / (L + tail - c), 0, 1); s = np.where(t < c, a * a * (3 - 2 * a) * .55 + .45 * a ** 3, (1 - b) ** 2 * (1 - b * b)).astype(f32)
    dop = 1 - .42 * soft(c - .02, c + .3 * L, t); fc = lo * (hi / lo) ** s * dop; x = gust(r, n, lambda f, at: (bell(f, at(fc) * .62, 1.15) + .45 * bell(f, at(fc) * 1.35, .33)) * (250 / np.maximum(f, 120)) ** .35, ch=2) * s ** 1.3
    x += gust(r, n, lambda f, at: over(f, 2600, 2) * under(f, 3200 + 6500 * at(s), 2), ch=2) * s ** 4 * f32(.24 * air * (.4 + v)) + filt(hiss(r, n, tilt=-3), ("lp", 170, .8), ("hp", 45, .7)) * s * s * f32(.5 * push)
    x *= 1 + .22 * slow(r, n, 24); d = 1 if r.random() < .5 else -1; p = (.5 * d * np.tanh((t - c) / (.2 * L))).astype(f32); m = x.mean(0) * .55; g = (p + 1) * np.pi / 4; y = np.stack([(x[0] * .6 + m) * np.cos(g), (x[1] * .6 + m) * np.sin(g)]) * f32(1.41); return room(y, "small", wet)


@snd("whoosh", .55, "movement", "the camera or a big thing flies past; len and v shape it", "woosh flight fly swoosh", swell=True)
def _(r, L, v): return flight(r, L, v, r.uniform(170, 260), r.uniform(1900, 3000) * (.75 + .6 * v))


@snd("swish", .26, "movement", "light, short: a dissolve, a hand, a cloak", "swipe flick", swell=True)
def _(r, L, v): return flight(r, L, v, r.uniform(700, 1000), r.uniform(4200, 5800), .1, .8, .12, .1)


@snd("arrow", .5, "movement", "an arrow passes and sticks in wood", "dart shot")
def _(r, L, v):
    h = L * .5; x = flight(r, h, v, 900, r.uniform(4200, 5200), .05, 1.2, .05, .05); y = np.zeros((2, N(L + .4)), f32); put(y, x); n = N(.45); t = tm(n); put(y, struck(r, n, "wood", r.uniform(230, 290), 1.1, 1.2) + .5 * osc(r.uniform(105, 125) * (1 + .02 * np.exp(-t / .1))) * (1 + .9 * osc(27, n)) * decay(n, .42), h * .78, 1.5); return room(y, "out", .12)


@snd("whip", .4, "movement", "a whip or a very fast turn", "whipcrack crack")
def _(r, L, v):
    y = np.zeros((2, N(L + .2)), f32); put(y, flight(r, .2, v, 500, 6500, .02, 1.3, .1, .0), 0, .8); n = N(.12); put(y, burst(r, n, .035, ("hp", 900, .7), ("pk", 2800, .8, 7), att=.0001) + .6 * thump(n, 1500, 260, .006, .05), .155, 2.4); return room(y, "out", .3)


# --- small noises
@snd("pop", .16, "small", "something appears, a bubble bursts", "plop appear cork", tone=True)
def _(r, L, v):
    n = N(.16); t = tm(n); f = r.uniform(360, 500) * (1 + r.uniform(1.6, 2.2) * (1 - np.exp(-t / .024))); x = osc(f) * decay(n, .13, .0015) + .3 * osc(f * 2.01) * decay(n, .05) + .8 * burst(r, n, .012, ("bp", 2400, .8)) + .5 * thump(n, 210, 120, .01, .06); return room(x, "small", .15)


@snd("click", .12, "small", "a switch, a mouse button", "switch button")
def _(r, L, v):
    n = N(.16); x = np.zeros(n, f32); f = r.uniform(1500, 1900); put(x, struck(r, N(.06), "plastic", f, 1, 1.3), .0); put(x, struck(r, N(.06), "plastic", f * 1.22, .8, 1.2), r.uniform(.055, .08), .55); put(x, struck(r, N(.09), "wood", r.uniform(300, 360), .5, .6), .0005, .5); return room(x, "small", .1)


@snd("tick", .08, "small", "one tick of a clock or a counter", "tock")
def _(r, L, v): n = N(.12); f = r.uniform(1350, 1700); x = struck(r, n, "metal", f, .055, .9, .7); put(x, struck(r, n, "wood", f * .36, .55, .8), .001, .8); put(x, struck(r, N(.05), "metal", f * 1.6, .03, 1), .014, .35); return room(x, "small", .14)


@snd("clock", 2., "small", "a clock ticks for len seconds", "ticktock tictoc")
def _(r, L, v):
    y = np.zeros((2, N(L + .15)), f32); f = r.uniform(1250, 1500)
    for i in range(max(1, round(L / .5))):
        q = f * (1 if i % 2 == 0 else .8); n = N(.16); x = struck(r, n, "metal", q, .05, .8, .6); put(x, struck(r, n, "wood", q * .33, .7, .8), .002, .9); put(x, struck(r, N(.06), "metal", q * 1.7, .03, 1, .5), .019 + .004 * (i % 2), .4); put(y, room(x, "small", .2), i * .5 + .002 * r.normal() * (i > 0), 1, .08 * (-1) ** i)
    return y


@snd("tap", .1, "small", "a finger taps", "touch")
def _(r, L, v): n = N(.14); return room(struck(r, n, "wood", r.uniform(260, 330), .6, .55, .8) + .5 * thump(n, 150, 110, .01, .05), "small", .15)


@snd("knock", .7, "small", "knuckles on a wooden door, three for .7 s", "woodknock doorknock knocking")
def _(r, L, v):
    k = max(1, round(L / .22)); y = np.zeros(N(L + .3), f32); f = r.uniform(170, 205)
    for i, a in enumerate(beats(r, 0, .185, k, .06)): n = N(.3); put(y, (struck(r, n, "wood", f * r.uniform(.98, 1.02), 1.25, .75, 1.1) + .8 * modal(n, [f * .62, f * 1.31], [.8, .5], [.13, .1])) * [1, .82, .95][i % 3], a)
    return room(y, "room", .16)


# --- blows
@snd("thud", .35, "blows", "something heavy falls on the floor", "fall drop land bump")
def _(r, L, v):
    n = N(.5); f = r.uniform(.9, 1.12); x = 1.2 * thump(n, 125 * f, 52 * f, .035, .3) + .9 * burst(r, n, .09, ("lp", 520, .8), ("hp", 60, .7), att=.001) + .4 * burst(r, n, .035, ("bp", 1300, .6)) + .3 * struck(r, n, "wood", 170 * f, .8, .5); put(x, .45 * thump(N(.3), 105 * f, 58 * f, .02, .13) + .35 * burst(r, N(.3), .05, ("lp", 700, .7)), r.uniform(.12, .16), .6); return room(dirt(x, 1.3), "room", .13)


@snd("punch", .25, "blows", "a cartoon blow", "hit smack")
def _(r, L, v): n = N(.35); f = r.uniform(.9, 1.15); x = 1.1 * thump(n, 210 * f, 62 * f, .018, .19) + 1.2 * burst(r, n, .055, ("bp", 850 * f, .55)) + .7 * burst(r, n, .018, ("hp", 2000, .7), ("lp", 7000, .7)) + .35 * burst(r, n, .11, ("lp", 320, .7)); return room(dirt(x, 2.), "small", .14)


@snd("slap", .2, "blows", "a flat hand", "clap1")
def _(r, L, v): n = N(.25); f = r.uniform(.9, 1.15); x = 1.3 * burst(r, n, .03, ("bp", 1500 * f, .6), att=.0002) + .8 * burst(r, n, .012, ("hp", 3000, .7), att=.0001) + .5 * thump(n, 420 * f, 190, .008, .05); return room(x, "room", .2)


@snd("bonk", .3, "blows", "a hollow knock on a head", "woodblock headhit")
def _(r, L, v): n = N(.4); f = r.uniform(480, 620); t = tm(n); x = osc(f * (1 + .12 * np.exp(-t / .012))) * decay(n, .16) + .45 * osc(f * 2.42, n) * decay(n, .07) + .2 * osc(f * 4.1, n) * decay(n, .03) + .5 * burst(r, n, .01, ("bp", 1900, .7)) + .35 * thump(n, 200, 130, .02, .09); return room(x, "small", .2)


@snd("boom", 1.8, "blows", "one deep blow, a heavy thing or a big word", "deepboom bass bang")
def _(r, L, v):
    n = N(L + .2); t = tm(n); f = r.uniform(.92, 1.1); x = 1.3 * osc(30 * f + 62 * f * np.exp(-t / .07)) * decay(n, L * .9, .002) + .5 * osc(61 * f + 70 * np.exp(-t / .05)) * decay(n, L * .4, .002); x = dirt(x, 1.6) + gust(r, n, lambda q, at: under(q, 90 + 2400 * np.exp(-at(t) / .06), 2) * over(q, 40)) * decay(n, L * .55, .001) * 1.1 + .35 * burst(r, n, .03, ("bp", 1800, .5)); return room(x, "hall", .3)


@snd("impact", 1.8, "blows", "film blow: boom, metal and dust together", "hit2 slam cinematic")
def _(r, L, v):
    n = N(L + .3); t = tm(n); f = r.uniform(.92, 1.1); x = dirt(1.3 * osc(34 * f + 80 * np.exp(-t / .045)) * decay(n, L * .75, .001), 1.8) + 1.2 * gust(r, n, lambda q, at: under(q, 110 + 7000 * np.exp(-at(t) / .05), 2)) * decay(n, L * .4, .0006)
    k = r.uniform(.9, 1.15); m = np.array([112, 171, 263, 389, 527, 760, 1140, 1710, 2380]) * k; x += .5 * modal(n, np.concatenate([m, m * 1.004]), np.concatenate([m, m]) ** -.45 * 9 * r.uniform(.5, 1, 18), L * .6 * (m[0] / np.concatenate([m, m])) ** .35); return room(x, "hall", .34)


@snd("explosion", 3., "blows", "crack, ball of fire, long rumble, falling stones", "explode blast bomb")
def _(r, L, v):
    n = N(L); t = tm(n); f = r.uniform(.9, 1.1); a = 1 - .55 * soft(.0, .05, t) + .75 * soft(.03, .11, t) * np.exp(-t / .5)
    x = gust(r, n, lambda q, at: under(q, 130 + 9000 * np.exp(-at(t) / .16) + 900 * np.exp(-at(t) / .7), 2) * (300 / np.maximum(q, 60)) ** .4, ch=2) * a * decay(n, L * .62, .0004) * 1.5
    x += dirt(1.4 * osc(33 * f + 75 * np.exp(-t / .09)) * decay(n, 1.3, .001) + burst(r, n, .02, ("hp", 500, .7), att=.0001), 2.) + hiss(r, n, ("lp", 95, .8), ("hp", 28, .7)) * (1.1 + .9 * slow(r, n, 9)) * soft(.05, .3, t) * decay(n, L * .95, .0) * 3.2
    k = int(46 * L / 3); at = .3 + (L - .6) * r.beta(1.1, 2.4, k); y = np.zeros((2, n), f32)
    for i in range(k): put(y, struck(r, N(.09), "stone", r.uniform(260, 1300), r.uniform(.6, 1.6), .8), at[i], r.uniform(.05, .24) * (1 - .5 * at[i] / L), r.uniform(-.7, .7))
    return room(dirt(x, 1.15) + y, "out", .3)


@snd("cannon", 1.6, "blows", "a cannon or a gun of old times", "gun shoot fire1")
def _(r, L, v):
    n = N(L); t = tm(n); x = dirt(1.5 * osc(42 + 130 * np.exp(-t / .03)) * decay(n, .55, .0005) + 1.3 * gust(r, n, lambda q, at: under(q, 160 + 8000 * np.exp(-at(t) / .035), 2)) * decay(n, .5, .0003), 1.7) + .5 * gust(r, n, lambda q, at: bell(q, 700 * np.exp(-at(t) / .8) + 160, 1.)) * soft(.05, .2, t) * decay(n, L * .8, 0); return room(x, "out", .5)


@snd("crash", 1.3, "blows", "a pile of things falls down", "collapse breakdown")
def _(r, L, v):
    n = N(L + .2); y = np.zeros((2, n), f32); put(y, thump(N(.4), 140, 60, .03, .26) + 1.2 * burst(r, N(.4), .14, ("lp", 3800, .6)), 0, 1.3); k = int(20 * L / 1.3); at = np.sort(L * .85 * r.beta(.75, 1.9, k)); at[0] = .004
    for i, a in enumerate(at): w = ["wood", "metal", "wood", "stone", "glass"][int(r.integers(5))]; f = {"wood": (140, 520), "metal": (380, 1500), "stone": (300, 900), "glass": (1500, 3200)}[w]; put(y, struck(r, N(.45), w, r.uniform(*f), {"metal": .35, "glass": .5}.get(w, 1.), 1.1, 1.2), a, r.uniform(.35, 1) * (1 - .55 * a / L), r.uniform(-.7, .7))
    return room(y, "room", .22)


@snd("glass", 1.2, "blows", "glass breaks and falls in pieces", "shatter window breakglass glassbreak")
def _(r, L, v):
    n = N(L); y = np.zeros((2, n), f32); k = N(.3); put(y, 1.5 * burst(r, k, .05, ("hp", 1500, .7), ("pk", 4200, 1, 5), att=.0002) + .5 * struck(r, k, "glass", r.uniform(900, 1200), .25, 1.2, 1.5) + .4 * thump(k, 260, 140, .01, .06))
    a = np.concatenate([.002 + .1 * r.beta(1, 2, 16), .08 + (L - .3) * r.beta(1, 2.3, 34)])
    for i, u in enumerate(a): f = r.uniform(2300, 7800) if r.random() < .75 else r.uniform(1300, 2300); d = r.uniform(.04, .22); m = N(d * 1.1); put(y, modal(m, f * np.array([1, 1.47, 2.09, 2.71]) * (1 + .05 * r.normal(size=4)), [.9, .6, .45, .3], d * np.array([1, .8, .55, .4]), 1.) + .25 * burst(r, m, .006, ("hp", 5000, .7)), u, r.uniform(.12, .5) * (1 - .6 * u / L), r.uniform(-.8, .8))
    return room(y, "room", .16)


# --- metal and bells
@snd("bell", 1.6, "metal", "small bell, once: idea, shop door, desk", "smallbell ding deskbell handbell chime", tone=True)
def _(r, L, v):
    n = N(L); f = r.uniform(1500, 1850); q = np.array([1, 2.42, 2.76, 4.1, 5.4, 7.2]); x = modal(n, np.concatenate([f * q, f * q * 1.0021]), np.array([1, .3, .55, .34, .26, .14, .4, .14, .25, .16, .12, .07]) * r.uniform(.8, 1, 12), np.array([1, .6, .55, .36, .24, .14] * 2) * min(L, 2.4) * .95, r.uniform(0, 6, 12)); return room(x + .5 * burst(r, n, .012, ("bp", 5200, .6), att=.0001), "room", .16)


@snd("bigbell", 4.5, "metal", "a huge church bell, once", "hugebell churchbell towerbell bellbig toll", tone=True)
def _(r, L, v):
    n = N(L); f = r.uniform(112, 138); q = np.array([.5, 1, 1.19, 1.5, 2, 2.51, 2.66, 3.01, 4.17, 5.42, 6.79, 8.2]); a = np.array([.42, .62, .6, .26, .85, .3, .34, .42, .3, .2, .13, .08]); d = np.array([2.4, 1.9, 1.5, .9, 1.05, .6, .55, .5, .33, .24, .17, .12]) * L * .62
    x = modal(n, np.concatenate([f * q, f * q + r.uniform(.35, 1.1, 12)]), np.concatenate([a, a * r.uniform(.4, .9, 12)]), np.concatenate([d, d]), r.uniform(0, 6, 24)) + .9 * burst(r, n, .09, ("bp", 2300, .5), att=.0004) + .7 * thump(n, 190, 95, .02, .16); return room(x, "hall", .3)


@snd("gong", 3.5, "metal", "a big gong, blooms after the blow", "tamtam", tone=True)
def _(r, L, v):
    n = N(L); k = 44; f = np.sort(np.concatenate([[78, 117, 158, 203], 90 * 2 ** np.linspace(.95, 5.3, k - 4) * 2 ** (r.uniform(-.05, .05, k - 4))])) * r.uniform(.92, 1.08); late = .02 + .33 * np.maximum(0, np.log2(f / 78) / 5) ** 1.2; d = L * 1.05 / (1 + (f / 900) ** .8); a = (f / 78) ** -.42 * r.uniform(.4, 1, k); ph = r.uniform(0, 6, k)
    x = modal(n, f, a, d, ph) - modal(n, f, a, 1 / (1 / d + 1 / (late * 2.6)), ph); x += .7 * thump(n, 120, 76, .03, .5, .004) + .22 * burst(r, n, .1, ("lp", 900, .7), att=.003) + .16 * gust(r, n, lambda q, at: bell(q, 2600, .9)) * soft(.03, .4, tm(n)) * decay(n, L * .5, 0) * np.abs(a).sum() * .3; return room(x, "hall", .24)


@snd("coin", .9, "metal", "one coin falls and dances until it lies still", "money penny", tone=True)
def _(r, L, v):
    n = N(L + .15); y = np.zeros(n, f32); f = r.uniform(3300, 4300); a, step, g = 0., .2 * L / .9, 1.
    while a < L * .8 and step > .012: put(y, modal(N(.4), f * np.array([1, 1.73, 2.33, 2.9, 3.9]) * (1 + .01 * r.normal(size=5)), r.uniform(.4, 1, 5) * [1, .8, .6, .4, .3], np.array([.34, .26, .2, .14, .1]) * (.4 + .6 * g)) + .35 * burst(r, N(.4), .006, ("bp", 6000, .6), att=.0001) + .2 * struck(r, N(.4), "wood", 420, .4, .6), a, g); a += step; step *= .7; g *= .74
    return room(y, "room", .15)


@snd("coins", 1.1, "metal", "a handful or a purse of coins", "gold treasure jingle purse", tone=True)
def _(r, L, v):
    n = N(L + .2); y = np.zeros((2, n), f32); k = int(36 * L); at = np.sort(L * .8 * r.beta(1.1, 1.7, k)); at[0] = 0
    for i, a in enumerate(at): f = r.uniform(2500, 5200); m = N(.3); put(y, modal(m, f * np.array([1, 1.62, 2.31, 3.1]) * (1 + .03 * r.normal(size=4)), r.uniform(.4, 1, 4) * [1, .8, .6, .4], r.uniform(.07, .24) * np.array([1, .8, .6, .5])) + .3 * burst(r, m, .005, ("bp", 5200, .5), att=.0001) + .16 * struck(r, m, "metal", r.uniform(700, 1300), .06), a, r.uniform(.3, 1), r.uniform(-.5, .5))
    return room(y, "room", .14)


@snd("clink", .7, "metal", "two glasses or a fine blow on metal", "cheers toast glasses", tone=True)
def _(r, L, v):
    n = N(L + .1); f = r.uniform(1750, 2150); x = np.zeros(n, f32)
    for q, a in ((1, 0), (r.uniform(1.08, 1.16), .0015), (1.01, r.uniform(.05, .075))): put(x, modal(n, f * q * np.array([1, 1.003, 2.31, 4.2, 6.5]), np.array([.9, .3, .6, .4, .22]) * r.uniform(.8, 1, 5), np.array([.85, .8, .5, .28, .16]) * L / .7) + .4 * burst(r, n, .006, ("bp", 6500, .6), att=.0001), a, 1 if a < .01 else .35)
    return room(x, "room", .15)


@snd("sword", 1., "metal", "a blade is drawn and rings", "blade knife shing draw", tone=True)
def _(r, L, v):
    n = N(L); t = tm(n); e = .26 * L; f = np.array([1870, 2590, 3340, 4210, 5230, 6480, 7930, 9600]) * r.uniform(.93, 1.08); fc = (2300 + 5200 * np.clip(t / e, 0, 1) ** 1.4) * r.uniform(.95, 1.05)
    s = gust(r, n, lambda q, at: bell(q, at(fc), .5) + .3 * bell(q, at(fc) * 1.9, .4), nf=512) * soft(0, .03, t) * (1 - soft(e, e + .06, t)) * (.6 + .4 * soft(-.5, .5, slow(r, n, 70)))
    m = modal(n, np.concatenate([f, f * 1.0017]), r.uniform(.4, 1, 16) * np.concatenate([f, f]) ** -.3 * 9, np.tile(np.array([1.1, 1, .95, .85, .7, .55, .4, .3]), 2) * L * .9, r.uniform(0, 6, 16)); up = np.interp(t, [0, e * .4, e, e + .02], [0, .12, .75, 1]).astype(f32); return room(1.05 * s + .55 * m * up, "room", .2)


@snd("swords", .8, "metal", "two blades meet", "swordclash clash duel fence", tone=True)
def _(r, L, v):
    n = N(L); x = np.zeros(n, f32)
    for a, g in ((0, 1.), (r.uniform(.035, .06), .5)): f = r.uniform(1250, 1700); x2 = modal(n, f * np.array([1, 1.37, 1.94, 2.61, 3.4, 4.35, 5.6]) * (1 + .02 * r.normal(size=7)), r.uniform(.5, 1, 7) * [.7, .8, 1, .8, .6, .5, .3], np.array([.5, .7, .8, .7, .5, .35, .2]) * L); put(x, x2 + .9 * burst(r, n, .02, ("bp", 4200, .5), att=.0001), a, g)
    return room(x, "room", .2)


@snd("chain", .9, "metal", "a chain rattles", "chains shackles rattle")
def _(r, L, v):
    n = N(L + .1); y = np.zeros((2, n), f32); at = np.sort(np.concatenate([c + r.normal(0, .035, 7) for c in np.arange(.05, L * .9, .16)])); f0 = r.uniform(900, 1250)
    for a in np.maximum(0, at): m = N(.16); f = f0 * r.choice([1, 1.19, 1.41, 1.72, 2.1]) * r.uniform(.96, 1.04); put(y, struck(r, m, "metal", f, r.uniform(.06, .15), 1, 1.4) + .35 * struck(r, m, "stone", 480, .5, .5), a, r.uniform(.25, 1), r.uniform(-.4, .4))
    return room(y, "room", .16)


@snd("anvil", 1.4, "metal", "a hammer on an anvil", "smith forge blacksmith", tone=True)
def _(r, L, v):
    n = N(L); f = np.array([880, 1290, 1905, 2560, 3270, 4180, 5390, 6850, 8300]) * r.uniform(.93, 1.08); a = np.array([.3, .5, 1, .8, .75, .5, .4, .25, .15]); d = np.array([.5, .85, 1.15, 1., .85, .6, .4, .28, .2]) * L
    h = lambda: modal(n, np.concatenate([f, f * 1.0013]), np.concatenate([a, a * .7]) * r.uniform(.7, 1, 18), np.concatenate([d, d]), r.uniform(0, 6, 18)) + 1.1 * burst(r, n, .016, ("bp", 3800, .5), att=.0001) + .8 * thump(n, 260, 150, .01, .09); x = h(); put(x, h(), r.uniform(.12, .17), .2); return room(x, "room", .2)


@snd("clang", .9, "metal", "a pan, a pot, a helmet falls", "pan pot metal helmet bucket", tone=True)
def _(r, L, v):
    n = N(L); x = np.zeros(n, f32); f = r.uniform(420, 640); a, s, g = 0., .16, 1.
    while a < L * .7 and s > .025: put(x, struck(r, N(.6), "metal", f * r.uniform(.98, 1.02), .7, 1, 2.) + .4 * thump(N(.6), 210, 130, .01, .08), a, g); a += s; s *= .68; g *= .55
    return room(x, "room", .18)


# --- house and tools
@snd("creak", .9, "house", "old wood: door, floor, bed, ship", "squeakydoor floorboard hinge")
def _(r, L, v):
    n = N(L); t = tm(n); u = t / L; rate = r.uniform(38, 52) * 2 ** (r.uniform(1.6, 2.3) * arch(u * .92 + .05, 1.5) + .3 * slow(r, n, 5)); f = np.array([330, 560, 890, 1370, 1980, 2760, 3900]) * r.uniform(.88, 1.12); x = filt(grind(r, n, rate, .05, .5), ("bank", f, 16, r.uniform(.5, 1, 7) * [1, .9, 1, .9, .7, .5, .3], .02), ("hp", 180, .7), tail=.05)
    e = arch(u, .6) * (.65 + .5 * slow(r, n, 7, 0, 1)); x[:n] *= e; x[n:] *= e[-1]; return room(x, "room", .22)


@snd("squeak", .35, "house", "a small wheel, a mouse, a shoe", "squeal eek", tone=True)
def _(r, L, v): n = N(L); t = tm(n) / L; f = r.uniform(1500, 1900) * (1 + .55 * arch(t * 1.1, 1.5) + .03 * slow(r, n, 40)); p = pulses(f, 12000); x = filt(p, ("bp", 2600, 1.1)) + .35 * filt(p, ("bp", 5200, 1.4)); return room(x * arch(t, .7) * (1 + .3 * slow(r, n, 55)) + .04 * hiss(r, n, ("hp", 3000, .7)) * arch(t), "room", .16)


def latch(r): n = N(.16); x = struck(r, n, "metal", r.uniform(820, 980), .05, .9, 1.2); put(x, struck(r, n, "metal", r.uniform(1250, 1500), .035, 1, 1.2), r.uniform(.026, .04), .7); return x + .5 * struck(r, n, "wood", 260, .5, .6)


@snd("door_open", .95, "house", "handle, creak, air", "dooropen opendoor door")
def _(r, L, v):
    n = N(L); y = np.zeros((2, n + N(.2)), f32); a = latch(r); put(y, a / np.abs(a).max(), 0, .8); put(y, part("creak", r, L * .66), .14, .5); put(y, gust(r, n, lambda f, at: bell(f, 330, 1.2)) * arch(tm(n) / L, 2), .05, .035); return room(y, "room", .12)


@snd("door_close", .6, "house", "a heavy door falls shut", "doorclose closedoor doorslam slamdoor gate")
def _(r, L, v):
    n = N(L + .2); y = np.zeros(n, f32); a = .1; m = N(.5); k = N(.14); f = r.uniform(.92, 1.08); put(y, gust(r, k, lambda q, at: bell(q, 420, 1.1)) * np.linspace(0, 1, k, dtype=f32) ** 2, 0, .3)
    put(y, 1.1 * thump(m, 120 * f, 66 * f, .025, .24) + 1.5 * struck(r, m, "wood", 128 * f, 1.5, 1., 1.5) + .6 * struck(r, m, "wood", 310 * f, .9, 1., 1.) + .8 * burst(r, m, .06, ("lp", 1500, .7)) + .35 * burst(r, m, .02, ("bp", 2600, .7)), a); put(y, latch(r), a + .012, .55)
    for i in range(3): put(y, struck(r, N(.1), "metal", r.uniform(1300, 2300), .03, 1, 1), a + .05 + .032 * i + r.uniform(0, .012), .16 / (i + 1))
    return room(dirt(y, 1.3), "hall", .22, .6)


@snd("lock", .5, "house", "key and bolt", "key unlock bolt")
def _(r, L, v):
    y = np.zeros(N(L + .15), f32)
    for a, g in ((0, .35), (.045, .25), (.1, .4), (.27 * L / .5, 1.)): put(y, struck(r, N(.15), "metal", r.uniform(1500, 2400) if g < .9 else 760, .035 if g < .9 else .08, 1, 1.3) + (.7 * struck(r, N(.15), "wood", 230, .7, .7) if g > .9 else 0), a + r.uniform(0, .01), g)
    return room(y, "room", .15)


@snd("stone_slide", 1.4, "house", "a heavy stone or slab is pushed", "stoneslide rockslide slab tomb grind scrape")
def _(r, L, v):
    n = N(L); t = tm(n); e = soft(0, .12 * L, t) * (1 - soft(.86 * L, .93 * L, t)) * (.62 + .5 * slow(r, n, 6, 0, 1)); g = np.abs(slow(r, n, 75)) ** 1.5 * 1.5 + .3
    x = hiss(r, n, ("bp", 230, .5), ("ls", 120, 4), tilt=-2, ch=2) * g * 1.4 + gust(r, n, lambda f, at: bell(f, 900 + 500 * at(e), .8), ch=2) * np.abs(slow(r, n, 130)) * .55 + hiss(r, n, ("lp", 90, .9), ("hp", 35, .7)) * .9
    k = times(r, 45, L * .8, .04); x = x * e + crackle(n, k, r.uniform(.05, .4, len(k)) ** 1.5 * 1.6, r.uniform(500, 2600, len(k)), r.uniform(.008, .03, len(k))); m = N(.4); y = np.zeros((2, n + N(.25)), f32); put(y, x); put(y, thump(m, 110, 62, .02, .2) + .8 * struck(r, m, "stone", 210, 1.6, .8), .93 * L, 1.1); return room(y, "hall", .2, .6)


@snd("hammer", 1.1, "house", "three blows on a nail; len decides how many", "nail hammering carpenter")
def _(r, L, v):
    k = max(1, round(L / .36)); y = np.zeros(N(L + .15), f32); f = r.uniform(1750, 2150)
    for i, a in enumerate(beats(r, 0, .35, k, .04)): n = N(.3); put(y, struck(r, n, "metal", f * (1 + .06 * i), .11, 1, 1.4) * .7 + struck(r, n, "wood", 205 * (1 + .03 * i), 1.1, .9, 1.4) + .5 * thump(n, 190, 105, .012, .1), a, r.uniform(.85, 1))
    return room(y, "room", .2)


@snd("saw", 1.3, "house", "a hand saw in wood", "sawing woodsaw")
def _(r, L, v):
    n = N(L); y = np.zeros(n, f32); a, i = 0., 0
    while a < L - .12:
        d = r.uniform(.24, .3) * (1 if i % 2 == 0 else .85); m = N(min(d, L - a)); u = tm(m) / d; s = arch(u, .7); push = i % 2 == 0; rate = (95 if push else 120) * (.45 + .75 * s); teeth = grind(r, m, rate, .1, .3); x = filt(teeth, ("bank", [310, 640, 1150, 1900, 2900], 4, [1, 1, .9, .7, .5], .15)) * 1.5 + gust(r, m, lambda f, at: bell(f, 900 + 1700 * at(s), 1.3)) * (.55 + .45 * slow(r, m, 160, 0, 1)) * .9
        put(y, x * s, a, 1 if push else .5); a += d + .02; i += 1
    return room(y, "room", .14)


@snd("dig", .9, "house", "a shovel goes into the ground and throws the earth away", "shovel digging spade earth dirt")
def _(r, L, v):
    y = np.zeros((2, N(L + .1)), f32); n = N(.3); t = tm(n); x = gust(r, n, lambda f, at: bell(f, 1500 + 1500 * at(t) / .3, 1.), nf=512) * arch(t / .26, .8) * (.3 + np.abs(slow(r, n, 170))) + .4 * struck(r, n, "metal", r.uniform(1500, 1900), .1, 1, 1) + .8 * thump(n, 140, 82, .02, .12, .004); put(y, x / np.abs(x).max()); a = .52 * L; k = np.sort(a + (L - a) * r.beta(1.3, 2.2, 70)); put(y, crackle(y.shape[1], k, r.uniform(.05, .5, 70) ** 1.5 * 2, r.uniform(500, 3600, 70), r.uniform(.004, .02, 70))); m = N(.25); put(y, .4 * burst(r, m, .12, ("bp", 420, .5), att=.01) + .16 * burst(r, m, .16, ("bp", 2600, .6), att=.015), a, 1.); return room(y, "out", .08)


@snd("zip", .4, "house", "a zipper, a tape measure", "zipper tape")
def _(r, L, v): n = N(L); u = tm(n) / L; rate = 70 + 260 * u ** 1.3; x = filt(grind(r, n, rate, .03, .2), ("bank", [1500, 2600, 4100, 6200], 5, [.8, 1, .8, .5], .1)) * 1.6 + gust(r, n, lambda f, at: bell(f, 2200 + 4200 * at(u), .7)) * .35; return room(x * soft(0, .03, u) * (1 - soft(.93, 1, u)), "small", .12)


@snd("cash", .9, "house", "cash register: drawer and bell", "kaching chaching register sale", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L + .2)), f32); m = N(.3)
    for a, g in ((0, .8), (.06, .5), (.1, .9)): put(y, struck(r, m, "metal", r.uniform(700, 1100), .05, .9, 1.6) + .5 * struck(r, m, "wood", 210, .8, .7), a, g)
    put(y, FX["bell"]["f"](r, L * 1.1, v), .17, 1.1); put(y, FX["coins"]["f"](r, .5, v), .2, .35); return y


# --- steps and ways
def walk(r, L, step, one, jit=.045, wet=.12, where="small"):
    k = max(1, int(L / step + .35)); y = np.zeros((2, N(k * step + .25)), f32)
    for i, a in enumerate(beats(r, 0, step, k, jit)): put(y, one(i), a, r.uniform(.78, 1), .14 * (-1) ** i)
    return room(y, where, wet)


@snd("steps_stone", 1.8, "steps", "walking on stone or tiles", "steps footsteps step walk walking stepsstone stonesteps heels")
def _(r, L, v):
    f = r.uniform(.92, 1.1)
    def one(i): n = N(.24); q = f * (1 if i % 2 else 1.05); x = struck(r, n, "stone", 330 * q, 1.1, 1, 1.2) + .6 * struck(r, n, "wood", 128 * q, .75, .6) + .3 * burst(r, n, .012, ("hp", 2500, .7)); put(x, .4 * struck(r, n, "stone", 520 * q, .6, .9) + .22 * burst(r, n, .045, ("bp", 4200, .6), att=.008), r.uniform(.075, .1)); return x
    return walk(r, L, .46, one, wet=.2, where="room")


@snd("steps_wood", 1.8, "steps", "walking on a wooden floor, a ship, stairs", "stepswood woodsteps stairs")
def _(r, L, v):
    f = r.uniform(.92, 1.1)
    def one(i): n = N(.32); q = f * (1 if i % 2 else 1.06); x = struck(r, n, "wood", 98 * q, 1.5, .55, .8) + .7 * thump(n, 130 * q, 82 * q, .015, .14) + .35 * struck(r, n, "wood", 390 * q, .5, .9); put(x, .5 * struck(r, n, "wood", 140 * q, .9, .6), r.uniform(.08, .11)); return x
    y = walk(r, L, .46, one, wet=.16, where="room"); c = FX["creak"]["f"](r, .35, v); return put(y, c, .46 * max(0, int(L / .46) - 1) + .05, .1) if L > .8 else y


@snd("steps_grass", 1.8, "steps", "walking through grass or leaves", "stepsgrass grass leaves stepsleaves rustle bush")
def _(r, L, v):
    def one(i):
        n = N(.27); t = tm(n); e = soft(0, .05, t) * (1 - soft(.08, .25, t)); x = gust(r, n, lambda f, at: bell(f, 3300 + 1500 * at(e), .95), nf=512) * e * (.25 + 1.2 * np.abs(slow(r, n, 120)) ** 1.5) + .13 * thump(n, 120, 78, .02, .1, .006); k = times(r, 190, .19); return x + crackle(n, k, r.uniform(.05, .35, len(k)), r.uniform(2200, 7500, len(k)), r.uniform(.002, .008, len(k)))
    return walk(r, L, .48, one, wet=.05)


@snd("steps_snow", 1.8, "steps", "walking on snow, crunching", "stepssnow snow snowsteps crunch gravel stepsgravel sand")
def _(r, L, v):
    def one(i):
        n = N(.3); t = tm(n); e = soft(0, .03, t) * (1 - soft(.1, .27, t)); q = r.uniform(.9, 1.1); k = np.sort(.012 + .22 * r.beta(1.3, 1.6, 150)); x = crackle(n, k, r.uniform(.1, 1, 150) ** 2, q * r.uniform(700, 3800, 150), r.uniform(.003, .011, 150)) * 1.1 + gust(r, n, lambda f, at: bell(f, q * (1500 - 500 * at(e)), .7), nf=512) * e * np.abs(slow(r, n, 210)) * 1.1 + .22 * thump(n, 125, 76, .02, .12, .004)
        s = N(.11); return put(x, osc(q * (620 + 190 * soft(0, .1, tm(s)))) * arch(np.linspace(0, 1, s)).astype(f32) * np.abs(slow(r, s, 160)), .07, .16)
    return walk(r, L, .52, one, wet=.05)


@snd("run", 1.2, "steps", "somebody runs", "running runaway sprint flee")
def _(r, L, v):
    f = r.uniform(.9, 1.1)
    def one(i): n = N(.17); q = f * (1 if i % 2 else 1.07); return .9 * thump(n, 165 * q, 86 * q, .012, .1) + struck(r, n, "stone", 300 * q, .8, .8, 1.3) * .7 + .4 * burst(r, n, .05, ("bp", 2300, .5), att=.004) + .3 * burst(r, n, .1, ("bp", 700, .6), att=.02)
    return walk(r, L, .185, one, .05, .12, "room")


@snd("horse", 1.6, "steps", "a galloping horse", "gallop hooves horses ride")
def _(r, L, v):
    y = np.zeros((2, N(L + .2)), f32); c = .43; f = [610, 540, 690, 570]; g = 0
    while g * c < L - .1:
        for i, (a, w) in enumerate(((0, .75), (.105, .85), (.21, 1.))):
            n = N(.2); q = f[(i + g) % 4] * r.uniform(.96, 1.04); x = 1.15 * modal(n, q * np.array([1, 2.05, 3.3, 5.1]), [1, .6, .35, .18], [.075, .05, .03, .018]) + .34 * thump(n, 150, 82, .015, .09) + .7 * burst(r, n, .02, ("bp", 1500, .6)) + .3 * burst(r, n, .07, ("bp", 3200, .6), att=.006); put(y, x, g * c + a + .006 * abs(r.normal()), w * r.uniform(.85, 1), .16 * (-1) ** i)
        g += 1
    return room(y, "out", .14)


@snd("cart", 2., "steps", "a wooden cart on stones", "wagon carriage coach wheel")
def _(r, L, v):
    n = N(L); e = soft(0, .15, tm(n)) * (1 - soft(L - .25, L, tm(n))); k = times(r, 17, L); x = hiss(r, n, ("bp", 120, .5), ("lp", 500, .7), ch=2, tilt=-1) * (.5 + 1.1 * np.abs(slow(r, n, 13))); y = np.zeros((2, n), f32); put(y, x * 1.2)
    for a in k: put(y, struck(r, N(.2), "wood", r.uniform(105, 260), .9, .7, 1.1) + .3 * struck(r, N(.2), "stone", r.uniform(500, 900), .5, .8), a, r.uniform(.12, .8) ** 1.3, r.uniform(-.4, .4))
    f = r.uniform(780, 940); s = N(.2); u = np.linspace(0, 1, s)
    for a in np.arange(.2, L - .2, .56): put(y, filt(pulses(f * (1 + .3 * u + .02 * slow(r, s, 40)), 7000), ("bp", 1900, 1.2)) * arch(u, 1.5).astype(f32), a + .02 * r.normal(), .16, .2)
    return room(y * e, "out", .1)


@snd("train", 2.4, "steps", "a steam train works past", "locomotive steamtrain railway")
def _(r, L, v):
    n = N(L); t = tm(n); y = np.zeros((2, n), f32); put(y, hiss(r, n, ("lp", 110, .8), ("hp", 32, .7)) * (1 + .5 * slow(r, n, 8)) * 1.3 + hiss(r, n, ("bp", 420, .5)) * .16); c = r.uniform(.2, .225)
    for i, a in enumerate(np.arange(0, L - .1, c)): m = N(.3); z = tm(m); q = 1 if i % 4 == 0 else .72; put(y, gust(r, m, lambda f, at: bell(f, 380 + 900 * np.exp(-at(z) / .05), 1.) + .3 * bell(f, 2600, .9), nf=512) * soft(0, .016, z) * np.exp(-z / .05) * 1.9 + .6 * thump(m, 95, 58, .03, .13, .004), a + .004 * r.normal(), q, -.1)
    for a in np.arange(.11, L - .2, .62):
        for d, g in ((0, 1), (.075, .8), (.2, .9), (.275, .7)): m = N(.2); put(y, struck(r, m, "metal", r.uniform(205, 235), .11, .55, 1.2) + .7 * thump(m, 140, 80, .015, .09), a + d, .42 * g, .3)
    return room(y * soft(-.1, .25, t) * (1 - soft(L - .35, L, t)), "out", .18)


@snd("train_whistle", 1.6, "steps", "the whistle of a steam train", "trainwhistle steamwhistle", tone=True)
def _(r, L, v):
    n = N(L); t = tm(n); e = soft(0, .09, t) * (1 - soft(L - .3, L - .02, t)); bend = 1 - .05 * np.exp(-t / .07) - .06 * soft(L - .38, L, t) + .004 * slow(r, n, 7); x = np.zeros(n, f32)
    for i, f in enumerate(np.array([311, 370, 466, 554, 622]) * r.uniform(.94, 1.06)): p = turn(f * bend * (1 + .0025 * osc(5.2 + .3 * i, n))); x += (np.sin(TAU * p) + .42 * np.sin(2 * TAU * p + 1) + .22 * np.sin(3 * TAU * p + 2) + .1 * np.sin(4 * TAU * p)).astype(f32) * [.7, .9, 1, .8, .6][i]
    x = x * .25 * (1 + .1 * slow(r, n, 30)) + hiss(r, n, ("bank", [622, 1100, 1900], 3, [1, .8, .6], 0), ("hp", 400, .7)) * .5 + hiss(r, n, ("hp", 2500, .7), ("lp", 9000, .7)) * .06; return room(x * e, "out", .42)


@snd("car_pass", 1.8, "steps", "a car drives past, tone and side change", "carpass car drive driveby traffic", swell=True)
def _(r, L, v):
    n = N(L); t = tm(n); X = 17. * (t - L * .48); d = 3.2; R = np.sqrt(d * d + X * X); g = d / R; dop = 343 / (343 + 17. * X / R); f = 74 * r.uniform(.9, 1.15) * dop ** 1.6; eng = filt(pulses(f * (1 + .01 * slow(r, n, 9)), 5000), ("bank", [95, 210, 430, 1100], 2.5, [1, .9, .6, .35], .02)) * 1.3; eng = filt(eng, ("l1", 1100)) * _edges(n, .4, .5); road = gust(r, n, lambda q, at: (bell(q, 850 * at(dop), 1.) + .4 * bell(q, 260, .9)) * under(q, 1400 + 9000 * at(g) ** 2), ch=2)
    x = road * g ** 1.4 * 1.5 * _edges(n, .4, .5); p = (np.clip(X / R, -1, 1) * .8 * (1 if r.random() < .5 else -1)).astype(f32); m = x.mean(0) + eng * g ** 1.1 * .8; a = (p + 1) * np.pi / 4; return room(np.stack([(m + .4 * x[0]) * np.cos(a), (m + .4 * x[1]) * np.sin(a)]).astype(f32), "out", .1)


@snd("engine", 1.8, "steps", "a motor starts and revs", "motor rev startcar carstart")
def _(r, L, v):
    n = N(L); t = tm(n); u = t / L; f = np.interp(u, [0, .17, .2, .3, .42, .62, .8, 1], [9, 11, 30, 34, 36, 92, 58, 40]) * r.uniform(.92, 1.1) * (1 + .03 * slow(r, n, 12)); p = grind(r, n, f, .025, .22); b = np.interp(u, [0, .2, .42, .62, 1], [.35, .8, .7, 1., .6]).astype(f32); x = filt(p, ("bank", [78, 155, 330, 620, 1250, 2300], 2.6, [1, 1, .9, .65, .45, .25], .03)) * 5; x = dirt(x * b, 1.5) + hiss(r, n, ("bp", 900, .5)) * b * .12 * (1 + .6 * osc(f)); s = (u < .19); x += s * filt(pulses(np.full(n, 118.) * (1 + .12 * osc(9, n)), 5000), ("bp", 900, .8), ("l1", 1500)) * .3 * (.6 + .4 * osc(9, n, .3)); return room(x * soft(0, .02, t) * (1 - soft(L - .3, L, t)), "out", .12)


@snd("rocket", 2.2, "steps", "a rocket or a jet takes off", "launch jet plane aeroplane airplane takeoff missile", swell=True)
def _(r, L, v):
    n = N(L); u = tm(n) / L; e = soft(0, .3, u) * (1 - soft(.62, 1, u)); return room(dirt(gust(r, n, lambda f, at: under(f, 240 + 5200 * at(e) ** 1.5, 1) * (300 / np.maximum(f, 60)) ** .45, ch=2) * e * (1 + .4 * slow(r, n, 38)) * 1.6 + hiss(r, n, ("lp", 85, .9), ("hp", 30, .7)) * e * 1.8 + .12 * osc(620 * 2 ** (1.1 * soft(0, .6, u))) * e, 1.2), "out", .2)


@snd("horn", .55, "steps", "a car horn: one, or two short ones", "carhorn honk beep hoot", tone=True)
def _(r, L, v):
    y = np.zeros(N(L + .05), f32); q = r.uniform(.94, 1.06)
    for a, d in (((0, .16), (.24, L - .24)) if L >= .45 else ((0, L),)): n = N(d); t = tm(n); e = soft(0, .012, t) * (1 - soft(d - .03, d, t)); s = 1 - .03 * np.exp(-t / .02); x = pulses(np.full(n, 408 * q) * s, 9000) + .9 * pulses(np.full(n, 512 * q) * s, 9000); put(y, filt(x, ("l1", 1800), ("pk", 2300, 1.2, 9), ("hp", 330, .8), ("lp", 6500, .7)) * e, a)
    return room(dirt(y, 1.2), "out", .22)


@snd("siren", 2.2, "steps", "police or alarm on the street, up and down", "police ambulance", tone=True)
def _(r, L, v):
    n = N(L); t = tm(n); f = 640 * (1480 / 640) ** (.5 - .5 * np.cos(TAU * np.clip(t / L, 0, 1) * max(1, round(L / 2.2)))) * r.uniform(.95, 1.05); x = filt(pulses(f, 9000), ("l1", 1200), ("pk", 1500, .9, 8), ("hp", 420, .8), ("lp", 4800, .8)); return room(dirt(x, 1.8) * soft(0, .05, t) * (1 - soft(L - .15, L, t)), "out", .4)


# --- weather, water, fire
@snd("wind", 3., "nature", "wind, howls a little", "breeze gale", swell=True)
def _(r, L, v):
    n = N(L); g = slow(r, n, .9, .25, 1.) * (.8 + .2 * slow(r, n, 3)); f1, f2 = 430 * 2 ** (.75 * slow(r, n, .7) + .5 * g), 760 * 2 ** (.6 * slow(r, n, .9) + .5 * g); return gust(r, n, lambda f, at: .9 * bell(f, 240 + 260 * at(g), 1.2) + .5 * bell(f, at(f1), .13) + .32 * bell(f, at(f2), .1) + .1 * at(g) ** 2 * bell(f, 3200, 1.1), ch=2) * g ** 1.3 * _edges(n, .25)


def _edges(n, a, b=None): t = tm(n); L = n / SR; b = a if b is None else b; return soft(0, min(a, L * .4), t) * (1 - soft(L - min(b, L * .4), L, t))


@snd("rain", 3., "nature", "rain on ground and leaves", "raining drizzle", swell=True)
def _(r, L, v):
    n = N(L); y = hiss(r, n, ("hp", 500, .5), ("lp", 9500, .6), ch=2, tilt=-2.5) * (.5 + .06 * glide(wob(r, n, 2), n)); k = tm(N(.016))
    for f in np.geomspace(900, 7500, 14):
        w = np.sin(f32(TAU * f * r.uniform(.94, 1.06)) * k * (1 + 9 * k)) * np.exp(-k * f32(r.uniform(420, 900))); m = r.poisson(24 * L)
        for i, a, q in zip(r.integers(0, max(1, n - len(k)), m), r.uniform(.1, 1, m) ** 2.2 * 1.5 * (2200 / f) ** .3, r.uniform(.15, .85, m)): b = w[:n - i]; y[0, i:i + len(b)] += b * f32(a * (1 - q)); y[1, i:i + len(b)] += b * f32(a * q)
    return y * _edges(n, .3)


@snd("thunder", 4., "nature", "crack and long rolling", "lightning")
def _(r, L, v):
    n = N(L); t = tm(n); y = np.zeros(n, f32)
    for a in np.sort(np.concatenate([[0], .22 * r.beta(1, 1.6, 9)])): put(y, burst(r, N(.16), r.uniform(.03, .1), ("lp", r.uniform(2500, 9000), .6), ("hp", 160, .6), att=.0004), a, r.uniform(.5, 1.3))
    e = np.zeros(n, f32); 
    for a in np.concatenate([[.05], np.sort(L * .62 * r.beta(1, 1.4, 7))]): e += (soft(0, .09, t - f32(a)) * np.exp(-np.maximum(t - f32(a), 0) / r.uniform(.22, .5)) * r.uniform(.35, 1)).astype(f32)
    cut = 90 + 1500 * np.exp(-t / .3) + 260 * e * np.exp(-t / 1.4); x = gust(r, n, lambda f, at: under(f, at(cut), 2) * over(f, 32) * (120 / np.maximum(f, 50)) ** .35, ch=2) * e * (1 + .45 * slow(r, n, 13)) * 2.6 * (1 - soft(L * .55, L, t)); return room(dirt(x, .9) + y, "out", .45)


@snd("storm", 4., "nature", "wind, rain and thunder", "tempest", swell=True)
def _(r, L, v): n = N(L); y = part("wind", r, L) * .9 + part("rain", r, L)[:, :n] * .75; return put(y, part("thunder", r, L - min(.5, L * .2)), min(.5, L * .2), .95) * _edges(n, .3)


@snd("waves", 4., "nature", "a wave rolls in, breaks and runs back", "wave sea ocean surf beach", swell=True)
def _(r, L, v):
    n = N(L); u = tm(n) / L; c = r.uniform(.36, .44); s = np.where(u < c, soft(0, c, u) ** 2, np.exp(-(u - c) / .2)).astype(f32); fz = np.where(u > c, np.exp(-(u - c) / .3) * soft(c, c + .08, u), 0).astype(f32)
    x = gust(r, n, lambda f, at: under(f, 260 + 3600 * at(s) ** 1.5, 1) * (400 / np.maximum(f, 90)) ** .45, ch=2) * (.12 + s) + gust(r, n, lambda f, at: bell(f, 5200, .9), ch=2) * (fz * .55 + s * .1) * (.75 + .5 * np.abs(slow(r, n, 60))) + hiss(r, n, ("lp", 120, .7), ("hp", 35, .7)) * s * 1.1; return x * _edges(n, .3, .5)


@snd("splash", 1., "nature", "something falls into water", "plunge dive waterfall1")
def _(r, L, v):
    n = N(L); t = tm(n); s = np.exp(-t / .1) + .35 * np.exp(-((t - .17) / .1) ** 2); y = gust(r, n, lambda f, at: under(f, 700 + 6500 * at(s), 2) * over(f, 160), ch=2, nf=512) * s * soft(0, .004, t) * .9 + .9 * thump(n, 150, 70, .04, .16)
    for i in range(int(16 * L)): put(y, blub(r.uniform(260, 950), r.uniform(4, 12), r.uniform(.04, .11)).astype(f32), .03 + .4 * L * r.beta(1.2, 2), r.uniform(.1, .42), r.uniform(-.5, .5))
    for i in range(int(20 * L)): a = .2 + (L - .3) * r.beta(1.2, 1.9); put(y, blub(r.uniform(1100, 3200), r.uniform(6, 20), r.uniform(.015, .05)).astype(f32) + .0, a, r.uniform(.04, .2) * (1.15 - a / L), r.uniform(-.8, .8))
    return room(y, "room", .14)


@snd("drip", .5, "nature", "one drop in a cave or a sink", "drop waterdrop droplet", tone=True)
def _(r, L, v): n = N(max(L, .2)); f = r.uniform(950, 1300); x = np.zeros(n, f32); put(x, blub(f, r.uniform(9, 13), .1).astype(f32), .004); put(x, blub(f * 1.9, 16, .035).astype(f32), .0, .4); put(x, burst(r, N(.01), .004, ("hp", 2500, .7)), 0, .5); return room(x, "cave", .3)


@snd("bubbles", 1.2, "nature", "bubbles in water, a potion, soup", "bubble boil potion cauldron water", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L + .15)), f32)
    for a in np.sort(r.uniform(0, L, int(24 * L) + 2)) - .002: f = r.uniform(260, 620) * (2 if r.random() < .3 else 1); put(y, blub(f, r.uniform(4, 11), r.uniform(.05, .13)).astype(f32), max(0, a), r.uniform(.25, 1) * (420 / f) ** .3, r.uniform(-.6, .6))
    y += hiss(r, y.shape[1], ("bp", 420, .7)) * .05; return room(y, "small", .12)


@snd("fire", 3., "nature", "a fire burns and crackles", "campfire flames burn fireplace", swell=True)
def _(r, L, v):
    n = N(L); x = hiss(r, n, ("bp", 170, .5), ("lp", 900, .6), ch=2, tilt=-1.5) * (.6 + .5 * slow(r, n, 6, 0, 1) + .3 * slow(r, n, 17, 0, 1)) * .8 + hiss(r, n, ("bp", 3000, .4), ch=2) * (.035 + .05 * slow(r, n, 5, 0, 1)); k = times(r, 26, L); y = np.zeros((2, n), f32)
    for s in (-.4, .4): q = k[r.random(len(k)) < .5]; put(y, crackle(n, q, r.uniform(.05, 1, len(q)) ** 2.4 * 1.8, r.uniform(700, 5200, len(q)), r.uniform(.003, .014, len(q))) + 0, 0, 1, s)
    for a in times(r, 2.2, L): put(y, burst(r, N(.05), r.uniform(.012, .03), ("bp", r.uniform(900, 2200), .7), att=.0002), a, r.uniform(.6, 1.5), r.uniform(-.4, .4))
    return (x + y) * _edges(n, .12, .3)


@snd("torch", 1.4, "nature", "a torch or a big flame flares up", "flame ignite fireball flare", swell=True)
def _(r, L, v):
    n = N(L); t = tm(n); s = soft(0, .11, t) * np.exp(-np.maximum(t - .11, 0) / (.33 * L)); w = 1 + .55 * slow(r, n, 13) + .25 * slow(r, n, 31); x = gust(r, n, lambda f, at: under(f, 170 + 2600 * at(s), 1) * over(f, 55) * (300 / np.maximum(f, 80)) ** .5, ch=2) * (s + .12 * (1 - soft(L * .7, L, t)) * soft(0, .2, t)) * w * 1.3; k = times(r, 16, L - .1, .1); return room(x + crackle(n, k, r.uniform(.03, .4, len(k)) ** 1.6, r.uniform(1200, 5000, len(k)), r.uniform(.003, .01, len(k))), "small", .12)


@snd("fuse", 1.6, "nature", "a fuse burns down, spits sparks", "sizzle sparks dynamite", swell=True)
def _(r, L, v):
    n = N(L); x = hiss(r, n, ("hp", 2600, .7), ("pk", 6200, .8, 5), ("lp", 12500, .7), ch=2) * (.3 + .55 * np.abs(slow(r, n, 85)) + .25 * slow(r, n, 9, 0, 1)); k = times(r, 75, L); y = crackle(n, k, r.uniform(.1, 1, len(k)) ** 2.4 * 2.2, r.uniform(2500, 9000, len(k)), r.uniform(.002, .007, len(k))) + hiss(r, n, ("bp", 700, .6)) * .1 * slow(r, n, 20, 0, 1); return (x + y) * _edges(n, .03, .05)


@snd("steam", .9, "nature", "steam or an angry puff", "hisspuff puff pressure hiss whistlekettle psst")
def _(r, L, v): n = N(L); t = tm(n); e = soft(0, .018, t) * np.exp(-np.maximum(t - .05 * L, 0) / (.24 * L)); x = gust(r, n, lambda f, at: over(f, 1300, 2) * under(f, 5000 + 8000 * at(e), 1) + .5 * bell(f, 3300 - 500 * at(e), .16) + .25 * bell(f, 480, .7) * at(e), ch=2) * e * (1 + .14 * slow(r, n, 60)); return room(x, "small", .13)


# --- animals
@snd("crickets", 3., "animals", "crickets at night", "cricket grasshopper cicada", tone=True, swell=True)
def _(r, L, v):
    n = N(L); y = np.zeros((2, n), f32); m = N(.0165); w = np.linspace(0, 1, m, dtype=f32)
    for i, (g, p) in enumerate(((1, -.3), (.55, .55), (.3, -.7), (.22, .1))):
        f = r.uniform(4150, 4900); per = r.uniform(.36, .47); a = r.uniform(0, per); c = osc(f * (1 - .012 * w)) * arch(w, .8)
        while a < L - .1:
            for j in range(3): put(y, c, a + j * .0275, g * (.75 + .125 * j), p)
            a += per * r.uniform(.96, 1.04)
    y = room(y, "out", .22); return y + hiss(r, y.shape[1], ("bp", 4400, 2.5), ch=2) * .012


def tweet(n, *p): u = ct(n) * SR / n; q = turn(glide(np.exp(np.interp(u, [q[0] for q in p], np.log([q[1] for q in p]))), n)) % 1.; q = (TAU * q).astype(f32); return (np.sin(q) + .16 * np.sin(2 * q) + .05 * np.sin(3 * q)) * glide(arch(u, .6), n)


@snd("birds", 2., "animals", "small birds sing", "bird birdsong chirp tweet", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L + .1)), f32); a = 0.
    while a < L - .3:
        k, f, p, g = int(r.integers(4)), r.uniform(.85, 1.2), r.uniform(-.7, .7), r.uniform(.5, 1)
        if k == 0:
            for j in range(int(r.integers(3, 6))): put(y, tweet(N(.062), (0, 3000 * f), (.35, 5200 * f), (1, 3700 * f)), a, g, p); a += .105
        elif k == 1: put(y, tweet(N(.17), (0, 4300 * f), (.8, 4150 * f), (1, 4000 * f)), a, g, p); put(y, tweet(N(.2), (0, 3500 * f), (1, 3380 * f)), a + .21, g * .9, p); a += .46
        elif k == 2:
            for j in range(9): put(y, tweet(N(.03), (0, 5200 * f), (1, 3600 * f)), a, g * (.5 + .06 * j), p); a += .042
        else: put(y, tweet(N(.24), (0, 2700 * f), (.2, 4600 * f), (.45, 3300 * f), (.7, 5400 * f), (1, 4200 * f)), a, g, p); a += .3
        a += r.uniform(.03, .22)
    return room(y, "out", .3)


@snd("owl", 1.6, "animals", "an owl in the dark", "hoohoo", tone=True)
def _(r, L, v):
    y = np.zeros(N(L), f32); f = r.uniform(330, 385)
    for a, d, g in ((0, .16, .7), (.3, .1, .5), (.44, .42, 1.)): n = N(d * L / 1.1); u = ct(n) * SR / n; q = (TAU * (turn(glide(f * (1 + .05 * arch(u) - .03 * u), n)) % 1.)).astype(f32); e = glide(arch(u, .7), n); put(y, (np.sin(q) + .22 * np.sin(2 * q) + .08 * np.sin(3 * q)) * e + hiss(r, n, ("bp", 700, .8)) * e * .09, a * L / 1.1, g)
    return room(y, "out", .4)


def call(r, d, pitch, loud, mouth, size=1., breath=.08, bright=1., rough=0., shake=(0, 0, 0), width=1.):
    """an animal or a person calls: curves as [(share of the time, value), ...]; shake = (Hz, share of the pitch, share of the loudness)"""
    n = N(d); u = ct(n) * SR / n; w = np.sin(TAU * shake[0] * ct(n)); f = np.interp(u, *zip(*pitch)) * (1 + shake[1] * w); a = np.maximum(0, np.interp(u, *zip(*loud)) * (1 + shake[2] * w)); return throat(cords(r, n, f, a, breath, bright, rough), mouth, size, width, bright)


@snd("wolf", 2.4, "animals", "a wolf howls far away", "howl", tone=True)
def _(r, L, v): q = r.uniform(.92, 1.08); return room(call(r, L, [(0, 310 * q), (.12, 470 * q), (.3, 610 * q), (.62, 590 * q), (.85, 470 * q), (1, 380 * q)], [(0, 0), (.15, .6), (.4, 1), (.75, .7), (1, 0)], [(0, "u"), (.3, "o"), (.7, "o"), (1, "u")], 1.05, .05, 1.2, 0, (5.5, .008, .05)), "out", .6)


@snd("gull", 1.6, "animals", "a seagull cries", "seagull gulls seagulls", tone=True)
def _(r, L, v):
    y = np.zeros(N(L), f32); q = r.uniform(.92, 1.1); a, k = 0., 0
    while a < L - .2: d = .27 * .93 ** k; put(y, call(r, d, [(0, 880 * q), (.18, 1480 * q), (.5, 1320 * q), (1, 900 * q)], [(0, 0), (.12, .9), (.4, 1), (.8, .6), (1, 0)], [(0, (900, 2100, 3600)), (.3, (1450, 2900, 4300)), (1, (1050, 2300, 3800))], 1, .1, 5., .25), a, .93 ** k); a += d + .055; q *= .98; k += 1
    return room(y, "out", .35)


@snd("dog", .8, "animals", "a dog barks twice", "bark woof barking")
def _(r, L, v):
    k = max(1, round(L / .4)); y = np.zeros(N(L + .1), f32); s = r.uniform(.9, 1.2)
    for a in beats(r, 0, .37, k, .06):
        q = s * r.uniform(.96, 1.04); x = call(r, .2, [(0, 250 * q), (.22, 480 * q), (.5, 420 * q), (1, 210 * q)], [(0, 0), (.07, 1), (.3, .9), (.62, .28), (1, 0)], [(0, (420, 950, 2300)), (.22, (900, 1500, 2700)), (.55, (760, 1250, 2500)), (1, (430, 900, 2300))], s ** .5, .55, 4., .75, width=1.3); put(y, dirt(x / np.abs(x).max(), 2.2) + .25 * thump(len(x), 190 * s, 120, .03, .1, .006), a, r.uniform(.85, 1))
    return room(y, "out", .16)


@snd("cat", .85, "animals", "a cat: miaow", "meow miaow kitten", tone=True)
def _(r, L, v): q = r.uniform(.9, 1.12); return room(call(r, L, [(0, 430 * q), (.12, 560 * q), (.38, 760 * q), (.7, 690 * q), (1, 470 * q)], [(0, 0), (.06, .25), (.18, .75), (.45, 1), (.8, .5), (1, 0)], [(0, (330, 1300, 2700)), (.14, (420, 2500, 3300)), (.42, (980, 1950, 3300)), (.7, (820, 1350, 3000)), (1, (420, 900, 2700))], 1.12, .07, 3., .15, (7, .012, 0)), "small", .15)


@snd("cow", 1.5, "animals", "a cow moos", "moo bull", tone=True)
def _(r, L, v): q = r.uniform(.9, 1.1); return room(call(r, L, [(0, 98 * q), (.15, 128 * q), (.45, 158 * q), (.8, 138 * q), (1, 104 * q)], [(0, 0), (.12, .55), (.4, 1), (.8, .75), (1, 0)], [(0, (230, 700, 1900)), (.2, (260, 760, 2000)), (.42, (480, 900, 2100)), (.8, (420, 820, 2000)), (1, (260, 700, 1900))], .95, .07, 2.6, .3), "out", .2)


@snd("sheep", .95, "animals", "a sheep or goat bleats", "goat baa lamb", tone=True)
def _(r, L, v): q = r.uniform(.9, 1.15); return room(call(r, L, [(0, 255 * q), (.1, 300 * q), (.6, 280 * q), (1, 215 * q)], [(0, 0), (.05, 1), (.6, .8), (1, 0)], [(0, (420, 1500, 2500)), (.1, (660, 1750, 2600)), (.7, (640, 1650, 2550)), (1, (520, 1500, 2500))], 1.05, .22, 3.2, .35, (r.uniform(7.6, 9), .055, .42)), "out", .14)


@snd("pig", .6, "animals", "a pig grunts", "oink grunt")
def _(r, L, v):
    y = np.zeros(N(L), f32)
    for i in range(max(1, round(L / .3))): n = N(.2); u = ct(n) * SR / n; q = r.uniform(.9, 1.1); p = grind(r, n, glide(np.interp(u, [0, .5, 1], [62 * q, 88 * q, 55 * q]), n), .12, .5); x = throat((p * 9 + air(r, n) * .8) * glide(arch(u, .7), n), [(0, (330, 900, 2200)), (.4, (520, 1350, 2500)), (1, (330, 1000, 2200))], 1, 1.2, 2.2); put(y, x, i * .29, 1 - .1 * i)
    return room(y, "small", .12)


@snd("rooster", 1.7, "animals", "a cock crows in the morning", "cock cockcrow", tone=True)
def _(r, L, v):
    y = np.zeros(N(L), f32); k = L / 1.7; q = r.uniform(.94, 1.08)
    for a, d, p, g in ((0, .14, ((0, 620), (1, 760)), .6), (.19, .12, ((0, 800), (1, 850)), .7), (.35, .3, ((0, 780), (.3, 1010), (1, 930)), .9), (.7, .85, ((0, 850), (.15, 1120), (.45, 1060), (1, 560)), 1.)):
        put(y, call(r, d * k, [(z[0], z[1] * q) for z in p], [(0, 0), (.1, .9), (.5, 1), (.85, .6), (1, 0)], [(0, (700, 1500, 2900)), (.3, (1050, 2000, 3300)), (1, (720, 1400, 2900))], 1.1, .1, 5., .35), a * k, g)
    return room(y, "out", .3)


@snd("bee", 1.4, "animals", "a fly or a bee flies around the head", "fly mosquito wasp insect buzzing", tone=True, swell=True)
def _(r, L, v): n = N(L); g = glide(r.uniform(.2, .4) + .7 * np.abs(wob(r, n, 1.8)), n); f = r.uniform(190, 235) * (1 + .1 * g + glide(.07 * wob(r, n, 5), n)); x = filt(pulses(f, 12000), ("l1", 600), ("pk", 1900, 1, 8), ("hp", 170, .7), ("lp", 4200, .6)) * (1 + .15 * osc(f * .5)) * g * _edges(n, .12); return pan_move(x, .75 * glide(wob(r, n, 1.6), n))


def pan_move(x, p): a = (np.clip(p, -1, 1) + 1) * f32(np.pi / 4); return np.stack([x * np.cos(a), x * np.sin(a)]) * f32(1.414)


# --- people, many voices
def haha(r, n, start, base, rate, count):
    """one person's laugh before the mouth: short bursts, each a small arc, every one a little lower and weaker, breath in between"""
    K = n // CT + 2; f = np.full(K, base, f32); a, h = np.zeros(K, f32), np.zeros(K, f32); t = start; q = SR / CT
    for k in range(count):
        i, m, b = int(t * q), int(r.uniform(.082, .115) * q), int(.055 * q)
        if i + m >= K: break
        u = np.linspace(0, 1, m, dtype=f32); f[i:i + m] = base * (1 - .035 * k + .05 * r.normal()) * (1 + .22 * arch(u) - .1 * u); a[i:i + m] = arch(u ** f32(.8), .8) * .9 ** k * r.uniform(.75, 1.1); j = max(0, i - b); e = arch(np.linspace(0, 1, i + b // 3 - j)); h[j:i + b // 3] = np.maximum(h[j:i + b // 3], e * .9 ** k); t += 1 / (rate * (1 - .02 * k)) * r.uniform(.94, 1.06)
    return pulses(glide(f * (1 + .02 * wob(r, n, 25)), n), 8000) * glide(a, n) + air(r, n) * glide(h * .2 + a * .06, n)


def crowd(r, L, one, groups, each, spread=.75, where="room", wet=.3, bright=2.5):
    """many people: groups of voices that share a size of mouth and a place, one(r, n, size) gives (source, mouth shapes)"""
    n = N(L); y = np.zeros((2, n), f32)
    for g in range(groups):
        size = [1., 1.17, 1.05, 1.22, .95, 1.12, 1.3][g % 7] * r.uniform(.97, 1.03); s = np.zeros(n, f32); q = None
        for i in range(each): x, q = one(r, n, size); s += x * f32(r.uniform(.5, 1))
        put(y, throat(s, q, size, 1, bright), 0, 1., spread * (2 * (g + .5) / groups - 1) * (-1) ** g)
    return room(y, where, wet)


@snd("laugh", 1.9, "people", "a whole hall bursts out laughing", "laughter crowdlaugh laughs haha audience")
def _(r, L, v):
    def one(r, n, size): return haha(r, n, r.uniform(0, .16) + (.25 * r.random() if r.random() < .4 else 0), (r.uniform(165, 260) if size < 1.1 else r.uniform(290, 430)), r.uniform(4.6, 5.9), int(L * r.uniform(4, 5.6))), [(0, "a"), (.35, ["a", "ae", "uh"][int(r.integers(3))]), (1, "uh")]
    return crowd(r, L, one, 6, 3, where="room", wet=.35)


@snd("chuckle", .9, "people", "one person laughs dryly", "giggle hehe snicker")
def _(r, L, v): n = N(L); low = r.random() < .6; return room(throat(haha(r, n, .05, r.uniform(150, 190) if low else r.uniform(280, 340), r.uniform(5., 5.8), max(2, int(L * 5))), [(0, "uh"), (.3, "a"), (1, "er")], 1. if low else 1.17, 1, 2.2), "small", .16)


@snd("cheer", 2.2, "people", "a crowd cheers and claps", "cheering hooray yay celebrate")
def _(r, L, v):
    def one(r, n, size):
        t = ct(n); a = r.uniform(0, .22); b = L * r.uniform(.55, .95); w = r.random() < .45; e = soft(a, a + .12, t) * (1 - soft(b - .3, b, t)); f = (r.uniform(190, 300) if size < 1.1 else r.uniform(330, 520)) * (1 + .3 * soft(a, a + .3, t) - .28 * soft(b - .5, b, t)) * (1 + .02 * wob(r, n, 6)); return cords(r, n, f, e, .2, 4., .25), ([(0, "u"), (.25, "u"), (.6, "o"), (1, "u")] if w else [(0, "i"), (.12, "e"), (.3, "ae"), (1, "a")])
    y = crowd(r, L, one, 6, 3, where="room", wet=.35, bright=4.); y /= np.abs(y).max(); put(y, part("applause", r, L), 0, .5)
    for i in range(2): n = N(.42); put(y, tweet(n, (0, 1500), (.35, 2700 + 300 * i), (.55, 2350), (1, 2900)) + .1 * hiss(r, n, ("bp", 2500, 1)) * arch(tm(n) / .42), r.uniform(.15, max(.2, L - .8)), .13, r.uniform(-.7, .7))
    return y


@snd("gasp", .8, "people", "everybody draws breath in fright", "shock inhale gasping")
def _(r, L, v):
    def one(r, n, size): a = r.uniform(0, .07); u = np.clip((ct(n) - a) / r.uniform(.3, .42), 0, 1); e = u ** f32(1.2) * (1 - soft(.82, 1, u)); f = (r.uniform(230, 300) if size < 1.1 else r.uniform(360, 460)) * (1 + .35 * u); return air(r, n) * glide(e, n) * 1.6 + (cords(r, n, f, e * f32(.35), .1, 1.6) if r.random() < .5 else 0), [(0, "er"), (.25, "uh"), (.6, "a"), (1, "a")]
    return crowd(r, L, one, 5, 2, where="room", wet=.3, bright=1.6)


@snd("ooh", 1.3, "people", "a crowd is amazed: oooh", "wow aah amazed", tone=True)
def _(r, L, v):
    def one(r, n, size): u = np.clip((ct(n) - r.uniform(0, .1)) / (L * r.uniform(.8, .95)), 0, 1); f = (r.uniform(140, 200) if size < 1.1 else r.uniform(250, 340)) * np.interp(u, [0, .3, .6, 1], [.92, 1.25, 1.18, .85]) * (1 + .012 * wob(r, n, 6)); return cords(r, n, f, arch(u, .8), .14, 1.8), [(0, "u"), (.3, "o"), (.6, "u"), (1, "u")]
    return crowd(r, L, one, 6, 2, where="hall", wet=.22, bright=1.8)


@snd("boo", 1.6, "people", "a crowd is angry", "angry protest boos")
def _(r, L, v):
    def one(r, n, size): u = np.clip((ct(n) - r.uniform(0, .25)) / (L * r.uniform(.7, .85)), 0, 1); f = (r.uniform(110, 170) if size < 1.1 else r.uniform(210, 290)) * np.interp(u, [0, .2, 1], [.95, 1.08, .8]) * (1 + .015 * wob(r, n, 7)); return cords(r, n, f, arch(u ** f32(.7), .5), .16, 2.4, .2), [(0, (250, 700, 2200)), (.1, "u"), (.8, "u"), (1, (280, 700, 2200))]
    return crowd(r, L, one, 6, 3, where="room", wet=.3, bright=2.4)


@snd("murmur", 3., "people", "many people talk quietly", "crowdmurmur crowd talking chatter mumble babble", swell=True)
def _(r, L, v):
    def one(r, n, size):
        K = n // CT + 2; e = np.zeros(K, f32); a = r.uniform(-.2, .3); q = SR / CT
        while a < L: d = r.uniform(.09, .2); i = int(max(a, 0) * q); m = max(0, min(int(d * q), K - i)); e[i:i + m] = arch(np.linspace(0, 1, m)) * r.uniform(.4, 1); a += d + (r.uniform(.01, .05) if r.random() < .82 else r.uniform(.15, .5))
        f = (r.uniform(95, 140) if size < 1.1 else r.uniform(180, 235)) * 2 ** (.22 * wob(r, n, 2.2)); k = max(4, int(L * 5)); return cords(r, n, f, e, .12, 1.3), [(j / (k - 1), ["a", "e", "o", "uh", "i", "er", "u", "m"][int(r.integers(8))]) for j in range(k)]
    n = N(L); return filt(crowd(r, L, one, 7, 2, where="hall", wet=.28, bright=1.3)[:, :n], ("lp", 3400, .6)) * _edges(n, .3)


@snd("applause", 2.4, "people", "many hands clap", "clap clapping ovation")
def _(r, L, v):
    n = N(L); t = tm(n); y = np.zeros((2, n), f32); m = N(.026); k = tm(m)
    for g in range(12):
        f = r.uniform(750, 1900); w = (hiss(r, m, ("bank", [f, f * 2.3, 5200], [1.1, 1.3, .7], [1, .5, .2])) * np.exp(-k * f32(r.uniform(200, 330))) * np.clip(k / f32(.0004), 0, 1)).astype(f32)
        for q in range(4):
            per = r.uniform(.19, .29); i = r.uniform(0, .3) + np.cumsum(per * (1 + .1 * r.normal(size=int(L / per)))) - per; i = (i[(i > 0) & (i < L - .03)] * SR).astype(int); z = r.uniform(.25, 1); a, b = sides(r.uniform(-.8, .8))
            for o in i: h = z * r.uniform(.7, 1); y[0, o:o + m] += w * f32(h * a); y[1, o:o + m] += w * f32(h * b)
    return room(y * (soft(-.1, .25, t) * (1 - .97 * soft(L * .55, L, t))), "room", .25)


@snd("bite", .45, "people", "a bite into something crisp, chewing", "eat chew crunchy apple munch")
def _(r, L, v):
    y = np.zeros(N(L + .1), f32)
    for a, g, k in ((0, 1., 60), (.2 * L / .45, .55, 34)): at = np.sort(.075 * r.beta(1.1, 1.8, k)); m = N(.16); put(y, crackle(m, at, r.uniform(.15, 1, k) ** 1.6, r.uniform(900, 5200, k), r.uniform(.003, .014, k)) + .7 * burst(r, m, .05, ("bp", 1500, .6), att=.002) + .4 * thump(m, 240, 150, .01, .06), a, g)
    return room(y, "small", .06)


@snd("snore", 1.8, "people", "somebody sleeps loudly", "sleep snoring")
def _(r, L, v):
    n = N(L); u = tm(n) / L; y = np.zeros(n, f32); a = N(L * .5); w = np.linspace(0, 1, a); p = grind(r, a, 34 + 20 * arch(w) + 5 * slow(r, a, 8), .07, .35); y[:a] = throat((p * 8 + air(r, a) * .5) * arch(w, .8), [(0, (420, 1100, 2300)), (.5, (560, 1350, 2500)), (1, (450, 1200, 2300))], 1, 1.2, 1.7); b = n - N(L * .58); w = np.linspace(0, 1, b); y[n - b:] += throat(air(r, b) * arch(w ** .7) * .3, [(0, "u"), (1, "u")]); return room(y, "small", .14)


@snd("gulp", .4, "people", "somebody swallows hard", "swallow drink")
def _(r, L, v): n = N(.4); x = np.zeros(n, f32); put(x, blub(r.uniform(300, 360), 5.5, .09).astype(f32), .0, .6); m = N(.14); u = np.linspace(0, 1, m); put(x, osc(r.uniform(.9, 1.1) * np.interp(u, [0, .35, 1], [420, 210, 560])) * arch(u, .8).astype(f32) + .2 * hiss(r, m, ("bp", 900, .8)) * arch(u).astype(f32), .085, 1.); put(x, struck(r, N(.05), "plastic", 900, 1, .7), .07, .25); return room(x, "small", .1)


@snd("kiss", .25, "people", "a kiss, a smack of the lips", "smooch mwah")
def _(r, L, v): n = N(.25); u = np.linspace(0, 1, N(.12)); x = np.zeros(n, f32); put(x, osc(r.uniform(.9, 1.1) * (1500 + 1500 * u ** 1.5)) * (u ** 2 * (1 - soft(.93, 1, u))).astype(f32) * (.5 + .5 * np.abs(slow(r, len(u), 260))), 0, .5); put(x, burst(r, N(.08), .025, ("bp", 2300, .8), att=.0002) + .4 * thump(N(.08), 900, 500, .01, .03), .112, 1.3); return room(x, "small", .12)


# --- office, paper, machines
def key(r, f=1., hard=1.):  # one key goes down and comes back
    n = N(.13); x = struck(r, n, "plastic", r.uniform(1500, 2100) * f, .75, 1.1 * hard, 1.2) + .7 * struck(r, n, "wood", r.uniform(210, 270) * f, .4, .7); return put(x, struck(r, N(.05), "plastic", r.uniform(2300, 2900) * f, .5, 1.1, .8), r.uniform(.055, .08), .33)


@snd("keyboard", 1.2, "office", "fast typing on a computer", "typing type keys computer")
def _(r, L, v):
    y = np.zeros((2, N(L + .12)), f32); a = 0.
    while a < L: put(y, key(r, r.uniform(.92, 1.08), r.uniform(.8, 1.1)), a, r.uniform(.45, 1), r.uniform(-.3, .3)); a += r.uniform(.075, .15) + (.09 if r.random() < .12 else 0)
    return room(y, "small", .1)


@snd("typewriter", 1.4, "office", "an old typewriter, with bell when longer than 1 s", "typewriting")
def _(r, L, v):
    y = np.zeros((2, N(L + .5)), f32); a, end = 0., L - (.4 if L > 1 else 0)
    while a < end:
        n = N(.16); put(y, struck(r, n, "metal", r.uniform(980, 1180), .07, 1.1, 2.) + .9 * struck(r, n, "wood", r.uniform(170, 200), .6, .9, 1.2) + .8 * burst(r, n, .012, ("bp", 3300, .5), att=.0001) + put(np.zeros(n, f32), struck(r, N(.06), "metal", 1900, .03, 1, 1.4), .03, .4), a, r.uniform(.7, 1), r.uniform(-.2, .2)); a += r.uniform(.095, .15) + (.1 if r.random() < .15 else 0)
    if L > 1: put(y, part("bell", r, .7), L - .33, .38, .25); put(y, filt(grind(r, N(.22), 115, .05, .3), ("bank", [900, 2100, 3900], 4, [1, 1, .7], .1)), L - .06, .5)
    return room(y, "small", .14)


@snd("buzz", 1., "office", "a phone shakes on a table", "phonebuzz vibrate phonevibrate vibration")
def _(r, L, v):
    y = np.zeros(N(L + .1), f32); f = r.uniform(158, 176); per = .52; d = .36
    for a in np.arange(0, max(.01, L - .25), per): n = N(min(d, L)); t = tm(n); q = f * (1 - .25 * np.exp(-t / .025)); p = filt(pulses(q, 5000), ("bank", [170, 340, 720, 1450, 2600], [3, 3, 2, 2, 2], [1, .9, .7, .5, .3], 0)) + .35 * filt(grind(r, n, q, .06, .7), ("bank", [980, 2300, 4100], 4, [1, .8, .5], .05)) * 3; put(y, p * soft(0, .025, t) * (1 - soft(d - .03, d, t)), a)
    return room(dirt(y, 1.3), "small", .12)


@snd("ring", 1.5, "office", "an old telephone rings", "phonering telephone phone oldphone", tone=True)
def _(r, L, v):
    n = N(L + .5); y = np.zeros(n, f32); f = r.uniform(.95, 1.06); a, i = 0., 0
    while a < L - .25: m = N(.5); g = [1240, 1555][i % 2] * f; put(y, modal(m, g * np.array([1, 1.004, 2.68, 5.2, 7.9]), [.8, .4, .7, .4, .2], np.array([.5, .5, .34, .2, .1]), r.uniform(0, 6, 5)) + .3 * burst(r, m, .004, ("bp", 5200, .6), att=.0001), a, r.uniform(.9, 1)); a += 1 / 23.; i += 1
    return room(y, "room", .16)


@snd("message", .5, "office", "a message arrives", "notification phonemessage pling", tone=True)
def _(r, L, v):
    y = np.zeros(N(L + .4), f32); f = r.uniform(.95, 1.08) * 1174.7
    for a, q in ((0, 1.), (.11, 1.335)): n = N(.55); put(y, modal(n, f * q * np.array([1, 2, 3, 4.2]), [1, .22, .12, .07], [.5, .3, .16, .08]) * np.minimum(1, tm(n) / .002) + .1 * burst(r, n, .006, ("hp", 3000, .7)), a)
    return room(y, "room", .18)


@snd("paper", .55, "office", "paper is crumpled or taken", "crumple rustlepaper letter map")
def _(r, L, v):
    n = N(L); t = tm(n); e = _edges(n, .03, .12) * (.35 + .75 * np.abs(slow(r, n, 9))); k = int(300 * L); at = np.sort(r.uniform(0, L - .02, k)); x = gust(r, n, lambda f, at: bell(f, 3800, 1.) + .25 * bell(f, 900, .7), nf=512) * (.1 + .8 * np.abs(slow(r, n, 190)) ** 2) * .9 + crackle(n, at, r.uniform(.08, 1, k) ** 2.6 * 2.4, r.uniform(1100, 8200, k), r.uniform(.0015, .007, k)); return room(x * e, "small", .1)


@snd("page", .5, "office", "a page is turned", "turnpage pageturn book newspaper flip")
def _(r, L, v):
    n = N(L); u = tm(n) / L; s = arch(u ** .8, 1.4); x = gust(r, n, lambda f, at: bell(f, 1300 + 3600 * at(s), .95) + .3 * bell(f, 480, .8), nf=512) * s * (.25 + 1.3 * np.abs(slow(r, n, 40)) ** 1.5); put(x, burst(r, N(.09), .045, ("bp", 1400, .5), att=.002) + .5 * burst(r, N(.09), .03, ("hp", 3500, .7), att=.001), .72 * L, .75); k = int(70 * L); return room(x + crackle(n, np.sort(r.uniform(.05, L * .85, k)), r.uniform(.05, .5, k) ** 1.6, r.uniform(1800, 7000, k), r.uniform(.002, .006, k)), "small", .1)


@snd("pen", .9, "office", "a pen or chalk writes", "write writing pencil scribble chalk signature scratchpen")
def _(r, L, v):
    n = N(L); y = np.zeros(n, f32); a = 0.
    while a < L - .06:
        d = min(r.uniform(.07, .19), L - a); m = N(d); u = np.linspace(0, 1, m); s = arch(u, .7) * r.uniform(.5, 1); y2 = gust(r, m, lambda f, at: bell(f, 2300 + 2600 * at(s), .95) + .35 * bell(f, 620, .8), nf=512) * (.5 + .7 * np.abs(slow(r, m, 230))) + .5 * filt(grind(r, m, 160 + 260 * s, .2, .6), ("bank", [780, 1900, 3600], 3, [.8, 1, .7], .1)); put(y, y2 * s, a); put(y, struck(r, N(.04), "wood", 420, .3, .9), a, .16); a += d + r.uniform(.0, .035)
    return room(y, "small", .09)


@snd("stamp", .4, "office", "a rubber stamp comes down", "seal approved denied rubberstamp")
def _(r, L, v): n = N(.4); x = 1.1 * thump(n, 160, 74, .015, .16) + struck(r, n, "wood", r.uniform(150, 180), .9, .9, 1.6) + .8 * burst(r, n, .03, ("bp", 1300, .5)) + .4 * burst(r, n, .06, ("hp", 2600, .7), att=.002); y = np.zeros(N(.55), f32); put(y, struck(r, N(.1), "metal", 1500, .03, 1, 1.2), 0, .22); put(y, x, .05); put(y, struck(r, N(.1), "metal", 1900, .035, .9, 1), .05 + r.uniform(.12, .15), .16); return room(dirt(y, 1.3), "room", .14)


@snd("camera", .5, "office", "a photo is taken, the film moves on", "photo shutter snapshot picture flash")
def _(r, L, v):
    n = N(L); y = np.zeros(n, f32); q = r.uniform(.92, 1.08)
    for a, f, g in ((0, 1700, 1.), (.018, 2600, .6), (.075, 2100, .9), (.092, 3100, .5)): put(y, struck(r, N(.1), "metal", f * q, .035, 1.1, 2.2) + .6 * struck(r, N(.1), "wood", 300 * q, .5, .8), a, g)
    m = N(max(.05, L - .2)); u = np.linspace(0, 1, m); put(y, filt(grind(r, m, 95 + 90 * u, .04, .2), ("bank", [850, 1800, 3400, 5600], 4, [.7, 1, .8, .5], .1)) * _edges(m, .02, .04) + .18 * filt(pulses(np.full(m, 310.) * (1 + .5 * u), 6000), ("bp", 1500, 1)) * _edges(m, .02, .04), .15, .5); return room(y, "small", .13)


@snd("printer", 1.6, "office", "an office printer or fax at work", "print fax copy copier")
def _(r, L, v):
    n = N(L); y = np.zeros(n, f32); a, i = 0., 0
    while a < L - .2:
        d = r.uniform(.26, .36); m = N(min(d, L - a)); g = np.repeat(r.uniform(.25, 1, int(d * 34) + 2), N(1 / 34))[:m].astype(f32); f = [118, 132][i % 2]; put(y, filt(pulses(np.full(m, float(f)), 9000), ("bank", [1250, 2350, 3900, 6100], 2.4, [1, 1, .8, .5], .02)) * g * _edges(m, .01, .015) * .8 + hiss(r, m, ("bp", 3300, .6)) * g * .2, a); z = N(.075); put(y, filt(pulses(np.linspace(260, 520, z), 6000), ("bp", 1100, .8)) * _edges(z, .008), a + d + .012, .55); put(y, struck(r, N(.1), "plastic", 700, 1.2, .8), a + d, .4); a += d + .1; i += 1
    return room(y + hiss(r, n, ("bp", 260, .6)) * .05 * _edges(n, .05), "small", .12)


@snd("slot", 2.4, "office", "a slot machine: reels, three stops, win", "slotmachine jackpot casino pachinko win", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L + .3)), f32); e = L * .52; s = [e * .5, e * .75, e]; a = .1; put(y, struck(r, N(.2), "metal", 620, .1, .9, 1.4) + .6 * thump(N(.2), 150, 90, .01, .09), 0, .9)
    while a < e: put(y, struck(r, N(.03), "plastic", r.uniform(1500, 1700), .5, 1), a, .26 + .1 * (a < s[0]), r.uniform(-.3, .3)); a += .036
    for i, q in enumerate(s): put(y, struck(r, N(.25), "metal", 430 + 70 * i, .12, 1, 2.) + .9 * thump(N(.25), 170, 88, .012, .12), q, .95, (-.35, 0, .35)[i])
    for i, m in enumerate([72, 76, 79, 84, 88, 84, 88, 91]): f = 440 * 2 ** ((m - 69) / 12); put(y, modal(N(.4), f * np.array([1, 2.01, 3.9, 6.2]), [1, .5, .35, .15], [.4, .26, .15, .07], 0), e + .14 + i * .085, .55, .3 * (-1) ** i)
    put(y, part("coins", r, max(.4, L - e - .3)), e + .3, .55); return room(y, "room", .15)


@snd("robot", 1., "office", "a small motor or robot arm moves", "servo motorarm mechanical machine gears", tone=True)
def _(r, L, v):
    y = np.zeros(N(L + .1), f32); a = 0.
    while a < L - .15: d = min(r.uniform(.14, .3), L - a); n = N(d); u = np.linspace(0, 1, n); f = r.uniform(190, 330) * (1 + r.uniform(.15, .5) * soft(0, .35, u) - .3 * soft(.8, 1, u)); put(y, (filt(pulses(f, 9000), ("bp", r.uniform(1100, 1700), .9), ("lp", 5200, .7)) + .3 * osc(f * 2)) * _edges(n, .012, .03), a, .8); put(y, struck(r, N(.09), "metal", r.uniform(900, 1400), .04, .9, 1.4), a + d, .5); a += d + r.uniform(.02, .08)
    return room(y, "room", .12)


@snd("beep", .3, "office", "one electronic tone: timer, lift, hospital", "countdown timer lift elevator blip", tone=True)
def _(r, L, v): n = N(L); f = r.uniform(960, 1040); q = (TAU * (turn(f, n) % 1)).astype(f32); return room((np.sin(q) + .22 * np.sin(3 * q) + .08 * np.sin(5 * q) + .1 * np.sin(2 * q)) * _edges(n, .004, .03), "small", .12)


@snd("static", .8, "office", "radio or television noise", "radio noise tv interference tuning")
def _(r, L, v):
    n = N(L); f = 700 * 2 ** (1.6 * slow(r, n, 5)); return room(dirt(hiss(r, n, ("bp", 2400, .5), ch=2) * (.55 + .45 * np.abs(slow(r, n, 22))) + .4 * osc(f) * soft(.1, .6, slow(r, n, 6)) + crackle(n, times(r, 40, L), .7, 3000, .003), 1.3) * _edges(n, .01, .03), "small", .06)


@snd("sonar", 1.6, "magic", "a ping under water", "ping submarine radar echo", tone=True)
def _(r, L, v): n = N(L); f = r.uniform(1050, 1200); x = osc(f * (1 - .012 * tm(n))) * decay(n, L * .7, .006) + .2 * osc(f * 2.01, n) * decay(n, L * .25, .004); y = np.zeros(n, f32); put(y, x); put(y, filt(x, ("lp", 1500, .7)), .34 * L, .16); return room(y, "cave", .3, .8)


# --- signs, magic, cartoon
def note(m): return 440. * 2 ** ((m - 69) / 12)


@snd("magic", 1.5, "magic", "sparkling run upward", "sparkle fairy wand spell twinkle", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L + .2)), f32); s = [0, 2, 4, 6, 7, 9, 11]; b = int(r.integers(76, 82)); k = int(12 * max(1, L / 1.5)); at = L * .62 * (np.arange(k) / k) ** .85
    for i, a in enumerate(at): f = note(b + 12 * (i * 2 // 7) + s[i * 2 % 7]); n = N(.6); put(y, modal(n, f * np.array([1, 1.003, 2.76, 5.4]), [.7, .4, .28, .12], [.55, .55, .22, .09]) + .06 * burst(r, n, .004, ("hp", 5000, .7)), a + .004 * r.normal() * (i > 0), .5 + .5 * i / k, .6 * math.sin(i * 1.7))
    n = N(L); u = tm(n) / L; y[:, :n] += gust(r, n, lambda f, at: bell(f, 2500 + 6500 * at(u), .5), ch=2) * arch(u, 1.5) * .22
    for a in r.uniform(.15, L * .95, int(26 * L)): put(y, crackle(N(.12), [0], [1], [r.uniform(5200, 11500)], [r.uniform(.03, .09)]), a, r.uniform(.03, .12), r.uniform(-.8, .8))
    return room(y, "hall", .3, .8)


@snd("shine", 1.1, "magic", "a clear gleam: gold, tooth, new thing", "gleam bling glint shiny star", tone=True)
def _(r, L, v):
    n = N(L); t = tm(n); f = note(r.integers(88, 92)); x = np.zeros(n, f32)
    for i, (q, a) in enumerate(((1, 0), (1.5, .035), (2, .07), (3, .1))): put(x, modal(n, f * q * np.array([1, 1.0045, 2.02]), [.6, .5, .18], np.array([.9, .85, .4]) * L), a, 1 / (1 + .35 * i))
    return room(x * (1 + .3 * osc(11., n)) + gust(r, n, lambda q, at: bell(q, 7500, .5)) * arch(np.minimum(1, t / .3)) * .12, "hall", .3, .8)


@snd("power_up", .9, "magic", "something charges, gets stronger", "powerup charge upgrade levelup boost", tone=True)
def _(r, L, v):
    n = N(L); u = tm(n) / L; b = r.integers(50, 55); st = np.array([0, 4, 7, 12, 16, 19, 24, 28])[np.minimum(7, (u * 8).astype(int))]; f = note(b) * 2 ** ((st * .55 + 28 * u * .45) / 12); p = pulses(f, 11000) + .8 * pulses(f * 1.007, 11000); x = morph(p, lambda q, at: under(q, 500 + 7000 * at(u) ** 1.6, 1) * (.4 + bell(q, 900 + 3800 * at(u), .5)) / (1 + q / 900)) * (.35 + .65 * u) * (1 - soft(.94, 1, u)); y = np.zeros(N(L + .5), f32); put(y, x); f = note(b + 36); put(y, modal(N(.5), f * np.array([1, 1.5, 2, 3]), [.7, .5, .5, .25], [.45, .4, .3, .15]), L * .93, .9 * float(np.abs(x).max())); return room(y, "room", .2)


@snd("electric", 1., "magic", "electric arc, sparks", "electricity spark shock1 lightningbolt tesla current", swell=False)
def _(r, L, v):
    n = N(L); g = (slow(r, n, 34) + .5 * slow(r, n, 9) > -.25).astype(f32); g = filt(g, ("l1", 260)); p = filt(grind(r, n, 100., .012, .3), ("bank", [900, 2100, 3900, 6800], 1.6, [1, 1, .9, .6], .15)) * 3 + hiss(r, n, ("hp", 2200, .7)) * (.5 + .5 * np.sign(osc(100, n, .1))) * .5; k = times(r, 55, L); return room(dirt(p * g * 1.2, 1.6) + crackle(n, k, r.uniform(.2, 1, len(k)) ** 2 * 1.8, r.uniform(1800, 8500, len(k)), r.uniform(.002, .008, len(k))) * (.3 + g) + .25 * filt(pulses(np.full(n, 100.), 700), ("lp", 400, .7)) * g, "room", .16)


@snd("zap", .35, "magic", "a ray, a small electric blow", "laser ray teleport", tone=True)
def _(r, L, v): n = N(L + .05); t = tm(n); f = 160 + r.uniform(3300, 4200) * np.exp(-t / (.2 * L)); q = turn(f); x = np.sin((TAU * (q % 1)).astype(f32) + (2.6 * np.exp(-t / (.3 * L))) * osc(f * .497)) * decay(n, L * 1.1, .001); return room(dirt(x, 1.5) + .35 * gust(r, n, lambda g, at: bell(g, at(f) * 1.6, .6)) * decay(n, L * .7), "room", .18)


@snd("teleporter", 1.2, "magic", "a beam takes something away", "beam vanish disappear warp", tone=True, swell=True)
def _(r, L, v):
    n = N(L); u = tm(n) / L; y = np.zeros((2, n), f32)
    for i in range(7): f = r.uniform(420, 2400) * 2 ** (1.3 * u * (1 if i % 2 else -.4)) * (1 + .02 * osc(r.uniform(5, 12), n)); put(y, osc(f) * (.6 + .4 * osc(r.uniform(9, 24), n)), 0, .5 / (1 + i * .12), r.uniform(-.8, .8))
    return room((y + gust(r, n, lambda f, at: bell(f, 900 * 2 ** (3.2 * at(u)), .5), ch=2) * .8) * arch(u ** .8, .8), "hall", .25, .7)


@snd("boing", .9, "cartoon", "a spring", "spring bounce jump", tone=True)
def _(r, L, v):
    n = N(L); t = tm(n); w = turn(6 + 9 * np.exp(-t / .22)); s = np.sin((TAU * (w % 1)).astype(f32)); d = np.exp(-t / (.3 * L)); f = r.uniform(120, 150) * (1 + .3 * np.exp(-t / .3) * s + .35 * (1 - np.exp(-t / (.45 * L)))); x = morph(pulses(f, 9000), lambda q, at: bell(q, 700 * 2 ** (1.15 * at(s) * at(d) ** .5 + .25), .34) + .35 * bell(q, 2300 * 2 ** (.5 * at(s)), .3) + .25 * under(q, 260, 2)); return room(x * d * (1 + .25 * s) * np.minimum(1, t / .003) + .25 * burst(r, n, .02, ("bp", 1500, .6)) + .3 * struck(r, n, "metal", 900, .3), "small", .2)


@snd("slide_up", .7, "cartoon", "slide whistle upward", "slidewhistleup slideup whistleup up", tone=True)
def _(r, L, v): return slide(r, L, r.uniform(480, 560), r.uniform(1650, 1950))


@snd("slide_down", .8, "cartoon", "slide whistle downward, something falls", "slidewhistledown slidedown whistledown slidewhistle falling fallwhistle down", tone=True)
def _(r, L, v): return slide(r, L, r.uniform(1650, 1950), r.uniform(430, 520))


def slide(r, L, a, b):
    n = N(L); u = tm(n) / L; f = a * (b / a) ** (.35 * u + .65 * soft(.02, .98, u)) * (1 + .013 * osc(6.2, n) * soft(.1, .4, u)); q = (TAU * (turn(f) % 1)).astype(f32); e = soft(0, .05, u) * (1 - soft(.9, 1, u)); return room((np.sin(q) + .2 * np.sin(2 * q) + .13 * np.sin(3 * q) + .04 * np.sin(5 * q)) * e * (1 + .06 * slow(r, n, 30)) + gust(r, n, lambda g, at: bell(g, at(f), .22) + .35 * bell(g, at(f) * 2.9, .4)) * e * .3, "room", .2)


@snd("springs", .5, "cartoon", "a short twang, a ruler on a table", "twang ruler")
def _(r, L, v): n = N(L); t = tm(n); f = r.uniform(95, 120) * (1 + 1.2 * (t / L) ** 1.6); return room(filt(grind(r, n, f, .01, .1), ("bank", [240, 520, 900, 1700], [3, 4, 4, 3], [1, .9, .6, .4], .05)) * 4 * decay(n, L * 1.1, .001) + .5 * struck(r, n, "wood", 260, .7, .9), "small", .15)


@snd("heartbeat", 1.7, "cartoon", "a heart beats; len decides how often", "heart pulse")
def _(r, L, v):
    y = np.zeros(N(L + .1), f32); per = .84
    for i in range(max(1, round(L / per))):
        for a, f, g, d in ((0, 58, 1., .17), (.27, 74, .72, .12)): n = N(.34); put(y, dirt(1.5 * thump(n, f * 2.1, f, .018, d, .004) + .5 * thump(n, f * 3.6, f * 2.1, .015, d * .6, .003), 2.2) + .22 * burst(r, n, .05, ("lp", 420, .7), att=.003), i * per + a + .004 * r.normal() * (i > 0), g)
    return room(y, "small", .1)


# --- drums, stings, signals
def snare(r, n, g=1.): f = r.uniform(178, 188); return thump(n, f * 1.35, f, .008, .11) * .8 + .4 * thump(n, f * 2.4, f * 1.82, .006, .07) + burst(r, n, .15, ("hp", 1300, .7), ("pk", 3600, .8, 4), ("lp", 12000, .7), att=.0003) * .85 * g


@snd("drum_roll", 1.8, "stings", "drum roll that grows, with a last blow", "drumroll drums snareroll tension1")
def _(r, L, v):
    y = np.zeros((2, N(L + .5)), f32); a, i = 0., 0; W = [snare(r, N(.2)) for _ in range(6)]
    while a < L - .06: put(y, W[int(r.integers(6))], a, (.28 + .62 * (a / L) ** 1.6) * (1 if i % 2 else .88) * r.uniform(.9, 1.05), .1 * (-1) ** i); a += r.uniform(.036, .041); i += 1
    n = N(.45); put(y, 1.2 * snare(r, n, 1.2) + 1.1 * thump(n, 120, 62, .02, .25), L, 1.25); return room(y, "room", .2)


def plate(r, n, L, lo, hi, k, d):  # cymbal metal: very many tones that do not fit together, the highs die first
    f = np.sort(lo * (hi / lo) ** r.uniform(0, 1, k)); return modal(n, f, r.uniform(.3, 1, k) * (f / lo) ** -.12, d * L * (lo * 3 / (f + lo * 2)) ** .45, r.uniform(0, 6, k)) / k ** .5


@snd("cymbal", 2.2, "stings", "one blow on a cymbal", "crashcymbal splashcymbal tss")
def _(r, L, v): n = N(L); t = tm(n); return room(plate(r, n, L, 330, 15000, 110, 1.7) * 1.25 * np.minimum(1, .45 + t / .02) + gust(r, n, lambda f, at: over(f, 3000, 2) * under(f, 7000 + 9000 * np.exp(-at(t) / .3))) * (.5 * decay(n, L * 1.1, .0008) + .5 * decay(n, .16, .0004)) + .5 * burst(r, n, .02, ("bp", 2200, .5)), "room", .16)


@snd("rimshot", 1.3, "stings", "ba dum tss after a joke", "badumtss badum joke sting drumjoke")
def _(r, L, v):
    y = np.zeros((2, N(L + .5)), f32); q = L / 1.3; put(y, snare(r, N(.25)), 0, .9, .12); put(y, 1.2 * thump(N(.35), 190, 98, .02, .24) + .3 * burst(r, N(.35), .03, ("bp", 1100, .6)), .17 * q, 1., -.15); n = N(max(.3, L - .4 * q + .5)); put(y, part("cymbal", r, max(.6, L * 1.2))[:, :n], .4 * q, .75, .1); put(y, .9 * thump(N(.3), 100, 52, .02, .2), .4 * q, .9); return room(y, "room", .14)


@snd("cymbal_swell", 1.4, "stings", "a cymbal grows to a blow", "swell", swell=True)
def _(r, L, v): n = N(L); u = tm(n) / L; return room((plate(r, n, 9., 420, 13000, 90, 1.) * 1.3 + gust(r, n, lambda f, at: over(f, 2600, 2) * under(f, 4000 + 9000 * at(u) ** 2))) * (.03 + .97 * u ** 2.6) * (1 - soft(.985, 1, u)), "room", .2)


@snd("trombone", 2.6, "stings", "sad trombone: wah wah wah waaah", "sadtrombone fail wahwah womp loser", tone=True)
def _(r, L, v):
    n = N(L); y = np.zeros(n, f32); b = r.integers(57, 60); q = L / 2.6
    for i, (a, d) in enumerate(((0, .36), (.43, .36), (.86, .36), (1.29, 1.25))):
        m = N(d * q); t = tm(m); u = t / (d * q); f = note(b - i) * (1 - .035 * np.exp(-t / .035)) * (1 - (.05 * soft(.35, 1, u) if i == 3 else 0)) * (1 + (.022 if i == 3 else .006) * osc(5.4, m) * soft(.15, .4, u)); e = soft(0, .045 / d, u) * (1 - soft(.86, 1, u)) * (.86 + .14 * arch(u)); w = arch(u ** .75, .9) if i < 3 else (.35 + .65 * arch((u * 4.2) % 1., .8)) * soft(0, .1, u); put(y, morph(pulses(f, 9000), lambda g, at: (bell(g, 420 + 950 * at(w), .55) + .35 * under(g, 380, 1) + .22 * bell(g, 2400, .4) * at(w)) * under(g, 1500 + 3200 * at(w), 1)) * e, a * q)
    return room(y + .012 * hiss(r, n, ("bp", 1500, .5)) * _edges(n, .05), "room", .22)


@snd("tada", 1.4, "stings", "short fanfare: ta-daa", "fanfare trumpet brass success", tone=True)
def _(r, L, v):
    y = np.zeros((2, N(L)), f32); b = int(r.integers(58, 62)); q = L / 1.4
    for a, d, c in ((0, .13, (0, 4, 7, 12)), (.17, 1.15, (0, 7, 12, 16, 19))):
        m = N(d * q); t = tm(m); u = t / (d * q); e = soft(0, .02, t) * (1 - soft(.72, 1, u)) * (.7 + .3 * np.exp(-t / .12)); g0 = .5 + .5 * np.exp(-t / .16)
        for j, k in enumerate(c): f = note(b + k) * (1 - .02 * np.exp(-t / .02)) * (1 + .004 * osc(5.1 + .3 * j, m) * soft(.2, .5, u)); put(y, morph(pulses(f, 10000), lambda g, at: under(g, 900 + 3600 * at(g0), 1) / (1 + g / 700) * (1 + .8 * bell(g, 1250, .5))) * e, a * q, .5, .18 * (j - 2))
    put(y, part("cymbal", r, 1.1), .17 * q, .16); return room(y, "hall", .22, .8)


@snd("riser", 1.6, "stings", "tension rises, stops at the end", "rise buildup uplifter build", swell=True)
def _(r, L, v):
    n = N(L); u = tm(n) / L; b = note(r.integers(43, 47)); y = gust(r, n, lambda f, at: bell(f, 260 * 2 ** (4.6 * at(u) ** 1.2), .75) + .2 * at(u) ** 2 * over(f, 5000), ch=2) * 1.1; f = b * 2 ** (1.6 * u ** 1.3)
    for i, d in enumerate((1, 1.006, 1.498, 2.003)): put(y, morph(pulses(f * d, 9000), lambda g, at: under(g, 220 + 3600 * at(u) ** 2, 1) / (1 + g / 800)) * (1 + .35 * u * np.sign(osc(6 + 12 * u))), 0, .55, .4 * (i - 1.5) / 1.5)
    return room(y * (u ** 1.7 + .01) * (1 - soft(.985, 1, u)), "room", .15, .5)


@snd("reverse", 1.2, "stings", "a sound that runs backwards into a moment", "reverseswell reversecymbal suck rewind backwards", swell=True)
def _(r, L, v):
    n = N(L); x = np.zeros((2, n), f32); put(x, plate(r, n, L, 300, 14000, 90, .9) * 1.1 + .8 * hiss(r, n, ("hp", 1800, .7)) * decay(n, L * .8, 0)); b = note(r.integers(50, 56)); put(x, modal(n, b * np.array([1, 1.5, 2, 2.52, 3, 4, 5.04]), np.array([1, .8, .7, .5, .4, .3, .2]) * .8, L * np.array([1.1, 1, 1, .8, .8, .6, .5]))); y = room(x, "room", .5)[:, :n]; return y[:, ::-1] * (1 - soft(L - .02, L, tm(n)))


@snd("record_stop", .9, "stings", "a record is stopped: music dies, needle scratches", "recordscratch vinyl scratch needle stop tapestop")
def _(r, L, v):
    n = N(L); t = tm(n); m = N(L * .8); u = np.linspace(0, 1, m); w = np.concatenate([soft(0, .1, u) * (1 + .9 * arch((u * 2.) % 1, .8)) * (1 - u) ** .5]); f = 210 + 1500 * arch((u * 2.1) % 1., .9) * (1 - .45 * u); s = gust(r, m, lambda g, at: bell(g, at(f), .42) + .5 * bell(g, at(f) * 2.4, .4) + .12 * over(g, 5000), nf=512) * w * 1.2 + .45 * filt(pulses(f, 8000), ("bp", 1400, .6)) * w; p = turn(np.maximum(0, 1 - t / (L * .55)) ** 1.3, None) * SR / SR; y = np.zeros(n, f32)
    for k in (57, 60, 64, 69): q = note(k) * p; y += (np.sin((TAU * (q % 1)).astype(f32)) + .4 * np.sin((TAU * ((2 * q) % 1)).astype(f32)) + .2 * np.sin((TAU * ((3 * q) % 1)).astype(f32))) * f32(.22)
    y *= (1 - soft(L * .4, L * .55, t)); put(y, s, .02, .9); return room(y, "small", .1)


@snd("wrong", .6, "stings", "wrong answer", "error buzzer no nope denied1", tone=True)
def _(r, L, v):
    y = np.zeros(N(L), f32); f = r.uniform(104, 116)
    for a, d in (((0, .19), (.25, L - .25)) if L >= .45 else ((0, L),)): n = N(d); x = pulses(np.full(n, f), 7000) + pulses(np.full(n, f * 1.059), 7000) + .5 * pulses(np.full(n, f * 2.01), 7000); put(y, filt(x, ("l1", 900), ("pk", 850, .8, 6), ("lp", 4200, .7)) * _edges(n, .006, .025), a)
    return room(dirt(y, 1.8), "small", .14)


@snd("right", .9, "stings", "right answer", "correct yes success1 ok", tone=True)
def _(r, L, v):
    y = np.zeros(N(L + .1), f32); b = int(r.integers(76, 80))
    for a, k, g in ((0, 0, .8), (.12, 5, 1.)): n = N(L - a); f = note(b + k); put(y, modal(n, f * np.array([1, 1.002, 2.76, 3.98, 8.9]), [.8, .3, .2, .3, .08], np.array([.8, .8, .35, .28, .08]) * L) + .25 * burst(r, n, .006, ("bp", 3500, .6)), a, g)
    return room(y, "room", .22)


@snd("alarm", 1.6, "stings", "alarm of a bank, a school, a submarine", "alert emergency warning", tone=True)
def _(r, L, v):
    y = np.zeros(N(L), f32); q = r.uniform(.95, 1.06)
    for i, a in enumerate(np.arange(0, L - .1, .4)): n = N(.3); f = np.full(n, 620. * q); put(y, filt(pulses(f, 9000) + .8 * pulses(f * 1.26, 9000), ("l1", 1500), ("pk", 1700, 1, 7), ("hp", 380, .7)) * _edges(n, .008, .02), a)
    return room(dirt(y, 1.5), "hall", .24, .6)


@snd("snap", .15, "cartoon", "fingers snap", "fingersnap")
def _(r, L, v): n = N(.16); x = burst(r, n, .03, ("bp", r.uniform(2200, 2700), 1.3), att=.0003) * 1.4; put(x, burst(r, N(.02), .006, ("bp", 1500, .8)), 0, .4); y = np.zeros(N(.2), f32); put(y, x, .012); put(y, burst(r, N(.02), .008, ("bp", 3200, .8)), 0, .25); return room(y, "room", .22)


# --- places: long quiet beds
def bed(r, L, lay):
    n = N(L); y = np.zeros((2, n), f32)
    for x, g in lay: k = min(n, x.shape[-1]); y[:, :k] += (x if x.ndim == 2 else np.stack([x, x]))[:, :k] * f32(g)
    return y * _edges(n, min(.5, L * .12))


def some(r, L, name, every, g, d=None):  # an effect now and then, far away
    y = np.zeros((2, N(L)), f32); a = r.uniform(0, every)
    while a < L - .3: put(y, part(name, r, d or FX[name]["sec"]), a, g * r.uniform(.4, 1), r.uniform(-.7, .7)); a += every * r.uniform(.5, 1.5)
    return y


@snd("amb_hall", 6., "places", "castle or church hall: air, far steps, a murmur", "hall castle church roomtone cave", swell=True, lev=-9)
def _(r, L, v): n = N(L); return bed(r, L, [(hiss(r, n, ("bp", 190, .5), ch=2, tilt=-2) * (1 + .25 * glide(wob(r, n, .6), n)), .5), (filt(part("murmur", r, min(L, 6.)), ("lp", 900, .6)), .16), (filt(some(r, L, "steps_stone", 3.2, .3, 1.), ("lp", 1500, .7)), .5)])


@snd("amb_office", 6., "places", "office: ventilation, keys, a phone far away", "office", swell=True, lev=-9)
def _(r, L, v): n = N(L); return bed(r, L, [(hiss(r, n, ("bp", 260, .45), ("pk", 120, 6, 8), ch=2, tilt=-1.5), .42), (filt(some(r, L, "keyboard", 1.5, .4, .9), ("lp", 3000, .7)), .4), (filt(some(r, L, "message", 5., .3), ("lp", 2500, .7)), .16), (filt(part("murmur", r, min(L, 5.)), ("lp", 1100, .6)), .1)])


@snd("amb_street", 6., "places", "street: traffic, a horn, people", "street city town trafficnoise", swell=True, lev=-9)
def _(r, L, v): n = N(L); return bed(r, L, [(hiss(r, n, ("bp", 150, .45), ("lp", 1400, .6), ch=2, tilt=-1.5) * (1 + .3 * glide(wob(r, n, .8), n)), .5), (some(r, L, "car_pass", 2.4, .5, 2.2), .5), (filt(some(r, L, "horn", 4.5, .3), ("lp", 1800, .7)), .25), (filt(part("murmur", r, min(L, 5.)), ("lp", 1500, .6)), .12)])


@snd("amb_forest", 6., "places", "forest: leaves and birds", "forest wood jungle garden nature park", swell=True, lev=-9)
def _(r, L, v): n = N(L); return bed(r, L, [(gust(r, n, lambda f, at: bell(f, 1900, 1.2) + .5 * bell(f, 380, 1.), ch=2) * (.5 + .4 * glide(wob(r, n, .7), n)), .3), (some(r, L, "birds", 1.3, .8, 1.6), .42)])


@snd("amb_sea", 6., "places", "at the sea: waves, wind, a gull", "sea ocean1 harbour harbor port ship island", swell=True, lev=-9)
def _(r, L, v): n = N(L); y = np.zeros((2, n), f32); [put(y, part("waves", r, 4.2), a, .8) for a in np.arange(-.6, L, 3.1)]; return bed(r, L, [(y, .6), (hiss(r, n, ("bp", 320, .5), ch=2, tilt=-2), .2), (some(r, L, "gull", 4., .5, 1.1), .2)])


@snd("amb_night", 6., "places", "night: crickets, soft wind, an owl", "night dark campnight", swell=True, lev=-9)
def _(r, L, v): n = N(L); return bed(r, L, [(part("crickets", r, L)[:, :n], .5), (hiss(r, n, ("bp", 260, .5), ch=2, tilt=-2) * (1 + .4 * glide(wob(r, n, .5), n)), .3), (some(r, L, "owl", 4.5, .8), .22)])


@snd("amb_crowd", 6., "places", "market or feast: many voices, dishes", "market feast banquet tavern party restaurant bar", swell=True, lev=-9)
def _(r, L, v): n = N(L); y = np.zeros((2, n), f32); [put(y, part("murmur", r, 3.6), a, .8) for a in np.arange(-.5, L, 2.9)]; return bed(r, L, [(y, .7), (some(r, L, "clink", 1.4, .6, .5), .16), (filt(some(r, L, "chuckle", 2.6, .6), ("lp", 2600, .7)), .2), (hiss(r, n, ("bp", 180, .5), ch=2, tilt=-2), .15)])


@snd("amb_machine", 6., "places", "machine hall, clockwork, factory", "factory machinehall clockwork workshop", swell=True, lev=-9)
def _(r, L, v):
    n = N(L); y = np.zeros((2, n), f32); s = [struck(r, N(.25), "metal", f, .1, .8, 1.3) for f in (310, 420, 660)] + [struck(r, N(.25), "wood", 150, 1, .8)]
    for i, a in enumerate(np.arange(0, L - .3, .19)): put(y, s[[0, 2, 1, 2, 3, 2, 1, 2][i % 8]], a, [1, .35, .6, .35, .9, .35, .6, .4][i % 8], [-.4, .5, .3, -.5][i % 4])
    return bed(r, L, [(room(y, "hall", .3)[:, :n], .5), (hiss(r, n, ("bp", 110, .7), ch=2) * (1 + .4 * osc(2.63, n)), .5)])


# ---------- 3. loudness ----------
@functools.lru_cache(8)
def _kw(m):  # the ear curve of ITU-R BS.1770 at 48 kHz
    z = zed(m); return ((1.53512485958697 + z * (-2.69169618940638 + z * 1.19839281085285)) / (1 + z * (-1.69065929318241 + z * .73248077421585)) * (1 + z * (-2 + z)) / (1 + z * (-1.99004745483398 + z * .99007225036621))).astype(np.complex64)


STEP, WHOLE = 91200, 98304  # whole tracks are worked on in pieces of 1.9 s, so that a small computer has room
def pieces(c, H, gain=None):
    """one side of a track through a filter, piece by piece: gives (from where, samples). What was handed out may be changed at once. gain: (curve, step) volume on the way"""
    R = H(WHOLE); past = np.zeros(WHOLE - STEP, f32)
    for a in range(0, len(c), STEP): s = np.concatenate([past, c[a:a + STEP] if gain is None else c[a:a + STEP] * ramp(*gain, a, min(len(c), a + STEP))]); past = s[-len(past):]; yield a, np.fft.irfft(np.fft.rfft(s, WHOLE) * R, WHOLE)[WHOLE - STEP:len(s)].astype(f32)


def ramp(g, step, a, b):
    """samples a to b of a curve that has one value for every step samples"""
    i, j = a // step, -(-b // step); v = np.append(g[i:j + 1], g[-1:]).astype(f32)[:j - i + 1]; return (v[:-1, None] + (v[1:] - v[:-1])[:, None] * (np.arange(step, dtype=f32) / step)).reshape(-1)[a - i * step:b - i * step]


def ride(x, g, step):
    """moves the volume of a track along a curve, in place"""
    n = x.shape[-1]
    for a in range(0, n, STEP): x[..., a:a + STEP] *= ramp(g, step, a, min(n, a + STEP))
    return x


def long(x, *F):
    """filters a whole track, in place"""
    for c in (x if x.ndim == 2 else x[None]):
        for a, w in pieces(c, lambda m: resp(m, F)): c[a:a + len(w)] = w
    return x


def lufs(x, gain=None):
    """integrated loudness, gated as the standard wants it; one side counts as both"""
    q = x if x.ndim == 2 else x[None]; h = N(.1); p = np.zeros(-(-x.shape[-1] // h) + 3)
    for c in q:
        for a, w in pieces(c, _kw, gain): s = np.concatenate([w, np.zeros(-len(w) % h, f32)]).reshape(-1, h); p[a // h:a // h + len(s)] += np.einsum("ij,ij->i", s, s) * (3 - len(q)) / h
    k = max(1, x.shape[-1] // h - 3); b = np.convolve(p, np.ones(4) / 4, "valid")[:k]; b = b[b > 10 ** ((-70 + .691) / 10)]
    return -99. if not len(b) else -.691 + 10 * math.log10(b[b > b.mean() * .1].mean())


REF = -14.  # an effect with v = 1 is as loud as the voice
LONG = 8.  # effects that shall last longer are made this long and then go round with soft seams


@functools.lru_cache(8)
def _low(m): return resp(m, (("hp", 26, .7),))


def fx(name, seed=1, len=None, v=.5):
    """one finished effect, two sides, at the loudness of v = 1 (the mixer turns it down)"""
    e = FX[name]; L = float(np.clip(len or e["sec"], .04, 900)); turns = L > LONG and (e["swell"] or e["group"] in ("places", "nature", "steps", "people", "animals")); y = e["f"](rand("fx", name, seed), LONG if turns else min(L, 60), float(v)); y = np.stack([y, y]) if y.ndim == 1 else y
    if turns:
        h = N(.8); u = np.linspace(0, np.pi / 2, h, dtype=f32); p = y[:, N(.4):N(LONG - .4)].copy(); k = p.shape[1] - h; p[:, :h] *= np.sin(u); p[:, k:] *= np.cos(u); y = np.zeros((2, N(L)), f32)
        for a in range(0, N(L), k): put(y, p, a / SR)
        y *= _edges(N(L), .4)
    n = y.shape[1]; m = good(n + 2400); Y = np.fft.rfft(y, m); Y *= _low(m); y = np.fft.irfft(Y, m)[:, :n].astype(f32); a = np.abs(y).max(0); pk = float(a.max()) or 1.
    i = max(0, int(np.argmax(a > pk * (.003 if e["swell"] else .02))) - N(.0012)); j = min(n, n - int(np.argmax(a[::-1] > pk * .0009)) + N(.004)); y = y[:, i:j].copy(); n = j - i; k = min(n // 3, N(.06 if n > N(.3) else .02)); y[:, n - k:] *= np.cos(np.linspace(0, np.pi / 2, k, dtype=f32)) ** 2; q = min(48, n // 8); y[:, :q] *= np.linspace(0, 1, q, dtype=f32)
    K = np.fft.irfft(Y * _kw(m), m)[:, i:j].astype(f32); h = N(.02); s = np.pad(K, ((0, 0), (0, -n % h))).reshape(2, -1, h); p = np.convolve(np.einsum("cij,cij->i", s, s), np.ones(5))[:s.shape[1]].max() / (5 * h)  # the loudest tenth of a second
    return y * f32(min(lin(REF + e["lev"] + .691) / math.sqrt(max(p, 1e-12)), lin(-1.5) / pk))


def find(name):
    """the known name for what somebody wrote, or None and the nearest ones"""
    k = plain(name)
    for q in (k, k.rstrip("s"), k + "s", re.sub(r"(ing|ed)$", "", k), re.sub(r"ing$", "e", k), re.sub(r"^(a|the|sfx|sound)", "", k), re.sub(r"(sound|noise|sfx|fx|\d+)$", "", k)):
        if q in ALIAS: return ALIAS[q], []
    near_ = [a for a in ALIAS if len(k) > 2 and len(a) > 2 and (k in a or a in k)] + difflib.get_close_matches(k, list(ALIAS), 6, .55); return None, list(dict.fromkeys(ALIAS[a] for a in near_))[:4]


# ---------- 4. instruments ----------
# resonances of the wooden body (Hz, sharpness, strength), share of the bare string, lowest tone it can carry
BODY = {"violin": ([272, 455, 545, 860, 1150, 2500], [14, 18, 20, 8, 7, 2.2], [.9, 1.1, 1.2, .6, .55, .7], .32, 150), "viola": ([222, 370, 440, 720, 1000, 2100], [14, 18, 20, 8, 7, 2.2], [.9, 1.1, 1.1, .6, .5, .6], .32, 115),
        "cello": ([98, 176, 222, 405, 620, 1700], [12, 15, 16, 7, 6, 2], [.9, 1.1, 1., .6, .5, .5], .34, 60), "bass": ([61, 104, 165, 240, 410, 1100], [8, 11, 11, 7, 5, 1.6], [.8, 1.1, .9, .6, .5, .35], .38, 36)}


@functools.lru_cache(24)
def _body(kind, m): f, q, a, dry, low = BODY[kind]; return resp(m, (("bank", f, q, a, dry), ("hp", low, .7)))


def string(r, f0, body, vel=.7, players=1, ring=1.):
    """A plucked string after Karplus and Strong: what runs round the string comes back one period later, a little weaker and duller. The loop is solved in the spectrum (1 / (1 - loss x delay)), so the pitch is exact and every frequency has its own ring; then the wooden body."""
    m0 = 69 + 12 * math.log2(f0 / 440); T = (.28 + 1.62 * 2 ** (-(m0 - 28) / 13)) * ring; damp, cut = 620 + 1.9 * f0 + 500 * vel, (1500 + 2.1 * f0) * (.55 + .9 * vel); n = N(min(2.2, T * 1.08 + .03)); m = good(n); f = np.arange(1, int(min(13000, 9 * cut) / SR * m)) * (SR / m); Y = np.zeros(m // 2 + 1, np.complex64)
    spin = lambda x: (lambda a: np.cos(a) - 1j * np.sin(a))((TAU * (x - np.floor(x))).astype(f32)); x = (f / damp).astype(f32); loss = 1 + x * np.sqrt(x); x = (f / cut).astype(f32); touch = np.exp(-x * np.sqrt(np.sqrt(x)))
    for p in range(players):
        f1 = f0 * 2 ** (r.normal() * (3.2 if players > 1 else 1.4) / 1200); g = np.exp(f32(-6.9078 / (f1 * T)) * loss); w = f / f1; late = .0004 + abs(r.normal()) * .0045 * (p > 0)
        Y[1:len(f) + 1] += (1 - .92 * spin(w * r.uniform(.21, .29))) / (1 - g * spin(w / np.sqrt(1 + 6e-5 * w * w))) * (touch / (1 + w / 1.7)).astype(f32) * spin(f * late) * f32(1 if p == 0 else r.uniform(.6, .9))
    y = np.fft.irfft(Y * _body(body, m), m)[:n].astype(f32); y /= np.abs(y).max(); y += .1 * vel * burst(r, n, .009, ("bp", 700 + f0, .6), att=.0005); y *= 1 - soft(n / SR - .05, n / SR, tm(n)); y[:40] *= np.linspace(0, 1, 40, dtype=f32); return y


def marimba(r, f0, vel=.7): T = .22 + .95 * 2 ** (-(69 + 12 * math.log2(f0 / 440) - 52) / 14); n = N(T * 1.05); return modal(n, f0 * np.array([1, 1.002, 3.93, 9.3]), [1, .25, .22 * vel, .06 * vel], T * np.array([1, .9, .3, .1])) * np.minimum(1, tm(n) / .0012) + .12 * vel * burst(r, n, .012, ("bp", 900 + f0, .7), att=.0006)
def celesta(r, f0, vel=.7): n = N(1.15); return modal(n, f0 * np.array([1, 1.0022, 2.005, 4.02, 6.9]), [1, .35, .16, .2 * vel, .07 * vel], [1.05, 1, .6, .35, .16], r.uniform(0, 6, 5)) * np.minimum(1, tm(n) / .001) + .05 * vel * burst(r, n, .01, ("bp", 2600, .7))


def clarinet(r, f0, sec, vel=.6):
    n = N(sec + .07); t = tm(n); q = turn(f0 * (1 - .012 * np.exp(-t / .03)) * (1 + .0028 * osc(4.9, n) * soft(.25, .7, t))); q = (TAU * (q - np.floor(q))).astype(f32); y = np.zeros(n, f32); w = min(1., 330 / f0)
    for h, a in ((1, 1.), (2, .05 + .12 * (1 - w)), (3, .46 * w + .1), (4, .04), (5, .24 * w), (6, .04 * w), (7, .13 * w), (9, .07 * w), (11, .03 * w)): y += f32(a * (.55 + .65 * vel) ** (h - 1)) * np.sin(h * q)
    return (y + .05 * hiss(r, n, ("bp", 1700, .5))) * soft(0, .045, t) * (1 - soft(sec - .02, sec + .06, t)) * (.82 + .18 * arch(t / sec))


def woodblock(r, f, vel=.7): n = N(.13); return (osc(f * (1 + .05 * np.exp(-tm(n) / .006))) * decay(n, .085) + .4 * osc(f * 2.31, n) * decay(n, .04) + .16 * osc(f * 3.9, n) * decay(n, .02) + .3 * burst(r, n, .006, ("bp", 2600, .7))) * vel
def brush(r, sec=.2): n = N(sec + .05); t = tm(n); return gust(r, n, lambda f, at: bell(f, 4300, .8) + .2 * bell(f, 900, .8), nf=512) * soft(0, .05, t) * np.exp(-np.maximum(t - .05, 0) / (sec * .3))
def softdrum(r, f, vel=.7): n = N(1.1); return thump(n, f * 1.18, f, .03, .95, .003) + .5 * modal(n, f * np.array([1.5, 1.98, 2.44]), [.6, .4, .25], [.5, .4, .3]) + .35 * vel * burst(r, n, .05, ("lp", 500, .7), att=.002)


# player: place left to right, loudness, share of the usual ring (strings), how many play together
BAND = {"lead": (-.18, .85, .9, 2), "comp": (.3, .46, .62, 2), "bass": (.02, 1.05, .85, 1), "low": (-.12, .7, .7, 2), "arp": (-.3, .56, 1.25, 1), "arp2": (.34, .5, 1.25, 1), "clar": (.25, .3), "mar": (-.32, .52), "cel": (.36, .3), "block": (.42, .17), "brush": (-.4, .16), "drum": (0., .8)}


@functools.lru_cache(700)
def tone(who, m, vel, var, sec):
    """one finished note, measured to the same strength at every pitch"""
    r = rand("note", who, m, var); f = note(m); v = vel / 4
    if who in ("lead", "comp", "bass", "low", "arp", "arp2"): y = string(r, f, "bass" if m < 41 else "cello" if m < 55 else "viola" if m < 63 else "violin", v, BAND[who][3], BAND[who][2] * (1 if sec > .3 else .7))
    elif who == "clar": y = clarinet(r, f, sec, v)
    elif who == "mar": y = marimba(r, f, v)
    elif who == "cel": y = celesta(r, f, v)
    elif who == "block": y = woodblock(r, (780, 1010)[m % 2] * r.uniform(.99, 1.01), v)
    elif who == "brush": y = brush(r, sec)
    else: y = softdrum(r, f, v)
    k = min(len(y), N(.18)); return y * f32(.1 / max(1e-6, math.sqrt(float((y[:k] ** 2).mean()))))


# ---------- 5. the composer ----------
SCALE = {"harmonic": [0, 2, 3, 5, 7, 8, 11], "minor": [0, 2, 3, 5, 7, 8, 10], "phrygian": [0, 1, 3, 5, 7, 8, 10], "major": [0, 2, 4, 5, 7, 9, 11], "lydian": [0, 2, 4, 6, 7, 9, 11]}
CHORD = {"i": [0, 3, 7], "i6": [0, 3, 7, 9], "iv": [5, 8, 0], "iv6": [5, 8, 0, 2], "v": [7, 10, 2], "V7": [7, 11, 2, 5], "VI": [8, 0, 3], "VI7": [8, 0, 3, 6], "VIj": [8, 0, 3, 7], "bII": [1, 5, 8], "iio": [2, 5, 8], "III": [3, 7, 10], "VII": [10, 2, 5], "io": [0, 3, 6], "I": [0, 4, 7], "I6": [0, 4, 7, 9], "I9": [0, 4, 7, 2], "ii": [2, 5, 9], "II": [2, 6, 9], "II7": [2, 6, 9, 0], "iii": [4, 7, 11], "IV": [5, 9, 0], "IV9": [5, 9, 0, 7], "ivm": [5, 8, 0], "vi": [9, 0, 4], "V": [7, 11, 2], "A7": [9, 1, 4, 7]}
# swing: share of the beat for the first eighth. A, B: chords of the two parts, one for a bar; i:11 = another tone in the bass, here the one below the key. lead: who plays the tune in A and in B; reply: who answers at the end of a phrase. cells: rhythms of the tune in beats, ends: of its close. slide: how often a note leans on its neighbour. low, high: range of the tune
MOODS = {
    "sly": dict(bpm=108, keys=[2, 0, 4], scale="harmonic", swing=.57, A="i i:11 i:10 i6:9 VI7 V7 i V7", B="iv i II7 V7 iv6 i VI7 V7", bass="two", comp="off", lead=("lead", "clar"), reply="clar", cells=[[0, .5, 1, 2.5], [.5, 1, 1.5, 3], [0, 1.5, 2, 2.5], [1, 1.5, 2, 3.5], [0, .5, 1.5, 2]], ends=[[0, .5, 1], [0, 1], [.5, 1]], drums="sly", slide=.4, room=("room", .22), low=62, high=81),
    "funny": dict(bpm=134, keys=[7, 5, 0], scale="major", swing=.6, A="I I6 ii V7 I A7 II7 V7", B="IV I II7 V7 IV ivm I V7", bass="two", comp="off", lead=("mar", "lead"), reply="clar", cells=[[0, .5, 1, 1.5, 2, 3], [0, .5, 1, 2, 2.5, 3], [.5, 1, 1.5, 2, 3], [0, 1, 1.5, 2, 2.5, 3], [0, .5, 1.5, 2, 3]], ends=[[0, .5, 1], [0, 1]], drums="funny", slide=.35, room=("room", .18), low=64, high=86),
    "tense": dict(bpm=100, keys=[4, 2, 5], scale="phrygian", swing=.5, A="i i bII i i io bII V7", B="iv bII i V7 VI bII io V7", bass="pedal", comp="pulse", lead=("lead", "low"), reply="clar", cells=[[0, .5], [2.5, 3, 3.5], [0, .5, 1.5], [1.5, 2]], ends=[[0], [0, .5]], drums="clock", slide=.3, room=("hall", .16), low=52, high=70),
    "sad": dict(bpm=68, keys=[9, 2, 4], scale="minor", swing=.5, A="i VI III VII i iv VIj v", B="VI VII i i iv i iio V7", bass="long", comp="arp", lead=("clar", "clar"), reply="cel", cells=[[0, 1.5, 2], [0, 2, 3], [0, 3], [0, 1, 2]], ends=[[0]], drums="", slide=0, room=("hall", .3), low=62, high=79),
    "wonder": dict(bpm=92, keys=[5, 2, 7], scale="lydian", swing=.5, A="I9 II I9 vi IV9 I II V", B="vi II iii I9 vi II IV V", bass="long", comp="harp", lead=("cel", "clar"), reply="mar", cells=[[0, 1.5, 3], [0, 1, 1.5, 2], [0, 2, 3], [.5, 1, 2, 3]], ends=[[0, 1], [0]], drums="", slide=0, room=("hall", .3), low=72, high=91),
    "epic": dict(bpm=98, keys=[2, 0, 4], scale="minor", swing=.5, A="i VI III VII i iv VI V7", B="VI VII i III iv i VI V7", bass="drive", comp="gallop", lead=("low", "lead"), reply="clar", cells=[[0, .75, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 1.5, 2, 3], [0, .5, 1, 2, 2.5, 3]], ends=[[0, 1, 2], [0, 2]], drums="epic", slide=0, room=("hall", .26), low=52, high=74),
    "calm": dict(bpm=82, keys=[0, 5, 7], scale="major", swing=.52, A="I9 vi IV9 V I9 iii IV I", B="IV9 I ii V vi iii IV V", bass="long", comp="arp", lead=("mar", "cel"), reply="cel", cells=[[0, 1, 2.5], [0, 1.5, 3], [0, 2], [.5, 1, 2]], ends=[[0, 1], [0]], drums="", slide=0, room=("hall", .24), low=67, high=86),
}
SHAPES = [[0, 1, 2, 4, 2, 0], [0, -1, 0, 2, 1, 0], [4, 2, 1, 0, 1, -1], [0, 2, 1, -1, 0, 1], [0, 1, 0, -2, -1, 0], [2, 0, 1, 3, 2, 0], [0, -1, -2, 1, 0, -1]]  # ways of a tune, in steps of the scale


def near(p, pcs): return min((p + d for d in range(-6, 7) if (p + d) % 12 in pcs), key=lambda q: abs(q - p) + (.1 if q < p else 0))  # the nearest key that belongs to pcs


def step(p, k, pcs):  # k steps along a scale
    for _ in range(abs(k)):
        p += 1 if k > 0 else -1
        while p % 12 not in pcs: p += 1 if k > 0 else -1
    return p


def plan(T, bpm, marks):
    """The parts between the marks. Every part gets a whole number of beats; the tempo bends a little so that each mark falls exactly on a first beat."""
    M = []
    for x in marks:
        q = re.match(r"\s*([\d.]+)\s*([a-zA-Z!^]?)", str(x))
        if q and not (1.2 < float(q[1]) < T - 1.2 and (not M or float(q[1]) - M[-1][0] > 1.2)): print(f"mark {x} left out: a mark needs 1.2 s to the start, to the end and to the mark before it")
        elif q: M.append([float(q[1]), {"!": "r", "^": "u"}.get(q[2], q[2].lower())])
    for i, x in enumerate(M): x[1] = x[1] if x[1] in ("r", "u", "n") else "r" if i == len(M) - 1 else "un"[i % 2]
    ed = [0.] + [x[0] for x in M] + [T]; best = None
    for b in np.linspace(bpm * .92, bpm * 1.08, 65):
        cost, beats = 3 * abs(math.log(b / bpm)), []
        for a, z in zip(ed, ed[1:]): e = (z - a) * b / 60; w, q = min((abs(math.log(q / e)) * 6 + (.55 if q % 2 else .12 if q % 4 else 0), q) for q in range(max(2, int(e) - 2), int(e) + 4)); beats.append(q); cost += w
        if best is None or cost < best[0]: best = (cost, beats)
    return [dict(t=a, end=z, beats=k, how=h, sec=(z - a) / k) for a, z, k, h in zip(ed, ed[1:], best[1], ["start"] + [x[1] for x in M])]


def compose(T, mood="sly", marks=(), seed=1):
    """writes the notes [(second, player, key, strength 0..1, seconds)] and tells what it did"""
    M = MOODS[mood]; r = rand("tune", mood, seed); key = M["keys"][0] if seed == 1 else int(r.choice(M["keys"])); minor = M["scale"] not in ("major", "lydian"); home = "i" if minor else "I"; out, quiet = [], []
    # the form: bars with their chords
    parts = plan(T, M["bpm"], marks); bars, up = [], 0
    for i, P in enumerate(parts):
        after = parts[i + 1]["how"] if i + 1 < len(parts) else ""
        if P["how"] == "u": up += (2, 3, 1)[i % 3]
        P.update(K=(key + up) % 12, full=min(1., .55 + .2 * i + (.15 if P["how"] in "ur" else 0)), hush=2 if after == "r" and P["beats"] >= 4 else 0); at, mine = 0, []
        while at < P["beats"]: k = min(4, P["beats"] - at); j = len(mine); part = "AB"[(i + j // 8) % 2]; mine.append(dict(P=P, at=at, n=k, i=j, part=part, chord=M[part].split()[j % 8], end=False, rise=False, fill=False)); at += k
        if after and len(mine) > 1: mine[-1].update(chord="V7", rise=after == "u", fill=after == "n")
        if not after: mine[-1].update(end=True, chord=home); len(mine) > 2 and mine[-2].update(chord="iv" if minor else "ii")
        bars += mine
    for b in bars: K = b["P"]["K"]; name, _, low_ = b["chord"].partition(":"); Q = CHORD[name]; b["B"] = ((int(low_) if low_ else Q[0]) + K) % 12; own = SCALE[M["scale"]]; b["C"] = [(x + K) % 12 for x in Q]; S = set(own) | set(Q); S -= {(x + d) % 12 for x in Q if x not in own for d in (1, -1)} - set(Q); b["S"] = {(x + K) % 12 for x in S}
    for b, c in zip(bars, bars[1:] + bars[:1]): b["to"] = c["B"]
    dominant = lambda P: [(x + P["K"]) % 12 for x in CHORD["V7"]]

    def add(b, beat, who, m, v, hold=.5, h=.0055, keep=False):  # beat inside the bar; h: how loosely it is played
        P = b["P"]; x = b["at"] + beat
        if not keep and (beat >= b["n"] or x >= P["beats"] - P["hush"] - 1e-6): return
        q = x - math.floor(x); x = math.floor(x) + (M["swing"] if abs(q - .5) < .01 else q); out.append((max(0., P["t"] + x * P["sec"] + r.normal() * h), who, int(m), float(np.clip(v * (1 + .09 * r.normal()), .1, 1)), hold * P["sec"]))

    def bass(b, last):
        full, ph, way = b["P"]["full"], b["i"] % 4, M["bass"]; lo = near(int(np.clip(last, 31, 40)), [b["B"]]); hi = near(lo + 6, [b["C"][2]]); lead = near(lo, [b["to"]]) + (1 if r.random() < .4 else -1)
        if b["fill"]:  # walks to the new part
            for q, m in enumerate((lo, near(lo + 4, b["S"]), hi, lead)): add(b, q, "bass", m, .75, .7, .004)
        elif way == "two":
            add(b, 0, "bass", lo, .85, .8, .004); add(b, 2, "bass", near(lo + 4, [b["C"][1]]) if ph == 3 else hi, .7, .7, .004)
            if ph == 3: add(b, 3, "bass", near(lo + 9, b["S"]), .55, .5, .004); add(b, 3.5, "bass", lead, .55, .4, .004)
            elif ph == 1 and full > .6: add(b, 3, "bass", lead, .55, .5, .004)
        elif way == "pedal": [add(b, q, "bass", near(lo + 1, b["S"]) if q == 3 and full > .7 else lo, (.8, .45, .6, .45)[q], .6, .003) for q in range(4)]
        elif way == "drive": [add(b, q, "bass", lead if q == 3.5 else lo, v, .6, .003) for q, v in ((0, .95), (.75, .52), (1.5, .6), (2, .78), (2.75, .52), (3.5, .6))]
        else: add(b, 0, "bass", lo, .7, 2.); add(b, 2, "bass", hi, .42, 1.6)
        return lo

    def chords(b, last):
        full, C, way = b["P"]["full"], b["C"], M["comp"]; keys = [q for q in range(55, 71) if q % 12 in C]; must = {C[1], C[3] if len(C) > 3 else C[0]}  # the third and the colour have to be there
        V = min(([x, y, z] for i, x in enumerate(keys) for j, y in enumerate(keys[i + 1:]) for z in keys[i + j + 2:] if z - x <= 14 and len({x % 12, y % 12, z % 12}) == 3 and must <= {x % 12, y % 12, z % 12}), key=lambda v: sum(abs(x - y) for x, y in zip(v, last)), default=last); lo = near(38, [C[0]]); duo = [p for p in V if p % 12 in must]
        if way == "off":
            for q in (1, 3) if b["part"] == "A" or mood == "funny" else (.5, 1.5, 2.5, 3.5): [add(b, q, "comp", p, (.62 if q < 2 else .55) * (1 if q % 1 == 0 else .8), .35) for p in (V if full > .7 else duo)]
        elif way == "pulse":
            w = (0, 0, 1, 0, 0, 0, 2, 1) if b["part"] == "A" else (0, 1, 2, 1, 0, 1, 2, 1); [add(b, q / 2, "low", V[w[q]] - 12, .5 + .25 * (q % 4 == 0) + .1 * full, .4, .003) for q in range(8)]
            if full > .7: [add(b, q, "comp", p, .5, .3) for q in (1.5, 3) for p in duo]
        elif way == "gallop":
            for q in range(8): add(b, q / 2, "comp", V[(0, 1, 2, 1, 0, 2, 1, 2)[q]], .5 + .2 * (q % 4 == 0), .4, .003); full > .85 and q % 4 == 2 and add(b, q / 2 + .25, "low", V[0] - 12, .4, .3, .003)
            if full > .6: [add(b, 0, "comp", p, .85, .5) for p in V]
        elif way == "harp":
            run = sorted({near(q, C) for q in range(57, 85, 3)})
            for q in range(8): j = ((0, 1, 2, 3, 4, 3, 2, 1), (0, 2, 1, 3, 2, 4, 3, 5))[b["i"] % 2][q]; add(b, q / 2, "arp", run[min(len(run) - 1, j)], .48 + .16 * (q % 4 == 0), 1.2); full > .7 and q % 2 and add(b, q / 2 + .25, "arp2", run[min(len(run) - 1, j + 2)], .3, 1.)
        else:
            run = [lo + 12] + sorted({near(q, C) for q in range(56, 74, 3)}); w = (0, 1, 2, 3, 2, 1, 2, 3) if b["part"] == "A" else (0, 2, 1, 3, 2, 3, 1, 2); [add(b, q / 2, "arp", run[min(len(run) - 1, w[q])], .44 + .16 * (q % 4 == 0), 1.2) for q in range(8)]
        return V

    idea = lambda: (M["cells"][int(r.integers(len(M["cells"])))], SHAPES[int(r.integers(len(SHAPES)))]); one, two = idea(), idea()
    while two[0] is one[0] or two[1] is one[1]: two = idea()

    def tune(b, anchor):
        """an idea, the idea again on the next chord, a second idea, a close; then somebody else answers"""
        P, C, S, ph = b["P"], b["C"], b["S"], b["i"] % 4; who = M["lead"]["AB".index(b["part"])]; sing = who == "clar"; low, high = M["low"], M["high"] - (12 if sing and M["high"] > 84 else 0); low -= 12 * (sing and M["low"] > 70); again = b["i"] // 4 % 2
        if ph == 3: cell, shape = M["ends"][int(r.integers(len(M["ends"])))], [2, 1, 0]
        else: cell, shape = (one, one, two)[ph] if b["part"] == "A" else (two, two, one)[ph]
        if again and ph < 3: shape = [-x for x in shape]; cell = cell[: max(2, len(cell) - (ph == 1))]
        anchor = near(int(np.clip(anchor + r.integers(-2, 4), low + 3, high - 7)), C); ps = [[q, step(anchor, shape[j % len(shape)], S)] for j, q in enumerate(cell) if q < b["n"] and not (b["rise"] and q >= b["n"] - 1.5)]
        for j, x in enumerate(ps): x[1] = near(x[1], C) if x[0] % 2 == 0 or j == len(ps) - 1 else x[1]
        if ph == 3 and ps: ps[-1][1] = near(ps[-1][1], [C[0], C[2]])
        for j, (q, p) in enumerate(ps):
            nx = ps[j + 1] if j + 1 < len(ps) else None; p = nx[1] - 1 if nx and nx[0] - q <= .5 and q % 1 and r.random() < M["slide"] else p; p = int(np.clip(p, low - 2, high + 3)); long_ = ((nx[0] if nx else b["n"]) - q) * .92 if sing else .6; add(b, q, who, p, (.62 + .14 * (q % 2 == 0) + .1 * P["full"]) * (.87 if ph == 1 else 1), long_)
            if mood == "epic" and P["full"] > .7: add(b, q, "lead" if who == "low" else "low", p + (12 if who == "low" else -12), .5, .6)
            if M["slide"] and not sing and q % 2 == 0 and r.random() < .14: add(b, q - .1 if q else 0, who, p - 1 if r.random() < .6 else p + 2, .38, .2)
        if ph == 3 and b["n"] == 4 and not b["rise"] and not b["fill"]:
            ans = M["reply"]; a = near(anchor + (0 if ans == "clar" else 7), C); a -= 12 * (a > (76 if ans == "clar" else 91))
            for q, k in ((2, 0), (2.5, int(r.choice([1, -1]))), (3, int(r.choice([2, -2])))): p = step(a, k, S); add(b, q, ans, near(p, C) if q == 3 else p, .55, .45 if q < 3 else .8)
        return anchor

    def drums(b):
        full, way, late = b["P"]["full"], M["drums"], b["i"] % 4 == 3
        if way in ("sly", "funny"):
            for q, m, v in ((1.5, 61, .5), (3, 60, .6), (3.5, 61, .45)) if way == "sly" else ((.5, 61, .4), (1.5, 61, .4), (2.5, 61, .4), (3, 60, .5), (3.5, 61, .5)): (full > .65 or q >= 3) and add(b, q, "block", m, v, .1)
            if full > .6: [add(b, q, "brush", 0, .5 + .2 * (q % 2 == 1), .3 if q % 2 else .15) for q in (1, 2.5, 3)]
        elif way == "clock": [add(b, q, "block", 61 - q % 2, .42, .1, .002) for q in range(4)]
        elif way == "epic":
            [add(b, q, "drum", 36 + b["P"]["K"] % 5, v, 1.) for q, v in ((0, .9), (1.5, .45), (2, .6), (3, .5), (3.5, .4)) if full > .6 or q in (0, 2)]; full > .7 and late and [add(b, 2 + i * .25, "drum", 45, .3 + .06 * i, .3) for i in range(8)]

    lastb, V, anchor = 36, [60, 63, 67], (M["low"] + M["high"]) // 2
    for b in bars:
        P, C = b["P"], b["C"]
        if b["end"]:  # the close: dominant, tonic, a breath, so that the clip can begin again
            D = dominant(P); z = 2 if b["n"] >= 4 else 1 if b["n"] == 3 else 0
            if z: add(b, 0, "bass", near(33, [D[0]]), .8, .8); [add(b, 0, "comp", p, .6, .4) for p in {near(q, D) for q in (59, 64, 67)}]; add(b, z / 2, "lead", near(74, [D[1]]), .6, .4)
            add(b, z, "bass", near(33, [C[0]]), 1, .8, .002); [add(b, z, "comp", p, .9, .5, .003) for p in {near(q, C) for q in (57, 61, 65)}]; add(b, z, "lead", near(78, [C[0]]), .85, .5, .003); M["drums"] and add(b, z, "drum" if M["drums"] == "epic" else "block", 38 if M["drums"] == "epic" else 60, .8, .2, .002); continue
        lastb = bass(b, lastb); V = chords(b, V); anchor = tune(b, anchor); drums(b)
        if mood in ("tense", "epic") and b["i"] % 2 == 0: add(b, 0, "clar", near(52 if mood == "tense" else 57, [C[0]]), .4, min(b["n"] * 1.8, P["beats"] - P["hush"] - b["at"]) - .2)
        if mood == "sad" and b["i"] % 4 == 2 or mood == "wonder" and b["i"] % 4 == 1 and P["full"] > .6: [add(b, q, "cel", near(p, C), .4, 1) for q, p in ((1, 79), (2, 84), (3, 88))]
    for P, Q in zip(parts, parts[1:]):  # what happens at the marks
        b = next(x for x in reversed(bars) if x["P"] is P); first = next(x for x in bars if x["P"] is Q); sec = P["sec"]
        if P["hush"]: a = P["end"] - P["hush"] * sec; D = dominant(P); quiet.append((a + .17, P["end"] - .004)); out += [(a, "comp", near(59, D), .75, .3), (a + .004, "comp", near(65, D), .75, .3), (a, "bass", near(35, D[:1]), .8, .3)]  # one short blow, then silence
        if Q["how"] == "u": S = {(x + Q["K"]) % 12 for x in SCALE[M["scale"]]}; who = M["lead"][0] if M["lead"][0] in ("mar", "cel") else "lead"; p = near(max(62, M["low"]), S); out += [(P["end"] - (1.25 - .25 * i) * sec, who, step(p, i, S), .45 + .08 * i, .3) for i in range(5)]  # a run upward
        add(first, 0, "bass", near(31, first["C"][:1]), .95, 1., .002, True); [add(first, 0, "comp", p, .8, .5, .004, True) for p in {near(q, first["C"]) for q in (58, 63, 67, 72)}]
    info = dict(mood=mood, scale=M["scale"], keys=[p["K"] for p in parts], bpm=round(sum(p["beats"] for p in parts) / T * 60, 1), quiet=quiet, parts=[dict(t=round(p["t"], 2), how=p["how"], bpm=round(60 / p["sec"], 1), beats=p["beats"]) for p in parts], notes=len(out)); return sorted(out), info


def music(T, mood="sly", marks=(), seed=1):
    """the finished bed: two sides, exactly T seconds, starts at once, has died away at the end"""
    notes, info = compose(T, mood, marks, seed); n = N(T); y = np.zeros((2, n), f32); seen = {}
    for t, who, m, v, sec in notes: seen[who, m] = k = seen.get((who, m), -1) + 1; put(y, tone(who, m, max(1, min(4, round(v * 4))), k % 2, round(sec, 1) if who == "clar" else .5 if sec > .3 else .2), t, BAND[who][1] * (.35 + .75 * v), BAND[who][0])
    for a, b in info["quiet"]: i, j, k = N(a), min(n, N(b)), N(.06); y[:, i:i + k] *= np.linspace(1, 0, k, dtype=f32); y[:, i + k:j] = 0  # hands on the strings
    kind, wet = MOODS[mood]["room"]; echo(y, ir(kind), wet, (("hp", 42, .7), ("hs", 6500, -2.5), ("pk", 2600, .8, -1.5))); k = N(min(.35, T * .1)); y[:, n - k:] *= np.cos(np.linspace(0, np.pi / 2, k, dtype=f32)) ** 2; y[:, :24] *= np.linspace(0, 1, 24, dtype=f32); y *= f32(lin(-20 - lufs(y))); return ride(y, holder(peaks(y, .5), 1., -3.), 24), info


def echo(x, I, wet, F):
    """a room and a tone control for a whole track, in place and piece by piece"""
    k = I.shape[1]; m = good(4 * k); h = m - k - 7200; E = resp(m, F)
    for c, i in zip(x, I):
        R = E * (1 + f32(wet) * np.fft.rfft(i, m)); rest = np.zeros(m, f32)
        for a in range(0, len(c), h): w = np.fft.irfft(np.fft.rfft(c[a:a + h], m) * R, m).astype(f32); w[:m - h] += rest[h:]; rest = w; c[a:a + h] = w[:len(c[a:a + h])]


# ---------- 6. the mix ----------
@functools.lru_cache(1)
def _between():
    """48 samples in, the three values between each of the 24 middle ones out: finds peaks that lie between two samples"""
    M = np.zeros((48, 72), f32); d0 = np.arange(48) - 12
    for p in range(3):
        for j in range(24): d = d0 - j - (p + 1) / 4; M[:, p * 24 + j] = np.where(np.abs(d) < 12, np.sinc(d) * np.cos(np.pi * d / 24) ** 2, 0)
    return M


def peaks(x, floor=0.):
    """the highest true value in every block of 24 samples, both sides together; blocks that stay under floor are only looked at sample by sample"""
    n = x.shape[1]; o = np.zeros(-(-n // 24), f32); S = 24 * 8000
    for c in x:
        for a in range(0, n, S): s = c[max(0, a - 12):a + S + 12]; s = np.pad(s, (12 if a == 0 else 0, 0)); k = -(-(min(n, a + S) - a) // 24); s = np.pad(s, (0, max(0, k * 24 + 24 - len(s)))); p = np.abs(s[12:12 + k * 24]).reshape(k, 24).max(1); i = np.flatnonzero(p > max(floor, .5 * float(p.max()))); p[i] = np.maximum(p[i], np.abs(np.lib.stride_tricks.sliding_window_view(s, 48)[::24][i] @ _between()).max(1)) if len(i) else 0; o[a // 24:a // 24 + k] = np.maximum(o[a // 24:a // 24 + k], p)
    return o


def holder(p, g=1., top=-1.35, release=.06):
    """the volume curve, one value for 24 samples, that keeps every peak p x g under top dB: looks 3 ms ahead, lets go softly"""
    need = np.minimum(1, lin(top) / np.maximum(p * g, 1e-9)); W = 6; one = np.ones(W + 1)
    if need.min() >= 1: return np.full(len(p), g)
    low = np.lib.stride_tricks.sliding_window_view(np.concatenate([one, need, one]), 2 * W + 3).min(1); a = 1 - math.exp(-24 / SR / release); q, o = 1., []
    for v in low.tolist(): q = min(v, q + (1 - q) * a); o.append(q)
    w = np.hanning(2 * W + 3)[1:-1]; return np.convolve(np.concatenate([one[1:] * o[0], o, one[1:] * o[-1]]), w / w.sum(), "valid") * g


def read(f, ch=2):
    """a sound file as float32: (n,) for one side, (2, n) for two"""
    try:
        with wave.open(str(f), "rb") as w:  # our own files need no ffmpeg
            if w.getframerate() == SR and w.getsampwidth() == 2 and w.getnchannels() < 3:
                c, n = w.getnchannels(), w.getnframes(); y = np.zeros((ch, n), f32); a = 0
                while a < n:
                    s = np.frombuffer(w.readframes(1 << 17), "<i2").reshape(-1, c).T.astype(f32) / 32768
                    if not s.shape[1]: break
                    y[:, a:a + s.shape[1]] = s.mean(0) if ch < c else s; a += s.shape[1]
                return y[0] if ch == 1 else y
    except (wave.Error, EOFError, OSError): pass
    p = subprocess.run([ffmpeg(), "-nostdin", "-v", "error", "-i", str(f), "-vn", "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode or len(p.stdout) < 800: sys.exit(f"cannot read the sound {f}: {p.stderr.decode('utf8', 'replace').strip()[-300:]}")
    x = np.frombuffer(p.stdout, "<f4"); return x.copy() if ch == 1 else x.reshape(-1, 2).T.astype(f32)


def write(f, y):
    """16 bit, 48 kHz, two sides, with the usual tiny noise that keeps quiet tails clean"""
    r = np.random.default_rng(7); f = pathlib.Path(f); f.parent.mkdir(parents=True, exist_ok=True); y = np.stack([y, y]) if y.ndim == 1 else y
    with wave.open(str(f), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        for a in range(0, y.shape[1], 1 << 17): s = y[:, a:a + (1 << 17)].T * 32767; w.writeframes(np.clip(np.round(s + r.random(s.shape, f32) - r.random(s.shape, f32)), -32768, 32767).astype("<i2").tobytes())


HOP = 240  # 5 ms, the step of all level curves
def ahead(v, s): return np.concatenate([v[s:], np.repeat(v[-1:], s)])  # looks s steps into the future


def level(x, win=.02):
    """level in dB every 5 ms (mean of both sides)"""
    q = x if x.ndim == 2 else x[None]; p = np.zeros(-(-x.shape[-1] // HOP))
    for c in q: s = c[: len(c) // HOP * HOP].reshape(-1, HOP); p[:len(s)] += np.einsum("ij,ij->i", s, s) / HOP / len(q)
    w = max(1, round(win * SR / HOP)); return 10 * np.log10(np.convolve(p, np.ones(w) / w, "same") + 1e-12)


def follow(v, up, down):
    """a curve that climbs within up seconds and falls within down seconds"""
    a, b = (1 - math.exp(-HOP / SR / max(q, 1e-4)) for q in (up, down)); g, o = float(v[0]), []
    for x in np.asarray(v, float).tolist(): g += (x - g) * (a if x > g else b); o.append(g)
    return np.array(o)


def runs(on): i = np.flatnonzero(np.diff(np.concatenate([[0], np.asarray(on, np.int8), [0]]))); return zip(i[::2], i[1::2])  # from, to of every stretch that is on


def words_of(L, join=12):
    """where somebody speaks, one answer for each 5 ms; gaps of up to join steps belong to the word"""
    ref, low = np.percentile(L, 90), np.percentile(L, 3); on = L > max(ref - 25, low + 7 if low > ref - 32 else -70); o = np.zeros(len(on), bool); end = -99
    for a, b in runs(on):
        a = end if a - end <= join else a
        if b - a >= 5: o[a:b] = True; end = b
    return o


def speaker(x):
    """the voice: clean below, clear above, every word about equally loud, gaps quiet, sharp s softened"""
    x = long(x, ("hp", 78, .75), ("pk", 260, .9, -1.8), ("pk", 3300, .8, 2.2), ("hs", 9800, 1.6)); L = level(x); on = words_of(L)
    if not on.any(): return x, on
    P = 10 ** (L / 10); ref = 10 * math.log10(P[on].mean()); w = np.hanning(121); S = 10 * np.log10(np.convolve(P * on, w, "same") / np.maximum(np.convolve(on * 1., w, "same"), 1e-3) + 1e-12); i = np.flatnonzero(on); S = np.interp(np.arange(len(S)), i, S[i])
    even = np.convolve(np.pad(np.clip(ref - S, -9, 9), 20, "edge"), np.ones(41) / 41, "valid"); press = follow(np.maximum(0, level(x, .01) + even - ref - 1) * .62, .004, .08); shut = follow(np.where(on, 0., -10.), .006, .12); ride(x, 10 ** ((even - press + shut) / 20), HOP)
    s = long(x.copy(), ("hp", 5400, .8), ("lp", 11000, .7)); hot = follow(np.clip(level(s, .008) - ref + 11, 0, 7), .002, .04); x -= ride(s, 1 - 10 ** (-hot / 20), HOP); return x, on


def air_(n):
    """a very quiet warm breath of air; runs in a circle, so that the end fits to the beginning"""
    m = 1 << 19; r = rand("air", n); f = np.maximum(np.arange(m // 2 + 1) * SR / m, 1); A = (np.maximum(f, 30) / 200) ** -.55 * under(f, 2600) * over(f, 45, 2); o = np.zeros((2, n), f32); h = min(N(.5), n // 4); u = np.linspace(0, np.pi / 2, h, dtype=f32)
    for c in o:
        w = np.fft.irfft(((r.standard_normal(len(f), f32) + 1j * r.standard_normal(len(f), f32)) * A).astype(np.complex64), m).astype(f32); w /= math.sqrt(float((w ** 2).mean()))
        for a in range(0, n, m): c[a:a + m] = w[:n - a]
        c[:h] = c[:h] * np.sin(u) + np.take(w, np.arange(n, n + h), mode="wrap") * np.cos(u)
    return o


def bands(x):
    """low, middle and high part of a short sound; together they are the sound again"""
    n = x.shape[1]; m = good(n + 2400); X = np.fft.rfft(x, m); lo = np.fft.irfft(X * _band(m, "lp", 230), m)[:, :n].astype(f32); hi = np.fft.irfft(X * _band(m, "hp", 5600), m)[:, :n].astype(f32); return lo, x - lo - hi, hi


@functools.lru_cache(16)
def _band(m, k, f): return resp(m, ((k, f, .6),))


DUCK, UNDER = 3.5, 19.5  # music: dB lower while somebody speaks, dB below the voice then
FREE = 8.  # dB that the voice keeps above an effect in the range of speech, 2 dB on a blow


def mix(voice, bed_, events, out):
    began = time.time(); none = ("-", "", None); V = read(voice, 1) if voice not in none else np.zeros(1, f32); B = read(bed_) if bed_ not in none else np.zeros((2, 1), f32); n = max(len(V), B.shape[1])
    if n < SR // 10: sys.exit("neither a voice nor music: nothing to mix")
    if len(V) < n: V = np.concatenate([V, np.zeros(n - len(V), f32)])
    k = -(-n // HOP); V, on = speaker(V); spoken = bool(on.any()); V *= f32(lin(REF - lufs(V)) if spoken else 0.); y = air_(n); y *= f32(lin(REF - 33.5))
    if np.abs(B[:, ::7]).max() > 1e-4:  # music: steps back while somebody speaks and leaves room where the consonants live
        talk = on.copy()
        for a, b in runs(~on): talk[a:b] |= b - a < 36 and a > 0 and b < k
        long(B, ("pk", 2700, .6, -2.5), ("hp", 40, .7)); B *= f32(lin(REF - (UNDER - DUCK if spoken else 5) - lufs(B))); ride(B, 10 ** (-DUCK * follow(ahead(talk * 1., 8), .03, .3) / 20), HOP); y[:, :B.shape[1]] += B
    del B; back, loud = level(y), level(V); near_ = np.convolve(np.pad(10 ** (level(long(V.copy(), ("hp", 230, .6), ("lp", 5600, .6)), .04) / 10), 12, "edge"), np.ones(25) / 25, "valid"); near_ = 10 * np.log10(near_ + 1e-12); busy = follow(ahead(on * 1., 3), .012, .11); used, odd = 0, {}
    for e in events:
        try: t, name, v, side = float(e["t"]), str(e["k"]), float(np.clip(.5 if e.get("v") is None else e["v"], 0, 1.5)), float(e.get("pan") or 0); ln, seed = float(e["len"]) if e.get("len") else None, int(e.get("seed") or 1)
        except (KeyError, TypeError, ValueError, AttributeError): print(f"  this event is not readable and is left out: {str(e)[:90]}"); continue
        if v <= 0 or not -5 < t < n / SR: continue
        real, close = find(name); used += 1
        if not real: odd.setdefault(name, close); real, v, ln = "pop", v * .55, None
        x = fx(real, seed, min(ln, n / SR - t + .4) if ln else None, min(v, 1.)) * f32(v); x = pan2(x, side) if side else x; i = int(round(t * SR)); x = x[:, max(0, -i):]; i = max(0, i); x = x[:, :n - i]; q = i // HOP; x = np.pad(x, ((0, 0), (i - q * HOP, 0))); m = x.shape[1]; K = -(-m // HOP)
        if m < 64: continue
        # under a word the middle, where speech lives, goes down most and stays FREE dB below the voice; the blow itself may be heard
        hit = np.zeros(K)
        if not FX[real]["swell"]: a = np.abs(x).max(0); j = max(0, int(np.argmax(a > a.max() * .5)) // HOP - 1); s = np.concatenate([np.ones(15), np.linspace(1, 0, 12)])[: K - j]; hit[j:j + len(s)] = s
        now = busy[q:q + K]; now = now * (1 - .72 * hit); lo, mid, hi = bands(x); room_ = near_[q:q + K]; L = level(mid, .03) - 9 * now; more = follow(ahead(np.clip(L - room_ + FREE - 6 * hit, 0, 14) * np.clip(now * 1.6, 0, 1) * (L > -60), 2), .008, .07)
        for w, g in ((mid, -9 * now - more), (lo, -3.5 * now), (hi, -6 * now - .6 * more)): y[:, q * HOP:q * HOP + m] += ride(w, 10 ** (g / 20), HOP)
    for a, b in odd.items(): print(f"  unknown sound '{a}': a soft pop instead" + (f". Did you mean {', '.join(b)}?" if b else ". All names: sound.py list"))
    y += V; del V; g = REF - lufs(y); p = peaks(y, lin(-1.35 - g) * .55)
    for _ in range(3):
        env = holder(p, lin(g)); d = REF - lufs(y, (env, 24))
        if abs(d) < .15: break
        g += d * 1.05
    env = holder(p, lin(g)); ride(y, env, 24); q = N(.004); u = np.linspace(0, 1, q, dtype=f32); y[:, :q] *= u; y[:, n - q:] *= u[::-1]; write(out, y); a = on & (loud > -40)
    print(f"mixed {n / SR:.2f} s in {time.time() - began:.0f} s: " + (f"voice {10 * math.log10(np.mean(10 ** (loud[a] / 10))) + g:.1f} dB on words, music and air {np.mean(loud[a]) - np.mean(back[a]):.1f} dB below it, " if a.any() else "no voice, ") + f"{used} effects, {REF - d:.1f} LUFS, true peak {db(peaks(y, .3).max()):.1f} dB")


# ---------- 7. control ----------
def look_at(y, V=None):
    """measures a finished mix; V = the voice alone"""
    n = y.shape[1]; L = level(y); o = dict(sec=n / SR, lufs=lufs(y), tp=db(peaks(y, .2).max()), quiet2=float(np.percentile(L, 2)), word=None, gap=None, gaps=0.); big = np.flatnonzero(np.abs(y).max(0) > lin(-50)); o["start"], o["end"] = (big[0] / SR, (n - 1 - big[-1]) / SR) if len(big) else (n / SR, n / SR)
    c = np.abs(y) >= .9995; o["clip"] = int((c[:, :-2] & c[:, 1:-1] & c[:, 2:]).sum()); m = y.mean(0); o["mono"] = db(math.sqrt(float((m ** 2).mean()))) - db(math.sqrt(float((y ** 2).mean()))); s = np.convolve(10 ** (L / 10), np.ones(400) / 400, "valid") if n > N(4) else None; o["even"] = (5 * math.log10(s.min() ** 2), 5 * math.log10(s.max() ** 2)) if n > N(4) else None
    # a click is one single step, far larger than everything 5 ms before and after it and than its own neighbours
    d = np.abs(np.diff(m, 2)); k = len(d) // 48; q = d[:k * 48].reshape(k, 48); top = q.max(1); usual = np.sort(np.lib.stride_tricks.sliding_window_view(np.pad(top, 5, "edge"), 11), 1)[:, 5] + 1e-6; o["clicks"] = [round(i * 48 / SR, 3) for i in np.flatnonzero((top > .05) & (top > 14 * usual) & (top > 5 * np.sort(q, 1)[:, -4]))]
    if V is not None:
        on = words_of(level(np.pad(V, (0, max(0, n - len(V))))[:n])); far = ~on & np.roll(~on, 6) & np.roll(~on, -3); far[:6] = far[-6:] = False; o["gaps"] = float(far.sum() * HOP / SR)
        if on.any(): o["word"] = 10 * math.log10(np.mean(10 ** (L[on] / 10)))
        if far.sum() > 6: o["gap"] = float(np.median(L[far]))
    return o


GRAIN = "creak door_open slot engine springs typewriter keyboard cash buzz camera electric cart steps_wood".split()  # these are made of small hard clicks: that is how they sound


def check(f, voice=None, events=None):
    y = read(f); o = look_at(y, read(voice, 1) if voice and pathlib.Path(voice).exists() else None); bad, note_ = [], []; E = []
    for e in json.loads(pathlib.Path(events).read_text("utf8")) if events and pathlib.Path(events).exists() else []:
        try: k = find(str(e["k"]))[0]; E.append((float(e["t"]) - .03, float(e["t"]) + float(e.get("len") or FX[k]["sec"]) + .15, k))
        except (KeyError, TypeError, ValueError): pass
    there = lambda c: list(dict.fromkeys(k for a, b, k in E if a < c < b)); mine = [c for c in o["clicks"] if any(k in GRAIN for k in there(c))]; o["clicks"] = [c for c in o["clicks"] if c not in mine]
    if mine: note_.append(f"{len(mine)} small clicks belong to {', '.join(dict.fromkeys(k for c in mine for k in there(c) if k in GRAIN))}, that is right")
    print(f"{pathlib.Path(f).name}: {o['sec']:.2f} s, loudness {o['lufs']:.1f} LUFS, true peak {o['tp']:.1f} dB, quietest 2 percent {o['quiet2']:.1f} dB, mono loses {max(0, -o['mono']):.1f} dB" + (f", every 2 s between {o['even'][0]:.1f} and {o['even'][1]:.1f} dB" if o["even"] else ""))
    if o["word"] is not None: print(f"voice {o['word']:.1f} dB on words, " + (f"background in the gaps {o['gap']:.1f} dB = {o['word'] - o['gap']:.1f} dB below the voice" if o["gap"] is not None else "no gap long enough to hear the background alone"))
    print(f"silence at the start {o['start']:.2f} s, at the end {o['end']:.2f} s, {len(o['clicks'])} clicks, {o['clip']} clipped samples")
    if o["lufs"] < -60: bad.append("the file is silent")
    elif not -15.5 <= o["lufs"] <= -12.5: bad.append(f"loudness {o['lufs']:.1f} instead of -14 LUFS")
    if o["tp"] > -.5: bad.append(f"true peak {o['tp']:.1f} dB, must stay under -1")
    if o["clip"]: bad.append(f"{o['clip']} clipped samples")
    if o["start"] > .25: bad.append(f"{o['start']:.2f} s of silence at the start")
    if o["end"] > .6: bad.append(f"{o['end']:.2f} s of silence at the end")
    if len(o["clicks"]) > 3: bad.append("clicks at " + ", ".join(f"{c:.2f}" + (f" ({' '.join(there(c))})" if there(c) else "") for c in o["clicks"][:8]) + ". Make the sounds that are named there quieter or take others")
    if o["gap"] is not None and o["gaps"] > .25:
        d = o["word"] - o["gap"]
        if d < 8: bad.append(f"the background is only {d:.1f} dB below the voice")
        elif not 12 <= d <= 28: note_.append(f"the background is {d:.1f} dB below the voice (the model: 19)")
    if o["mono"] < -2: note_.append(f"in mono {-o['mono']:.1f} dB are lost")
    [print("  note: " + s) for s in note_]; print("in order" if not bad else "WRONG: " + "; ".join(bad)); return not bad


# ---------- 8. command line ----------
def main(a):
    sys.stdout.reconfigure(encoding="utf8", line_buffering=True); opt = lambda k, d=None: a[a.index(k) + 1] if k in a and a.index(k) + 1 < len(a) else d; cmd = a[0] if a else ""; pos = [x for i, x in enumerate(a[1:], 1) if not x.startswith("--") and not a[i - 1].startswith("--")]
    if cmd == "list":
        for g in dict.fromkeys(e["group"] for e in FX.values()): print(f"\n{g}"); [print(f"  {k:15s}{e['sec']:>5.2f} s  {e['text']}" + (f"   ({', '.join(e['also'][:4])})" if e["also"] else "")) for k, e in FX.items() if e["group"] == g]
        print(f"\n{len(FX)} effects. Music: {' '.join(MOODS)}")
    elif cmd == "one" and len(pos) == 2:
        k, close = find(pos[0])
        if not k: sys.exit(f"unknown sound '{pos[0]}'" + (f", did you mean {', '.join(close)}?" if close else ", all names: sound.py list"))
        y = fx(k, int(opt("--seed", 1)), float(opt("--len")) if opt("--len") else None, float(opt("--v", .5))); write(pos[1], y); print(f"{k}: {y.shape[1] / SR:.2f} s, peak {db(np.abs(y).max()):.1f} dB -> {pos[1]}")
    elif cmd == "music" and len(pos) == 2:
        mood, T = str(opt("--mood", "sly")).lower(), float(pos[0])
        if mood not in MOODS: other = (difflib.get_close_matches(mood, list(MOODS), 1, .4) or ["sly"])[0]; print(f"  unknown mood '{mood}', {other} instead (known: {' '.join(MOODS)})"); mood = other
        if not 1 <= T <= 900: sys.exit("the length must lie between 1 and 900 seconds")
        y, i = music(T, mood, [x for x in str(opt("--marks", "")).split(",") if x.strip()], int(opt("--seed", 1))); write(pos[1], y); print(f"{mood}, {i['bpm']} beats a minute, {'C Db D Eb E F F# G Ab A Bb B'.split()[i['keys'][0]]} {i['scale']}, {i['notes']} notes = {i['notes'] / T:.1f} a second, parts: {', '.join(str(p['t']) + ' ' + p['how'] for p in i['parts'])} -> {pos[1]}")
    elif cmd == "mix" and len(pos) == 4: ev = json.loads(pathlib.Path(pos[2]).read_text("utf8")) if pos[2] != "-" else []; mix(pos[0], pos[1], ev.get("events", []) if isinstance(ev, dict) else ev, pos[3])
    elif cmd == "check" and pos: sys.exit(0 if check(pos[0], *pos[1:3]) else 1)
    else: print(__doc__); sys.exit(0 if cmd in ("", "help", "-h", "--help") else 2)


if __name__ == "__main__": main(sys.argv[1:])
