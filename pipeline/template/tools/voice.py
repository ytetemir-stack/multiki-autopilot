"""Voice post-processing: out/raw/<id>.wav (ElevenLabs takes) -> voices/<id>.wav (48 kHz, trimmed, compressed)
+ voices/dur.json + voices/lips.json (lip sync per 1/24 s: o = openness from RMS, b = brightness from spectral centroid).
Usage: python tools/voice.py   (from the project folder)"""
import json, os, subprocess, numpy as np, soundfile as sf, soxr
from scipy.signal import lfilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR = 48000
RAW_VOICE_DIR = os.path.join(HERE, 'out/raw')
L = json.load(open(os.path.join(HERE, 'lines.json'), encoding='utf-8'))
os.makedirs(os.path.join(HERE, 'voices'), exist_ok=True)
def peq(x, f, gain_db, q=1.0):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def comp(x, thr=.25, ratio=3.0, att=.004, rel=.08):
    env = np.zeros_like(x); e = 0; aa = np.exp(-1 / (att * SR)); ar = np.exp(-1 / (rel * SR)); ax = np.abs(x)
    for i in range(len(x)):
        c = aa if ax[i] > e else ar; e = c * e + (1 - c) * ax[i]; env[i] = e
    g = np.where(env > thr, (thr + (env - thr) / ratio) / (env + 1e-9), 1.0)
    return x * g
dur, lips = {}, {}
for l in L:
    src = os.path.join(RAW_VOICE_DIR, l['id'] + '.wav')
    if l.get('who') == 'vovan':   # kid: pitch up ~3.4 semitones, keep it slow and pompous
        tmp = os.path.join(HERE, 'out', '_v.wav')
        rate = sf.info(src).samplerate   # ElevenLabs takes are 44.1 kHz, Gemini ones 24 kHz
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'asetrate={round(rate * 1.22)},aresample={rate},atempo=0.9', tmp], check=True); src = tmp
    y, sr = sf.read(src)
    if y.ndim > 1: y = y.mean(1)
    if l.get('who') == 'nar': sr = sr * 1.13   # younger and brisker: play back faster
    y = soxr.resample(y, sr, SR)
    # trim: keep 40 ms before the first and 120 ms after the last loud frame
    hop = SR // 100; r = np.array([np.sqrt((y[i:i + hop] ** 2).mean()) for i in range(0, len(y) - hop, hop)])
    on = np.where(r > r.max() * .06)[0]; a0 = max(0, on[0] * hop - int(.04 * SR)); a1 = min(len(y), (on[-1] + 1) * hop + int(.12 * SR))
    y = y[a0:a1]; f = int(.01 * SR); y[:f] *= np.linspace(0, 1, f); f = int(.05 * SR); y[-f:] *= np.linspace(1, 0, f)
    y = y / (np.abs(y).max() + 1e-9) * .9
    who = l.get('who')
    if who == 'vovan': y = peq(y, 3000, 2.0, .9)
    elif who == 'babulya': y = peq(y, 250, 2.0, .8)
    else: y = peq(y, 200, 1.5, .8); y = peq(y, 3500, 1.5, .9)
    y = comp(y); y = y / (np.abs(y).max() + 1e-9) * .9
    sf.write(os.path.join(HERE, 'voices', l['id'] + '.wav'), y.astype(np.float32), SR)
    dur[l['id']] = round(len(y) / SR, 3)
    # lip sync at 24 Hz
    hop = SR // 24; win = int(.05 * SR); o, b = [], []
    frames = [y[max(0, i - win // 2):i + win // 2] for i in range(0, len(y), hop)]
    rms = np.array([np.sqrt((fr ** 2).mean()) if len(fr) else 0 for fr in frames]); p = np.percentile(rms, 95) + 1e-9
    for fr, rv in zip(frames, rms):
        o.append(round(float(np.clip((rv / p - .1) / .8, 0, 1)), 2))
        if len(fr) < 64: b.append(.5); continue
        S = np.abs(np.fft.rfft(fr * np.hanning(len(fr)))); fq = np.fft.rfftfreq(len(fr), 1 / SR)
        cen = (S * fq).sum() / (S.sum() + 1e-9); b.append(round(float(np.clip((cen - 1200) / 2600, 0, 1)), 2))
    lips[l['id']] = {'o': o, 'b': b}
    print(l['id'], dur[l['id']])
json.dump(dur, open(os.path.join(HERE, 'voices/dur.json'), 'w'), indent=0)
json.dump(lips, open(os.path.join(HERE, 'voices/lips.json'), 'w'))
