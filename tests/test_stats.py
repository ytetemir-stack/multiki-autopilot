import json
import sys
import time
from datetime import UTC, datetime, timedelta

import pytest
import stats

NOW = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def project(monkeypatch, tmp_path):
    root = tmp_path / 'pipeline'
    root.mkdir()
    monkeypatch.setattr(stats, 'ROOT', str(root))
    monkeypatch.setattr(stats, 'TEST', {'start': '2026-12-15', 'days': 14, 'stats_since': '2026-12-01'})
    monkeypatch.setattr(stats, 'ANALYTICS_TOKEN', str(tmp_path / 'analytics.json'))
    return root


def pack(date, style, title='', **extra):
    return {'date': date, 'style': style, 'title': title, 'titles': [title] if title else [],
            'folder': f'daily/{date}-x', **extra}


def video(vid='v1', title='Видео', published='2026-12-16T10:00:00Z', description='', views=100, likes=5, **extra):
    return {'id': vid, 'title': title, 'published_at': published, 'description': description,
            'views': views, 'likes': likes, **extra}


def by_style(**styles):
    """style=(videos, median views at 48 h, average % viewed)"""
    return {s: {'videos': n, 'median_views_48h': v, 'median_views': v, 'avg_view_pct': pct, 'like_rate_pct': 1.0}
            for s, (n, v, pct) in styles.items()}


# ---------- which style a video has ----------

@pytest.mark.parametrize('text', ['стиль: dark', 'Стиль:DARK', 'style = dark', 'Описание\nстиль: dark\n#shorts'])
def test_label_gives_the_style(text):
    assert stats.match_style(video(description=text), [], set()) == ('dark', None, stats.LABEL)


def test_unknown_label_is_ignored():
    assert stats.match_style(video(description='стиль: darkness'), [], set())[0] == '?'


def test_label_still_finds_the_pack_by_title():
    p = pack('2026-12-16', 'flat', 'Тарков: я открыл сухарики', series='tarkov')
    style, found, _ = stats.match_style(video(title='Тарков: я открыл сухарики', description='стиль: dark'), [p], set())
    assert (style, found) == ('dark', p)


def test_label_date_match_takes_only_a_pack_of_that_style():
    dark, flat = pack('2026-12-15', 'dark'), pack('2026-12-16', 'flat')
    v = video(description='стиль: dark')
    assert stats.match_style(v, [dark, flat], set())[1] == dark
    assert stats.match_style(v, [flat], set())[1] is None


def test_title_beats_date():
    by_date, by_title = pack('2026-12-16', 'flat', 'Совсем другое'), pack('2026-12-10', 'pixel', 'Кот украл мой рейд')
    assert stats.match_style(video(title='Кот украл мой рейд! #shorts'), [by_date, by_title], set())[:2] == ('pixel', by_title)


def test_date_match_uses_local_time_and_nearest_pack():
    old, new = pack('2026-12-16', 'flat'), pack('2026-12-17', 'dark')
    # 20:30 UTC on the 16th is already the 17th at UTC+5
    assert stats.match_style(video(published='2026-12-16T20:30:00Z'), [old, new], set())[1] == new
    assert stats.match_style(video(published='2026-12-16T10:00:00Z'), [old, new], set())[1] == old


def test_date_match_skips_used_packs_and_packs_older_than_two_days():
    p = pack('2026-12-16', 'flat')
    assert stats.match_style(video(), [p], {p['folder']})[0] == '?'
    assert stats.match_style(video(published='2026-12-19T10:00:00Z'), [p], set())[0] == '?'


def test_before_the_test_started():
    assert stats.match_style(video(published='2026-12-14T10:00:00Z'), [], set())[0] == 'до теста'


def test_pack_without_a_folder_does_not_crash(project):
    (project / 'history.json').write_text(json.dumps({'packs': [{'date': '2026-12-16', 'style': 'flat'}]}), encoding='utf-8')
    assert stats.build('ch', [video()], {}, {}, None, NOW)['videos'][0]['style'] == 'flat'


def test_packs_adds_titles_from_prompts_json(project):
    (project / 'daily').mkdir()
    (project / 'daily' / 'prompts.json').write_text(json.dumps({'titles': ['Б', '']}), encoding='utf-8')
    (project / 'history.json').write_text(json.dumps({'packs': [{'title': 'А', 'folder': 'daily'}, {}]}), encoding='utf-8')
    assert [p['titles'] for p in stats.packs()] == [['А', 'Б'], []]


