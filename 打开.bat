@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul 2>&1
title NexusRTL Copilot

set "NEXUS_ROOT=%~dp0"
set "NEXUS_PYTHON=python.exe"
set "PORT=8080"
set "PYTHONUTF8=1"

if not exist "%NEXUS_ROOT%scripts\launch.py" (
    echo [ERROR] Missing launcher script: "%NEXUS_ROOT%scripts\launch.py"
    goto failed
)

rem Prefer project virtual environment when present, fallback to python.exe or py -3.
if exist "%NEXUS_ROOT%.venv\Scripts\python.exe" set "NEXUS_PYTHON=%NEXUS_ROOT%.venv\Scripts\python.exe"
if exist "%NEXUS_ROOT%backend\.venv\Scripts\python.exe" set "NEXUS_PYTHON=%NEXUS_ROOT%backend\.venv\Scripts\python.exe"

"%NEXUS_PYTHON%" --version >nul 2>&1
if not errorlevel 1 (
    "%NEXUS_PYTHON%" -u "%NEXUS_ROOT%scripts\launch.py" %*
    if errorlevel 1 goto failed
    exit /b 0
)

where py.exe >nul 2>&1
if not errorlevel 1 (
    py.exe -3 -u "%NEXUS_ROOT%scripts\launch.py" %*
    if errorlevel 1 goto failed
    exit /b 0
)

echo [ERROR] Python 3.10+ is unavailable. Install Python from https://www.python.org and check "Add Python to PATH".
goto failed

:failed
if /i not "%~1"=="--check" pause
exit /b 1
