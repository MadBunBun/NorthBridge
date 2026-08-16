# Weekly compatibility-data scrape, run locally instead of GitHub Actions.
#
# Why local: nanoreview.net's WAF Cloudflare-challenges GitHub Actions'
# shared runner IPs (confirmed - "Just a moment..." challenge page, not a
# normal block) but works fine from a regular home connection (confirmed via
# many successful curl/script runs during development). Running this on a
# schedule from the developer's own machine sidesteps that entirely, using
# the exact same scripts.
#
# Setup (one-time):
#   1. Copy .env.local.example to .env.local in this same folder, fill in
#      real SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. .env.local is
#      gitignored - never commit it.
#   2. Register a weekly Windows Scheduled Task pointing at this script
#      (see project memory / ask Claude to help set this up).
#
# Logs to logs/<date>.log in this folder so a run that happens unattended
# (PC on, nobody watching) still leaves a record to check afterward.

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Resolve-Path (Join-Path $scriptDir '..\..')
$envFile = Join-Path $scriptDir '.env.local'
$logDir = Join-Path $scriptDir 'logs'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing $envFile - copy .env.local.example to .env.local and fill in real values first."
    exit 1
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Length -eq 2) {
        [System.Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
    }
}

if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$logFile = Join-Path $logDir "$(Get-Date -Format 'yyyy-MM-dd_HHmmss').log"

Push-Location $repoRoot
try {
    "=== weekly scrape started $(Get-Date -Format o) ===" | Tee-Object -FilePath $logFile -Append
    node scripts/scrape/ontology.mjs 2>&1 | Tee-Object -FilePath $logFile -Append
    node scripts/scrape/benchmarks.mjs 2>&1 | Tee-Object -FilePath $logFile -Append
    "=== weekly scrape finished $(Get-Date -Format o) ===" | Tee-Object -FilePath $logFile -Append
} finally {
    Pop-Location
}