# ---------- views at 48 h ----------

@pytest.mark.parametrize('snaps, expected', [
    ([], None),
    ([[24, 100, 0]], None),                             # not 48 h old yet
    ([[48, 500, 0]], 500),
    ([[36, 100, 0], [60, 300, 0]], 200),
    ([[60, 300, 0], [36, 100, 0]], 200),                # order does not matter
    ([[60, 600, 0]], 480),                              # only one look, soon after 48 h
    ([[100, 600, 0]], None),                            # only one look, long after
    ([[47, 100, 0], [100, 5000, 0]], 192),              # a close look before is enough
    ([[2, 10, 0], [500, 50000, 0]], None),              # nothing within a day of 48 h
])
def test_views_at_48h(snaps, expected):
    assert stats.views_at(snaps) == expected


def test_median_and_mean_ignore_missing():
    assert stats.median([None, 1, 3, 100]) == 3
    assert stats.mean([None, 1, 2]) == 1.5
    assert stats.median([None]) is None and stats.mean([]) is None


# ---------- A/B verdict ----------

def test_rank_without_data():
    assert stats.rank(by_style(flat=(3, None, None)), {}) == (None, None)


def test_rank_ignores_videos_outside_the_test():
    leader, verdict = stats.rank({**by_style(flat=(3, 100, None)), **{'до теста': by_style(x=(9, 9999, None))['x']}}, {})
    assert leader['ranking'] == [('flat', 1.0)] and verdict['keep'] == ['flat']


def test_rank_weights_views_and_retention():
    leader, _ = stats.rank(by_style(flat=(3, 1000, 40), dark=(3, 500, 80)), {})
    assert leader['ranking'] == [('flat', 0.85), ('dark', 0.65)]


def test_rank_missing_retention_is_not_zero_retention():
    leader, _ = stats.rank(by_style(flat=(3, 1000, None), dark=(3, 800, 60)), {})
    assert leader['style'] == 'flat'
    assert leader['ranking'][0] == ('flat', 1.0)


def test_verdict_keeps_a_close_second_and_drops_the_rest():
    _, v = stats.rank(by_style(flat=(3, 1000, None), dark=(3, 800, None), paint=(3, 700, None), pixel=(1, None, None)), {'final': True})
    assert v == {'final': True, 'keep': ['flat', 'dark'], 'drop': ['paint', 'pixel'], 'note': ''}


def test_verdict_warns_about_few_videos():
    assert 'мало роликов' in stats.rank(by_style(flat=(1, 1000, None)), {})[1]['note']


@pytest.mark.parametrize('day, final', [('2026-12-15', False), ('2026-12-27', False), ('2026-12-28', True)])
def test_test_state(day, final):
    s = stats.test_state(datetime.fromisoformat(day + 'T12:00:00+05:00'))
    assert s['final'] is final and s['ends'] == '2026-12-28'


# ---------- report ----------

@pytest.mark.parametrize('x, text', [(None, '—'), (45.0, '45'), (45.5, '45.5'), (999999, '999999'),
                                     (1234567, '1234567'), (2500000.5, '2500000.5')])
def test_fmt_never_uses_scientific_notation(x, text):
    assert stats.fmt(x) == text


def test_build_uses_snapshots_until_analytics_knows_better(project):
    v = video(published='2026-12-18T00:00:00Z', views=600, fresh=True)   # 60 h ago
    s = stats.build('ch', [v], {'snapshots': {'v1': [[36.0, 100, 1]]}}, {}, 'нет токена', NOW)
    row = s['videos'][0]
    assert (row['views_48h'], row['views_48h_source'], row['like_rate_pct']) == (350, 'снимки', 0.83)
    assert s['snapshots']['v1'][-1] == [60.0, 600, 5]
    s = stats.build('ch', [v], {}, {'v1': {'views_48h': 420}}, None, NOW)
    assert (s['videos'][0]['views_48h'], s['videos'][0]['views_48h_source']) == (420, 'analytics')


def test_build_does_not_repeat_a_snapshot_within_half_an_hour():
    old = {'snapshots': {'v1': [[59.8, 590, 5]]}}
    s = stats.build('ch', [video(published='2026-12-18T00:00:00Z', fresh=True)], old, {}, None, NOW)
    assert len(s['snapshots']['v1']) == 1


