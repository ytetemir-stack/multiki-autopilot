"""ASR word timings (out/words.json from tools/asr.py --words) → voices/words.json with the script's own spelling.
Tokens are aligned with difflib; script words the ASR wrote differently (numbers as digits, hyphenated words)
get times interpolated between their aligned neighbours."""
import json, os, re, difflib
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = json.load(open(os.path.join(HERE, 'lines.json'), encoding='utf-8'))
A = json.load(open(os.path.join(HERE, 'out/words.json'), encoding='utf-8'))
D = json.load(open(os.path.join(HERE, 'voices/dur.json')))
nm = lambda s: re.sub(r'[^а-яa-z0-9]', '', s.lower().replace('ё', 'е'))
out = {}
for l in L:
    toks = [w for w in re.split(r'\s+', l['text'].replace('...', '… ').strip()) if re.search(r'\w', w)]
    asr = [a for a in A.get(l['id'], []) if re.search(r'[A-Za-zА-Яа-яЁё0-9]', a['w'])]
    T = [None] * len(toks)
    sm = difflib.SequenceMatcher(None, [nm(w) for w in toks], [nm(a['w']) for a in asr], autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            for k in range(i2 - i1): T[i1 + k] = (max(0, asr[j1 + k]['t0']), asr[j1 + k]['t1'])
        elif tag == 'replace' and j2 > j1:   # spread the ASR span over the script words by letter count
            a0, a1 = max(0, asr[j1]['t0']), asr[j2 - 1]['t1']; tot = sum(len(toks[i]) for i in range(i1, i2)); c = a0
            for i in range(i1, i2): d = (a1 - a0) * len(toks[i]) / tot; T[i] = (c, c + d); c += d
    # fill gaps
    end = D[l['id']] - .1
    for i in range(len(toks)):
        if T[i] is None:
            prev = T[i - 1][1] if i else None
            j = next((k for k in range(i + 1, len(toks)) if T[k]), None); nxt = T[j][0] if j is not None else end
            if prev is None: prev = min(.05, nxt)
            nxt = max(nxt, prev)   # neighbours may touch or overlap: never go back in time
            n = (j if j is not None else len(toks)) - i; d = (nxt - prev) / max(n, 1); T[i] = (prev, prev + d)
    out[l['id']] = [{'w': w, 't0': round(a, 3), 't1': round(b, 3)} for w, (a, b) in zip(toks, T)]
json.dump(out, open(os.path.join(HERE, 'voices/words.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print(len(out), 'lines')
for k, ws in out.items(): print(k, [(w['w'], w['t0']) for w in ws])
