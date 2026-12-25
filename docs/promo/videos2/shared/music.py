"""XMart Track promo music (same style as the reel: Am-F-C-G, 120 BPM, plucks, bass, soft drums).
Usage:  python3 ../shared/music.py --dur 55 --out music.wav --cues cues.json
cues.json (optional): {"calm_until": 8, "breaks": [[30,32]], "end_hit": 50,
   "fx": [[t, "ding"|"whoosh"|"whoosh_down"|"hit"|"click"|"alarm"|"riser"|"power_down"|"heartbeat"|"type"], ...]}
- calm_until: no drums/bass before this time (intro: space / earth), a riser ends there.
- breaks: quiet parts (pad + plucks only) e.g. for a tense story moment.
- end_hit: logo hit on the end card; music fades out in the last 2.5 s.
"""
import argparse, json
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

ap = argparse.ArgumentParser()
ap.add_argument('--dur', type=float, required=True)
ap.add_argument('--out', default='music.wav')
ap.add_argument('--cues', default=None)
ap.add_argument('--bpm', type=float, default=120)
ap.add_argument('--key', type=int, default=0, help='semitones up/down for variety')
A = ap.parse_args()
cues = json.load(open(A.cues)) if A.cues else {}
SR = 48000; DUR = A.dur; N = int(SR * (DUR + 1))
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(3)

def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR); j = min(N, i + len(sig))
    if i >= N or j <= 0: return
    s = sig[:j - i] * gain
    L[i:j] += s * np.sqrt((1 - pan) / 2) * 1.414; R[i:j] += s * np.sqrt((1 + pan) / 2) * 1.414
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, r=None, k=None):
    t = tt(d); e = np.minimum(1, t / a) if a > 0 else np.ones_like(t)
    if k: e = e * np.exp(-t * k)
    if r: e = e * np.clip((d - t) / r, 0, 1)
    return e
def saw(f, d): t = tt(d); return 2 * ((t * f) % 1) - 1
def note(n): return 440 * 2 ** ((n + A.key - 69) / 12)

B = 60 / A.bpm
CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
ROOT = [45, 41, 48, 43]
calm = cues.get('calm_until', 0.0)
breaks = cues.get('breaks', [])
end_t = DUR - 2.5
def in_break(t): return any(a <= t < b for a, b in breaks)
def full(t): return calm <= t < end_t and not in_break(t)
def bar(t): return int(t / (4 * B))

# pad
b = 0
while b * 4 * B < DUR + 1:
    t0 = b * 4 * B; d = 4 * B + 0.3; sig = np.zeros(int(d * SR))
    for n in CH[b % 4]:
        for det in (-0.08, 0.08): sig += saw(note(n + 12) * (1 + det / 100 * 3), d)
    sig = lp(sig, 1800 if full(t0) else 1100) * env(d, 0.25, 0.4)
    g = 0.04 if t0 >= calm else 0.05
    add(sig, t0, g, -0.3); add(sig, t0 + 0.012, g, 0.3); b += 1
# plucks
k = 0; t = 0.0
while t < DUR:
    c = CH[bar(t) % 4]; n = c[k % 3] + 24 if (k // 3) % 2 == 0 else c[(k + 1) % 3] + 12
    d = 0.22; x = np.sin(2 * np.pi * note(n) * tt(d)) + 0.3 * np.sin(4 * np.pi * note(n) * tt(d))
    x *= env(d, 0.002, k=18)
    g = 0.035 if t < calm else (0.05 if full(t) else 0.03)
    add(x, t, g, 0.4 if k % 2 else -0.4); k += 1; t += B / 4
# bass
t = calm
while t < end_t:
    if not in_break(t):
        r = ROOT[bar(t) % 4]; d = B / 2 * 0.9
        x = lp(saw(note(r), d) + 0.5 * np.sin(2 * np.pi * note(r - 12) * tt(d)), 700) * env(d, 0.005, 0.05)
        add(x, t, 0.22)
    t += B / 2
# drums
t = calm; beat = 0
while t < end_t:
    if not in_break(t):
        d = 0.35; tk = tt(d); f = 45 + 90 * np.exp(-tk * 30)
        add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tk * 9), t, 0.55)
        if beat % 2 == 1: d = 0.2; add(bp(rng.standard_normal(int(d * SR)), 900, 5000) * env(d, 0.001, k=22), t, 0.35)
        d = 0.05; add(hp(rng.standard_normal(int(d * SR)), 7000) * env(d, 0.001, k=60), t + B / 2, 0.12, 0.5)
    t += B; beat += 1

