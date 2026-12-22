# Multiki Autopilot

[![CI](https://github.com/ytetemir-stack/multiki-autopilot/actions/workflows/ci.yml/badge.svg)](https://github.com/ytetemir-stack/multiki-autopilot/actions/workflows/ci.yml)

A personal AI pipeline that makes one original vertical cartoon a day and uploads it to my YouTube channel **Matadora4k**.

1. **Trends** — finds the week's most-watched animated Shorts and has an AI video model break down their hook, structure and pacing.
2. **Script** — an original first-person absurd-humor story: a "rule of the world", escalating gags, a twist and a callback ending.
3. **Voice** — TTS voices per character (Gemini TTS or ElevenLabs), word timings from speech recognition, lip sync from the audio.
4. **Animation** — characters, sets and camera drawn in code, rendered at 1080×1920 with captions, procedural SFX and a synthesized score.
5. **Upload** — generated title, description, tags and thumbnail; uploaded as **private** for review via the YouTube Data API.

The daily run is driven by an AI coding agent (Claude Code) on a schedule: it follows [`pipeline/RUNBOOK.md`](pipeline/RUNBOOK.md) step by step and calls the scripts below.

Site + privacy policy: https://ytetemir-stack.github.io/multiki-autopilot/

## Demo

[![The example episode, rendered by the pipeline's own engine](docs/media/multiki-demo.gif)](docs/media/multiki-demo.mp4)

![Frames from the example episode](docs/media/frames.jpg)

<sub>[`examples/2026-12-10-fridge-limit`](pipeline/examples/2026-12-10-fridge-limit) rendered frame by frame from its own `story.js`/`main.js` with the synthesized score from `music/score.py` ([MP4 with music, 57 s](docs/media/multiki-demo.mp4); the GIF is the first 14 s). Rendered at half size (540×960) without the voice track, because voices are not stored in the repo. The small `core/lib.js` math helpers that live in the external rendering library were stubbed for this render.</sub>

## Repository layout

```
index.html                  GitHub Pages site (homepage + privacy policy)
pipeline/
  RUNBOOK.md                the daily procedure the agent follows (in Russian)
  config.json               voice engine, upload privacy, target length
  tools/
    trends.py               trending animated Shorts via yt-dlp search (no API quota)
    youtube.py              stdlib-only OAuth (PKCE, loopback) + resumable upload, publish, trends, my stats
    thumb.py                thumbnail: poster frame + caps hook text
    new_episode.ps1         copies template/ into episodes/<date>-<slug>/
  template/                 the cartoon engine copied for each episode
    story.js chars.js worlds.js toon.js main.js   scenes, characters, sets, drawing, timeline
    lines.json SCRIPT.md    dialogue lines and shot list
    tools/tts_gemini.py     Gemini TTS -> out/raw/*.wav
    tools/tts_eleven.py     ElevenLabs TTS -> out/raw/*.wav
    tools/voice.py          per-character pitch/speed/EQ, lip-sync envelopes
    tools/asr.py words.py   word timings (faster-whisper) for captions
    tools/subs.py           caption cues + .srt
    music/score.py mix.py   synthesized score, SFX and the final mix
    build.ps1               full render: voices -> events -> music -> mix -> video -> master -> poster
  examples/2026-12-10-fridge-limit/   a real episode (code + script, no media)
```

## Requirements

- Windows + PowerShell (scripts use `.ps1`; the Python/JS parts are cross-platform)
- Python 3.12, Node.js 20+, FFmpeg, `yt-dlp`, Pillow
- `faster-whisper` for word timings
- the code-rendering library used by `build.ps1` (`-Library`, default `%USERPROFILE%\lemo-opuscar`: `core/render/*.mjs` + Playwright/Chrome) and an FFmpeg helper (`-FfmpegSkill`)

## Keys and secrets

Nothing secret is stored in this repo. See [`.env.example`](.env.example):

| What | Where it lives (outside the repo) |
|---|---|
| `GEMINI_API_KEY` | environment variable, or `~/.config/watch/.env` |
| `ELEVENLABS_API_KEY` | environment variable (optional) |
| YouTube OAuth client | `~/.config/autopilot/client_secret.json` (Google Cloud → OAuth client, type *Desktop app*) |
| YouTube refresh token | `~/.config/autopilot/youtube_token.json` (created by `youtube.py auth`) |

`.gitignore` blocks `.env`, `client_secret*.json`, token files, episode media and the run log.

## Running it

```powershell
cd pipeline

# one-time: authorize the YouTube channel (opens a browser)
python tools\youtube.py auth
python tools\youtube.py whoami

# 1. trends
python tools\trends.py --out $env:TEMP\trends.json

# 2. new episode from the template, then write SCRIPT.md + lines.json and edit story.js/chars.js/worlds.js
$ep = powershell -File tools\new_episode.ps1 -Slug my-idea

# 3. voices (inside the episode folder)
cd $ep
python tools\tts_gemini.py          # or: python tools\tts_eleven.py
python tools\asr.py voices lines.json --words out\words.json

# 4. render -> <episode>.mp4 + poster.jpg
powershell -File build.ps1

# 5. thumbnail + private upload
python ..\..\tools\thumb.py out\poster_2.5.jpg "SHORT HOOK" -o thumbnail.jpg
python ..\..\tools\youtube.py upload <episode>.mp4 --meta meta.json --thumb thumbnail.jpg
```

Uploads are always private unless `config.json` has `"auto_public": true`; I review and publish by hand.

## Daily mode (since v0.2.0): script + prompts

Every day at 19:00 the agent follows `pipeline/RUNBOOK.md`: checks how past videos did, analyses trending AI Shorts, picks the next part of the main series (`series.json`, «Тарков глазами новичка · Часть N») and the style of the day (A/B rotation: flat cartoon, dark, crooked MS Paint, pixel art), then writes a 20–35 s script with a hook in the first 1–1.5 s and ready-to-paste prompts:

- **ChatGPT**: character sheet, one keyframe per scene, cover image + cover text
- **Gemini / Veo**: one 8 s vertical (9:16) clip per scene, with the Russian line, intonation and sounds
- edit timeline, 3 title options, description and tags

Output: `daily/<date>-<slug>/PACK.md` and `prompts.json`. Nothing is rendered or uploaded; images and clips are made by hand in ChatGPT and Gemini.

The original fully automatic video mode (render + private upload) is kept as `RUNBOOK_video_legacy.md` / `config_video_legacy.json`.

## Stats and weekly compilation (since v0.3.0)

- `pipeline/tools/stats.py` (read-only): latest videos of the channel with views, likes, hours since publish and, with the YouTube Analytics read-only scope, average % viewed and views in the first 48 h. Each video is matched to the style of the daily pack it came from (pack date ↔ publish date, pack title, or a `стиль: <id>` label in the description). Writes `stats.json` + `stats.csv` and a short summary that the daily run puts into `PACK.md`; after the 14-day A/B test (`config.json` → `ab_test`) the pack carries a verdict: keep 1–2 styles. Analytics uses its own token: `python tools/stats.py auth`.
- `pipeline/tools/weekly.py`: on Sundays (step 7 of the daily run, `RUNBOOK_WEEKLY.md`) ffmpeg joins the 5–7 newest finished Shorts from the drop folder into one regular 1920×1080 video of 3–5 minutes with «Часть N» cards, loudness-matched, plus `cover.jpg` and `WEEKLY.md` (titles, description with chapters, tags). Clips used once are skipped next week. Nothing is uploaded.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest
```

The tests need no keys and block all network access: YouTube, Gemini and yt-dlp replies are faked. FFmpeg is used for the render and voice tests; without it they are skipped. CI runs everything on each pull request.

See [CHANGELOG.md](CHANGELOG.md) for releases.

Built with Claude Code.

## License

[MIT](LICENSE)
