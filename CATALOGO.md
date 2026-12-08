# 📚 Catálogo Maestro de Skills de Antigravity

> **Repositorio de respaldo:** [github.com/dfgdsfgsdfgsd/antigravity-skills](https://github.com/dfgdsfgsdfgsd/antigravity-skills)  
> **Consulta rápida:** `/catalogo` o por tema (`/catalogo electron`, `/catalogo reels`, `/catalogo git`, `/catalogo audio`, `/catalogo pdf`)

---

## 🗂️ Índice por Categorías

1. [🐙 Control de Versiones & Git](#1--control-de-versiones--git)
2. [⚡ Electron, Empaquetado & Licencias](#2--electron-empaquetado--licencias)
3. [🎬 Video, Reels 9:16, Streaming & Audio](#3--video-reels-916-streaming--audio)
4. [🚀 Servidores, Lanzadores & GUI](#4--servidores-lanzadores--gui)
5. [📄 PDF, OCR & Sincronización en la Nube](#5--pdf-ocr--sincronización-en-la-nube)
6. [🔍 Diagnóstico, Rendimiento & Disco](#6--diagnóstico-rendimiento--disco)
7. [🧠 Meta-Skills & Documentación](#7--meta-skills--documentación)

---

## 1. 🐙 Control de Versiones & Git

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/iniciar`** | `/init` | Inicializa Git en el proyecto (`main`, `.gitignore` inteligente, commit inicial). |
| **`/guardar`** | `/save` | Guarda todos los cambios locales pendientes (`git add .` + `git commit`). |
| **`/subir`** | `/push` | Sube los commits locales de la rama actual a GitHub (`git push`). |
| **`/bajar`** | `/pull` | Descarga las novedades de GitHub a tu máquina (`git pull`). |
| **`/sincronizar`** | `/sync` | Sincronización completa en 1 paso: baja con rebase, guarda y sube con push. |
| **`/rama`** | `/branch` | Crea una nueva rama y cambia a ella (`git checkout -b <nombre>`). |
| **`/deshacer`** | `/rollback`, `/volver`, `/restaurar` | Descarta cambios o restaura el proyecto a cualquier commit o versión limpia previa. |
| **`/estado`** | `/status` | Radiografía rápida de Git: rama activa, archivos modificados y estado remoto. |
| **`/git-arbol`** | `/git-tree` | Genera el grafo de commits en `ARBOL_GIT.txt` y activa hooks de auto-actualización. |
| **`/radar`** | `/actualizar-proyectos`, `/pendientes` | Escanea todos los proyectos en disco, avisa cambios sin subir y gestiona recordatorios. |

---

## 2. ⚡ Electron, Empaquetado & Licencias

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/auto-reload-electron`** | `/electron-reload`, `/hot-reload-electron` | Hot reload instantáneo de interfaz y auto-reinicio de proceso en Electron sin librerías pesadas. |
| **`/blindar-electron`** | `/electron-blindado`, `/anti-eaddrinuse` | Blindaje contra colisiones de puerto (`EADDRINUSE`), procesos zombis FFmpeg/Python y `SingleInstanceLock`. |
| **`/menu-contextual-electron`** | `/clic-derecho-electron` | Menú contextual nativo de Windows (clic derecho Pegar, Copiar, Cortar, Deshacer, Seleccionar todo). |
| **`/estado-vivo-electron`** | `/recuperar-stream` | Recuperación de streams HLS tras recargas, purga segura de `<video>`, scrubber 60 FPS y `userData`. |
| **`/empaquetar-electron-python-ffmpeg`** | `/runtime-portable-electron` | Empaqueta Python 3.12 + FFmpeg portables fuera de `app.asar` para instaladores `.exe` sin dependencias. |
| **`/distribuir-app`** | `/distribucion`, `/monetizar` | Suite modular de distribución: Telemetría a Google Sheets ($0), Freemium, Kill Switch y Licencias PRO. |
| **`/ota-telemetria-electron`** | `/actualizaciones-ota`, `/fleet-telemetry` | Telemetría de flota con Machine ID anónimo y auto-actualizaciones OTA con `electron-updater`. |
| **`/ota-dual-repo`** | `/ota-repo-privado` | Actualizaciones OTA ($0) separando código fuente privado y repositorio público de Releases. |
| **`/kill-switch-electron`** | `/desactivar-remoto`, `/licencia-remota` | Desactivación remota, versión mínima y bloqueo selectivo por Machine ID vía GitHub Gist. |
| **`/licencias-serial-sha256`** | `/blindar-licencia-electron` | Serial profesional `TWRS-XXXX-XXXX-XXXX`, listas PRO/bloqueo con SHA-256 y bloqueo DevTools/ASAR. |
| **`/proteger-freemium-electron`** | `/blindar-freemium` | Protección anti-bypass (`setContentProtection`, topes diarios, lease PRO en RAM, vencimiento mensual). |
| **`/telemetria-freemium-dia1`** | `/bienvenida-freemium` | Paquete de bienvenida Día 1 (24h ampliadas sin marca) pasando a cuotas base Día 2+ con resumen en Sheets. |
| **`/manual-visual`** | `/manual-con-capturas` | Genera Manual de Usuario (`.md` y `.docx`) con capturas reales de Electron anotadas con Pillow. |

---

## 3. 🎬 Video, Reels 9:16, Streaming & Audio

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/estilos-subtitulos-reels`** | `/estilos-reels` | 8 estilos de Títulos (Hook) + 8 estilos de Subtítulos (1 palabra zoom, 1-2/3 palabras, karaoke `\kf`, 5 palabras) DOM + ASS/PIL. |
| **`/overlay-reels-ass`** | `/exportar-reels-fiel` | Renderizado `9:16` fiel al simulador DOM con Pillow RGBA (emojis a color), ASS sin solapes y paneo anti-error `-22`. |
| **`/layout-reels`** | `/plantillas-reels`, `/diseno-reels` | Conmutación de plantillas `9:16` (Clásico, Textos Arriba, Doble Video) sincronizada entre DOM y FFmpeg. |
| **`/suite-reels`** | `/suite-reels-ia`, `/unificar-reels` | Suite completa de Reels/podcasts: Whisper/Gemini, Jump Cuts y editor visual `9:16` sobre FastAPI. |
| **`/subtitulos-ia-contexto`** | `/whisper-gemini-clips` | Cola única Whisper con caché, aislamiento anti-mezcla entre clips y copys virales con Gemini. |
| **`/clipping-en-vivo`** | `/subiclip-live`, `/clip-caliente` | Clipping en caliente (`F9`) de streams en directo con reencuadre `9:16` y Face Tracking. |
| **`/buffer-rodante-hls`** | `/hls-rodante`, `/stream-sincronizado` | Streaming local en buffer rodante HLS con FFmpeg para sync 0ms y recorte de clips en 0.2s. |
| **`/hls-sin-cortes`** | `/anti-freezing-hls`, `/streaming-sin-cortes` | Blindaje HLS en vivo (escritura atómica `temp_file`, keyframes alineados) contra congelamientos. |
| **`/conmutar-clip-live`** | `/clip-a-live`, `/hls-mp4-switch` | Conmutación limpia sin pantallas negras entre MP4 local y HLS en vivo sobre el mismo `<video>`. |
| **`/reproductores-sincronizados`** | `/dual-player-sync`, `/camara-autonoma` | Sincronización dual de reproductores HTML5 sin saltos (`playbackRate` Zero Seeks) + Steadicam 60 FPS. |
| **`/paneo-dinamico`** | `/camara-manual`, `/paneo-camara` | Grabación y replay 60 FPS de trayectoria de encuadre manual (Modo Camarógrafo) + FFmpeg. |
| **`/sincronizar-encuadre`** | `/paneo-exacto` | Sincronización de encuadre manual a nivel de fotograma entre HLS, visor DOM y FFmpeg vía RDP + `norm_x`. |
| **`/cortar-silencios`** | `/jump-cuts`, `/auto-silence` | Detección y corte automático de silencios con FFmpeg mediante auto-calibración adaptativa. |
| **`/extraer-fotogramas`** | `/fotogramas`, `/extractor-video` | Extracción masiva de fotogramas sin pérdida con FFmpeg y FastAPI (intervalos, escenas, galería). |
| **`/editor-video-go`** | `/video-go`, `/motor-video-go` | Motor de edición de video en Go (Golang) con FFmpeg, worker pool concurrente y API REST. |
| **`/espectro-audio`** | `/visualizador-audio`, `/matriz-led-audio` | Visualizadores de audio en tiempo real (FFT, Onda Podcast, Matriz LED 48 bandas, VFD, Oscilógrafo). |
| **`/transmitir-audio`** | `/audio-pc`, `/soundcast` | Transmite audio de PC a celular por WiFi (WASAPI + WebSockets); variantes nativas `/soundcast-go` y `/soundcast-android`. |
| **`/auto-reconexion`** | `/reconectar-stream`, `/reconnect-ws` | Patrones de auto-reconexión y tolerancia Wi-Fi para streaming y WebSockets en tiempo real. |
| **`/zoom-video-scroll`** | `/zoom-video`, `/zoom-scroll` | Zoom focal con rueda del ratón y paneo por arrastre optimizado para GPUs integradas. |
| **`/anti-estela`** | `/anti-ghosting` | Elimina estelas fantasma y tearing en animaciones DOM Chromium mediante capas GPU (`translateZ`). |

---

## 4. 🚀 Servidores, Lanzadores & GUI

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/lanzador`** | `/run`, `/arrancar` | Detecta el stack (Node, Vite, Next, Flask, FastAPI, Streamlit) y genera `iniciar.bat` con apertura automática. |
| **`/lanzador-blindado`** | `/bat-blindado`, `/anti-cierre-bat` | Audita y repara `.bat` en Windows (CRLF `\r\n`, UTF-8, navegador no-bloqueante, anti-cierre). |
| **`/verificar-lanzador`** | `/chequear-lanzador`, `/audit-lanzador` | Audita lanzadores existentes (`.bat`/`.sh`) y corrige apertura del navegador. |
| **`/tutor-lanzador`** | `/aprender-lanzador`, `/tutor-run` | Genera `iniciar_tutor.bat` didáctico para aprender comandos de consola paso a paso. |
| **`/clonar-repo`** | `/clonar`, `/clone-run` | Clona cualquier repo de GitHub, detecta su stack y genera `iniciar.bat` de 1 clic. |
| **`/gui-dual`** | `/interfaz-dual` | Convierte scripts de Python en suites visuales con arquitectura dual (Flask + PyWebView). |
| **`/ventana-flotante`** | `/flotante` | Paneles y ventanas flotantes arrastrables y acoplables a márgenes con `localStorage`. |
| **`/alias-stream`** | `/stream-alias`, `/url-amigable` | Gestión de streams en vivo con alias amigables, modal 0ms y auto-detección de portapapeles. |
| **`/reparar-downloader`** | `/fix-ytdlp` | Diagnostica y repara apps Next.js/Turbopack con `yt-dlp`/`youtube-dl-exec` y `pnpm`. |

---

## 5. 📄 PDF, OCR & Sincronización en la Nube

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/cortar-pdf`** | `/dividir-pdf`, `/pdf-splitter` | App visual para cortar, dividir y extraer páginas PDF con CustomTkinter, PyMuPDF y Pillow. |
| **`/pdf-a-docx-ocr`** | `/pdf-ocr`, `/ocr-pdf` | Conversor PDF a Word (DOCX) con OCR nativo de Windows (`Windows.Media.Ocr`) y modo híbrido. |
| **`/rclone-drive`** | `/rclone-gdrive`, `/google-drive-sync` | Sincronización diferencial y gestión multi-cuenta de Google Drive sin cliente oficial vía `rclone`. |
| **`/sync-gui`** | `/sincronizador-gui`, `/sincronizador` | Sincronizador gráfico de carpetas y discos para Windows en C# WinForms con panel dual. |

---

## 6. 🔍 Diagnóstico, Rendimiento & Disco

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/que-hace`** | `/explicar` | Analiza cualquier proyecto, explica su funcionamiento y genera `QUE_HACE.txt`. |
| **`/arbol`** | `/tree` | Genera un diagrama de árbol limpio del proyecto en `ESTRUCTURA_PROYECTO.txt`. |
| **`/proponer-mejoras`** | `/mejoras`, `/auditar-mejoras` | Audita un proyecto y propone mejoras de alto impacto en UX, rendimiento y resiliencia. |
| **`/anti-regresion`** | — | Protocolo de seguridad para evitar regresiones y bucles infinitos durante refactorizaciones. |
| **`/limitar-cpu`** | `/eco-cpu`, `/control-nucleos` | Limita consumo de CPU en Whisper/PyTorch/FFmpeg para evitar saturación al 100%. |
| **`/copiar-proyecto`** | `/copiar` | Copia proyectos entre discos mostrando progreso visual, velocidad y ETA. |
| **`/liberar-disco`** | `/disco-100` | Diagnostica disco al 100%, termina procesos zombis y optimiza cuellos de botella. |
| **`/limpiar`** | `/clean` | Elimina archivos temporales y cachés (`__pycache__`, `.tmp`). |

---

## 7. 🧠 Meta-Skills & Documentación

| Comando Principal | Alias Reconocidos | ¿Qué hace? |
| :--- | :--- | :--- |
| **`/auto-skill`** | `/autoskill` | Analiza la conversación, crea automáticamente una nueva skill global y la respalda en GitHub. |
| **`/sync-skills`** | `/backup-skills` | Sincroniza bidireccionalmente todas las skills globales con GitHub. |
| **`/armar-libro`** | `/libro` | Transforma explicaciones y soluciones en capítulos duales `.md` y `.docx`. |
| **`/catalogo`** | `/skills` | Muestra este catálogo por categorías (`/catalogo electron`, `/catalogo reels`, `/catalogo git`, etc.). |
