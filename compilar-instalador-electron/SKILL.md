---
name: compilar-instalador-electron
description: Genera compilar_instalador.bat blindado (CRLF, UTF-8) para compilar instaladores NSIS .exe y latest.yml con electron-builder en 1 clic, detectando automáticamente si el proyecto requiere preparar runtime portable (Python/FFmpeg) o si es Electron puro. Alias: /compilador-electron, /generar-instalador
---

# /compilar-instalador-electron - Generador de `compilar_instalador.bat` (1 Clic)

Esta skill estandariza la creación de `compilar_instalador.bat` en cualquier proyecto **Electron** en Windows para compilar el instalador `.exe` (NSIS), `.blockmap` y `latest.yml` sin errores de consola ni olvidos de limpieza en `dist\`.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack Compatible:** Node.js + Electron + `electron-builder` en Windows.
- **Requisitos Previos:** `package.json` con script `build:win` (o `build`) llamando a `electron-builder --win`.
- **Reglas de Batch:** Saltos de línea obligatorios **CRLF (`\r\n`)**, `chcp 65001 >nul`, `cd /d "%~dp0"`, `call npm ...` y `pause` al final.

---

## 🛠️ Procedimiento de Generación

1. **Detectar si el proyecto usa runtime portable:**
   - Verificar si existe `preparar_runtime_portable.ps1` en la raíz del proyecto.
   - Si existe, incluir el paso previo `powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0preparar_runtime_portable.ps1"`.
   - Si no existe (Electron puro HTML/CSS/JS/Node), omitir ese paso y dejar una plantilla limpia en 2 pasos.

2. **Crear `compilar_instalador.bat`:**
   - Verificar `where node >nul 2>nul` antes de compilar.
   - Limpiar temporales previos en `dist\` (`dist\win-unpacked`, `dist\*.nsis.7z`, `dist\*__uninstaller.exe`) conservando instaladores anteriores si los hubiera.
   - Ejecutar `call npm run build:win` (si `build:win` no existe en `package.json`, usar `call npm run build`).
   - En caso de error (`if errorlevel 1`), mostrar mensaje claro y hacer `pause` antes de salir.
   - Si compila con éxito, abrir `dist\` automáticamente con `start "" explorer "dist"` y pausar.

3. **Asegurar CRLF (`\r\n`):**
   - Normalizar siempre los saltos de línea del `.bat` a `\r\n` tras escribir el archivo para evitar fallos de ejecución en `cmd.exe`.
