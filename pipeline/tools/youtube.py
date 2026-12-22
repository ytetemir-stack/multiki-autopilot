"""YouTube Data API v3 helper (stdlib only, no pip installs).

Secrets live outside the project, in ~/.config/autopilot/:
  client_secret.json   OAuth "Desktop app" client downloaded from Google Cloud (user puts it there)
  youtube_token.json   refresh/access token written by `auth` (never print it, never copy it into the project)

Commands:
  python youtube.py auth                      one-time browser consent (opens Google sign-in)
  python youtube.py whoami                    channel title + id the token belongs to
  python youtube.py upload VIDEO --meta meta.json [--thumb thumb.jpg] [--privacy private]
                                              meta.json: {"title","description","tags":[...],"categoryId":"1"}
                                              prints the new video id; privacy defaults to private
  python youtube.py publish VIDEO_ID [--privacy public|unlisted|private]
  python youtube.py trends [--days 7] [--out trends_api.json]   API search of trending short cartoons (uses ~100 units/query)
  python youtube.py mine [--n 15]             our latest uploads with views/likes (feedback for topic choice)
"""
import argparse, base64, hashlib, http.server, json, os, secrets, sys, time, urllib.error, urllib.parse, urllib.request, webbrowser
from datetime import datetime, timedelta, UTC

CFG = os.path.join(os.path.expanduser('~'), '.config', 'autopilot')
CLIENT = os.path.join(CFG, 'client_secret.json')
TOKEN = os.path.join(CFG, 'youtube_token.json')
SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly',
          'https://www.googleapis.com/auth/youtube']  # last one: change privacy of our own videos (publish)
API = 'https://www.googleapis.com/youtube/v3'
sys.stdout.reconfigure(encoding='utf-8', errors='replace')


def client():
    if not os.path.exists(CLIENT):
        sys.exit(f'нет {CLIENT}: скачай OAuth client (Desktop app) из Google Cloud и положи туда')
    c = json.load(open(CLIENT, encoding='utf-8'))
    return c.get('installed') or c.get('web') or sys.exit('client_secret.json: не тот формат (нужен Desktop app)')


def post_form(url, data):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})
    try:
        return json.load(urllib.request.urlopen(req, timeout=60))
    except urllib.error.HTTPError as e:
        sys.exit(f'token endpoint HTTP {e.code}: {e.read().decode("utf-8", "replace")[:300]}')


def auth(open_browser=True):
    c = client()
    code_holder = {}
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            code_holder.update({k: v[0] for k, v in q.items()})
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.end_headers()
            self.wfile.write('<h2>Готово, окно можно закрыть.</h2>'.encode())
        def log_message(self, *a): pass
    srv = http.server.HTTPServer(('127.0.0.1', 0), H)
    redirect = f'http://127.0.0.1:{srv.server_port}'
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    state = secrets.token_urlsafe(16)
    url = c['auth_uri'] + '?' + urllib.parse.urlencode({
        'client_id': c['client_id'], 'redirect_uri': redirect, 'response_type': 'code', 'scope': ' '.join(SCOPES),
        'access_type': 'offline', 'prompt': 'consent', 'state': state,
        'code_challenge': challenge, 'code_challenge_method': 'S256'})
    print('Открываю браузер для входа в Google. Если не открылся, перейди по ссылке:\n' + url, flush=True)
    if open_browser: webbrowser.open(url)
    srv.timeout = 600
    while 'code' not in code_holder and 'error' not in code_holder:
        srv.handle_request()
    if code_holder.get('error'): sys.exit('отказ: ' + code_holder['error'])
    if code_holder.get('state') != state: sys.exit('state mismatch')
    tok = post_form(c['token_uri'], {'code': code_holder['code'], 'client_id': c['client_id'], 'client_secret': c.get('client_secret', ''),
                                     'redirect_uri': redirect, 'grant_type': 'authorization_code', 'code_verifier': verifier})
    if 'refresh_token' not in tok: sys.exit('Google не выдал refresh_token, повтори auth')
    save(tok)
    print('Токен сохранён в', TOKEN)
    whoami()


def save(tok):
    tok['expires_at'] = time.time() + tok.get('expires_in', 3600) - 60
    os.makedirs(CFG, exist_ok=True)
    old = json.load(open(TOKEN)) if os.path.exists(TOKEN) else {}
    old.update(tok)
    json.dump(old, open(TOKEN, 'w'))


