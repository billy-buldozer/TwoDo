@echo off
title TwoDo Server (Port 8001)
cd /d "%~dp0backend"
echo.
echo ============================================================
echo   TwoDo uruchomione!
echo   Lokalnie: http://127.0.0.1:8001
echo   Tailscale Serve: https://^<twoj-host^>.ts.net:8443
echo.
echo   Nie zamykaj tego okna podczas pracy serwera.
echo ============================================================
echo.
".venv\Scripts\uvicorn.exe" app.main:app --reload --host 127.0.0.1 --port 8001
pause
