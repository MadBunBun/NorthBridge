# Weekly compatibility-data scrape

Runs `ontology.mjs` and `benchmarks.mjs` to refresh CPU/GPU compatibility and
benchmark data in Supabase.

## Why this runs on a real PC, not CI

`benchmarks.mjs` scrapes nanoreview.net. Its WAF Cloudflare-challenges
requests from datacenter/cloud IPs — confirmed against GitHub Actions'
shared runners ("Just a moment..." challenge page, not a normal block).
It works fine from a regular residential/office internet connection.

That means this **cannot** run on GitHub Actions, Vercel, or any other
cloud host as-is. It has to run from a machine on a normal ISP connection,
kept on and scheduled locally. This README covers setting that up on a
client's PC.

## One-time setup on the client PC

1. **Install Node.js** (LTS, v20+) from https://nodejs.org if not already
   present. Verify with `node -v` in PowerShell.

2. **Get the repo onto the machine.**
   ```powershell
   git clone <repo-url> C:\NorthBridge
   cd C:\NorthBridge\northbridge
   npm install
   ```
   (Pick whatever folder makes sense on their machine — just note the path,
   you'll need it for step 4.)

3. **Create `.env.local` in this folder** (`scripts/scrape/`), based on
   `.env.local.example`:
   ```powershell
   cd scripts\scrape
   copy .env.local.example .env.local
   ```
   Edit `.env.local` and fill in the real values:
   ```
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service role key>
   ```
   Both come from the Supabase dashboard → Settings → API on the project
   this client's app uses. **The service role key bypasses all Row Level
   Security** — treat it like a root password. `.env.local` is gitignored,
   so it stays on this machine only; never commit it, never send it over
   chat/email in plaintext.

4. **Register the weekly Scheduled Task.** Run this once in PowerShell
   (adjust `$scriptPath` to wherever the repo actually lives on that PC,
   and pick whatever day/time works for them — Sunday 3 AM is just a
   starting point):
   ```powershell
   $scriptPath = "C:\NorthBridge\northbridge\scripts\scrape\run-weekly.ps1"
   $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`""
   $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3:00AM
   $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd -ExecutionTimeLimit (New-TimeSpan -Hours 1)
   Register-ScheduledTask -TaskName "NorthBridge Weekly Scrape" -Action $action -Trigger $trigger -Settings $settings -Description "Weekly compatibility-data scrape (ontology.mjs + benchmarks.mjs) - run locally since nanoreview.net blocks cloud IPs."
   ```
   The PC needs to be on (or wake on schedule) at the trigger time for the
   task to fire — it will not run while the machine is fully off. `-StartWhenAvailable`
   makes it catch up shortly after boot if it was missed.

## Running it manually / testing

From `scripts/scrape/`, or the repo root via the npm scripts:
```powershell
.\run-weekly.ps1
# or, to run one script at a time:
npm run scrape:ontology
npm run scrape:benchmarks
```
`run-weekly.ps1` loads `.env.local` itself — no need to set env vars by
hand. It logs to `scripts/scrape/logs/<timestamp>.log` so an unattended
run leaves a record to check afterward.

## Changing the schedule later

```powershell
Set-ScheduledTask -TaskName "NorthBridge Weekly Scrape" `
  -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Wednesday -At 6:00AM)
```
Or open Task Scheduler (`taskschd.msc`) → find "NorthBridge Weekly Scrape"
→ Triggers tab → Edit.

## Troubleshooting

- **Task Scheduler shows the task ran but nothing changed**: check
  `scripts/scrape/logs/` for that run's log file — both scripts log what
  they fetched, how many entries they parsed, and how many were
  updated/unmatched.
- **"Missing .env.local" error**: the file has to be in `scripts/scrape/`
  specifically, next to `.env.local.example` — not the repo root or
  `scripts/`.
- **nanoreview.net still gets challenged**: means that PC's IP is also
  getting flagged (e.g. it's on a VPN, a hosting provider, or a network
  with a bad reputation). Try from a different connection.
