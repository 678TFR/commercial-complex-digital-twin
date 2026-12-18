@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -Command "try { $page = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4181/' -TimeoutSec 2; if ($page.Content -match 'scene-panel' -and $page.Content -match 'viewport') { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4181/"
  exit /b 0
)
where npm.cmd >nul 2>&1
if errorlevel 1 goto missing_node
if not exist "node_modules\vite\bin\vite.js" call npm ci
if errorlevel 1 goto failed
if not exist "dist\index.html" call npm run build
if errorlevel 1 goto failed
call npm run preview -- --port 4181 --strictPort --open
if errorlevel 1 goto failed
exit /b 0

:missing_node
echo Node.js and npm are required to open the local preview.
pause
exit /b 1

:failed
echo Preview could not start. If the site is already running, open http://127.0.0.1:4181/
pause
exit /b 1
