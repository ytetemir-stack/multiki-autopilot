import json
import os
import time
import urllib.error

import pytest
import youtube as yt
from conftest import Reply, http_error

SESSION = 'https://upload.invalid/session'
DONE = {'id': 'VID', 'status': {'uploadStatus': 'uploaded', 'privacyStatus': 'private'}}


@pytest.fixture(autouse=True)
def config(monkeypatch, tmp_path):
    cfg = tmp_path / 'cfg'
    cfg.mkdir()
    monkeypatch.setattr(yt, 'CFG', str(cfg))
    monkeypatch.setattr(yt, 'CLIENT', str(cfg / 'client_secret.json'))
    monkeypatch.setattr(yt, 'TOKEN', str(cfg / 'youtube_token.json'))
    (cfg / 'client_secret.json').write_text(json.dumps(
        {'installed': {'client_id': 'id', 'client_secret': 's', 'token_uri': 'https://token.invalid'}}))
    (cfg / 'youtube_token.json').write_text(json.dumps(
        {'access_token': 'old', 'refresh_token': 'r', 'expires_at': time.time() + 3600}))
    return cfg


# ---------- tokens and calls ----------

def test_valid_token_is_reused(web):
    assert yt.access_token() == 'old' and not web.requests


def test_expired_token_is_refreshed_and_keeps_the_refresh_token(web, config):
    (config / 'youtube_token.json').write_text(json.dumps({'access_token': 'old', 'refresh_token': 'r', 'expires_at': 0}))
    web.replies = [Reply({'access_token': 'new', 'expires_in': 3600})]
    assert yt.access_token() == 'new'
    saved = json.loads((config / 'youtube_token.json').read_text())
    assert saved['refresh_token'] == 'r' and saved['expires_at'] > time.time() + 3000


def test_no_token_and_wrong_client_file_exit_with_a_message(config):
    (config / 'client_secret.json').write_text('{}')
    with pytest.raises(SystemExit, match='не тот формат'):
        yt.client()
    os.remove(config / 'youtube_token.json')
    with pytest.raises(SystemExit, match='нет токена'):
        yt.access_token()


def test_call_retries_server_errors_only(web):
    web.replies = [http_error(503), Reply({'ok': 1})]
    assert yt.call('GET', '/videos', {'id': 'a,b'}) == {'ok': 1}
    assert web.requests[0].full_url.endswith('/videos?id=a%2Cb')
    web.replies = [http_error(403, body=b'quotaExceeded')]
    with pytest.raises(SystemExit, match='HTTP 403.*quotaExceeded'):
        yt.call('GET', '/videos')


def test_call_gives_up_after_five_server_errors(web):
    web.replies = [http_error(500) for _ in range(5)]
    with pytest.raises(SystemExit, match='gave up'):
        yt.call('GET', '/videos')


# ---------- upload ----------

@pytest.fixture
def files(tmp_path):
    (tmp_path / 'v.mp4').write_bytes(b'0123456789')
    (tmp_path / 'meta.json').write_text(json.dumps({'title': 'Т' * 150, 'tags': ['a']}), encoding='utf-8')
    return str(tmp_path / 'v.mp4'), str(tmp_path / 'meta.json')


def ranges(web):
    return [r.get_header('Content-range') for r in web.requests if r.full_url == SESSION]


def test_upload_is_private_by_default_and_trims_the_title(web, files):
    web.replies = [Reply({}, {'Location': SESSION}), Reply(DONE)]
    assert yt.upload(*files) == 'VID'
    body = json.loads(web.requests[0].data)
    assert body['status']['privacyStatus'] == 'private' and body['status']['containsSyntheticMedia'] is True
    assert len(body['snippet']['title']) == 100
    assert ranges(web) == ['bytes 0-9/10'] and web.requests[1].data == b'0123456789'


def test_upload_resumes_where_the_server_stopped(web, files):
    web.replies = [Reply({}, {'Location': SESSION}), ConnectionResetError(), http_error(308, {'Range': 'bytes=0-3'}), Reply(DONE)]
    assert yt.upload(*files) == 'VID'
    assert ranges(web) == ['bytes 0-9/10', 'bytes */10', 'bytes 4-9/10']
    assert web.requests[-1].data == b'456789'


def test_upload_restarts_when_the_server_has_nothing(web, files):
    web.replies = [Reply({}, {'Location': SESSION}), TimeoutError(), http_error(308), Reply(DONE)]
    yt.upload(*files)
    assert ranges(web)[-1] == 'bytes 0-9/10'


def test_upload_that_finished_before_the_connection_broke_is_not_sent_again(web, files):
    web.replies = [Reply({}, {'Location': SESSION}), ConnectionResetError(), Reply(DONE)]
    assert yt.upload(*files) == 'VID'
    assert ranges(web) == ['bytes 0-9/10', 'bytes */10']


def test_upload_survives_a_longer_outage(web, files):
    offline = urllib.error.URLError('offline')
    web.replies = [Reply({}, {'Location': SESSION}), offline, offline, offline, http_error(308, {'Range': 'bytes=0-7'}), Reply(DONE)]
    assert yt.upload(*files) == 'VID'
    assert ranges(web)[-1] == 'bytes 8-9/10'


def test_upload_stops_on_a_client_error(web, files):
    web.replies = [Reply({}, {'Location': SESSION}), http_error(400, body=b'bad')]
    with pytest.raises(SystemExit, match='upload HTTP 400'):
        yt.upload(*files)


def test_failed_thumbnail_does_not_lose_the_video(web, files, tmp_path, capsys):
    (tmp_path / 't.jpg').write_bytes(b'jpg')
    web.replies = [Reply({}, {'Location': SESSION}), Reply(DONE), http_error(403)]
    assert yt.upload(*files, thumb=str(tmp_path / 't.jpg')) == 'VID'
    assert 'thumbnail not set' in capsys.readouterr().out


# ---------- trends ----------

def test_trends_removes_duplicates_and_sorts_by_views_per_day(monkeypatch, tmp_path):
    def details(vid, views):
        return {'id': vid, 'snippet': {'title': vid, 'channelTitle': 'c', 'publishedAt': '2026-12-01T00:00:00Z'},
                'statistics': {'viewCount': views}, 'contentDetails': {'duration': 'PT20S'}}
    asked = []

    def call(method, path, params):
        if path == '/search':
            return {'items': [{'id': {'videoId': v}} for v in ('a', 'b')]}
        asked.append(params['id'])
        return {'items': [details('a', '10'), details('b', '9999999')]}
    monkeypatch.setattr(yt, 'call', call)
    yt.trends(7, str(tmp_path / 't.json'))
    assert asked == ['a,b']
    assert [r['id'] for r in json.loads((tmp_path / 't.json').read_text(encoding='utf-8'))] == ['b', 'a']
