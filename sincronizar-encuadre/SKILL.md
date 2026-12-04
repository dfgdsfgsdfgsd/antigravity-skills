---
name: sincronizar-encuadre
description: Sincroniza con precisión de fotograma el encuadre manual (paneo 16:9 a 9:16) entre stream HLS en vivo con latencia, recorte exacto en buffer MP4, visor DOM sin desfase y exportación FFmpeg mediante simplificación geométrica RDP y coordenadas normalizadas norm_x. Alias: /paneo-exacto
---

# /sincronizar-encuadre - Sincronización Exacta de Paneo Live → Buffer → Exportación FFmpeg

Esta skill resuelve la pérdida de sincronía temporal y espacial en aplicaciones de clipping en vivo (16:9 → 9:16), asegurando que todo movimiento manual de cámara coincida exactamente con:
1. El archivo `clip_*.mp4` cortado del buffer rodante HLS.
2. El reproductor dual en el DOM (caja de recorte 16:9 + visor vertical 9:16).
3. El video final exportado con FFmpeg, sin retrasos, saltos ni distorsiones por cambios de resolución.

---

## 💻 Ficha Técnica y Compatibilidad

- **Stack Compatible:** Node.js / Electron, JavaScript (DOM + HTML5 Video + Hls.js), CSS, Python, FFmpeg / FFprobe.
- **Entorno de Ejecución:** Windows 10/11, macOS, Linux.
- **Requisitos Previos:**
  - Node.js 18+ / Electron (o backend con `ffmpeg` y `ffprobe`).
  - Python 3.9+ para el motor de renderizado (`VideoRenderer`).
  - Reproductor en vivo con `Hls.js` (o fallback vía `video.buffered`).

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de aplicar el patrón, verifica en el proyecto que existan FFmpeg/FFprobe y los archivos de captura y renderizado:

```powershell
ffmpeg -version
ffprobe -version
python --version
node --version
```

Si falta `ffprobe`, instala la build completa de FFmpeg antes de continuar, ya que es indispensable para medir la duración real tras el corte sin re-codificación y alinear `clip_start_ms`.

---

## 🚀 Arquitectura de Sincronización en 5 Capas

### 1. Ventana Real de Tiempo del Clip Cortado (Backend Electron/Node + FFprobe)

Nunca calcules la trayectoria asumiendo `Date.now() - durationSec * 1000` si cortas segmentos `.ts` completos (donde un clip de 30s puede medir 33.4s tras concatenar y alinear audio/video):

```javascript
// Tras alignClipStartTimestamps(clipPath):
let actualDuration = durationSec;
try {
  const durOut = execFileSync(FFPROBE_BIN, [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    clipPath
  ], { encoding: 'utf8', timeout: 4000 }).trim();
  const parsedDur = parseFloat(durOut);
  if (!isNaN(parsedDur) && parsedDur > 0.2) {
    actualDuration = Number(parsedDur.toFixed(3));
  }
} catch (_) {}

// Usar mtimeMs del último segmento .ts incluido como borde final real del video cortado
const clipEndMs = Math.round(selected[selected.length - 1].time);
const clipStartMs = clipEndMs - Math.round(actualDuration * 1000);
```

### 2. Compensación de Latencia HLS y Coordenadas Normalizadas `norm_x` (Frontend JS)

Lo que ves en pantalla mientras arrastras el recuadre ocurre ~4–8 segundos *después* del instante que FFmpeg acaba de escribir a disco. Al muestrear, resta esa latencia y guarda `norm_x` (`0.0 .. 1.0`) además de `crop_x`:

