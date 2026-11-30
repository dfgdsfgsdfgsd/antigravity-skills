---
name: extraer-fotogramas
description: Arquitectura y motor de extracción masiva, precisa y sin pérdida de fotogramas de video con FFmpeg y FastAPI (intervalos de tiempo, cada N cuadros, total exacto, detección de escenas, captura instantánea y galería visual interactiva). Alias: /fotogramas, /extractor-video
---

# /extraer-fotogramas (/fotogramas, /extractor-video) - Motor Pro de Extracción de Cuadros

Esta skill se activa cuando:
- El usuario escribe: **`/extraer-fotogramas`**, **`/fotogramas`**, **`/extractor-video`**, **`/extraer-frames`**.
- O solicita: *"extraer fotogramas de un video"*, *"sacar fotos a un video en alta calidad"*, *"convertir video a imágenes PNG/JPG"*, *"detectar cambios de escena y extraer tomas"*, *"capturar cuadros exactos de un video"*.

Su propósito es **diseñar, auditar, generar o integrar motores y aplicaciones visuales completas de extracción de fotogramas** de ultra alto rendimiento, aprovechando el pipeline nativo de **FFmpeg**, backend asíncrono con **FastAPI** y diálogos nativos de Windows sin sobrecarga de red local.

---

## 📋 Ficha de Compatibilidad y Requisitos

- **Sistema Operativo:** Windows 10 / 11, Linux, macOS.
- **Stack Tecnológico:**
  - 🐍 **Python:** 3.10+ (`fastapi`, `uvicorn`, `python-multipart`, `pillow`).
  - 🎬 **Binarios de Video:** `ffmpeg` y `ffprobe` (accesibles en el PATH del sistema).
  - 🌐 **Frontend:** Vanilla JS asíncrono, HTML5 Video API y CSS3 Dark Theme con Glassmorphism.
  - 🪟 **Integración Windows:** Diálogos nativos de archivo/carpeta (`tkinter.filedialog` en thread secundario) y apertura en Explorador (`explorer.exe`).

---

## 🛡️ Paso 0: Guarda de Seguridad y Pre-flight Check

Antes de procesar videos o generar la suite, verificar la disponibilidad del entorno:
```powershell
python -c "import fastapi, uvicorn; print('Python & FastAPI OK')"
ffmpeg -version
ffprobe -version
```
- Si `ffmpeg` no está en PATH: Notificar al usuario y orientar sobre la descarga o variable de entorno antes de continuar.
- Si faltan paquetes: Instalar con `pip install fastapi uvicorn python-multipart pillow`.

---

## ⚙️ Los 5 Modos Clave de Extracción con FFmpeg

### 1. Por Intervalo de Tiempo (cada X segundos)
Extrae 1 fotograma periódicamente respetando el tiempo real:
```bash
ffmpeg -y -ss [INICIO] -i "video.mp4" -t [DURACION] -vf "fps=1/[SEGUNDOS]" salida/frame_%05d.png
```

### 2. Cada N Fotogramas (frecuencia de cuadros)
Filtro de selección modular sin desincronización:
```bash
ffmpeg -y -ss [INICIO] -i "video.mp4" -t [DURACION] -vf "select='not(mod(n\,[N]))'" -vsync vfr salida/frame_%05d.png
```

### 3. Cantidad Exacta Total (distribución homogénea)
Calcula la tasa dinámica: `target_fps = total_frames / duracion_clip`:
```bash
ffmpeg -y -ss [INICIO] -i "video.mp4" -t [DURACION] -vf "fps=[TARGET_FPS]" salida/frame_%05d.png
```

### 4. Detección Inteligente de Cambios de Escena (Scene Cuts)
Extrae únicamente cuando la toma o plano cambia drásticamente:
```bash
ffmpeg -y -ss [INICIO] -i "video.mp4" -t [DURACION] -vf "select='gt(scene\,0.35)'" -vsync vfr salida/frame_%05d.png
```
*(Valores recomendados de sensibilidad: 0.20 a 0.45).*

### 5. Captura Instantánea de 1 Fotograma en Tiempo Real (Snapshot)
Extrae el cuadro en el milisegundo exacto donde el usuario pausó el reproductor:
```bash
ffmpeg -y -ss [TIMESTAMP] -i "video.mp4" -vframes 1 -q:v 2 salida/captura_[TIMESTAMP].png
```

---

## 🚫 Protocolo Anti-Regresión y Buenas Prácticas

1. **Evitar Cargas Pesadas por Red Local (Anti-Payload):**
   - No forzar la subida HTTP de archivos de 2GB a 10GB si el video ya está en disco local. Usar `tkinter.filedialog.askopenfilename()` ejecutado con `asyncio.to_thread()` para obtener la ruta absoluta directa y alimentar a FFmpeg al instante.
2. **Escapes en Filtros de FFmpeg:**
   - En expresiones de Python, siempre escapar comas internas en selectores: `select='not(mod(n\\,{n}))'` para evitar advertencias de sintaxis `SyntaxWarning: invalid escape sequence`.
3. **Control de Progreso Asíncrono:**
   - Emplear `-progress pipe:1` para leer en tiempo real las líneas `frame=X` y `fps=Y` desde la salida estándar del subproceso.
4. **Reproducción Fluida de Video Local en HTML5:**
   - Servir el archivo de video con `FileResponse` permitiendo solicitudes de rango de bytes (HTTP 206) para scrub instantáneo sin congelamiento.
5. **Lanzador Blindado:**
   - Generar siempre `iniciar.bat` garantizando saltos CRLF (`\r\n`), UTF-8 sin BOM, apertura asíncrona del navegador (`timeout /t 2 /nobreak >nul && start http://localhost:8240`) y captura `%ERRORLEVEL%` con `pause`.
