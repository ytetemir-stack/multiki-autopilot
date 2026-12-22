"""Channel stats for the style A/B test (stdlib only, read-only).

Collects the latest videos of our channel: views, likes, average % viewed, hours since publish,
and the style of each video (from the daily PACK it was made from). Writes stats.json + stats.csv
and prints a short Russian summary for PACK.md.

Data API (views, likes) uses the existing token ~/.config/autopilot/youtube_token.json.
Average % viewed and exact views in the first 48 h need the YouTube Analytics API with the
read-only scope yt-analytics.readonly. It lives in its own token, so the upload token is untouched:
  python stats.py auth          one-time browser consent (read-only: youtube.readonly + yt-analytics.readonly)
Without it the script still works: % viewed is empty and "views at 48 h" comes from daily snapshots.

Commands:
  python stats.py               collect, write stats.json/stats.csv, print the summary
  python stats.py --summary     only print the summary from the existing stats.json (no API calls)
  python stats.py --offline     recompute from stats.json + history.json without API calls (dry run)
  python stats.py auth [--no-browser]

Style of a video, first match wins:
  1. a label in the description: "стиль: flat" / "style: pixel" (flat|dark|paint|pixel|roblox);
     the PACK itself (series, part) is still looked up by title or date
  2. the title is close to a title of a PACK (history.json packs[].title or prompts.json titles)
  3. publish date (local time) == PACK date, else the nearest earlier PACK within 2 days
  4. published before the test started -> "до теста"; otherwise "?"
"""
import argparse, csv, difflib, json, os, re, statistics, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone, UTC

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import youtube as yt  # noqa: E402

ANALYTICS_TOKEN = os.path.join(yt.CFG, 'youtube_analytics_token.json')
ANALYTICS_SCOPES = ['https://www.googleapis.com/auth/youtube.readonly',
                    'https://www.googleapis.com/auth/yt-analytics.readonly']
ANALYTICS = 'https://youtubeanalytics.googleapis.com/v2/reports'
STYLES = ('flat', 'dark', 'paint', 'pixel', 'roblox')
STYLE_NAMES = {'flat': 'плоский', 'dark': 'мрачный', 'paint': 'Paint', 'pixel': 'пиксель-арт', 'roblox': 'роблокс',
               'до теста': 'до теста', '?': 'не определён'}
LABEL = 'метка в описании'
OUT_JSON = os.path.join(ROOT, 'stats.json')
OUT_CSV = os.path.join(ROOT, 'stats.csv')


def load(path, default):
    try:
        return json.load(open(path, encoding='utf-8'))
    except (OSError, ValueError):
        return default


CONFIG = load(os.path.join(ROOT, 'config.json'), {})
TEST = CONFIG.get('ab_test', {})
TZ = timezone(timedelta(hours=TEST.get('utc_offset_hours', 5)))


# ---------- auth / analytics ----------

def auth(open_browser):
    yt.SCOPES, yt.TOKEN = ANALYTICS_SCOPES, ANALYTICS_TOKEN   # yt.auth reads these globals
    yt.auth(open_browser)


def analytics_token():
    if not os.path.exists(ANALYTICS_TOKEN):
        return None
    t = json.load(open(ANALYTICS_TOKEN))
    if 'yt-analytics.readonly' not in t.get('scope', ''):
        return None
    if time.time() < t.get('expires_at', 0):
        return t['access_token']
    c = yt.client()
    new = yt.post_form(c['token_uri'], {'client_id': c['client_id'], 'client_secret': c.get('client_secret', ''),
                                        'refresh_token': t['refresh_token'], 'grant_type': 'refresh_token'})
    new['expires_at'] = time.time() + new.get('expires_in', 3600) - 60
    t.update(new)
    json.dump(t, open(ANALYTICS_TOKEN, 'w'))
    return t['access_token']


def report(token, **params):
    url = ANALYTICS + '?' + urllib.parse.urlencode({'ids': 'channel==MINE', **params})
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=60))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'Analytics HTTP {e.code}: {e.read().decode("utf-8", "replace")[:300]}') from None
    cols = [h['name'] for h in r.get('columnHeaders', [])]
    return [dict(zip(cols, row)) for row in r.get('rows', []) or []]


# ---------- data ----------