```javascript
function getLiveHlsLatencyMs() {
  try {
    if (hlsLeft && typeof hlsLeft.latency === 'number' && isFinite(hlsLeft.latency) && hlsLeft.latency > 0) {
      return Math.round(Math.min(20000, hlsLeft.latency * 1000));
    }
    const vp = elements.videoPlayer;
    if (vp && vp.buffered && vp.buffered.length > 0 && !vp.paused) {
      const lag = vp.buffered.end(vp.buffered.length - 1) - (vp.currentTime || 0);
      if (isFinite(lag) && lag > 0) return Math.round(Math.min(20000, (lag + 1.0) * 1000));
    }
  } catch (_) {}
  return 0;
}

function recordCropSample() {
  const now = Date.now();
  const streamTime = now - getLiveHlsLatencyMs();
  const normX = Math.round(getCropNormX() * 10000) / 10000;
  const cx = getRealVideoCropX();
  if (liveCropHistory.length > 0 && streamTime <= liveCropHistory[liveCropHistory.length - 1].time) {
    liveCropHistory[liveCropHistory.length - 1].crop_x = cx;
    liveCropHistory[liveCropHistory.length - 1].norm_x = normX;
    return;
  }
  liveCropHistory.push({ time: streamTime, crop_x: cx, norm_x: normX });
}
```

### 3. Ancla Obligatoria en `t = 0` y Persistencia de Ajustes Manuales en Modo Clip

- `buildKeyframesFromHistory(clipStartMs, clipEndMs, actualDuration)` debe interpolar o copiar la última posición conocida antes de `clipStartMs` para emitir siempre `{ timestamp: 0, ... }` (evita trayectorias huérfanas que empiezan en `t = 35s`).
- Todo ajuste manual posterior en modo Clip (arrastrar caja, slider, botones Izq/Der/Centrar) debe llamar a `persistStaticClipFraming()` para sobrescribir `traj_<clip_id>.json` con `[{ timestamp: 0, crop_x, norm_x }, { timestamp: dur, crop_x, norm_x }]`; de lo contrario, el exportador seguirá leyendo la trayectoria vieja en disco.
- Al reproducir paneo manual (`norm_x !== undefined`) en `requestAnimationFrame`, usa interpolación lineal directa sin filtro exponencial pesado (`0.18`), usando `previewVideo` como reloj maestro si ambos reproductores están activos.

### 4. Bloqueo Estricto de Proporción 16:9 en CSS

Cuando `.video-canvas-wrapper` tiene `max-height: calc(100vh - 250px)`, añade `max-width` acoplado para impedir que en ventanas panorámicas `object-fit: cover` recorte los bordes del video respecto a `cropOverlay`:

```css
.video-canvas-wrapper {
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: calc(100vh - 250px);
  max-width: calc((100vh - 250px) * 16 / 9);
  margin: 0 auto;
}
```

### 5. Simplificación Geométrica RDP y Expresión FFmpeg sin Huecos (Python)

Reemplaza el muestreo uniforme por **Ramer-Douglas-Peucker vertical en `(t, x)`**: colapsa pausas largas de 20s a solo 2 nodos y conserva íntegros todos los giros/barridos rápidos, generando tramos continuos `[0, inf)` sin saltos a `0` ni errores `-22`:

- Si existe `norm_x`, calcular `x = norm_x * max_x` (inmune a streams ABR que cambian entre 720p y 1080p).
- Ordenar por `t`, colapsar duplicados manteniendo el último `x`, aplicar `_rdp_time_x(pts, tol)` aumentando tolerancia solo si supera `max_nodes = 68`.
- Emitir `gte(t, t1)*lt(t, t2)*(x1 + dx*(t-t1)/dt)` para cada intervalo y `gte(t, t_last)*x_last` al final, envuelto en `clip(..., 0, max_x)`.
- Usar `round(crop_height * (9 / 16))` en lugar de `int(...)` para paridad exacta con `Math.round()` de JavaScript.

---

## ⚠️ Protocolo Anti-Regresión

1. **No conservar `state.cropWidth` entre streams/clips:** Resetea `state.cropWidth = null` al cargar metadatos nuevos, al entrar en vivo o al cambiar de clip (`switchToClip916`).
2. **No dejar que `loadedmetadata` recenter un clip con keyframes estáticos:** Si `state.trackingKeyframes.length > 0` pero `isTrackingActive === false`, posicionar en `getInterpolatedCropDomX(0)` en lugar de `centerCrop()`.
3. **Timestamps estrictamente crecientes en FFmpeg:** Nunca hagas `if t2 <= t1: continue` después de redondear tiempos porque deja un hueco donde `expr` evalúa `0` por un instante; colapsa timestamps iguales antes de armar los términos.
