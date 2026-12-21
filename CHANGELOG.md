# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added
- GitHub Actions CI (`.github/workflows/ci.yml`): ruff (`ruff.toml`), compile of all `.py`, `--help` smoke run of the pipeline scripts, `node --check` for every `.js`, JSON parse check, PowerShell syntax check for `.ps1`. CI badge in README.

### Fixed
- Lint cleanups with no behaviour change: unused imports removed, `timezone.utc` → `UTC`, unused loop variables, `raise ... from None` for HTTP errors.

## [0.3.0] - 2026-12-15

### Added
- `pipeline/tools/stats.py`: read-only channel stats for the style A/B test — views, likes, hours since publish, views at 48 h (from YouTube Analytics or interpolated from daily snapshots), average % viewed (Analytics, `yt-analytics.readonly`, separate token via `stats.py auth`). Style per video from the daily pack (date, title or a `стиль: <id>` label in the description). Output `stats.json` / `stats.csv` and a Russian summary for `PACK.md`; leader score = 70 % median views at 48 h + 30 % average % viewed; after 14 days a verdict to keep 1–2 styles. `--offline` recomputes without API calls.
- `pipeline/tools/weekly.py`: weekly compilation of the 5–7 newest finished Shorts into one regular 1920×1080 video (3–5 min) with «Часть N» cards, blurred side fill, loudness normalisation, `cover.jpg`, `WEEKLY.md` with chapters, titles and tags; skips clips used in earlier weeks; `--dry-run` shows the plan only.
- `pipeline/RUNBOOK_WEEKLY.md`: Sunday procedure; runs as step 7 of the daily task.
- `config.json`: `ab_test` (start, 14 days) and `weekly` (drop folder, clip count, target length).

### Changed
- `RUNBOOK.md` step 0 now runs `stats.py`, pastes the summary into `PACK.md` and uses the leader when picking topic and format; publishing step adds a `стиль: <id>` label to the description.

## [0.2.0] - 2026-12-15

### Changed
- Daily mode is now **prompts**: every day at 19:00 the autopilot analyses trending AI Shorts, writes a 20–35 s script with a hook in the first 1–1.5 s and produces ready-to-paste prompts for ChatGPT (character sheet, keyframes, cover) and Gemini/Veo (8 s vertical clips). It no longer renders or uploads video.
- `pipeline/RUNBOOK.md` and `pipeline/config.json` describe the new mode; output goes to `daily/<date>-<slug>/PACK.md` + `prompts.json`.

### Added
- `pipeline/series.json`: the main series «Тарков глазами новичка» (cast descriptions in RU/EN, running gags, part counter for «Часть N»).
- Style A/B test rotation in `config.json`: flat cartoon, dark, crooked MS Paint, pixel art; Roblox via Roblox Studio MCP planned.

### Kept
- The video pipeline (render + private YouTube upload) stays as `RUNBOOK_video_legacy.md` and `config_video_legacy.json` with the engine in `template/`.

## [0.1.0] - 2026-12-11

First public release of the pipeline code.

### Added
- `pipeline/RUNBOOK.md`: the daily procedure the agent follows (trends → script → voices → render → thumbnail → private upload).
- `pipeline/tools/trends.py`: trending animated Shorts via yt-dlp search pages, no API quota.
- `pipeline/tools/youtube.py`: stdlib-only YouTube OAuth (PKCE, loopback), resumable upload, publish, trends and channel stats.
- `pipeline/tools/thumb.py` and `new_episode.ps1`: thumbnail generator and episode scaffolding.
- `pipeline/template/`: the code-drawn cartoon engine (scenes, characters, sets, lip sync, captions, synthesized score, mix, `build.ps1` render).
- TTS through Gemini (`tts_gemini.py`, free tier) or ElevenLabs (`tts_eleven.py`).
- `pipeline/examples/2026-12-10-fridge-limit/`: a real episode (code and script, no media).
- `.gitignore` that blocks keys, OAuth tokens, episode media and the run log; `.env.example` listing the required keys.
- README with layout, requirements, where secrets live and how to run each step.
- GitHub Pages site with homepage and privacy policy (`index.html`).

[Unreleased]: https://github.com/ytetemir-stack/multiki-autopilot/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/ytetemir-stack/multiki-autopilot/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ytetemir-stack/multiki-autopilot/releases/tag/v0.1.0
