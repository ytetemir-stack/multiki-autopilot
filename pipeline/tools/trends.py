"""Find trending short cartoons (AI-made / first-person humor) on YouTube without API quota, via yt-dlp search pages.
Filters: uploaded this week, under 4 min, sorted by views. Output: <out>.json + a printed table.
Usage: python trends.py [--out trends.json] [--per 15] [--max-dur 100]"""
import argparse, json, subprocess, sys, urllib.parse
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
SP = 'CAMSBAgDGAE='   # sort by view count + uploaded this week + under 4 minutes
QUERIES = [
    'мультик ии шортс', 'нейросеть мультик смешно', 'анимация от первого лица', 'смешной мультик история',
    'мультик правило города', 'ии анимация юмор', 'ai animation funny shorts', 'ai cartoon story shorts',
]
# franchise re-uploads aren't a "trend" we can copy (and are often pirated)
SKIP = ['симпсон', 'simpsons', 'маша и медведь', 'masha', 'смешарики', 'фиксики', 'бумажки', 'губка боб', 'spongebob', 'peppa', 'пеппа']

ap = argparse.ArgumentParser(); ap.add_argument('--out', default='trends.json'); ap.add_argument('--per', type=int, default=15)
ap.add_argument('--max-dur', type=int, default=100)
a = ap.parse_args()
seen, rows = set(), []
for q in QUERIES:
    url = f'https://www.youtube.com/results?search_query={urllib.parse.quote(q)}&sp={urllib.parse.quote(SP)}'
    r = subprocess.run(['yt-dlp', url, '--flat-playlist', '-I', f'1:{a.per}', '-J', '--no-warnings'], capture_output=True, text=True, encoding='utf-8')
    if r.returncode or not r.stdout.strip():
        print('search failed:', q, r.stderr[-200:], file=sys.stderr); continue
    for e in json.loads(r.stdout).get('entries') or []:
        v = e.get('id'); t = (e.get('title') or '')
        if not v or v in seen: continue
        seen.add(v)
        d = e.get('duration') or 0
        if d and d > a.max_dur: continue
        if any(s in t.lower() for s in SKIP): continue
        rows.append({'id': v, 'url': f'https://youtube.com/shorts/{v}', 'title': t, 'channel': e.get('channel') or e.get('uploader'),
                     'views': e.get('view_count') or 0, 'duration': d, 'query': q})
rows.sort(key=lambda r: -r['views'])
json.dump(rows, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'{len(rows)} candidates -> {a.out}')
for r in rows[:30]:
    print(f"{r['views']:>9} {r['duration']:>4}s {r['url']}  [{(r['channel'] or '')[:20]}] {r['title'][:80]}")
