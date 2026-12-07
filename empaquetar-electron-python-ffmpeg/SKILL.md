---
name: empaquetar-electron-python-ffmpeg
description: Prepara aplicaciones Electron que ejecutan scripts Python y FFmpeg para distribución en instaladores .exe sin dependencias externas, migrando rutas fuera de app.asar (userData/extraResources), embebiendo Python 3.12 + FFmpeg portables e incluyendo ícono .ico y chequeo de arranque. Alias: /runtime-portable-electron
---

# /empaquetar-electron-python-ffmpeg - Runtime Portable y Rutas ASAR-Safe para Instaladores Electron

Esta skill se activa con `/empaquetar-electron-python-ffmpeg` o `/runtime-portable-electron`. Resuelve el salto crítico entre ejecutar una app Electron híbrida (`Node.js + Python + FFmpeg`) en desarrollo (`npm start`) y compilar un instalador NSIS `.exe` que funcione **en cualquier Windows limpio sin instalar Python ni FFmpeg**.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron (electron-builder ASAR) + Python 3.12 Embeddable + FFmpeg/FFprobe`
- **Requisitos previos en máquina de compilación:**
  - Node.js 18+ y `electron-builder`
  - PowerShell 5.1+ con acceso a internet (para descargar Python Embeddable + ruedas pip) y `ffmpeg.exe` / `ffprobe.exe` estáticos.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Comprobar si el proyecto mezcla Electron con subprocesos Python/FFmpeg:

```powershell
Test-Path "package.json"; Select-String -Path "main.js" -Pattern "python|ffmpeg|__dirname"
```

- *Si el proyecto es Electron puro JS sin binarios externos:* omitir el runtime Python/FFmpeg y aplicar únicamente la separación `userData` vs `app.asar`.

---

## 🛠️ Procedimiento de Implementación en 4 Pasos

### Paso 1: Desacoplar Rutas Escribibles y `extraResources` en `main.js`

En builds empaquetados (`app.isPackaged === true`), `__dirname` vive dentro de `app.asar` (solo lectura) bajo `Program Files`:

```javascript
const IS_PACKAGED = app.isPackaged;
const BASE_DIR = __dirname;
const WRITABLE_BASE_DIR = IS_PACKAGED ? app.getPath('userData') : BASE_DIR;
const SERVICES_DIR = IS_PACKAGED ? path.join(process.resourcesPath, 'services') : path.join(BASE_DIR, 'services');
const BUFFER_DIR = path.join(WRITABLE_BASE_DIR, 'buffer');
const EXPORTS_DIR = IS_PACKAGED ? path.join(app.getPath('videos') || app.getPath('userData'), 'MiApp') : path.join(BASE_DIR, 'exports');
const ENV_FILE_PATH = path.join(WRITABLE_BASE_DIR, '.env');
```

- Resolver ejecutables portables priorizando `process.resourcesPath` (`python/python.exe`, `bin/ffmpeg.exe`, `bin/ffprobe.exe`) con respaldo automático al `PATH` del sistema.
- Anteponer `path.dirname(FFMPEG_BIN)` a `process.env.PATH` y fijar `PYTHONIOENCODING=utf-8` / `PYTHONUTF8=1` para que los scripts Python encuentren FFmpeg embebido y emitan JSON UTF-8 limpio.
- Evitar `execSync("ffmpeg ...")` con strings interpolados; usar siempre `execFileSync(FFMPEG_BIN, [...])` para soportar rutas con espacios.

---

### Paso 2: Runtime Portable en `resources/` (`preparar_runtime_portable.ps1`)

1. Crear `requirements_runtime.txt` únicamente con las dependencias reales del proyecto (evita arrastrar GBs del Python global).
2. En `preparar_runtime_portable.ps1`:
   - Copiar `ffmpeg.exe` y `ffprobe.exe` (build *Essentials* estático) a `resources/bin/`.
   - Descargar `python-3.12.8-embed-amd64.zip` en `resources/python/`, descomentar `import site` en `python312._pth`, instalar `get-pip.py` y ejecutar `python.exe -m pip install --no-cache-dir -r requirements_runtime.txt`.
   - **DLLs Visual C++ Runtime (anti-fallo Whisper/Torch/ONNX en PCs limpias):** Python Embeddable y librerías nativas (`ctranslate2`, `onnxruntime`, `faster-whisper`) fallan silenciosamente en Windows sin Visual C++ Redistributable si faltan `msvcp140.dll`, `msvcp140_1.dll` y `concrt140.dll`. Copiarlas a `resources/python/` (y junto a `ctranslate2`/`onnxruntime/capi` si corresponde) y registrar `os.add_dll_directory(...)` al iniciar los scripts `.py`.
   - **Modelos IA Offline (`resources/models/`):** si usás Whisper (`faster-whisper`), descargar e incluir el modelo base (`whisper-tiny` ~78 MB) en `resources/models/` y forzar `HF_HUB_OFFLINE=1` / `local_files_only=True` en primera carga para no depender de descarga en HuggingFace en PCs nuevas o bloqueadas.
3. Ignorar `resources/bin/`, `resources/python/` y `resources/models/` en `.gitignore` para no romper el límite de 100 MB de GitHub, y encadenar el script dentro de `compilar_instalador.bat` antes de `npm run build:win`.
4. **Conservar builds previos en `compilar_instalador.bat`:** antes de `npm run build:win`, eliminar únicamente `dist\win-unpacked`, `dist\*.nsis.7z` y `dist\*__uninstaller.exe` (evitar `rmdir /s /q "dist"` para no borrar los `.exe` y `.blockmap` de versiones anteriores).

---

### Paso 3: Configurar `package.json` (`extraResources`, Ícono y OTA)

1. Incluir `services`, `resources/bin` (`to: "bin"`), `resources/python` (`to: "python"`) y `resources/models` (`to: "models"`) en `build.extraResources`.
2. Generar ícono multi-resolución `build/icon.ico` (y `renderer/icon.png` para la ventana) y configurar `win.icon`, `nsis.installerIcon` y `nsis.uninstallerIcon` (con `!build/icon.ico` y `!renderer/icon.png` si `.gitignore` bloquea `build/` o `*.png`).
3. Verificar que `build.publish.repo` coincida exactamente con el repositorio GitHub donde se subirán los Releases OTA.
4. **TLS de FFmpeg en Windows limpio / Windows Sandbox (`--enable-gnutls`):** FFmpeg 9+ compilado con GnuTLS valida certificados contra Windows CryptoAPI (que en Windows Sandbox o Windows sin actualizar carece de raíces como `GTS Root R1/R4`), mientras su demuxer `hls` **descarta `-ca_file` y `-tls_verify` al pedir segmentos hijos (`.ts`/`.m4s`)**. Para flujos HLS `https://`, pasar las URLs por un proxy HTTP local en `127.0.0.1` dentro de Node/Electron (`stream_proxy.js` usando `https.Agent` + `tls.rootCertificates`/`certifi`), incluyendo la extensión real en la ruta (`/stream-proxy/<sid>/<id>/media.ts` o `.m3u8`) por `-extension_picky`.

