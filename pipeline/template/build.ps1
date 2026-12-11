param(
  [string]$Library = "$env:USERPROFILE/lemo-opuscar",
  [string]$FfmpegSkill = "$env:USERPROFILE/.agents/skills/ffmpeg-skill/scripts",
  [ValidateSet(24, 30, 60)][int]$Fps = 30,
  [int]$Workers = 5
)
# Rebuild this episode (autopilot template). Voices come from out/raw (ElevenLabs: python tools/tts_eleven.py, key in ELEVENLABS_API_KEY).
# Word timings: <venv with faster-whisper>/python tools/asr.py voices lines.json --words out/words.json
$ErrorActionPreference = 'Continue'  # native tools write progress to stderr; Run() checks exit codes
$env:LIB = (Resolve-Path -LiteralPath $Library).Path
$render = Join-Path $env:LIB 'core/render'
$python = Join-Path $env:LIB '.venv/Scripts/python.exe'
if (-not $env:PLAYWRIGHT_CHROME) { $c = Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'; if (Test-Path -LiteralPath $c) { $env:PLAYWRIGHT_CHROME = $c } }
function Run($Exe, $Arguments) { & $Exe @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Exe failed ($LASTEXITCODE)" } }
Push-Location -LiteralPath $PSScriptRoot
try {
  Run $python @('tools/voice.py')
  Run python @('tools/words.py')
  Run node @((Join-Path $render 'events.mjs'), $PSScriptRoot, '--size', '1080x1920')
  Run $python @('music/score.py')
  Run $python @('mix.py')
  Run $python @('tools/subs.py')
  Run $python @((Join-Path $render 'srt.py'), 'out/cues.json', 'subtitles_ru.srt')
  Run node @((Join-Path $render 'video.mjs'), $PSScriptRoot, '--fps', $Fps, '--workers', $Workers, '--size', '1080x1920', '--out', 'out/video.mp4')
  $audio = Join-Path $FfmpegSkill 'audio.py'
  Run $python @($audio, 'out/mix.wav', '--gain', '6', '--limit', '--limit-mode', 'true-peak', '--limit-ceiling', '-1.5', '--sample-rate', '48000', '-o', 'out/master.wav', '--overwrite')
  Run $python @($audio, 'out/video.mp4', '--replace', 'out/master.wav', '--bitrate', '256k', '-o', ((Split-Path -Leaf $PSScriptRoot) + '.mp4'), '--overwrite')
  Run node @((Join-Path $render 'still.mjs'), $PSScriptRoot, '2.5', '--q', 'poster=1&nosubs=1', '--size', '1080x1920', '--out', 'out', '--prefix', 'poster_')
  Copy-Item -LiteralPath 'out/poster_2.5.jpg' -Destination 'poster.jpg'
} finally { Pop-Location }

