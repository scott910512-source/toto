# ============================================================
#  toto desktop store - run hidden + start at Windows sign-in.
#  Run again any time to UPDATE the server (safe to repeat).
#    -Remove : stop it and turn auto start off
#  Photos and .env are never touched. ASCII only (Windows PowerShell 5.1).
# ============================================================
param([switch]$Remove)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$win = $PSScriptRoot
$app = Split-Path $win -Parent
$raw = "https://raw.githubusercontent.com/scott910512-source/toto/claude/baby-care-firebase-app-QPyK0/desktop-store"
$bat = Join-Path $win "start-toto-store.bat"
$vbs = Join-Path $win "toto-hidden.vbs"
$log = Join-Path $app "toto-store.log"
$startup = [Environment]::GetFolderPath("Startup")
$link = Join-Path $startup "toto-photo-store.lnk"
$sh = New-Object -ComObject WScript.Shell

$port = 8787
if (-not (Test-Path (Join-Path $app ".env"))) { Write-Host "[toto] .env not found in $app" -ForegroundColor Red; exit 1 }
$m = Select-String -Path (Join-Path $app ".env") -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -Last 1
if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }

# 1) download everything first, then swap in - a broken download changes nothing
if (-not $Remove) {
  $files = "server.mjs", "backup.mjs", "windows/start-toto-store.bat", "windows/toto-hidden.vbs"
  foreach ($f in $files) { Invoke-WebRequest "$raw/$f" -OutFile (Join-Path $app "$f.new") -UseBasicParsing }
}

# 2) stop the old one: first the restart loop, then the server itself
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -like "*start-toto-store.bat*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$old = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($id in $old) {
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($p -and $p.ProcessName -eq "node") { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
Start-Sleep 2
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host "[toto] Port $port is still in use. Open PowerShell as ADMINISTRATOR and run this again." -ForegroundColor Red
  exit 1
}

# 3) auto start: drop old shortcuts to the .bat (they would start it twice)
Get-ChildItem $startup -Filter *.lnk | Where-Object {
  $s = $sh.CreateShortcut($_.FullName)
  "$($s.TargetPath) $($s.Arguments)" -match "start-toto-store\.bat|toto-hidden\.vbs"
} | Remove-Item -Force
if ($Remove) { Write-Host "[toto] stopped. auto start is OFF." -ForegroundColor Yellow; exit 0 }

foreach ($f in $files) { Move-Item (Join-Path $app "$f.new") (Join-Path $app $f) -Force }
$wscript = Join-Path $env:SystemRoot "System32\wscript.exe"
$s = $sh.CreateShortcut($link)
$s.TargetPath = $wscript
$s.Arguments = '"' + $vbs + '"'
$s.WorkingDirectory = $win
$s.Save()

# 4) start hidden and check
Start-Process $wscript -ArgumentList ('"' + $vbs + '"')
$h = $null
for ($i = 0; $i -lt 15 -and -not $h; $i++) {
  Start-Sleep 2
  try { $h = Invoke-RestMethod "http://127.0.0.1:$port/health" -TimeoutSec 3 } catch { }
}
if ($h) {
  Write-Host "[toto] OK - version $($h.version). Running with no window. Starts by itself at sign-in." -ForegroundColor Green
} else {
  Write-Host "[toto] No answer yet. Last lines of ${log}:" -ForegroundColor Red
  if (Test-Path $log) { Get-Content $log -Tail 15 }
  exit 1
}