def fetch_videos(n, since):
    ch = yt.call('GET', '/channels', {'part': 'snippet,contentDetails', 'mine': 'true'})['items'][0]
    pl = ch['contentDetails']['relatedPlaylists']['uploads']
    items = yt.call('GET', '/playlistItems', {'part': 'contentDetails', 'playlistId': pl, 'maxResults': min(n, 50)}).get('items', [])
    ids = [i['contentDetails']['videoId'] for i in items]
    vids = yt.call('GET', '/videos', {'part': 'snippet,statistics,status,contentDetails', 'id': ','.join(ids)}).get('items', []) if ids else []
    out = []
    for v in vids:
        pub = v['snippet']['publishedAt']
        if pub[:10] < since or v['status']['privacyStatus'] == 'private':
            continue
        s = v['statistics']
        out.append({'id': v['id'], 'title': v['snippet']['title'], 'description': v['snippet'].get('description', ''),
                    'published_at': pub, 'privacy': v['status']['privacyStatus'],
                    'duration': v['contentDetails'].get('duration'),
                    'views': int(s.get('viewCount', 0)), 'likes': int(s.get('likeCount', 0)),
                    'comments': int(s.get('commentCount', 0))})
    return ch['snippet']['title'], out


def packs():
    """PACKs from history.json + their prompts.json titles."""
    res = []
    for p in load(os.path.join(ROOT, 'history.json'), {}).get('packs', []):
        titles = [p.get('title') or '']
        pj = load(os.path.join(ROOT, p.get('folder', ''), 'prompts.json'), {}) if p.get('folder') else {}
        titles += pj.get('titles', [])
        res.append({**p, 'titles': [t for t in titles if t]})
    return res


def local_date(v):
    return datetime.fromisoformat(v['published_at'].replace('Z', '+00:00')).astimezone(TZ).date()


def norm(t):
    t = re.sub(r'#\w+', '', t.lower())
    return re.sub(r'[^\w ]+', ' ', t).split()


def find_pack(v, pks, used, style=None):
    """PACK a video was made from: (pack, why) by title, then by date (only packs of `style` if it is known)."""
    best, score = None, 0.0
    for p in pks:
        for t in p['titles']:
            r = difflib.SequenceMatcher(None, ' '.join(norm(v['title'])), ' '.join(norm(t))).ratio()
            if r > score:
                best, score = p, r
    if best and score >= 0.6:
        return best, f'название ≈ пакету ({score:.2f})'
    pub_local = local_date(v)
    cands = [p for p in pks if p.get('date') and p.get('folder') not in used and (style is None or p.get('style') == style)
             and 0 <= (pub_local - datetime.fromisoformat(p['date']).date()).days <= 2]
    if cands:
        return max(cands, key=lambda p: p['date']), 'дата публикации ↔ дата пакета'
    return None, None


def match_style(v, pks, used):
    m = re.search(r'(?:стиль|style)\s*[:=]\s*(' + '|'.join(STYLES) + r')\b', v['description'], re.I)
    if m:
        style = m.group(1).lower()
        return style, find_pack(v, pks, used, style)[0], LABEL
    p, why = find_pack(v, pks, used)
    if p:
        return p.get('style') or '?', p, why
    if TEST.get('start') and str(local_date(v)) < TEST['start']:
        return 'до теста', None, 'опубликовано до старта теста'
    return '?', None, 'нет пакета рядом по дате'


def views_at(snaps, hours=48):
    """Interpolate views at `hours` from [[h, views, likes], ...]; None if no snapshot brackets it closely."""
    snaps = sorted(snaps)
    prev = [0.0, 0, 0]
    for s in snaps:
        if s[0] >= hours:
            if s[0] - hours > 24 and hours - prev[0] > 24:   # no snapshot within a day of 48 h: the guess is too rough
                return None
            k = (hours - prev[0]) / (s[0] - prev[0]) if s[0] > prev[0] else 1
            return round(prev[1] + k * (s[1] - prev[1]))
        prev = s
    return None


def median(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 1) if xs else None


def mean(xs):
    xs = [x for x in xs if x is not None]
    return round(sum(xs) / len(xs), 1) if xs else None


