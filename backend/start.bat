@echo off
cd /d "D:\Project\NexusRTL\backend"
start "Backend" cmd /c "python main.py"
cd /d "D:\Project\NexusRTL\frontend"
start "Frontend" cmd /c "npm run dev"
echo Backend: http://localhost:8080
echo Frontend: http://localhost:5173
timeout /t 4 /nobreak >nul
start http://localhost:5173
pause