@echo off
setlocal
title SaffronClipper Setup
echo.
echo   Starting SaffronClipper setup (internet connection required)...
echo   This script downloads and runs install.ps1. Open in Notepad to inspect.
echo.
set "F=%~dp0install.ps1"
if exist "%F%" goto :run
set "U=https://raw.githubusercontent.com/saffronstudio-dev/saffronclipper/main/install.ps1"
set "F=%TEMP%\saffronclipper-install.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing '%U%' -OutFile (Join-Path $env:TEMP 'saffronclipper-install.ps1') } catch { Write-Host ('Download failed: ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 goto :fail
:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%F%"
goto :end
:fail
echo.
echo   Could not download the installer. Please check your internet connection and try again.
:end
echo.
pause
