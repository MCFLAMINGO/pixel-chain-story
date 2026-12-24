@echo off
REM Pixel hold setup — double-click on Windows. One Earth only (f1d193…).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-hold.ps1"
if errorlevel 1 pause
