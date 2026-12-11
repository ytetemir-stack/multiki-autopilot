"""Mix: ElevenLabs voices (voices/) + score (ducked) + procedural foley from events.json + place ambiences → out/mix.wav.
Usage: python mix.py   (after core/render/events.mjs, tools/voice.py, music/score.py)"""
import sys, os, json, numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', os.path.expanduser('~/lemo-opuscar'))
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
from sfx import SR, t_, env_exp, bp, lp, hp, norm, click, clack, whoosh, thump, ding, pop, step, creak, compress, limit, add
from scipy.signal import fftconvolve
from scipy.ndimage import uniform_filter1d
E = json.load(open(os.path.join(HERE, 'events.json'), encoding='utf-8')); DUR = E['dur']; N = int(DUR * SR); EV = E['ev']
CUT = next(e['t'] for e in EV if e['type'] == 'amb' and e['w'] == 'black')
rng = np.random.default_rng(5)
def nz(d): return rng.standard_normal(int(round(d * SR)))
def load(p):
    x, sr = sf.read(p)
    if x.ndim > 1: x = x.mean(1)
    return x
def pad_to(x, d): y = np.zeros(int(d * SR)); y[:min(len(x), len(y))] = x[:len(y)]; return y
def room(x, d=.9, mix=.3, damp=4000):
    ir = nz(d) * np.exp(-t_(d) / (d / 5)); ir = lp(ir, damp); ir /= np.abs(ir).sum() / 6
    return x * (1 - mix) + fftconvolve(x, ir)[:len(x)] * mix
def sweep(f0, f1, d):
    tt = t_(d); f = f0 * (f1 / f0) ** (tt / d); return np.sin(2 * np.pi * np.cumsum(f) / SR)

fol, vob, amb = (np.zeros((N, 2)) for _ in range(3))

# ———— foley ————
def dzyn():
    d = 1.0; x = pad_to(ding(1.0), d) * .8
    x += pad_to(pop(1.0), d) * .6
    sh = hp(nz(.35), 4000) * env_exp(.35, .06); x[int(.02 * SR):int(.02 * SR) + len(sh)] += sh * .7
    return norm(x)
def blip(): return norm(pad_to(sweep(700, 1600, .12) * env_exp(.12, .05), .2))
def bonk(): x = pad_to(thump(1, 95), .4); x[:len(clack(.7))] += clack(.7) * .5; return norm(x)
def steps(d, rate=.28):
    out = np.zeros(int((d + .3) * SR))
    for k, s in enumerate(np.arange(0, d, rate)): x = step(.8 + .2 * rng.random()) * .7 + pad_to(thump(.4, 120), .05) * .5; i = int(s * SR); out[i:i + len(x)] += x[:len(out) - i]
    return norm(out) * .6
def cloth(v=1.): d = .3; return norm(lp(nz(d), 1600) * np.sin(np.pi * t_(d) / d) ** 2) * .45 * v
def squeak(d):
    out = np.zeros(int(d * SR))
    for s in np.sort(rng.random(28)) * (d - .05): c = click(1.4 + rng.random() * .6, .3 + .3 * rng.random()); i = int(s * SR); out[i:i + len(c)] += c[:len(out) - i]
    return out
def strain(d): x = lp(nz(d), 300) * .3 + bp(nz(d), 80, 200) * .6 * (1 + np.sin(2 * np.pi * 7 * t_(d))); return norm(x) * .6
def chpok(): return norm(pad_to(sweep(900, 200, .1) * env_exp(.1, .03), .2) + pad_to(hp(nz(.05), 2000) * env_exp(.05, .006), .2))
def ballhit(): x = pad_to(thump(1, 160), .35) + pad_to(bp(nz(.08), 600, 3000) * env_exp(.08, .01), .35) * .8; return norm(x)
def whistle():
    d = .9; tt = t_(d); f = 2900 + 120 * np.sin(2 * np.pi * 28 * tt); x = np.sin(2 * np.pi * np.cumsum(f) / SR) + .1 * bp(nz(d), 2000, 5000)
    return x * np.minimum(1, tt / .03) * np.minimum(1, (d - tt) / .08) * .5
def crack():
    d = .7; x = np.zeros(int(d * SR))
    for k in range(9): c = clack(.5 + rng.random() * .4); i = int((k / 9) ** 1.6 * .3 * SR); x[i:i + len(c)] += c
    x += lp(nz(d), 900) * env_exp(d, .08) * .6; return norm(x)
def gulp(): return norm(pad_to(sweep(380, 140, .18) * env_exp(.18, .07), .3))
def slip(): return norm(pad_to(sweep(500, 1400, .3) * .6 * np.sin(np.pi * t_(.3) / .3), .4))
def splash():
    d = 1.2; x = bp(nz(d), 300, 6000) * env_exp(d, .12) + pad_to(thump(1, 70), d) * .7
    for k in range(14): s = .1 + rng.random() * .8; dr = pad_to(sweep(1800 + rng.random() * 1500, 900, .05) * env_exp(.05, .015), .06); i = int(s * SR); x[i:i + len(dr)] += dr * .3
    return norm(x)
