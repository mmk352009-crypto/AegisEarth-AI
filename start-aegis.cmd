@echo off
setlocal
set "LOCAL_NODE=C:\Users\loshi\.gemini\antigravity\scratch\nodejs-runtime"
if exist "%LOCAL_NODE%\node.exe" (
  set "PATH=%LOCAL_NODE%;%PATH%"
)
cd /d "%~dp0"
echo Starting AegisEarth AI Command Center on http://127.0.0.1:3000 ...
call npm.cmd start
