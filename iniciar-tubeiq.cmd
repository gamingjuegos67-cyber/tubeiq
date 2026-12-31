@echo off
rem Arranca TubeIQ con doble clic y abre el navegador.
rem Para cerrarlo, cierra esta ventana (o pulsa Ctrl+C).
title TubeIQ
rem Busca el proyecto junto a este archivo; si lo copiaste a otro sitio
rem (por ejemplo, al escritorio), usa la carpeta del proyecto.
set "TUBEIQ_DIR=%~dp0"
if not exist "%TUBEIQ_DIR%package.json" set "TUBEIQ_DIR=D:\Documentos\GitHub\tubeiq\"
if not exist "%TUBEIQ_DIR%package.json" (
  echo No encuentro la carpeta de TubeIQ. Abre este archivo desde la carpeta del proyecto
  echo o cambia la ruta de TUBEIQ_DIR en este archivo.
  pause
  exit /b 1
)
cd /d "%TUBEIQ_DIR%"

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

rem Direccion de este PC en la red, para abrirlo desde el telefono
set "TUBEIQ_IP="
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address.IPAddress"`) do set "TUBEIQ_IP=%%i"

echo TubeIQ arrancando en http://localhost:3001  (no cierres esta ventana)
if defined TUBEIQ_IP echo En tu telefono, con la misma WiFi: http://%TUBEIQ_IP%:3001
echo.
call npx next dev -p 3001
pause