def birds(d):
    out = np.zeros(int(round(d * SR)))
    for s in np.arange(.2, d - .3, .55):
        if rng.random() < .55: continue
        for j in range(2 + int(rng.random() * 3)):
            ch = sweep(3200 + rng.random() * 1500, 4200 + rng.random() * 1500, .07) * np.sin(np.pi * t_(.07) / .07); i = int((s + j * .09) * SR); out[i:i + len(ch)] += ch[:len(out) - i] * .5
    return out

def notif():
    d = .35; x = pad_to(sweep(1320, 1320, .12) * env_exp(.12, .05), d) + np.roll(pad_to(sweep(1760, 1760, .2) * env_exp(.2, .08), d), int(.07 * SR)) * .8
    return norm(x)
def knock(): x = pad_to(thump(1, 140), .25) + pad_to(bp(nz(.04), 400, 2500) * env_exp(.04, .008), .25) * .9; return norm(x)
def tape(d):
    out = lp(hp(nz(d), 1500), 7000) * (.5 + .5 * np.abs(np.sin(2 * np.pi * 23 * t_(d)))); return norm(out) * .6
def kettle(d):
    tt = t_(d); f = 2350 + 90 * np.sin(2 * np.pi * 5 * tt) + 150 * tt / d
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .7 + bp(nz(d), 2000, 5000) * .3
    return x * np.minimum(1, tt / .25) * np.minimum(1, (d - tt) / .15)
def tire(): d = 1.3; x = bp(nz(d), 1500, 7000) * np.exp(-t_(d) / .7) * np.minimum(1, t_(d) / .02); return norm(x)
def powerdown(): return norm(pad_to(sweep(900, 60, .45) * env_exp(.45, .2), .5))
def buzz(d):
    tt = t_(d); x = np.sin(2 * np.pi * 150 * tt) * (np.sin(2 * np.pi * 2.5 * tt) > 0) + .3 * np.sign(np.sin(2 * np.pi * 150 * tt)) * (np.sin(2 * np.pi * 2.5 * tt) > 0)
    return lp(x, 1200) * .5
def peel(): d = .45; return norm(bp(nz(d), 1200, 6000) * np.sin(np.pi * t_(d) / d) ** .5 * (1 + np.sin(2 * np.pi * 60 * t_(d))))
def make(e):
    k = e['type']
    if k == 'dzyn': return dzyn(), .9
    if k == 'blip': return blip(), .45
    if k == 'bonk': return bonk(), .7
    if k == 'steps': return steps(e['d'], e.get('rate', .28)), .55
    if k == 'umbrella': return norm(cloth() + pad_to(click(.8), .3) * .5), .5
    if k == 'stamp': return norm(pad_to(bp(nz(.06), 300, 3000) * env_exp(.06, .01), .2)), .5
    if k == 'squeak': return squeak(e['d']), .45
    if k == 'strain': return strain(e['d']), .5
    if k == 'chpok': return chpok(), .8
    if k == 'throw': return norm(whoosh(.4)), .35
    if k == 'ballhit': return ballhit(), .75
    if k == 'whistle': return whistle(), .55
    if k == 'whoosh': return norm(whoosh(.6)), .5
    if k == 'crack': return crack(), .85
    if k == 'wobble': return norm(pad_to(creak(), .25) + pad_to(creak(), .25)), .45
    if k == 'gulp': return gulp(), .6
    if k == 'slip': return slip(), .55
    if k == 'fallwhoosh': return norm(whoosh(1.0)), .6
    if k == 'catch': return norm(pad_to(thump(1, 85), .4) + pad_to(cloth(1.5), .4)), .8
    if k == 'splash': return splash(), .95
    if k == 'backpack': return norm(cloth(1.2) + pad_to(thump(.5, 110), .3)), .5
    if k == 'birds': return birds(e['d']), .25
    if k == 'notif': return notif(), .5
    if k == 'knock': return knock(), .8
    if k == 'tape': return tape(e['d']), .5
    if k == 'tapeslap': return norm(pad_to(thump(.6, 200), .2) + pad_to(hp(nz(.05), 1500) * env_exp(.05, .01), .2)), .6
    if k == 'kettle': return kettle(e['d']), .55 * e.get('v', 1)
    if k == 'tire': return tire(), .7
    if k == 'powerdown': return powerdown(), .45
    if k == 'buzz': return buzz(e['d']), .4
    if k == 'peel': return peel(), .6
    if k == 'sparkle': return norm(sum(np.roll(pad_to(sweep(2600 + 500 * j, 3400 + 500 * j, .08) * env_exp(.08, .03), .6), int(j * .09 * SR)) for j in range(4))), .35
    if k == 'door': return norm(pad_to(creak(), .6) + pad_to(thump(.4, 100), .6) * .5), .5
    if k == 'window': return norm(pad_to(creak(), .4) + pad_to(click(.7), .4) * .6), .5
    if k == 'fridge': return norm(pad_to(hp(nz(.3), 700) * env_exp(.3, .09), .5) + pad_to(thump(.5, 120), .5) * .6), .55
    if k == 'fridgeclose': return norm(pad_to(thump(1, 90), .4) + pad_to(click(.6), .4) * .4), .6
    if k == 'lock': return norm(pad_to(clack(1), .6) + sum(np.roll(pad_to(clack(.5), .6), int(j * .05 * SR)) for j in range(1, 5)) * .5), .8
    if k == 'meow': d = .6; return norm(np.sin(2 * np.pi * np.cumsum(np.interp(t_(d), [0, .25, .6], [520, 880, 600])) / SR) * np.sin(np.pi * t_(d) / d) ** .7 * (1 + .3 * np.sin(2 * np.pi * 30 * t_(d)))), .35
    if k == 'munch': return norm(sum(np.roll(pad_to(bp(nz(.06), 500, 2500) * env_exp(.06, .02), .8), int(j * .16 * SR)) for j in range(5))), .45
    return None, 0
