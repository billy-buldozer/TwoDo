$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot

# Detect local Wi-Fi / LAN IPv4 address for iPhone preview
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object {
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*' -and
    $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback|Virtual'
  } |
  Sort-Object -Property InterfaceMetric |
  Select-Object -First 1 -ExpandProperty IPAddress)

if (-not $lanIp) { $lanIp = 'localhost' }
$previewUrl = "http://${lanIp}:5173"

Write-Host ""
Write-Host "====================================================" -ForegroundColor Magenta
Write-Host "  TwoDo - Podglad na zywo (Komputer + iPhone Safari)" -ForegroundColor Magenta
Write-Host "====================================================" -ForegroundColor Magenta
Write-Host "  Komputer : http://localhost:5173" -ForegroundColor Cyan
Write-Host "  iPhone   : $previewUrl" -ForegroundColor Green
Write-Host "  (Upewnij sie, ze iPhone i PC sa w tej samej sieci Wi-Fi)" -ForegroundColor DarkGray
Write-Host "  Na iPhonie: Safari -> Udostepnij -> Dodaj do ekranu poczatkowego" -ForegroundColor Yellow
Write-Host ""

# Start Backend (FastAPI) in separate window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8001"

# Start Frontend (Vite PWA) in current window
Set-Location "$Root\frontend"
npm.cmd run dev -- --host 0.0.0.0
