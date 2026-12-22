"""Weekly compilation: 5–7 latest finished Shorts -> one regular (non-Shorts) video of 3–5 minutes.

The user drops finished Shorts (mp4/mov/mkv/webm) into the source folder (config.json weekly.src,
default D:\\мультики\\готовые). Every Sunday this script takes the newest clips that were not in an
earlier compilation, puts a short "Часть N" card before each and renders a 1920x1080 video
(vertical clip in the centre over a blurred copy of itself), so YouTube treats it as a normal video.
It writes:
  weekly\\<date>\\weekly-<date>.mp4   the video
  weekly\\<date>\\cover.jpg           thumbnail draft (3 frames side by side)
  weekly\\<date>\\WEEKLY.md           title, description with chapters, tags (draft, polish if you like)
  weekly\\<date>\\weekly.json         what went in (used to skip these clips next week)
Nothing is uploaded.

  python weekly.py                    build this week's video
  python weekly.py --dry-run          only show which clips would go in and the chapter plan
  python weekly.py --src DIR --out DIR --date 2026-12-20 --vertical
"""
import argparse, difflib, json, os, re, shutil, subprocess, sys, tempfile
from datetime import date, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
EXT = ('.mp4', '.mov', '.mkv', '.webm', '.m4v')
FONT = next((f for f in ('C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/segoeuib.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
             if os.path.exists(f)), None)


def load(path, default):
    try:
        return json.load(open(path, encoding='utf-8'))
    except (OSError, ValueError):
        return default


CFG = load(os.path.join(ROOT, 'config.json'), {}).get('weekly', {})


def probe(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height',
                        '-of', 'json', path], capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        return None
    j = json.loads(r.stdout or '{}')
    v = next((s for s in j.get('streams', []) if s.get('codec_type') == 'video'), None)
    if not v:
        return None
    return {'duration': float(j.get('format', {}).get('duration') or 0), 'w': v.get('width'), 'h': v.get('height'),
            'audio': any(s.get('codec_type') == 'audio' for s in j.get('streams', []))}


def used_before(out_root, day=None):
    """Clips of earlier compilations. `day` itself is skipped, so a rerun rebuilds the same video."""
    used = set()
    if os.path.isdir(out_root):
        for d in os.listdir(out_root):
            if d == day: continue
            for c in load(os.path.join(out_root, d, 'weekly.json'), {}).get('clips', []):
                if not load(os.path.join(out_root, d, 'weekly.json'), {}).get('dry_run'):
                    used.add(os.path.normcase(os.path.abspath(c['path'])))
    return used


def pick(src, out_root, lo, hi, day=None):
    files = []
    for name in os.listdir(src):
        p = os.path.join(src, name)
        if os.path.isfile(p) and name.lower().endswith(EXT):
            files.append(p)
    files.sort(key=os.path.getmtime, reverse=True)
    used = used_before(out_root, day)
    fresh = [p for p in files if os.path.normcase(os.path.abspath(p)) not in used]
    clips, notes = [], []

    def take(paths, limit):   # a broken file must not use up a slot, so probe until there are enough good ones
        for p in paths:
            if len(clips) >= limit: break
            info = probe(p)
            if not info or info['duration'] < 3:
                notes.append(f'пропущен {os.path.basename(p)}: не читается ffprobe или короче 3 с')
                continue
            clips.append({'path': p, 'name': os.path.basename(p), **info,
                          'mtime': datetime.fromtimestamp(os.path.getmtime(p)).strftime('%Y-%m-%d')})

    take(fresh, hi)
    new = len(clips)
    if new < lo:
        take([p for p in files if p not in fresh], lo)
        if len(clips) > new:
            notes.append(f'новых шортсов только {new}, добавлены {len(clips) - new} из прошлых недель')
    clips.sort(key=lambda c: os.path.getmtime(c['path']))   # oldest first: the story of the week in order
    return clips, notes


def pack_title(clip):
    """Best title for a clip: a PACK of the same / nearby date or with a similar slug, else the file name."""
    stem = os.path.splitext(clip['name'])[0]
    best, score = None, 0.0
    for p in load(os.path.join(ROOT, 'history.json'), {}).get('packs', []):
        slug = os.path.basename(p.get('folder', ''))[11:]
        r = difflib.SequenceMatcher(None, stem.lower(), slug.lower()).ratio() if slug else 0
        if p.get('date') == clip['mtime']: r = max(r, 0.65)
        if r > score: best, score = p, r
    if best and score >= 0.6 and best.get('title'):
        t = re.sub(r'\s*#\w+', '', best['title']).strip()
        return t, best
    return re.sub(r'[_\-]+', ' ', stem).strip().capitalize(), None


def ts(sec):
    sec = int(round(sec))
    return f'{sec // 60}:{sec % 60:02d}'


def esc(s):  # drawtext text / path escaping
    return s.replace('\\', '/').replace(':', r'\:').replace("'", r"\'")


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode:
        sys.exit('ffmpeg упал:\n' + ' '.join(cmd)[:400] + '\n' + r.stderr[-1500:])


def render(clips, out_mp4, W, H, card_s, tmp):
    fps, parts = 30, []
    font = f":fontfile='{esc(FONT)}'" if FONT else ''
    for i, c in enumerate(clips, 1):
        card = os.path.join(tmp, f'card{i:02d}.mp4')
        txt = esc(f'Часть {i}')
        run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', f'color=c=0x111118:s={W}x{H}:r={fps}:d={card_s}',
             '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', str(card_s),
             '-vf', (f"drawtext=text='{txt}'{font}:fontsize={H // 7}:fontcolor=white:x=(w-tw)/2:y=(h-th)/2,"
                     f"fade=t=in:st=0:d=0.25,fade=t=out:st={card_s - 0.25}:d=0.25"),
             '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
             '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', card])
        seg = os.path.join(tmp, f'clip{i:02d}.mp4')
        vf = (f'[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=30:2,eq=brightness=-0.15[bg];'
              f'[0:v]scale={W}:{H}:force_original_aspect_ratio=decrease[fg];'
              f'[bg][fg]overlay=(W-w)/2:(H-h)/2,fps={fps},setsar=1,format=yuv420p[v]')
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', c['path']]
        if not c['audio']:
            cmd += ['-f', 'lavfi', '-t', str(c['duration']), '-i', 'anullsrc=r=48000:cl=stereo']
        cmd += ['-filter_complex', vf + (';[0:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad[a]' if c['audio'] else ''),
                '-map', '[v]', '-map', '[a]' if c['audio'] else '1:a',
                '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
                '-t', str(c['duration']), seg]   # silence fills a short soundtrack: the clip must keep its length
        run(cmd)
        parts += [card, seg]
    lst = os.path.join(tmp, 'list.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        f.writelines(f"file '{p.replace(chr(92), '/')}'\n" for p in parts)
    run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', out_mp4])


def cover(clips, out_jpg, tmp):
    frames = []
    for i, c in enumerate(clips[:3]):
        f = os.path.join(tmp, f'f{i}.png')
        run(['ffmpeg', '-y', '-v', 'error', '-ss', f"{c['duration'] * 0.4:.2f}", '-i', c['path'], '-frames:v', '1',
             '-vf', 'scale=426:720:force_original_aspect_ratio=increase,crop=426:720', f])
        frames.append(f)
    if not frames: return
    args = sum((['-i', f] for f in frames), [])
    flt = f"{''.join(f'[{i}:v]' for i in range(len(frames)))}hstack=inputs={len(frames)},pad=1280:720:(ow-iw)/2:0" if len(frames) > 1 else 'pad=1280:720:(ow-iw)/2:0'
    run(['ffmpeg', '-y', '-v', 'error', *args, '-filter_complex', flt, '-frames:v', '1', '-q:v', '2', out_jpg])


def weekly_md(day, clips, chapters, total, notes, mp4, dry):
    titles = [c['title'] for c in clips]
    series = any((c.get('pack') or {}).get('series') == 'tarkov' for c in clips)
    head = 'Тарков глазами новичка' if series else 'Мультики недели'
    L = [f'# Склейка недели {day}', '',
         ('**Сухой прогон: видео не собрано.**' if dry else f'Видео: `{mp4}` ({ts(total)}, 1920×1080, обычное видео, не Shorts).'),
         'Загружает пользователь сам: YouTube → Создать → Загрузить видео, файл выше, обложка `cover.jpg`.', '']
    if notes: L += ['Заметки: ' + '; '.join(notes), '']
    L += ['## Название (выбери одно, до 70 символов)', '',
          f'1. {head}: {len(clips)} серий подряд ({ts(total)})',
          f'2. Все мультики недели в одном видео — {titles[0][:35]} и не только',
          f'3. {head} · сборник недели ({day})', '',
          '## Описание', '', '```text',
          'Все короткие мультики этой недели подряд, без перерывов. Какая часть лучшая? Пиши номер в комментариях 👇', '',
          *[f'{ts(t)} {name}' for t, name in chapters], '',
          'Новые шортсы каждый день на канале — подписывайся, чтобы не пропустить следующую часть.',
          '```', '', '## Теги', '', '```text',
          'мультик, мультики, сборник мультиков, смешные мультики, анимация, ИИ анимация, мультики для взрослых, '
          + ('тарков, escape from tarkov, тарков новичок, тарков приколы, ' if series else '')
          + 'приколы, юмор, сборник недели, все серии подряд, мультфильм',
          '```', '', '## Что внутри', '', '| # | начало | файл | длит. |', '|---|---|---|---|']
    L += [f"| {i} | {ts(t)} | {c['name']} | {c['duration']:.0f} с |" for i, ((t, _), c) in enumerate(zip(chapters, clips), 1)]
    L += ['', 'Главы в описании начинаются с 0:00 — YouTube сам разобьёт видео на части.']
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=CFG.get('src', r'D:\мультики\готовые'))
    ap.add_argument('--out', default=os.path.join(ROOT, CFG.get('out', 'weekly')))
    ap.add_argument('--date', default=str(date.today()))
    ap.add_argument('--min', type=int, default=CFG.get('clips', [5, 7])[0])
    ap.add_argument('--max', type=int, default=CFG.get('clips', [5, 7])[1])
    ap.add_argument('--card', type=float, default=CFG.get('card_seconds', 2))
    ap.add_argument('--vertical', action='store_true', help='1080x1920 instead of 1920x1080')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'): sys.exit('нет ffmpeg/ffprobe в PATH')
    os.makedirs(a.src, exist_ok=True)
    clips, notes = pick(a.src, a.out, a.min, a.max, a.date)
    if not clips:
        sys.exit(f'в {a.src} нет готовых шортсов: склейка пропущена')
    if len(clips) < a.min:
        notes.append(f'всего {len(clips)} шортсов (нужно {a.min}–{a.max}), склеено сколько есть')
    lo, hi = CFG.get('target_minutes', [3, 5])
    while len(clips) > a.min and sum(c['duration'] + a.card for c in clips) > hi * 60:
        notes.append(f"не влез в {hi} мин и отложен на следующую неделю: {clips[0]['name']}")
        clips.pop(0)   # drop the oldest; it stays unused and goes into next week's video
    t, chapters = 0.0, []
    for i, c in enumerate(clips, 1):
        c['title'], c['pack'] = pack_title(c)
        chapters.append((t, f"Часть {i}. {c['title']}"))
        t += a.card + c['duration']
    if t < lo * 60: notes.append(f'длина {ts(t)} меньше {lo} мин (шортсы короткие); добавь в папку ещё ролик и запусти снова')
    if t > hi * 60: notes.append(f'длина {ts(t)} больше {hi} мин')
    day_dir = os.path.join(a.out, a.date)
    os.makedirs(day_dir, exist_ok=True)
    mp4 = os.path.join(day_dir, f'weekly-{a.date}.mp4')
    W, H = (1080, 1920) if a.vertical else (1920, 1080)
    print(f"{'СУХОЙ ПРОГОН: ' if a.dry_run else ''}{len(clips)} шортсов из {a.src}, итого {ts(t)}")
    for (st, name), c in zip(chapters, clips):
        print(f"  {ts(st):>5}  {name}  ← {c['name']} ({c['duration']:.1f} с, {c['w']}x{c['h']})")
    for n in notes: print('  !', n)
    if not a.dry_run:
        with tempfile.TemporaryDirectory(prefix='weekly-') as tmp:
            render(clips, mp4, W, H, a.card, tmp)
            cover(clips, os.path.join(day_dir, 'cover.jpg'), tmp)
        real = probe(mp4)['duration']
        print(f'готово: {mp4} ({ts(real)})')
    if a.dry_run and load(os.path.join(day_dir, 'weekly.json'), {}).get('video'):
        print('за эту дату видео уже собрано: WEEKLY.md и weekly.json не тронуты'); return
    open(os.path.join(day_dir, 'WEEKLY.md'), 'w', encoding='utf-8').write(weekly_md(a.date, clips, chapters, t, notes, mp4, a.dry_run))
    json.dump({'date': a.date, 'dry_run': a.dry_run, 'video': None if a.dry_run else mp4, 'duration': round(t, 1), 'notes': notes,
               'clips': [{'path': c['path'], 'title': c['title'], 'duration': c['duration']} for c in clips]},
              open(os.path.join(day_dir, 'weekly.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('WEEKLY.md:', os.path.join(day_dir, 'WEEKLY.md'))


if __name__ == '__main__':
    main()
