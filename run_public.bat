@echo off
title Night Guard Web App (CONG KHAI)
echo ========================================================
echo        HE THONG QUAN LY GAC DEM HOC VIEN (CONG KHAI)
echo ========================================================
echo.
echo Dang khoi dong Web App tren tat ca cac dia chi IP (Cong 5000)...
cd /d E:\night-guard-manager\server
start "Night Guard Server" cmd /c "node index.js"

timeout /t 2 > nul
echo.
echo ========================================================
echo HE THONG DA SAN SANG TRUY CAP:
echo.
echo 1. Tren may tinh nay:
echo    http://localhost:5000
echo.
echo 2. Tu dien thoai / may tinh khac trong mang Wi-Fi:
echo    http://192.168.1.44:5000
echo.
echo Tai khoan Admin: admin / admin123
echo Tai khoan Hoc vien: ma hoc vien (vd: hv001) / mat khau: 123456
echo ========================================================
echo.
start http://localhost:5000