for e in EV:
    x, gn = make(e)
    if x is None: continue
    add(fol, x, e['t'], gn, (rng.random() - .5) * .3)

# ———— ambience ————
def bed(w, d):
    n = int(d * SR)
    if w in ('facade', 'gamer', 'hall', 'room', 'throne', 'phone'): return lp(nz(d), 220) * .05
    if w in ('yard', 'street', 'garages', 'fence'): return lp(nz(d), 500) * .05 + hp(lp(nz(d), 3000), 600) * .015 + birds(d) * .12
    if w in ('kitchen', 'bath', 'bedroom'): return lp(nz(d), 220) * .06 + (birds(d) * .05 if w == 'kitchen' else 0)
    if w == 'gym': return room(lp(nz(d), 400) * .05, 1.6, .5)
    if w == 'night':
        tt = t_(d); cr = np.sin(2 * np.pi * 4300 * tt) * (np.sin(2 * np.pi * 28 * tt) > .6) * (np.sin(2 * np.pi * .9 * tt) > 0) * .03
        return cr + lp(nz(d), 200) * .04
    return np.zeros(n)
for e in EV:
    if e['type'] != 'amb': continue
    x = bed(e['w'], e['d']); f = int(.01 * SR); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    add(amb, x, e['t'], 1.0)

# ———— voices ————
vmask = np.zeros(N)
for e in EV:
    if e['type'] != 'vo': continue
    y = load(os.path.join(HERE, 'voices', e['id'] + '.wav')); t = e['t']
    act_ = np.abs(y) > .02; y = y * (.12 / (np.sqrt((y[act_] ** 2).mean()) + 1e-9))
    if e['who'] == 'vovan' and e['place'] == 'kitchen': y = lp(y, 3500)   # behind the glass
    add(vob, y, t, 1.0, 0)
    i = int(t * SR); vmask[i:i + len(y)] = 1

mus = sf.read(os.path.join(HERE, 'music', 'score.wav'))[0]
if len(mus) < N: mus = np.pad(mus, ((0, N - len(mus)), (0, 0)))
mus = mus[:N]
duck = uniform_filter1d(vmask, int(.25 * SR)); duck = 1 - .5 * np.clip(duck * 1.5, 0, 1)
mus = mus * duck[:, None]

def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def rms_on(x): m = np.abs(x).sum(1) > 1e-4; return rms(x[m]) if m.any() else 1e-9
vo_c = np.stack([compress(vob[:, 0]), compress(vob[:, 1])], 1)
vr = rms(vo_c[vmask > 0])
STEMS = {'voice': vo_c, 'music': mus * (vr / rms_on(mus)) * 10 ** (-10 / 20), 'foley': fol * (vr / rms_on(fol)) * 10 ** (-4 / 20),
         'amb': amb * (vr / rms_on(amb)) * 10 ** (-18 / 20)}
mix = sum(STEMS.values())
c = int(CUT * SR); f = int(.004 * SR); mix[c - f:c] *= np.linspace(1, 0, f)[:, None]; mix[c:] = 0
pk = np.abs(mix).max() + 1e-9
mix = np.stack([limit(mix[:, 0] / pk * .95), limit(mix[:, 1] / pk * .95)], 1)
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), mix.astype(np.float32), SR)
for nm, b in STEMS.items(): print(f'{nm:6s} rms {20 * np.log10(rms_on(b) + 1e-12):6.1f} dB')
print('mix.wav', round(len(mix) / SR, 2), 's')
