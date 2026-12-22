import json
import subprocess
from types import SimpleNamespace

import pytest
from conftest import TOOLS
from PIL import Image


def entry(vid, title='Мультик', views=10, duration=30):
    return {'id': vid, 'title': title, 'view_count': views, 'duration': duration, 'channel': 'c'}


def test_trends_filters_and_sorts(monkeypatch, run_script, tmp_path):
    found = [entry('low', views=1), entry('top', views=99), entry('long', duration=101), entry('live', duration=None, views=5),
             entry('franchise', title='Смешарики новая серия'), {'id': None}]
    calls = []

    def yt_dlp(cmd, **kwargs):
        calls.append(cmd)
        if len(calls) == 2:   # one failed search must not stop the others
            return SimpleNamespace(returncode=1, stdout='', stderr='blocked')
        return SimpleNamespace(returncode=0, stdout=json.dumps({'entries': found}), stderr='')
    monkeypatch.setattr(subprocess, 'run', yt_dlp)
    out = tmp_path / 't.json'
    script = run_script(TOOLS / 'trends.py', '--out', out)
    assert [r['id'] for r in json.loads(out.read_text(encoding='utf-8'))] == ['top', 'live', 'low']
    assert len(calls) == len(script['QUERIES'])


YELLOW = (255, 214, 0)


@pytest.mark.parametrize('accent, painted', [('20', True), ('20!', True), ('', False)])
def test_thumb_size_and_accent(run_script, tmp_path, accent, painted):
    Image.new('RGB', (540, 960), (0, 0, 120)).save(tmp_path / 'p.jpg')
    run_script(TOOLS / 'thumb.py', tmp_path / 'p.jpg', 'лимит 20!', '-o', tmp_path / 't.png', '--accent', accent)
    im = Image.open(tmp_path / 't.png').convert('RGB')
    assert im.size == (1080, 1920)
    assert (YELLOW in {c for _, c in im.getcolors(1 << 24)}) is painted
