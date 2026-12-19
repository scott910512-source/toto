@echo off
REM ============================================================
REM  toto desktop store - run WITHOUT Docker (Windows + Node.js)
REM  Needs Node.js 20.6+ (LTS) and desktop-store\.env
REM  Guide: docs folder (mini PC migration doc)
REM ============================================================
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul || (echo [toto] Node.js is not installed. https://nodejs.org & pause & exit /b 1)
if not exist ".env" (echo [toto] .env not found in %CD% & pause & exit /b 1)
title toto photo store (port 8787) - do not close
:loop
node --env-file=.env server.mjs
echo [toto] server stopped - restarting in 5 seconds...
timeout /t 5 /nobreak >nul
goto loop
