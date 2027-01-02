@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 需要 Node.js 24 或更高版本。请先安装：https://nodejs.org/
  pause
  exit /b 1
)
node "%~dp0scripts\launcher\launch.mjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
