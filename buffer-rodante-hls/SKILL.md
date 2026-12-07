---
name: buffer-rodante-hls
description: Arquitectura y motor de streaming local en buffer rodante HLS con FFmpeg para sincronización a 0ms entre múltiples reproductores y recorte de clips en 0.2s sin re-codificación. Alias: /hls-rodante, /stream-sincronizado
---

# /buffer-rodante-hls (/hls-rodante, /stream-sincronizado)

Esta skill se activa cuando:
- El usuario escribe: **`/buffer-rodante-hls`**, **`/hls-rodante`**, **`/stream-sincronizado`**.
- O cuando se requiere capturar transmisiones en vivo (YouTube Live, Twitch, Kick) sincronizando múltiples pantallas (16:9 y 9:16) con **0 ms de retraso** y cortando clips en caliente sin sobrecargar CPU o disco.

---

## 📋 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** Multi-stack (`Python/FastAPI`, `Node.js/Electron`, `Rust/Tauri`, `Go/Wails`).
- **Frontend compatible:** HTML5 `<video>`, `Hls.js`, WebGL.
- **Binarios necesarios:**
  - `ffmpeg` (versión 5.0+ en PATH)
  - `yt-dlp` (para resolución de directos en streaming)

---

## 🛑 El Problema Técnico que Resuelve

1. **Desincronización de Reproductores (1 a 2 segundos):**
   Al incrustar dos iframes o reproductores consumiendo directamente de internet, cada uno crea su propio buffer de red independiente, generando un desfase visual molesto entre la vista panorámica y el recorte vertical móvil.
2. **Cuelgues al Capturar Clips con `-sseof`:**
   En directos remotos de varias horas, pasar `-sseof -30` a FFmpeg sobre una URL remota obliga a leer metadatos de horas de transmisión, demorando hasta 30 segundos o provocando time-outs.
3. **Saturación de Disco y CPU:**
   Grabar un directo completo sin rotación puede llenar gigabytes de disco y llevar la CPU al 100%.

---

## 🛠️ Arquitectura y Procedimiento en 5 Pasos

### Paso 1: Extracción del Stream con yt-dlp
Extraer URLs directas de video y audio en máxima calidad:
```python
ydl_opts = {'format': 'bestvideo+bestaudio/best', 'quiet': True, 'no_warnings': True}
with yt_dlp.YoutubeDL(ydl_opts) as ydl:
    info = ydl.extract_info(stream_url, download=False)
    # Extrae requested_formats[0] (video) y requested_formats[1] (audio)
```

### Paso 2: Ingesta en Buffer Rodante HLS Ultrarrápido (Escritura Atómica + Keyframes Reales)
Ejecutar un único subproceso FFmpeg de fondo con auto-reconexión, mapeo explícito, alineación estricta por keyframes e ingesta sin re-codificar (`-c:v copy`):
```bash
ffmpeg -y \
  -reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 5 -i "<VIDEO_URL>" \
  -reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 5 -i "<AUDIO_URL>" \
  -map 0:v:0 -map 1:a:0? \
  -c:v copy -c:a aac \
  -f hls \
  -hls_time 2 \
  -hls_list_size 60 \
  -hls_flags delete_segments+temp_file+independent_segments \
  "buffer/live_hls/live.m3u8"
```
* **Escritura Atómica (`temp_file`):** FFmpeg escribe en un archivo `.tmp` y lo renombra solo al finalizar, evitando que el reproductor lea fragmentos truncos y se congele.
* **Segmentación por Keyframes Reales (`independent_segments`, SIN `split_by_time`):** Con `-c:v copy`, **PROHIBIDO usar `split_by_time`**, ya que corta archivos `.ts` a mitad de GOP sin fotograma clave IDR (`non-existing PPS 0 referenced / no frame!`) y deja hasta 3 segundos de video congelado al cortar clips. Sin `split_by_time`, FFmpeg espera al siguiente keyframe para rotar el `.ts`.
* **0% de Consumo CPU:** `-c:v copy` evita transcodificar en CPU, produciendo fragmentos en milisegundos.
* **Resiliencia TLS / Proxy HLS Local (`127.0.0.1`):** En FFmpeg 9+ compilado con `--enable-gnutls`, `-ca_file` y `-tls_verify` aplican solo al `.m3u8` inicial porque `hls.c` **no los propaga a los segmentos hijos (`.ts`/`.m4s`)**, provocando `Peer certificate failed verification` (`I/O error`) en Windows Sandbox o Windows sin raíces actualizadas. Terminar TLS en un proxy HTTP local (`Node https` con `keepAlive` + `tls.rootCertificates`/`certifi`), reescribiendo URIs de `.m3u8` (incluyendo `URI="..."` en `#EXT-X-MAP`/`#EXT-X-KEY`) a rutas con extensión explícita (`/stream-proxy/<sid>/<id>/media.ts`) para cumplir `-extension_picky true` de FFmpeg.

### Paso 3: Servidor HTTP Local con Soporte de Rangos (206 Partial Content)
Exponer el directorio `buffer/live_hls/` con cabeceras `Accept-Ranges: bytes` y `Content-Length` exactas para evitar que el pipeline de video de Chromium se vacíe.