def access_token():
    if not os.path.exists(TOKEN): sys.exit('нет токена: сначала python youtube.py auth')
    t = json.load(open(TOKEN))
    if time.time() < t.get('expires_at', 0): return t['access_token']
    c = client()
    new = post_form(c['token_uri'], {'client_id': c['client_id'], 'client_secret': c.get('client_secret', ''),
                                     'refresh_token': t['refresh_token'], 'grant_type': 'refresh_token'})
    save(new)
    return new['access_token']


def call(method, path, params=None, body=None, raw=None, ctype=None, full_url=None, want_headers=False):
    url = full_url or (API + path + ('?' + urllib.parse.urlencode(params, doseq=True) if params else ''))
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    h = {'Authorization': 'Bearer ' + access_token()}
    if data is not None: h['Content-Type'] = ctype or 'application/json; charset=utf-8'
    for attempt in range(5):
        req = urllib.request.Request(url, data=data, headers=h, method=method)
        try:
            r = urllib.request.urlopen(req, timeout=600)
            txt = r.read().decode('utf-8') or '{}'
            return (json.loads(txt), r.headers) if want_headers else json.loads(txt)
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:800]
            if e.code in (500, 502, 503, 504):
                print('HTTP', e.code, 'retry', flush=True); time.sleep(5 * (attempt + 1)); continue
            raise SystemExit(f'HTTP {e.code} {method} {path or url[:60]}: {msg}') from None
    raise SystemExit('gave up after retries')


def whoami():
    r = call('GET', '/channels', {'part': 'snippet,statistics', 'mine': 'true'})
    for ch in r.get('items', []):
        print(f"канал: {ch['snippet']['title']}  id={ch['id']}  подписчиков={ch['statistics'].get('subscriberCount')}  видео={ch['statistics'].get('videoCount')}")
    if not r.get('items'): print('у этого аккаунта нет канала')


def upload_progress(loc, size, sent):
    """Ask a resumable session how far it got: (finished video or None, next byte to send)."""
    try:
        q = urllib.request.Request(loc, data=b'', method='PUT', headers={'Authorization': 'Bearer ' + access_token(), 'Content-Range': f'bytes */{size}'})
        r = urllib.request.urlopen(q, timeout=60)
        return json.loads(r.read().decode('utf-8')), size   # everything had arrived, only the reply was lost
    except urllib.error.HTTPError as e:
        if e.code != 308: return None, sent
        rng = e.headers.get('Range')
        return None, int(rng.split('-')[1]) + 1 if rng else 0
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        return None, sent   # still offline: the next attempt asks again


def upload(video, meta_path, thumb=None, privacy='private'):
    m = json.load(open(meta_path, encoding='utf-8'))
    body = {
        'snippet': {'title': m['title'][:100], 'description': m.get('description', '')[:5000], 'tags': m.get('tags', []),
                    'categoryId': str(m.get('categoryId', '1')), 'defaultLanguage': 'ru', 'defaultAudioLanguage': 'ru'},
        'status': {'privacyStatus': privacy, 'selfDeclaredMadeForKids': False, 'containsSyntheticMedia': True,
                   'embeddable': True, 'license': 'youtube'},
    }
    size = os.path.getsize(video)
    _, hdr = call('POST', '', full_url='https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
                  body=body, want_headers=True)
    loc = hdr['Location']
    # one PUT; on a network error ask the session where it stopped and resume
    sent = 0
    with open(video, 'rb') as f:
        for attempt in range(6):
            f.seek(sent); chunk = f.read()
            try:
                h = {'Authorization': 'Bearer ' + access_token(), 'Content-Type': 'video/mp4',
                     'Content-Range': f'bytes {sent}-{size - 1}/{size}' if sent < size else f'bytes */{size}'}
                r = urllib.request.urlopen(urllib.request.Request(loc, data=chunk, headers=h, method='PUT'), timeout=1800)
                res = json.loads(r.read().decode('utf-8')); break
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                code = getattr(e, 'code', None)
                if code and code not in (308, 500, 502, 503, 504):
                    raise SystemExit(f'upload HTTP {code}: {e.read().decode("utf-8", "replace")[:800]}') from None
                print('upload interrupted, resuming:', e, flush=True); time.sleep(5 * (attempt + 1))
                res, sent = upload_progress(loc, size, sent)
                if res: break
        else:
            raise SystemExit('upload gave up')
    vid = res['id']
    print('video_id', vid, 'status', res.get('status', {}).get('uploadStatus'), 'privacy', res.get('status', {}).get('privacyStatus'))
    print('https://youtube.com/shorts/' + vid)
    if thumb:
        try:
            call('POST', '', full_url=f'https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={vid}',
                 raw=open(thumb, 'rb').read(), ctype='image/jpeg')
            print('thumbnail set')
        except SystemExit as e:
            print('thumbnail not set (канал без подтверждения по телефону или шортс):', str(e)[:200])
    return vid