---

### Paso 4: Chequeo de Arranque (`verifyRuntimeEnvironment`)

Al iniciar la ventana (`app.whenReady()`), ejecutar una validación rápida no bloqueante (`ffmpeg -version`, `ffprobe -version`, `python -c "import ..."`) y mostrar `dialog.showMessageBox` claro solo si algún binario falta.

---

## 🛡️ Protocolo Anti-Regresión y Pruebas en Entorno Limpio

1. **Prueba aislada sin `PATH`:** probar `resources\python\python.exe` y `resources\bin\ffmpeg.exe` vaciando temporalmente el `PATH` del entorno para garantizar cero dependencia oculta de la PC del desarrollador.
2. **Validación en Windows Sandbox (PC 100% limpia):**
   - Habilitar virtualización en BIOS (`SVM Mode` en AMD / `VT-x` en Intel) para poder activar *Espacio aislado de Windows*.
   - Si el adaptador virtual del Sandbox conecta sin DNS, asignar DNS rápidos antes de probar: `powershell -Command "Get-NetAdapter | Set-DnsClientServerAddress -ServerAddresses ('8.8.8.8','1.1.1.1')"`.
   - **Cerrar Windows Sandbox antes de compilar con `electron-builder`:** Sandbox reserva varios GB de RAM; compilar con poca RAM libre (`< 3 GB`) dispara el timeout fijo de 4 minutos de `makensis.exe` en `electron-builder`. Si ya se generó `dist\win-unpacked`, se puede relanzar solo el instalador con `npx electron-builder --win --prepackaged dist\win-unpacked`.
3. **Validación de `compilar_instalador.bat`:** confirmar codificación UTF-8 sin BOM, saltos de línea CRLF (`\r\n`) y limpieza selectiva de `dist\` (solo `win-unpacked` y temporales `.nsis.7z` / `__uninstaller.exe`, conservando versiones `.exe` previas).
