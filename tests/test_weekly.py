import json
import os
import shutil
import subprocess
import sys

import pytest
import weekly

DAY = '2026-12-20'


@pytest.fixture(autouse=True)
def project(monkeypatch, tmp_path):
    monkeypatch.setattr(weekly, 'ROOT', str(tmp_path))
    monkeypatch.setattr(weekly, 'CFG', {})
    monkeypatch.setattr(weekly.shutil, 'which', lambda name: name)
    (tmp_path / 'src').mkdir()
    return tmp_path


@pytest.fixture
def clips(monkeypatch, project):
    """add('a', 'b') drops fake clips into the folder, oldest first; their length is in `length`."""
    length = {}
    monkeypatch.setattr(weekly, 'probe', lambda p: None if length.get(os.path.basename(p)) is None else
                        {'duration': length[os.path.basename(p)], 'w': 1080, 'h': 1920, 'audio': True})

    def add(*names, seconds=30.0):
        for name in names:
            p = project / 'src' / f'{name}.mp4'
            p.write_bytes(b'')
            length[p.name] = seconds
            t = 1_780_000_000 + len(length) * 86400
            os.utime(p, (t, t))
    return add


def past(project, day, *names, dry_run=False):
    d = project / 'weekly' / day
    d.mkdir(parents=True)
    (d / 'weekly.json').write_text(json.dumps({'dry_run': dry_run, 'clips': [{'path': str(project / 'src' / f'{n}.mp4')} for n in names]}))


def pick(project, lo=2, hi=3, day=DAY):
    found, notes = weekly.pick(str(project / 'src'), str(project / 'weekly'), lo, hi, day)
    return [c['name'][:-4] for c in found], notes


# ---------- choosing clips ----------

def test_newest_clips_in_chronological_order(project, clips):
    clips('a', 'b', 'c', 'd')
    (project / 'src' / 'notes.txt').write_text('x')
    assert pick(project) == (['b', 'c', 'd'], [])


def test_clips_of_earlier_weeks_are_skipped_but_dry_runs_do_not_count(project, clips):
    clips('a', 'b', 'c', 'd')
    past(project, '2026-12-13', 'd')
    past(project, '2026-12-14', 'c', dry_run=True)
    assert pick(project)[0] == ['a', 'b', 'c']


def test_too_few_new_clips_are_topped_up_from_earlier_weeks(project, clips):
    clips('a', 'b', 'c')
    past(project, '2026-12-13', 'a', 'b')
    names, notes = pick(project)
    assert names == ['b', 'c'] and 'новых шортсов только 1, добавлены 1' in notes[0]


def test_rerun_on_the_same_day_keeps_its_own_clips(project, clips):
    clips('a', 'b')
    past(project, DAY, 'a', 'b')
    clips('c')   # "добавь в папку ещё ролик и запусти снова"
    assert pick(project) == (['a', 'b', 'c'], [])


def test_a_broken_clip_does_not_use_up_a_slot(project, clips):
    clips('a', 'b', 'c')
    clips('broken', seconds=None)
    clips('short', seconds=1.0)
    names, notes = pick(project)
    assert names == ['a', 'b', 'c'] and len(notes) == 2


# ---------- titles and text ----------

def test_pack_title(project):
    (project / 'history.json').write_text(json.dumps({'packs': [
        {'date': '2026-12-16', 'folder': 'daily/2026-12-16-fridge-limit', 'title': 'Лимит на холодильник #shorts'},
        {'date': '2026-12-17', 'folder': 'daily/2026-12-17-bolt', 'title': 'Один болт'}]}), encoding='utf-8')
    assert weekly.pack_title({'name': 'fridge_limit.mp4', 'mtime': '2026-12-18'})[0] == 'Лимит на холодильник'
    assert weekly.pack_title({'name': 'final2.mp4', 'mtime': '2026-12-17'})[0] == 'Один болт'
    assert weekly.pack_title({'name': 'мой_новый-ролик.mp4', 'mtime': '2026-12-01'}) == ('Мой новый ролик', None)


@pytest.mark.parametrize('sec, text', [(0, '0:00'), (59.6, '1:00'), (61, '1:01'), (605, '10:05')])
def test_ts(sec, text):
    assert weekly.ts(sec) == text


def test_esc_for_drawtext():
    assert weekly.esc("C:\\Windows\\it's.ttf") == "C\\:/Windows/it\\'s.ttf"


# ---------- main ----------

def main(monkeypatch, project, *args):
    monkeypatch.setattr(sys, 'argv', ['weekly.py', '--src', str(project / 'src'), '--out', str(project / 'weekly'), '--date', DAY, *args])
    weekly.main()
    return json.loads((project / 'weekly' / DAY / 'weekly.json').read_text(encoding='utf-8'))


def test_dry_run_plans_chapters_and_renders_nothing(monkeypatch, project, clips):
    monkeypatch.setattr(weekly, 'run', lambda cmd: pytest.fail('ffmpeg was started'))
    clips('a', 'b', 'c', 'd', 'e')
    r = main(monkeypatch, project, '--dry-run')
    assert r['dry_run'] is True and r['video'] is None and r['duration'] == 160.0
    md = (project / 'weekly' / DAY / 'WEEKLY.md').read_text(encoding='utf-8')
    assert '0:00 Часть 1. A' in md and '0:32 Часть 2. B' in md and 'меньше 3 мин' in md


def test_dry_run_does_not_erase_a_finished_build(monkeypatch, project, clips):
    clips('a', 'b')
    d = project / 'weekly' / DAY
    d.mkdir(parents=True)
    (d / 'weekly.json').write_text(json.dumps({'dry_run': False, 'video': 'v.mp4', 'clips': []}))
    (d / 'WEEKLY.md').write_text('готово')
    assert main(monkeypatch, project, '--dry-run')['video'] == 'v.mp4'
    assert (d / 'WEEKLY.md').read_text() == 'готово'


def test_too_long_drops_the_oldest(monkeypatch, project, clips):
    clips('a', 'b', 'c', 'd', 'e', 'f', seconds=58.0)
    r = main(monkeypatch, project, '--dry-run')
    assert [c['title'] for c in r['clips']] == ['B', 'C', 'D', 'E', 'F']


def test_empty_folder_exits(monkeypatch, project, clips):
    with pytest.raises(SystemExit, match='нет готовых шортсов'):
        main(monkeypatch, project)


# ---------- real ffmpeg ----------

@pytest.mark.skipif(not (shutil.which('ffmpeg') and shutil.which('ffprobe')), reason='needs ffmpeg')
def test_render_keeps_the_length_of_every_clip(project):
    made = []
    for name, audio in (('short_audio', ['-f', 'lavfi', '-i', 'sine=d=1']), ('silent', [])):
        p = str(project / 'src' / f'{name}.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=90x160:r=30:d=4', *audio,
                        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', p], check=True)
        made.append({'path': p, 'name': name, **weekly.probe(p)})
    assert [c['audio'] for c in made] == [True, False]
    out, cover = str(project / 'out.mp4'), str(project / 'cover.jpg')
    weekly.render(made, out, 320, 180, 1, str(project))
    weekly.cover(made, cover, str(project))
    info = weekly.probe(out)
    assert info['duration'] == pytest.approx(10, abs=0.3)   # 2 cards of 1 s + 2 clips of 4 s: chapters rely on it
    assert (info['w'], info['h'], info['audio']) == (320, 180, True)
    assert weekly.probe(cover)['w'] == 1280