def publish(vid, privacy):
    call('PUT', '/videos', {'part': 'status'}, body={'id': vid, 'status': {'privacyStatus': privacy, 'selfDeclaredMadeForKids': False, 'containsSyntheticMedia': True}})
    print(vid, '->', privacy)


QUERIES = ['мультик ии shorts', 'нейросеть мультик смешно', 'ai animation funny shorts', 'анимация от первого лица история']


def trends(days, out):
    after = (datetime.now(UTC) - timedelta(days=days)).strftime('%Y-%m-%dT%H:%M:%SZ')
    seen, ids = set(), []
    for q in QUERIES:
        r = call('GET', '/search', {'part': 'snippet', 'q': q, 'type': 'video', 'videoDuration': 'short', 'order': 'viewCount',
                                    'publishedAfter': after, 'maxResults': 25, 'regionCode': 'RU', 'relevanceLanguage': 'ru'})
        for it in r.get('items', []):
            v = it['id']['videoId']
            if v not in seen: seen.add(v); ids.append(v)
    rows = []
    for i in range(0, len(ids), 50):
        r = call('GET', '/videos', {'part': 'snippet,statistics,contentDetails', 'id': ','.join(ids[i:i + 50])})
        for v in r.get('items', []):
            pub = datetime.fromisoformat(v['snippet']['publishedAt'].replace('Z', '+00:00'))
            age_d = max((datetime.now(UTC) - pub).total_seconds() / 86400, .25)
            views = int(v['statistics'].get('viewCount', 0))
            rows.append({'id': v['id'], 'url': 'https://youtube.com/shorts/' + v['id'], 'title': v['snippet']['title'],
                         'channel': v['snippet']['channelTitle'], 'views': views, 'views_per_day': int(views / age_d),
                         'likes': int(v['statistics'].get('likeCount', 0)), 'duration': v['contentDetails']['duration'],
                         'published': v['snippet']['publishedAt'], 'tags': v['snippet'].get('tags', [])[:15]})
    rows.sort(key=lambda r: -r['views_per_day'])
    json.dump(rows, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for r in rows[:25]: print(f"{r['views_per_day']:>9}/д {r['views']:>9} {r['url']}  {r['title'][:70]}")


def mine(n):
    ch = call('GET', '/channels', {'part': 'contentDetails', 'mine': 'true'})['items'][0]
    pl = ch['contentDetails']['relatedPlaylists']['uploads']
    items = call('GET', '/playlistItems', {'part': 'contentDetails', 'playlistId': pl, 'maxResults': n}).get('items', [])
    ids = [i['contentDetails']['videoId'] for i in items]
    if not ids: print('пока нет видео'); return
    r = call('GET', '/videos', {'part': 'snippet,statistics,status', 'id': ','.join(ids)})
    for v in r['items']:
        s = v['statistics']
        print(f"{v['snippet']['publishedAt'][:10]} {v['status']['privacyStatus']:8} views={s.get('viewCount', 0):>7} likes={s.get('likeCount', 0):>5} {v['id']}  {v['snippet']['title'][:70]}")


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='cmd', required=True)
    au = sp.add_parser('auth'); au.add_argument('--no-browser', action='store_true'); sp.add_parser('whoami')
    u = sp.add_parser('upload'); u.add_argument('video'); u.add_argument('--meta', required=True); u.add_argument('--thumb'); u.add_argument('--privacy', default='private', choices=['private', 'unlisted', 'public'])
    p = sp.add_parser('publish'); p.add_argument('video_id'); p.add_argument('--privacy', default='public', choices=['private', 'unlisted', 'public'])
    t = sp.add_parser('trends'); t.add_argument('--days', type=int, default=7); t.add_argument('--out', default='trends_api.json')
    m = sp.add_parser('mine'); m.add_argument('--n', type=int, default=15)
    a = ap.parse_args()
    if a.cmd == 'auth': auth(not a.no_browser)
    elif a.cmd == 'whoami': whoami()
    elif a.cmd == 'upload': upload(a.video, a.meta, a.thumb, a.privacy)
    elif a.cmd == 'publish': publish(a.video_id, a.privacy)
    elif a.cmd == 'trends': trends(a.days, a.out)
    elif a.cmd == 'mine': mine(a.n)
