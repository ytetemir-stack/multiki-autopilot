"""Original synthesized score → music/score.wav (48 kHz stereo, film length).
Music-box + soft pad "strange town" theme (A minor, 76 BPM), a plucky bass gag cue, a tension pulse,
a short heroic rise cut dead on the splash, and a warm major cue for the proud moment.
Cue times come from events.json (story.js CUES). Usage: python music/score.py"""
import json, os, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
E = json.load(open(os.path.join(ROOT, 'events.json'), encoding='utf-8')); DUR = E['dur']
CUE = {e['name']: e for e in E['ev'] if e['type'] == 'cue'}
SR = 48000; N = int(DUR * SR); BPM = 76; B = 60 / BPM
rng = np.random.default_rng(3)
def tt(d): return np.arange(int(round(d * SR))) / SR
def mf(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
out = np.zeros((N, 2))
def put(x, at, g=1., pan=0.):
    s = int(at * SR)
    if s >= N: return
    x = x[:N - s]; l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    out[s:s + len(x), 0] += x * g * l; out[s:s + len(x), 1] += x * g * r
def bell(m, d=1.6, v=1.):
    t = tt(d); f = mf(m)
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / tau) for k, a, tau in [(1, 1, .7), (2.0, .35, .35), (3.01, .18, .18), (4.2, .08, .1)])
    x[:96] *= np.linspace(0, 1, 96); return x * v
def pad(ms, d, v=1., bright=1400):
    t = tt(d); x = np.zeros(len(t))
    for m in ms:
        for det in (-.08, .0, .08):
            ph = np.cumsum(np.full(len(t), mf(m + det))) / SR; x += 2 * (ph % 1) - 1
    x = lp(x, bright, 2) / (len(ms) * 3)
    e = np.minimum(1, t / .6) * np.minimum(1, (d - t) / .6); return x * e * v
def pluck(m, d=.25, v=1.):
    t = tt(d); ph = np.cumsum(np.full(len(t), mf(m))) / SR
    x = lp(np.sign(np.sin(2 * np.pi * ph)) * .6 + np.sin(2 * np.pi * ph), 900) * np.exp(-t / .09); return x * v
def kick(v=1.):
    t = tt(.3); return np.sin(2 * np.pi * 55 * t * (1 + 2 * np.exp(-t / .03))) * np.exp(-t / .12) * v
def cut(t0, t1, fade=.008):
    a, b = int(t0 * SR), min(N, int(t1 * SR)); f = int(fade * SR); out[a:b] = 0
    if a - f > 0: out[a - f:a] *= np.linspace(1, 0, f)[:, None]

# ———— 1. mystery: music box over Am / F / C / E pad ————
CH = [[57, 60, 64], [53, 57, 60], [48, 55, 60], [52, 56, 59]]
MEL = [76, 72, 69, 72, 74, 71, 67, 71, 72, 69, 64, 69, 71, 68, 64, 68]
def mystery(t0, t1, v=1.):
    bar = 4 * B; k = 0; t = t0
    while t < t1 - .2:
        ch = CH[k % 4]
        put(pad([m - 12 for m in ch], min(bar + .6, t1 - t + .4), .55), t, .55, 0)
        for i in range(4):
            tn = t + i * B
            if tn >= t1 - .1: break
            put(bell(MEL[(k * 4 + i) % 16], 1.8, .5), tn, .5 * v, .25 if i % 2 else -.25)
            put(bell(MEL[(k * 4 + i) % 16] + 12, 1.0, .12), tn + B / 2, .35 * v, .4)
        t += bar; k += 1
    cut(t1, t1 + 6)
c = CUE['mystery']; mystery(c['t0'] + .2, c['t1'])
# ———— 2. bounce: plucky bass + tick for the neighbour ————
c = CUE['bounce']; bb = B / 2 * 1.2
pat = [45, 52, 45, 52, 43, 50, 43, 50, 41, 48, 41, 48, 40, 47, 44, 47]
i = 0; t = c['t0'] + .1
while t < c['t1'] - .1:
    put(pluck(pat[i % 16], .3, .9), t, .55, -.1)
    if i % 2 == 0: put(bell(pat[i % 16] + 24, .25, .3), t, .25, .3)
    t += bb; i += 1
cut(c['t1'], c['t1'] + .5)
# ———— 3. mystery again ————
c = CUE['mystery2']; mystery(c['t0'] + .1, c['t1'], .9)
# ———— 4. tension: low pulse + rising pad ————
c = CUE['tension']; d = c['t1'] - c['t0']
put(pad([45, 52, 57], d, .9, 900) * np.linspace(.4, 1.2, int(round(d * SR))), c['t0'], .6)
t = c['t0']; k = 0
while t < c['t1']:
    put(kick(.9), t, .5); t += B * (1 if t < c['t0'] + d * .6 else .5); k += 1
put(bell(81, 3, .4), c['t0'] + d * .7, .3)
cut(c['t1'], c['t1'] + 4)
# ———— 5. hero rise (cut on the splash) ————
c = CUE['hero']; d = c['t1'] - c['t0'] + 1
x = pad([57, 61, 64, 69], d, 1.2, 2600)
sw = np.linspace(0, 1, len(x)); x *= sw
put(x, c['t0'], .75)
for j, m in enumerate([69, 71, 73, 76, 78, 81]): put(bell(m, .8, .5), c['t0'] + j * .32, .4)
cut(c['t1'], c['t1'] + 3)
# ———— 6. warm major: proud moment ————
c = CUE['warm']; d = c['t1'] - c['t0']
for j, ch in enumerate([[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]]):
    put(pad(ch, d / 4 + .5, 1., 2200), c['t0'] + j * d / 4, .6)
for j, m in enumerate([72, 76, 79, 84, 79, 76, 77, 81, 84, 79, 83, 86, 84]):
    put(bell(m, 1.2, .45), c['t0'] + .1 + j * d / 13, .45, .2)
cut(c['t1'], c['t1'] + 3)

# room reverb
ir = rng.standard_normal(int(1.6 * SR)) * np.exp(-tt(1.6) / .45); ir = lp(ir, 5000); ir /= np.abs(ir).sum() / 3
for ch in range(2):
    wet = fftconvolve(out[:, ch], ir)[:N]; out[:, ch] = out[:, ch] * .75 + wet * .35
# keep the hard cuts hard (reverb tails cut too)
for a, b in [(CUE['tension']['t1'], CUE['hero']['t0']), (CUE['hero']['t1'], CUE['warm']['t0']), (CUE['warm']['t1'], DUR)]:
    cut(a, b, .01)
out /= np.abs(out).max() + 1e-9; out *= .8
os.makedirs(HERE, exist_ok=True)
sf.write(os.path.join(HERE, 'score.wav'), out.astype(np.float32), SR)
print('score.wav', round(DUR, 2), 's')
