@echo off
title Night Guard Manager Launcher
echo ========================================================
echo        KHOI DONG HE THONG QUAN LY GAC DEM HOC VIEN
echo ========================================================
echo.
echo Dang khoi dong Backend (Cong 5000)...
start "Night Guard Server" cmd /c "cd /d E:\night-guard-manager\server && node index.js"

echo Dang khoi dong Giao dien Frontend (Cong 3000)...
start "Night Guard Client" cmd /c "cd /d E:\night-guard-manager\client && npm run dev"

timeout /t 3 > nul
echo.
echo He thong da san sang!
echo Dang mo trinh duyet den: http://localhost:3000
start http://localhost:3000
