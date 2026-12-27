@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:4188/api/state').then(r=>r.json()).then(d=>process.exit(d.demo?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 goto open
start "Epistola Demo" /min node server.mjs --demo
timeout /t 2 /nobreak >nul
:open
start "" "http://127.0.0.1:4188/"

