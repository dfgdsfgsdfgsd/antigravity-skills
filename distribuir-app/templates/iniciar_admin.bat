@echo off
chcp 65001 >nul
title Panel de Administracion - {{APP_NAME}}

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] No se encontro Node.js en el sistema.
  pause
  exit /b 1
)

echo ===================================================
echo   {{APP_NAME}} - PANEL DE ADMINISTRADOR LOCAL
echo ===================================================
echo.
echo Iniciando servidor local de firmas Ed25519 en http://127.0.0.1:49811 ...
echo Mantenga esta ventana abierta mientras emite licencias PRO.
echo.

start "" /B cmd /c "timeout /t 1 /nobreak >nul & start "" http://127.0.0.1:49811/"
node "%~dp0admin\admin_server.js"
if %errorlevel% neq 0 (
  echo.
  echo [ERROR] El servidor local se detuvo con errores.
  pause
)