# ---- effects ----
def whoosh(t0, d=0.7, up=True, g=0.25):
    x = rng.standard_normal(int(d * SR)); tk = tt(d); y = np.zeros_like(x)
    for a in range(8):
        seg = slice(int(a * len(x) / 8), int((a + 1) * len(x) / 8)); fc = (400 + a * 600) if up else (5000 - a * 550)
        y[seg] = bp(x, fc * 0.6, fc * 1.4)[seg]
    add(y * np.sin(np.pi * tk / d) ** 2, t0, g)
def ding(t0, g=0.22):
    for f, gg in ((1318.5, 1), (1975.5, 0.5), (2637, 0.25)):
        d = 1.2; add(np.sin(2 * np.pi * f * tt(d)) * env(d, 0.002, k=4), t0, g * gg)
def hit(t0):
    d = 1.6; tk = tt(d); f = 40 + 120 * np.exp(-tk * 20)
    add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tk * 3), t0, 0.7)
    add(lp(rng.standard_normal(int(d * SR)), 3000) * env(d, 0.001, k=3), t0, 0.18)
    for n in CH[0]: add(saw(note(n + 12), 2.4) * env(2.4, 0.01, k=1.5), t0, 0.05)
def click(t0): d = 0.03; add(hp(rng.standard_normal(int(d * SR)), 2000) * env(d, 0.0005, k=150), t0, 0.25)
def typing(t0, dur=1.0):
    t = t0
    while t < t0 + dur: click(t); t += 0.07 + 0.05 * rng.random()
def alarm(t0):
    for i in range(3):
        d = 0.18; add(np.sign(np.sin(2 * np.pi * 880 * tt(d))) * env(d, 0.005, 0.03) * 0.5, t0 + i * 0.25, 0.12)
def riser(t0, d=2.0):
    x = rng.standard_normal(int(d * SR)); tk = tt(d); y = np.zeros_like(x)
    for a in range(10):
        seg = slice(int(a * len(x) / 10), int((a + 1) * len(x) / 10)); fc = 300 + a * 500
        y[seg] = bp(x, fc * 0.7, fc * 1.3)[seg]
    add(y * (tk / d) ** 2, t0, 0.22)
def power_down(t0):
    d = 1.0; tk = tt(d); f = 600 * np.exp(-tk * 3)
    add(saw(1, d) * 0 + np.sin(2 * np.pi * np.cumsum(f) / SR) * env(d, 0.01, 0.2), t0, 0.25)
def heartbeat(t0):
    for o in (0, 0.28):
        d = 0.3; tk = tt(d); f = 50 + 40 * np.exp(-tk * 25); add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tk * 12), t0 + o, 0.6)

if calm > 2: riser(calm - 2.0)
FX = {'ding': ding, 'whoosh': whoosh, 'whoosh_down': lambda t: whoosh(t, up=False), 'hit': hit, 'click': click,
      'alarm': alarm, 'riser': riser, 'power_down': power_down, 'heartbeat': heartbeat, 'type': typing}
for t0, kind in cues.get('fx', []): FX[kind](t0)
if 'end_hit' in cues: hit(cues['end_hit'])

n = int(SR * DUR); out = np.stack([L[:n], R[:n]], 1)
fi = int(SR * 1.2); out[:fi] *= np.linspace(0, 1, fi)[:, None]
fo = int(SR * 2.5); out[-fo:] *= np.linspace(1, 0, fo)[:, None]
out /= max(1e-9, np.abs(out).max()) / 0.89
wavfile.write(A.out, SR, (out * 32767).astype(np.int16))
print('wrote', A.out, DUR, 's')