def build(channel, videos, old, analytics, a_err, now):
    pks = packs()
    snaps = old.get('snapshots', {})
    used, rows = set(), []
    for v in sorted(videos, key=lambda v: v['published_at']):
        pub = datetime.fromisoformat(v['published_at'].replace('Z', '+00:00'))
        hours = round((now - pub).total_seconds() / 3600, 1)
        if v.get('fresh'):
            snaps.setdefault(v['id'], [])
            if not snaps[v['id']] or snaps[v['id']][-1][0] < hours - 0.5:
                snaps[v['id']].append([hours, v['views'], v['likes']])
        style, pack, why = match_style(v, pks, used)
        if pack: used.add(pack.get('folder'))
        a = analytics.get(v['id'], {})
        v48, src = views_at(snaps.get(v['id'], [])), 'снимки'
        if a.get('views_48h') is not None:
            v48, src = a['views_48h'], 'analytics'
        if v48 is None:
            src = 'ещё нет 48 ч' if hours < 48 else 'нет данных'
        rows.append({'id': v['id'], 'url': f"https://youtube.com/shorts/{v['id']}", 'title': v['title'],
                     'published_at': v['published_at'], 'published_local': pub.astimezone(TZ).strftime('%Y-%m-%d %H:%M'),
                     'hours_since_publish': hours, 'views': v['views'], 'likes': v['likes'], 'comments': v.get('comments', 0),
                     'like_rate_pct': round(100 * v['likes'] / v['views'], 2) if v['views'] else None,
                     'views_48h': v48, 'views_48h_source': src,
                     'avg_view_pct': a.get('averageViewPercentage'), 'avg_view_sec': a.get('averageViewDuration'),
                     'style': style, 'style_source': why,
                     'pack': pack.get('folder') if pack else None,
                     'format': (pack.get('series') or 'разовый') if pack else None,
                     'part': pack.get('part') if pack else None})
    by_style = {}
    for st in sorted({r['style'] for r in rows}):
        rs = [r for r in rows if r['style'] == st]
        by_style[st] = {'videos': len(rs), 'median_views_48h': median([r['views_48h'] for r in rs]),
                        'median_views': median([r['views'] for r in rs]),
                        'avg_view_pct': mean([r['avg_view_pct'] for r in rs]),
                        'like_rate_pct': mean([r['like_rate_pct'] for r in rs])}
    by_format = {}
    for f in sorted({r['format'] for r in rows if r['format']}):
        rs = [r for r in rows if r['format'] == f]
        by_format[f] = {'videos': len(rs), 'median_views_48h': median([r['views_48h'] for r in rs]),
                        'avg_view_pct': mean([r['avg_view_pct'] for r in rs])}
    test = test_state(now)
    res = {'generated_at': now.astimezone(TZ).isoformat(timespec='minutes'), 'channel': channel,
           'analytics': a_err is None, 'analytics_error': a_err,
           'test': test, 'by_style': by_style, 'by_format': by_format, 'videos': rows, 'snapshots': snaps}
    res['leader'], res['verdict'] = rank(by_style, test)
    res['summary_md'] = summary(res)
    return res


def test_state(now):
    if not TEST.get('start'):
        return {'start': None}
    start = datetime.fromisoformat(TEST['start']).date()
    days = TEST.get('days', 14)
    day = (now.astimezone(TZ).date() - start).days + 1
    return {'start': str(start), 'days': days, 'day': day, 'ends': str(start + timedelta(days=days - 1)),
            'final': day >= days}


def rank(by_style, test):
    cand = {s: d for s, d in by_style.items() if s in STYLES}
    scored = []
    for s, d in cand.items():
        if d['median_views_48h'] is None and d['avg_view_pct'] is None:
            continue
        scored.append((s, d))
    if not scored:
        return None, None
    top48 = max((d['median_views_48h'] or 0) for _, d in scored) or 1
    topret = max((d['avg_view_pct'] or 0) for _, d in scored) or 1
    # 70 % weight on views at 48 h, 30 % on average % viewed (when there is retention data)
    def score(d):
        a = (d['median_views_48h'] or 0) / top48
        b = a if d['avg_view_pct'] is None else d['avg_view_pct'] / topret   # no data is not 0 % viewed
        return round(0.7 * a + 0.3 * b, 3)
    order = sorted(((s, score(d)) for s, d in scored), key=lambda x: -x[1])
    leader = {'style': order[0][0], 'score': order[0][1], 'ranking': order}
    keep = [order[0][0]] + ([order[1][0]] if len(order) > 1 and order[1][1] >= 0.75 * order[0][1] else [])
    few = min(cand[s]['videos'] for s in keep) < 2
    verdict = {'final': bool(test.get('final')), 'keep': keep,
               'drop': [s for s, _ in order if s not in keep] + [s for s in cand if s not in dict(order)],
               'note': ('мало роликов на стиль, вывод неуверенный' if few else '')}
    return leader, verdict


def fmt(x, suf=''):
    return '—' if x is None else f'{x:.12g}{suf}' if isinstance(x, (int, float)) else str(x)


