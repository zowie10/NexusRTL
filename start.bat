@echo off
echo Starting NexusRTL...
echo.

echo [1/2] Backend (port 8080)
start "Backend" cmd /k "cd /d D:\Project\NexusRTL\backend & python main.py"

echo [2/2] Frontend (port 5173)
start "Frontend" cmd /k "cd /d D:\Project\NexusRTL\frontend & npx vite --host 0.0.0.0 --port 5173"

echo.
timeout /t 4 /nobreak >nul
start http://localhost:5173
echo Done.
