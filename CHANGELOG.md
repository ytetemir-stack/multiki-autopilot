# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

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
