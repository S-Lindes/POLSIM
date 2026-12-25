@echo off
rem Arranca POLSIM en local y lo abre en el navegador (doble clic).
title POLSIM - no cierres esta ventana mientras juegas
cd /d "%~dp0"
set "URL=http://localhost:5173/"

rem Si ya esta en marcha, solo se abre el navegador
curl.exe -s -o nul --max-time 3 "%URL%"
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)

if not exist "node_modules" call npm install
echo Arrancando POLSIM. Para apagarlo, cierra esta ventana.
call npm run dev -- --open --strictPort
echo.
echo El servidor se ha parado. Si hay un error, esta justo encima.
pause
