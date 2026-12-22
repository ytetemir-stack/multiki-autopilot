"""Gemini TTS: lines.json -> out/raw/<id>.wav (24 kHz mono).
Key is read from ~/.config/watch/.env (GEMINI_API_KEY) and never printed.
Usage: python tools/tts_gemini.py [--only id1,id2] [--force] [--model M]"""
import json, os, sys, base64, wave, time, urllib.request, urllib.error, argparse
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def key():
    k = os.environ.get('GEMINI_API_KEY')
    if k: return k
    env = os.path.expanduser('~/.config/watch/.env')
    for line in open(env, encoding='utf-8') if os.path.exists(env) else ():
        if line.strip().startswith('GEMINI_API_KEY='): return line.split('=', 1)[1].strip().strip('"\'')
    sys.exit('no GEMINI_API_KEY')
ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--force', action='store_true')
ap.add_argument('--model', default='gemini-3.1-flash-tts-preview'); ap.add_argument('--lines', default='lines.json'); ap.add_argument('--out', default='out/raw')
a = ap.parse_args()
L = json.load(open(os.path.join(HERE, a.lines), encoding='utf-8'))
only = set(a.only.split(',')) if a.only else None
out = os.path.join(HERE, a.out); os.makedirs(out, exist_ok=True)
K = key()
for l in L:
    if only and l['id'] not in only: continue
    p = os.path.join(out, l['id'] + '.wav')
    if os.path.exists(p) and not a.force: continue
    prompt = (l.get('style', '') + ': ' if l.get('style') else '') + l['text']
    body = {'contents': [{'parts': [{'text': prompt}]}],
            'generationConfig': {'responseModalities': ['AUDIO'],
                                 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': l['voice']}}}}}
    for attempt in range(int(os.environ.get("TTS_TRIES", "6"))):
        req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{a.model}:generateContent',
                                     data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': K})
        try:
            r = json.load(urllib.request.urlopen(req, timeout=180))
            part = r['candidates'][0]['content']['parts'][0]['inlineData']; break
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")[-700:]
            print(l['id'], 'HTTP', e.code, msg.replace(K, '***'), flush=True)
            if e.code in (429, 500, 503): time.sleep(8 * (attempt + 1)); continue
            sys.exit(1)
        except (KeyError, IndexError):   # 200 without audio: the TTS models do this now and then
            print(l['id'], 'no audio in the reply, retry', flush=True); time.sleep(5)
        except OSError as e:   # URLError, timeout, dropped connection
            print(l['id'], 'err', e, flush=True); time.sleep(5)
    else: sys.exit('gave up ' + l['id'])
    pcm = base64.b64decode(part['data'])
    rate = 24000
    if 'rate=' in part.get('mimeType', ''): rate = int(part['mimeType'].split('rate=')[1].split(';')[0])
    with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
    print(l['id'], l['voice'], round(len(pcm) / 2 / rate, 2), 's', flush=True)
