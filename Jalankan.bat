@echo off
title Sakura Memory Garden v23
cd /d "%~dp0"
echo Menjalankan Sakura Memory Garden v23 di browser...
echo (Untuk membuka di HP pada WiFi sama, akses http://IP-PC-ANDA:5193/)
start "" "http://localhost:5193/index.html?v=23"
where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 5193 --bind 0.0.0.0
  goto end
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server 5193 --bind 0.0.0.0
  goto end
)
echo Python tidak ditemukan. Membuka index.html langsung...
start "" "%~dp0index.html"
:end
pause
