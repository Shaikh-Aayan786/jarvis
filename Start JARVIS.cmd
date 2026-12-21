@echo off
title JARVIS - keep this window open
echo Starting the local AI...
start "" /min "%USERPROFILE%\Ollama\ollama.exe" serve
cd /d "%~dp0project-jarvis"
start "JARVIS online AI helper" /min node server\online.mjs
set PORT=5180
echo Starting JARVIS. Your browser will open in about half a minute.
echo Keep this window open while you use JARVIS. Close it to stop.
start "" /min cmd /c "timeout /t 30 /nobreak >nul & start http://localhost:5180"
call npm run dev
pause
