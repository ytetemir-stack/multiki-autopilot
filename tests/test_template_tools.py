"""Tools copied into every episode: they run at import, so each test runs the script in a temporary episode."""
import base64
import json
import runpy
import shutil
import urllib.error
import wave

import pytest
from conftest import Reply, http_error


def put(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')


def get(path):
    return json.loads(path.read_text(encoding='utf-8'))


# ---------- words.py ----------

def words(run_script, episode, text, asr, dur=2.0):
    """asr: 'word t0 t1' strings"""
    put(episode / 'lines.json', [{'id': 'x1', 'text': text}])
    put(episode / 'out' / 'words.json', {'x1': [{'w': w, 't0': float(a), 't1': float(b)} for w, a, b in map(str.split, asr)]})
    put(episode / 'voices' / 'dur.json', {'x1': dur})
    run_script(episode / 'tools' / 'words.py')
    return [(w['w'], w['t0'], w['t1']) for w in get(episode / 'voices' / 'words.json')['x1']]


def test_words_keep_the_script_spelling(run_script, episode):
    got = words(run_script, episode, 'Ещё — раз.', ['еще 0.1 0.4', 'раз 0.5 0.9'])
    assert got == [('Ещё', .1, .4), ('раз.', .5, .9)]


def test_words_spread_a_number_over_the_script_words(run_script, episode):
    got = words(run_script, episode, 'Ровно двадцать пять раз', ['Ровно 0 0.4', '25 0.4 1.5', 'раз 1.5 1.8'])
    assert got[1:3] == [('двадцать', .4, 1.133), ('пять', 1.133, 1.5)]   # 1.1 s split 8 letters : 4 letters


def test_words_without_recognition_fill_the_whole_line(run_script, episode):
    got = words(run_script, episode, 'раз два', [], dur=1.15)
    assert got == [('раз', .05, .55), ('два', .55, 1.05)]


@pytest.mark.parametrize('text, asr', [
    ('А кот ушёл', ['кот 0 0.5', 'ушёл 0.5 0.9']),              # first word lost, the next starts at 0
    ('кот не ушёл', ['кот 0 0.6', 'ушёл 0.55 0.9']),            # lost word between overlapping neighbours
    ('кот ушёл домой', ['кот 0 0.5', 'ушёл 0.5 1.95']),         # lost last word, the line is already over
])
def test_words_never_go_back_in_time(run_script, episode, text, asr):
    got = words(run_script, episode, text, asr)
    assert all(t0 <= t1 for _, t0, t1 in got), got


# ---------- subs.py ----------

def test_subs_takes_only_subtitle_events(run_script, episode):
    put(episode / 'events.json', {'ev': [{'type': 'sub', 't': 1, 't1': 2, 'text': 'Да'}, {'type': 'blip', 't': 1}]})
    run_script(episode / 'tools' / 'subs.py')
    assert get(episode / 'out' / 'cues.json') == [{'t0': 1, 't1': 2, 'text': 'Да'}]


# ---------- tts_gemini.py ----------

PCM = b'\x00\x01' * 2400


def spoken(rate=24000):
    return Reply({'candidates': [{'content': {'parts': [{'inlineData': {
        'mimeType': f'audio/L16;codec=pcm;rate={rate}', 'data': base64.b64encode(PCM).decode()}}]}}]})


@pytest.fixture
def gemini(monkeypatch, run_script, episode):
    monkeypatch.setenv('GEMINI_API_KEY', 'secret-key')
    put(episode / 'lines.json', [{'id': 'n01', 'text': 'Привет', 'voice': 'Fenrir', 'style': 'calm'},
                                 {'id': 'n02', 'text': 'Пока', 'voice': 'Puck'}])
    return lambda *args: run_script(episode / 'tools' / 'tts_gemini.py', *args)


def test_gemini_writes_wav_and_skips_ready_lines(gemini, web, episode):
    (episode / 'out' / 'raw' / 'n02.wav').write_bytes(b'ready')
    web.replies = [spoken(16000)]
    gemini()
    with wave.open(str(episode / 'out' / 'raw' / 'n01.wav')) as w:
        assert (w.getframerate(), w.getnchannels(), w.readframes(9999)) == (16000, 1, PCM)
    body = json.loads(web.requests[0].data)
    assert body['contents'][0]['parts'][0]['text'] == 'calm: Привет' and len(web.requests) == 1


@pytest.mark.parametrize('failure', [
    lambda: http_error(429), lambda: urllib.error.URLError('offline'), lambda: TimeoutError(),
    lambda: Reply({'candidates': [{'finishReason': 'OTHER'}]}), lambda: Reply({})])
def test_gemini_retries_temporary_failures(gemini, web, failure):
    web.replies = [failure(), spoken()]
    gemini('--only', 'n01')
    assert len(web.requests) == 2


def test_gemini_never_prints_the_key(gemini, web, capsys):
    web.replies = [http_error(400, body=b'bad key secret-key')]
    with pytest.raises(SystemExit):
        gemini()
    assert 'secret-key' not in capsys.readouterr().out


def test_gemini_key_file_and_missing_key(monkeypatch, gemini, web, sandbox):
    monkeypatch.delenv('GEMINI_API_KEY')
    with pytest.raises(SystemExit, match='no GEMINI_API_KEY'):
        gemini()
    env = sandbox / '.config' / 'watch' / '.env'
    env.parent.mkdir(parents=True)
    env.write_text('OTHER=1\nGEMINI_API_KEY="from-file"\n')
    web.replies = [spoken()]
    gemini('--only', 'n01')
    assert web.requests[0].get_header('X-goog-api-key') == 'from-file'


# ---------- asr.py ----------

def test_asr_norm(episode):
    norm = runpy.run_path(str(episode / 'tools' / 'asr.py'))['norm']
    assert norm('[quietly] Ещё раз, OK?') == 'ещеразok'


# ---------- voice.py ----------

@pytest.mark.skipif(not shutil.which('ffmpeg'), reason='needs ffmpeg')
def test_voice_pitch_does_not_depend_on_the_sample_rate(run_script, episode):
    np = pytest.importorskip('numpy')
    sf = pytest.importorskip('soundfile')
    pytest.importorskip('soxr')
    pytest.importorskip('scipy')
    rates = {'v24': 24000, 'v44': 44100}   # Gemini and ElevenLabs takes
    put(episode / 'lines.json', [{'id': i, 'who': 'vovan', 'text': 'а'} for i in rates])
    for name, rate in rates.items():
        t = np.arange(rate) / rate
        sf.write(episode / 'out' / 'raw' / f'{name}.wav', .5 * np.sin(2 * np.pi * 300 * t), rate)
    run_script(episode / 'tools' / 'voice.py')
    dur, lips = get(episode / 'voices' / 'dur.json'), get(episode / 'voices' / 'lips.json')
    for name in rates:
        y, sr = sf.read(episode / 'voices' / f'{name}.wav')
        peak = np.abs(np.fft.rfft(y)).argmax() * sr / len(y)
        assert sr == 48000 and peak == pytest.approx(300 * 1.22, abs=8)
        assert dur[name] == pytest.approx(1 / 1.22 / .9, abs=.1)
        assert len(lips[name]['o']) == len(lips[name]['b']) and max(lips[name]['o']) <= 1
