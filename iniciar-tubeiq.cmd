@echo off
rem Arranca TubeIQ con doble clic y abre el navegador.
rem Para cerrarlo, cierra esta ventana (o pulsa Ctrl+C).
title TubeIQ
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo No se encuentra Node.js. Instalalo desde https://nodejs.org y vuelve a intentarlo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias la primera vez...
  call npm install || (pause & exit /b 1)
)

rem Abre el navegador cuando el servidor ya este listo
start "" /min cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:3001"

echo TubeIQ arrancando en http://localhost:3001  (no cierres esta ventana)
call npx next dev -p 3001
pause
