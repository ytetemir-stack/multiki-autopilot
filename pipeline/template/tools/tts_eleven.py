"""ElevenLabs TTS: lines.json -> out/raw/<id>.wav (mp3 44.1 kHz -> mono wav via ffmpeg).
Key: env ELEVENLABS_API_KEY (pass it from the user env in PowerShell; never printed or written).
Voices per 'who' in VOICES below (free-plan default voices only).
Usage: python tools/tts_eleven.py [--only id1,id2] [--force] [--lines lines.json] [--out out/raw]"""
import json, os, sys, wave, subprocess, time, urllib.request, urllib.error, argparse
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICES = {  # who -> (voice_id, stability, style)
    'nar': ('TX3LPaxmHKxFdv7VOQHJ', .5, 0),      # Liam (pitched up in voice.py)
    'vovan': ('cgSgspJ2msm6clMCkdW9', .5, 0),    # Jessica (pitched up in voice.py)
    'babulya': ('pFZP5JQG7iQjIQuC4Bku', .5, 0),  # Lily
}
ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--force', action='store_true')
ap.add_argument('--lines', default='lines.json'); ap.add_argument('--out', default='out/raw')
ap.add_argument('--model', default='eleven_v3'); ap.add_argument('--voice')
a = ap.parse_args()
K = os.environ.get('ELEVENLABS_API_KEY') or sys.exit('no ELEVENLABS_API_KEY')
L = json.load(open(os.path.join(HERE, a.lines), encoding='utf-8'))
only = set(a.only.split(',')) if a.only else None
out = os.path.join(HERE, a.out); os.makedirs(out, exist_ok=True)
for l in L:
    if only and l['id'] not in only: continue
    p = os.path.join(out, l['id'] + '.wav')
    if os.path.exists(p) and not a.force: continue
    vid, stab, sty = VOICES[l['who']]
    if a.voice: vid = a.voice
    if l.get('voice'): vid = l['voice']
    body = {'text': l.get('tts', l['text']), 'model_id': a.model, 'language_code': 'ru',
            'voice_settings': {'stability': l.get('stability', stab), 'similarity_boost': .75}}
    for attempt in range(4):
        req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',
                                     data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'xi-api-key': K})
        try:
            pcm = urllib.request.urlopen(req, timeout=120).read(); break
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[-500:]
            print(l['id'], 'HTTP', e.code, msg, flush=True)
            if e.code in (429, 500, 503): time.sleep(5 * (attempt + 1)); continue
            sys.exit(1)
        except Exception as e:
            print(l['id'], 'err', e, flush=True); time.sleep(5)
    else: sys.exit('gave up ' + l['id'])
    mp = p[:-4] + '.mp3'; open(mp, 'wb').write(pcm)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp, '-ac', '1', p], check=True); os.remove(mp)
    with wave.open(p) as w: print(l['id'], vid, round(w.getnframes() / w.getframerate(), 2), 's', flush=True)
