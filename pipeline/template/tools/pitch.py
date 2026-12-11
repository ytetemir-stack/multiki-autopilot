"""Median F0 and duration of each wav (autocorrelation, voiced frames only). Usage: python tools/pitch.py <dir>"""
import sys, glob, os, numpy as np, soundfile as sf

def f0(x, sr):
    hop, win = int(.01 * sr), int(.04 * sr); out = []
    for i in range(0, len(x) - win, hop):
        w = x[i:i + win] * np.hanning(win)
        if np.sqrt((w ** 2).mean()) < .02: continue
        ac = np.correlate(w, w, 'full')[win - 1:]
        lo, hi = int(sr / 400), int(sr / 70)
        k = lo + np.argmax(ac[lo:hi])
        if ac[k] > .45 * ac[0]: out.append(sr / k)
    return np.median(out) if out else 0

for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.wav'))):
    x, sr = sf.read(f)
    if x.ndim > 1: x = x.mean(1)
    x = x / (np.abs(x).max() + 1e-9)
    print(f"{os.path.basename(f):24s} dur {len(x)/sr:5.2f}s  F0 {f0(x, sr):6.1f} Hz")
