param([Parameter(Mandatory)][string]$Slug)
# Creates episodes/<date>-<slug> from the template engine and prints its path.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$name = (Get-Date -Format 'yyyy-MM-dd') + '-' + ($Slug.ToLower() -replace '[^a-z0-9-]', '-')
$dst = Join-Path $root "episodes\$name"
if (Test-Path -LiteralPath $dst) { throw "already exists: $dst" }
robocopy (Join-Path $root 'template') $dst /E /NFL /NDL /NJH /NJS | Out-Null
New-Item -ItemType Directory -Force (Join-Path $dst 'out\raw'), (Join-Path $dst 'voices') | Out-Null
$dst
