"""Shared fixtures. No test may reach the network, the real API keys or the real token files."""
import io
import json
import os
import runpy
import shutil
import socket
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parent.parent
TOOLS = REPO / 'pipeline' / 'tools'
TEMPLATE_TOOLS = REPO / 'pipeline' / 'template' / 'tools'
sys.path.insert(0, str(TOOLS))


@pytest.fixture(autouse=True)
def sandbox(monkeypatch, tmp_path):
    """Fake home, no keys, no sockets, no real sleeping."""
    home = tmp_path / 'home'
    home.mkdir()
    monkeypatch.setenv('HOME', str(home))
    monkeypatch.setenv('USERPROFILE', str(home))
    for name in ('GEMINI_API_KEY', 'ELEVENLABS_API_KEY', 'TTS_TRIES'):
        monkeypatch.delenv(name, raising=False)

    def refuse(*args, **kwargs):
        raise AssertionError('a test tried to open a network connection')

    monkeypatch.setattr(socket.socket, 'connect', refuse)
    monkeypatch.setattr(socket, 'create_connection', refuse)
    monkeypatch.setattr(time, 'sleep', lambda seconds: None)
    return home


class Reply(io.BytesIO):
    """What urlopen returns: a readable body plus headers."""

    def __init__(self, body=b'', headers=None):
        super().__init__(body if isinstance(body, bytes) else json.dumps(body).encode())
        self.headers = headers or {}


def http_error(code, headers=None, body=b''):
    return urllib.error.HTTPError('https://example.invalid', code, 'error', headers or {}, io.BytesIO(body))


@pytest.fixture
def web(monkeypatch):
    """Scripted urlopen: queue replies (or exceptions) in web.replies, read web.requests afterwards."""

    class Web:
        replies = []
        requests = []

        def __call__(self, req, timeout=None):
            self.requests.append(req)
            assert self.replies, f'unexpected request: {req.get_method()} {req.full_url}'
            reply = self.replies.pop(0)
            if isinstance(reply, BaseException):
                raise reply
            return reply

    w = Web()
    w.replies, w.requests = [], []
    monkeypatch.setattr(urllib.request, 'urlopen', w)
    return w


@pytest.fixture
def run_script(monkeypatch):
    """Run a script the way the pipeline does (`python script.py args`), inside this process."""

    def run(path, *args):
        monkeypatch.setattr(sys, 'argv', [str(path), *map(str, args)])
        return runpy.run_path(str(path), run_name='__main__')

    return run


@pytest.fixture
def episode(tmp_path):
    """An empty episode folder with the template tools, like new_episode.ps1 makes."""
    ep = tmp_path / 'episode'
    shutil.copytree(TEMPLATE_TOOLS, ep / 'tools')
    os.makedirs(ep / 'out' / 'raw')
    os.makedirs(ep / 'voices')
    return ep
