# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Planned
- Daily mode rework: instead of rendering and uploading a video, the autopilot produces a script plus prompts for ChatGPT/Gemini video tools.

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

[Unreleased]: https://github.com/ytetemir-stack/multiki-autopilot/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/ytetemir-stack/multiki-autopilot/releases/tag/v0.1.0
