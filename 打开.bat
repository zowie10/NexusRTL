@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "NEXUS_ROOT=%~dp0"
set "NEXUS_PYTHON=python.exe"
set "PORT=8080"

echo NexusRTL Copilot
echo Project: "%NEXUS_ROOT%"
echo.

if not exist "%NEXUS_ROOT%backend\main.py" goto missing_project
if not exist "%NEXUS_ROOT%frontend\package.json" goto missing_project

rem Prefer this project's virtual environment when present.
if exist "%NEXUS_ROOT%.venv\Scripts\python.exe" set "NEXUS_PYTHON=%NEXUS_ROOT%.venv\Scripts\python.exe"
if exist "%NEXUS_ROOT%backend\.venv\Scripts\python.exe" set "NEXUS_PYTHON=%NEXUS_ROOT%backend\.venv\Scripts\python.exe"
"%NEXUS_PYTHON%" --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is unavailable. Install Python 3.10+ and enable PATH.
    goto failed
)
where node.exe >nul 2>&1
if errorlevel 1 goto missing_node
where npm.cmd >nul 2>&1
if errorlevel 1 goto missing_node

"%NEXUS_PYTHON%" -c "import fastapi, uvicorn, openai, pydantic, matplotlib; assert hasattr(pydantic, 'model_validator'), 'Pydantic v2 is required'"
if errorlevel 1 (
    echo [ERROR] Backend dependencies are missing or incompatible. Run:
    echo   "%NEXUS_PYTHON%" -m pip install -r "%NEXUS_ROOT%backend\requirements.txt"
    goto failed
)
if not exist "%NEXUS_ROOT%frontend\node_modules\vite\bin\vite.js" (
    echo [ERROR] Frontend dependencies are missing. Run:
    echo   npm.cmd --prefix "%NEXUS_ROOT%frontend" ci
    goto failed
)

rem Check-only mode does not start servers or open a browser.
if /i "%~1"=="--check" (
    echo [OK] Paths, runtimes and dependencies are available.
    exit /b 0
)

echo [1/2] Starting backend: http://127.0.0.1:8080
start "NexusRTL Backend" /D "%NEXUS_ROOT%backend" cmd.exe /d /k ""%NEXUS_PYTHON%" main.py"
echo [2/2] Starting frontend: http://localhost:5173
start "NexusRTL Frontend" /D "%NEXUS_ROOT%frontend" cmd.exe /d /k "npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort"

echo Waiting for both services...
powershell.exe -NoProfile -Command "$deadline = (Get-Date).AddSeconds(30); while ((Get-Date) -lt $deadline) { try { $health = Invoke-RestMethod 'http://127.0.0.1:8080/api/health' -TimeoutSec 2; $page = Invoke-WebRequest 'http://127.0.0.1:5173' -UseBasicParsing -TimeoutSec 2; if ($page.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
    echo [ERROR] Services were not ready within 30 seconds.
    echo Check the Backend and Frontend windows for dependency or port errors.
    goto failed
)
start "" "http://localhost:5173"
echo Ready. Close the Backend and Frontend windows to stop NexusRTL.
exit /b 0

:missing_project
echo [ERROR] Keep this launcher in the NexusRTL project root.
goto failed

:missing_node
echo [ERROR] Node.js or npm is unavailable. Install a current Node.js LTS release.
goto failed

:failed
if /i not "%~1"=="--check" pause
exit /b 1