### Paso 4: Reproducción Sincronizada y Reloj Maestro en Frontend (Cero Seeks)
Ambos reproductores HTML5 (`#videoPlayer` y `#previewVideo`) se conectan a la misma fuente HLS local con colchón de seguridad:
```javascript
const hls = new Hls({
  enableWorker: true,
  lowLatencyMode: false,
  liveSyncDurationCount: 4,
  liveMaxLatencyDurationCount: 8,
  backBufferLength: 20,
  maxBufferHole: 0.5,
  nudgeOffset: 0.1
});

// Sincronizador Suave mediante velocidad (Cero Saltos / Seeks destructivos)
videoPlayer.addEventListener("timeupdate", () => {
  if (isLiveMode && previewVideo && !previewVideo.paused) {
    const diff = videoPlayer.currentTime - previewVideo.currentTime;
    const absDiff = Math.abs(diff);

    if (absDiff > 0.75) {
      previewVideo.currentTime = videoPlayer.currentTime;
      previewVideo.playbackRate = 1.0;
    } else if (absDiff > 0.05) {
      previewVideo.playbackRate = diff > 0 ? 1.05 : 0.95;
    } else {
      previewVideo.playbackRate = 1.0;
    }
  }
});
```

### Paso 5: Clipping Instantáneo en ~0.2 Segundos (Stream Copy Concat + Auto-Alineación t=0)
Al pulsar **F9** o detener grabación manual:
1. Listar los archivos locales `.ts` generados en `buffer/live_hls/` ordenados por fecha.
2. Leer las etiquetas `#EXTINF:<duracion>` en `live.m3u8` para acumular exactamente los últimos `durationSec` segundos reales (ya que sin `split_by_time` cada segmento puede durar entre 2s y 5s según los keyframes del directo).
3. Escribir lista temporal `concat.txt`:
   ```
   file 'D:/vivo/buffer/live_hls/live120.ts'
   file 'D:/vivo/buffer/live_hls/live121.ts'
   ...
   ```
4. Concatenar en milisegundos sin re-codificar con alineación de timestamps desde t=0:
   ```bash
   ffmpeg -y -f concat -safe 0 -i concat.txt -c copy -fflags +genpts -avoid_negative_ts make_zero -movflags +faststart clip_timestamp.mp4
   ```
   > [!IMPORTANT]
   > Las banderas `-fflags +genpts -avoid_negative_ts make_zero -movflags +faststart` son **obligatorias**.
5. **Verificación y Recorte de Arranque Solo-Audio (`ffprobe` t=0):**
   Incluso con `make_zero`, si en el primer `.ts` el audio arranca antes del primer keyframe IDR del video, el MP4 resultante tendrá `audio.start_time = 0.000` y `video.start_time = 1.5s–3.0s` (provocando que **las ondas de audio se muevan mientras el video permanece pausado/congelado** al abrir el clip). Verifica siempre con `ffprobe`:
   ```bash
   ffprobe -v error -show_entries stream=codec_type,start_time -of json clip_timestamp.mp4
   ```
   Si `video.start_time - audio.start_time > 0.12`, recorta instantáneamente sin re-codificar desde el primer fotograma real:
   ```bash
   ffmpeg -y -i clip_timestamp.mp4 -ss <video_start_time> -c copy -avoid_negative_ts make_zero -movflags +faststart clip_aligned.mp4
   ```
6. Generar miniatura en 1 frame sobre el clip ya alineado:
   ```bash
   ffmpeg -y -i clip_timestamp.mp4 -ss 00:00:00.5 -vframes 1 -q:v 2 thumb_timestamp.jpg
   ```

---

## 🛡️ Protocolo Anti-Regresión

1. **Limpieza Previa:** Antes de arrancar un nuevo directo, terminar el proceso FFmpeg anterior (`taskkill /F /T /PID` en Windows) y vaciar la carpeta `live_hls/` para evitar que fragmentos viejos corrompan la nueva lista de reproducción.
2. **Espera de Generación:** Al iniciar la conexión, aguardar hasta que `live.m3u8` tenga al menos 1 fragmento antes de responder al frontend.
3. **Prohibido `split_by_time` con `-c:v copy`:** Cortar segmentos `.ts` por reloj ignora los I-frames y genera fotogramas corruptos (`non-existing PPS 0 referenced`). Usar siempre `delete_segments+temp_file+independent_segments`.
4. **Desfase Audio/Video en Concat (Video congelado con audio activo):** Nunca confíes a ciegas en `-avoid_negative_ts make_zero`; valida `start_time` de video vs audio con `ffprobe` y recorta si `vStart - aStart > 0.12s`.
5. **Decodificador Limpio en Frontend:** Al cargar el clip en `<video>`, ejecutar `pause(); removeAttribute('src'); srcObject = null; load();` antes de asignar el `.mp4`, y aguardar a `loadeddata` en ambos reproductores antes de `.play()`.
6. **Buffer de Error FFmpeg sin Truncar Líneas Previas:** Conservar al menos los últimos `6000` caracteres de `stderr` al parsear errores de arranque; las URLs de YouTube miden >1100 caracteres y un recorte de `-1200` oculta el error real (`[tls @ ...]`, `403 Forbidden`) que salió justo antes de `Error opening input file`.