def test_labelled_videos_reach_the_format_summary(project):
    (project / 'history.json').write_text(json.dumps({'packs': [
        {'date': '2026-12-16', 'folder': 'daily/a', 'style': 'dark', 'series': 'tarkov', 'part': 2, 'title': 'Часть 2'}]}), encoding='utf-8')
    s = stats.build('ch', [video(description='стиль: dark')], {}, {}, None, NOW)
    assert (s['videos'][0]['format'], s['videos'][0]['part']) == ('tarkov', 2)
    assert 'серия «Тарков»' in s['summary_md']


def test_summary_final_verdict():
    late = NOW + timedelta(days=20)
    s = stats.build('ch', [video(description='стиль: dark')], {}, {'v1': {'views_48h': 10}}, None, late)
    assert 'Итог теста: оставить мрачный' in s['summary_md'] and 'закончен, день 14 из 14' in s['summary_md']


# ---------- main ----------

def run_main(monkeypatch, *args):
    monkeypatch.setattr(sys, 'argv', ['stats.py', *map(str, args)])
    stats.main()


def test_offline_changes_nothing_when_the_data_is_the_same(monkeypatch, tmp_path, project):
    out = tmp_path / 'stats.json'
    s = stats.build('ch', [video(description='стиль: dark')], {}, {'v1': {'views_48h': 420}}, None, NOW)
    out.write_text(json.dumps(s), encoding='utf-8')
    run_main(monkeypatch, '--offline', '--out', out)
    new = json.loads(out.read_text(encoding='utf-8'))
    keys = ('style', 'style_source', 'views_48h', 'views_48h_source')
    assert [new['videos'][0][k] for k in keys] == [s['videos'][0][k] for k in keys] == ['dark', stats.LABEL, 420, 'analytics']
    assert (tmp_path / 'stats.csv').read_text(encoding='utf-8-sig').startswith('published_local,')


@pytest.mark.parametrize('error', [SystemExit('token endpoint HTTP 400: invalid_grant'), OSError('offline'), RuntimeError('HTTP 403')])
def test_broken_analytics_does_not_stop_the_stats(monkeypatch, tmp_path, error):
    def fail():
        raise error
    monkeypatch.setattr(stats, 'fetch_videos', lambda n, since: ('ch', [video()]))
    monkeypatch.setattr(stats, 'analytics_token', fail)
    out = tmp_path / 'stats.json'
    run_main(monkeypatch, '--out', out)
    s = json.loads(out.read_text(encoding='utf-8'))
    assert s['analytics'] is False and s['analytics_error'] == str(error) and len(s['videos']) == 1


def test_analytics_token_needs_the_right_scope(tmp_path):
    f = tmp_path / 'analytics.json'
    assert stats.analytics_token() is None
    f.write_text(json.dumps({'scope': 'youtube.readonly', 'access_token': 'a', 'expires_at': time.time() + 99}))
    assert stats.analytics_token() is None
    f.write_text(json.dumps({'scope': 'x/yt-analytics.readonly', 'access_token': 'a', 'expires_at': time.time() + 99}))
    assert stats.analytics_token() == 'a'


def test_fetch_videos_skips_private_and_old(monkeypatch):
    def item(vid, day, privacy):
        return {'id': vid, 'snippet': {'title': vid, 'publishedAt': day + 'T00:00:00Z'}, 'status': {'privacyStatus': privacy},
                'statistics': {'viewCount': '7'}, 'contentDetails': {'duration': 'PT30S'}}
    answers = {
        '/channels': {'items': [{'snippet': {'title': 'ch'}, 'contentDetails': {'relatedPlaylists': {'uploads': 'UU'}}}]},
        '/playlistItems': {'items': [{'contentDetails': {'videoId': 'a'}}]},
        '/videos': {'items': [item('a', '2026-12-16', 'public'), item('b', '2026-12-16', 'private'), item('c', '2026-11-30', 'public')]}}
    monkeypatch.setattr(stats.yt, 'call', lambda method, path, params: answers[path])
    channel, videos = stats.fetch_videos(50, '2026-12-01')
    assert channel == 'ch' and [(v['id'], v['views'], v['likes']) for v in videos] == [('a', 7, 0)]
