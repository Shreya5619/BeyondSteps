@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\vite\bin\vite.js (
  call npm.cmd ci --no-fund --no-audit
  if errorlevel 1 exit /b 1
)
call npm.cmd run dev -- --open