def summary(s):
    L = ['## Что зашло (stats.json)', '']
    t = s['test']
    if t.get('start'):
        L.append(f"A/B-тест стилей: {'закончен' if t['final'] else 'идёт'}, день {min(t['day'], t['days'])} из {t['days']} (старт {t['start']}, итог {t['ends']}).")
    if not s['analytics']:
        L.append('Досмотр (%) недоступен: нет доступа к YouTube Analytics (`python tools\\stats.py auth`). Просмотры за 48 ч считаются по ежедневным снимкам.')
    L += ['', '| стиль | роликов | медиана просмотров за 48 ч | средний досмотр | лайки, % |', '|---|---|---|---|---|']
    for st, d in s['by_style'].items():
        L.append(f"| {STYLE_NAMES.get(st, st)} | {d['videos']} | {fmt(d['median_views_48h'])} | {fmt(d['avg_view_pct'], ' %')} | {fmt(d['like_rate_pct'])} |")
    if s['by_format']:
        L.append('')
        L.append('Формат: ' + '; '.join(f"{('серия «Тарков»' if f == 'tarkov' else f)} — {d['videos']} шт., 48 ч: {fmt(d['median_views_48h'])}, досмотр {fmt(d['avg_view_pct'], ' %')}"
                                       for f, d in s['by_format'].items()))
    top = sorted(s['videos'], key=lambda r: -(r['views_48h'] or 0))[:3]
    if top and top[0]['views_48h']:
        L.append('Лучшие за 48 ч: ' + '; '.join(f"«{r['title'][:45]}» ({STYLE_NAMES.get(r['style'], r['style'])}) {fmt(r['views_48h'])}" for r in top if r['views_48h']))
    if s['leader']:
        L.append(f"Лидер теста сейчас: **{STYLE_NAMES[s['leader']['style']]}** (оценка {s['leader']['score']}).")
    else:
        L.append('Лидера пока нет: в тесте ещё нет роликов с данными за 48 ч.')
    v = s['verdict']
    if v and v['final']:
        L.append(f"**Итог теста: оставить {', '.join(STYLE_NAMES[x] for x in v['keep'])}; убрать {', '.join(STYLE_NAMES[x] for x in v['drop']) or '—'}.** {v['note']}")
    return '\n'.join(L)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', nargs='?', choices=['auth'])
    ap.add_argument('--no-browser', action='store_true')
    ap.add_argument('--summary', action='store_true')
    ap.add_argument('--offline', action='store_true')
    ap.add_argument('--n', type=int, default=50)
    ap.add_argument('--out', default=OUT_JSON)
    a = ap.parse_args()
    if a.cmd == 'auth':
        return auth(not a.no_browser)
    old = load(a.out, {})
    if a.summary:
        print(old.get('summary_md') or 'stats.json ещё нет: запусти python tools\\stats.py'); return
    now = datetime.now(UTC)
    if a.offline:
        if not old.get('videos'): sys.exit('stats.json пустой: --offline нечего пересчитывать')
        channel = old.get('channel')
        # descriptions are not stored, so put the style label back; keep the 48 h views that came from Analytics
        videos = [{**r, 'description': f"стиль: {r['style']}" if r.get('style_source') == LABEL else ''} for r in old['videos']]
        analytics = {r['id']: {'averageViewPercentage': r.get('avg_view_pct'), 'averageViewDuration': r.get('avg_view_sec'),
                               'views_48h': r.get('views_48h') if r.get('views_48h_source') == 'analytics' else None}
                     for r in old['videos']}
        a_err = old.get('analytics_error')
    else:
        channel, videos = fetch_videos(a.n, TEST.get('stats_since', '2026-12-01'))
        for v in videos: v['fresh'] = True
        analytics, a_err = {}, None
        try:
            tok = analytics_token()
            if not tok:
                a_err = 'нет токена с yt-analytics.readonly (python tools\\stats.py auth)'
            elif videos:
                ids = ','.join(v['id'] for v in videos)
                first = min(v['published_at'][:10] for v in videos)
                today = now.strftime('%Y-%m-%d')
                for r in report(tok, startDate=first, endDate=today, dimensions='video', filters='video==' + ids,
                                metrics='views,averageViewDuration,averageViewPercentage', maxResults=200):
                    analytics[r['video']] = r
                for v in videos:   # daily views in the first 2 days (Analytics days are Pacific time, so ≈48 h)
                    pub = datetime.fromisoformat(v['published_at'].replace('Z', '+00:00'))
                    if (now - pub).total_seconds() < 72 * 3600: continue
                    d0 = pub.astimezone(timezone(timedelta(hours=-8))).date()
                    days = report(tok, startDate=str(d0), endDate=str(d0 + timedelta(days=1)), dimensions='day',
                                  filters='video==' + v['id'], metrics='views')
                    if days: analytics.setdefault(v['id'], {})['views_48h'] = int(sum(d['views'] for d in days))
        except (RuntimeError, OSError, SystemExit) as e:   # SystemExit: yt.post_form when the refresh token has expired
            a_err = str(e)
    s = build(channel, videos, old, analytics, a_err, now)
    json.dump(s, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    cols = ['published_local', 'hours_since_publish', 'style', 'format', 'part', 'views', 'views_48h', 'views_48h_source',
            'likes', 'like_rate_pct', 'avg_view_pct', 'avg_view_sec', 'title', 'url', 'pack', 'style_source']
    with open(os.path.splitext(a.out)[0] + '.csv', 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, cols, extrasaction='ignore'); w.writeheader(); w.writerows(s['videos'])
    print(s['summary_md'])
    print(f"\n{len(s['videos'])} роликов → {a.out}" + (f"\n(Analytics: {a_err})" if a_err else ''))


if __name__ == '__main__':
    main()
