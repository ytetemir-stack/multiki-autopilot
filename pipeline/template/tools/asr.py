"""Speech-to-text check (faster-whisper, GPU) for Russian lines.
Usage: <venv with faster-whisper>/python tools/asr.py <wav or dir> [<expected text json: lines.json>] [--words out.json]
Pads each clip with 0.6 s of silence (short clips get misheard otherwise), prints the transcript and a
similarity score against the expected text (letters only, ё=е). Exit 1 if any line scores < 0.9."""
import sys, os, glob, json, re, difflib, argparse, site

def add_cuda_dlls():
    if os.name != "nt":
        return
    for sp in site.getsitepackages():
        for d in glob.glob(os.path.join(sp, "nvidia", "*", "bin")):
            os.add_dll_directory(d); os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]

def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"\[[^\]]*\]", " ", s)
    return re.sub(r"[^a-zа-я]+", "", s)

def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("lines", nargs="?")
    ap.add_argument("--words", default=None); ap.add_argument("--model", default="large-v3-turbo")
    a = ap.parse_args()
    add_cuda_dlls()
    import numpy as np, av
    from faster_whisper import WhisperModel
    exp = {}
    if a.lines:
        for L in json.load(open(a.lines, encoding="utf-8")):
            exp[L["id"]] = L["text"]
    files = sorted(glob.glob(os.path.join(a.src, "*.wav"))) if os.path.isdir(a.src) else [a.src]
    model = WhisperModel(a.model, device="cuda", compute_type="float16")
    bad, words = 0, {}
    for f in files:
        c = av.open(f); rs = av.AudioResampler(format="flt", layout="mono", rate=16000)
        x = np.concatenate([fr.to_ndarray().reshape(-1) for p in c.decode(audio=0) for fr in rs.resample(p)])
        pad = np.zeros(int(.6 * 16000), np.float32); x = np.concatenate([pad, x.astype(np.float32), pad])
        segs, _ = model.transcribe(x, language="ru", beam_size=5, word_timestamps=True)
        segs = list(segs); txt = " ".join(s.text.strip() for s in segs)
        wl = [{"w": w.word.strip(), "t0": round(w.start - .6, 3), "t1": round(w.end - .6, 3)} for s in segs for w in s.words]
        lid = os.path.basename(f)[:-4]; key = lid.split("_")[0]
        words[lid] = wl
        score = None
        if key in exp:
            score = difflib.SequenceMatcher(None, norm(exp[key]), norm(txt)).ratio()
            if score < .9: bad += 1
        print(f"{lid:22s} {'' if score is None else f'{score:.2f}'}  {txt}")
    if a.words:
        json.dump(words, open(a.words, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
