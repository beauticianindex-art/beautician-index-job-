@echo off
title BeauticianIndex Jobs - Local Server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8080 -OpenBrowser
pause
