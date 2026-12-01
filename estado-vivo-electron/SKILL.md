---
name: estado-vivo-electron
description: Recuperación automática de streams HLS en vivo tras recargas en Electron, purga segura de HTML5 video sin source vacío, sincronización dual de botones Play/Pause, scrubber 60 FPS, alineación flex de badges y preservación de userData al renombrar apps. Alias: /recuperar-stream
---

# /estado-vivo-electron - Persistencia de Estado en Vivo, UI Dual y Media Clean-Reset en Electron

Esta skill se activa con `/estado-vivo-electron` o su alias `/recuperar-stream`. Resuelve los problemas clásicos de aplicaciones Electron con streaming HLS en vivo (`FFmpeg + Hls.js`) y vista previa dual (16:9 + 9:16): pérdida de conexión al recargar el renderer, botones Play/Pause desincronizados, errores de Chromium por `<source src="">` al volver de MP4 a HLS, saltos al usar scrubber de clips y pérdida de datos guardados al renombrar la app.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron + Frontend DOM/CSS + HTML5 Video (Hls.js)`
- **Requisitos previos:**
  - Node.js 18+ y Electron
  - `hls.js` en el frontend (o MSE compatible)
  - Proceso hijo de streaming (`ffmpeg`) gestionado desde el proceso principal (`main.js`) con escritura de playlist `.m3u8` local.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de aplicar cualquier paso, verificar que el proyecto objetivo cumpla con la arquitectura Electron + Media:
1. Confirmar existencia de `package.json` con dependencia `electron`.
2. Confirmar presencia de `main.js` (proceso principal con `ipcMain` / `BrowserWindow`), `preload.js` (`contextBridge`) y capa `renderer/` con elementos `<video>`.
3. *Si el proyecto no usa Electron o no gestiona procesos HLS desde Node.js:* informar al usuario y omitir los pasos de IPC/Electron `userData`, aplicando únicamente los patrones frontend (`<video>` limpio, `updatePlayPauseButtonUI` y CSS flex).

---

## 🛠️ Instrucciones de Implementación Paso a Paso

### Paso 1: Recuperación Automática del Directo Tras Recarga (`get-stream-status` IPC)

Cuando Auto-Reload o `Ctrl+R` recarga la ventana renderer mientras `ffmpeg` sigue transmitiendo en segundo plano, `state.liveMediaUrl` inicia vacío y el usuario se ve obligado a reconectar manualmente.

**1. En `main.js` — limpiar referencia en `exit` y exponer estado:**
```javascript
const spawnedProc = spawn('ffmpeg', ffmpegArgs);
liveHlsProc = spawnedProc;
spawnedProc.on('exit', (code) => {
  if (liveHlsProc === spawnedProc) {
    liveHlsProc = null;
  }
});

ipcMain.handle('get-stream-status', () => {
  const m3u8Path = path.join(HLS_DIR, 'live.m3u8');
  const isProcAlive = !!(liveHlsProc && !liveHlsProc.killed && liveHlsProc.exitCode === null);
  const isLive = isProcAlive && fs.existsSync(m3u8Path);
  return {
    isLive,
    title: currentStreamInfo.title || '',
    url: currentStreamInfo.url || '',
    mediaUrl: isLive ? `http://127.0.0.1:${PORT}/hls/live.m3u8` : ''
  };
});
```

**2. En `preload.js`:**
```javascript
getStreamStatus: () => ipcRenderer.invoke('get-stream-status'),
```

**3. En `renderer/app.js` — restaurar en `DOMContentLoaded` y en el botón de retorno a Directo:**
```javascript
window.electronAPI.getStreamStatus().then((status) => {
  if (status && status.isLive && status.mediaUrl && !state.liveMediaUrl) {
    state.currentStreamUrl = status.url || state.currentStreamUrl;
    state.realStreamTitle = status.title || 'Directo en Vivo';
    showVideoState(status.mediaUrl, state.realStreamTitle);
  }
}).catch(() => {});
```
Y en el botón **Directo / Volver al Directo**, si `!state.liveMediaUrl`: consultar primero `getStreamStatus()`, si sigue apagado intentar reconectar automáticamente con la URL válida del input antes de mostrar el placeholder vacío. Cuando sí hay directo activo y el usuario está viendo un clip, resaltar el botón con estilo vivo (`● Volver al Directo`).

---

### Paso 2: Purga Limpia de `<video>` sin `<source src="">` Vacío + Scrubber 60 FPS + Lock de Zoom

1. **En `index.html`, evitar `<source src="">` dentro de `<video>`:**
   ```html
   <!-- CORRECTO: sin <source src=""> interno -->
   <video id="videoPlayer" class="video-player" autoplay loop playsinline crossorigin="anonymous"></video>
   <video id="previewVideo" class="preview-inner-video" muted autoplay loop playsinline></video>
   ```
   Un `<source src="">` vacío o asignar `videoEl.src = ""` seguido de `load()` hace que Chromium resuelva `""` a la URL del documento HTML y dispare `MEDIA_ELEMENT_ERROR: Empty src attribute` justo cuando `Hls.js` intenta adjuntar `MediaSource`.

2. **Secuencia limpia antes de re-adjuntar HLS:**
   ```javascript
   videoEl.pause();
   videoEl.removeAttribute('src');
   videoEl.srcObject = null;
   videoEl.load();
   videoEl.loop = false;
   videoEl.playbackRate = 1.0;
   ```

3. **Scrubber de clip a 60 FPS sin saturar decodificador ni zoom accidental:**
   - Actualizar slider e interpolación de recorte en cada frame con `requestAnimationFrame` mientras `!state.isScrubbingClip`.
   - Durante arrastre manual (`input`), aplicar *throttle* de `>= 55ms` antes de asignar `currentTime`, y hacer seek exacto al soltar (`change`).
   - Al entrar en modo clip (`viewMode916 === "clip"`), restablecer zoom a `1.0` y deshabilitar controles/rueda de zoom (`updateZoomEnabledUI()`) para evitar mover encuadres mientras se reproduce un clip grabado.

---

### Paso 3: Helper Unificado para Botón Play/Pause Dual (`updatePlayPauseButtonUI`)

Cuando dos `<video>` arrancan en paralelo (uno principal con audio y otro secundario silenciado `muted = true`), el secundario suele iniciar milisegundos antes. Si el listener `"play"` del primario condiciona la UI a `if (previewVideo.paused)`, la etiqueta del botón queda atascada en `"▶ Reanudar Directo"` estando ya reproduciendo.

```javascript
function updatePlayPauseButtonUI(forcedPlaying = null) {
  if (!btnPlayPause) return;
  const isPlaying = forcedPlaying !== null
    ? forcedPlaying
    : (viewMode === 'clip'
      ? Boolean(previewVideo && !previewVideo.paused)
      : Boolean((videoPlayer && !videoPlayer.paused) || (previewVideo && !previewVideo.paused)));

  if (viewMode === 'live') {
    btnPlayPause.textContent = liveMediaUrl
      ? (isPlaying ? '⏸ Pausar Directo' : '▶ Reanudar Directo')
      : '⏯ Play / Pausa';
  } else {
    btnPlayPause.textContent = isPlaying ? '⏸ Pausar Clip' : '▶ Reproducir Clip';
  }
}
```
Conectar siempre `updatePlayPauseButtonUI()` a:
- `hls.on(Hls.Events.MANIFEST_PARSED, ...)` tras resolver `videoElement.play().then(...)` (y actualizar el botón de silencio si el fallback anti-autoplay silenció el audio).
- Eventos `play`, `playing` y `pause` de **ambos** `<video>`.
- `togglePlayPauseAll()` y funciones de cambio de modo (`switchToLive`, `switchToClip`).

---

### Paso 4: Alineación Flex de Badges y Renombrado Seguro sin Perder `%APPDATA%`

1. **Alineación vertical de título + tag + badge `EN VIVO` en header:**
   No mezclar nodos de texto con `vertical-align: baseline` junto a badges flex. Envolver texto + etiquetas en contenedores `inline-flex` con `align-items: center; line-height: 1; white-space: nowrap;`.
2. **Renombrado de marca en Electron sin borrar datos de usuario:**
   Electron calcula `app.getPath('userData')` (donde viven `localStorage`, API keys, historial y JSONs de licencia) a partir de `"name"` en `package.json`. Al cambiar el nombre visible de la app:
   - Actualizar `productName`, `description`, `author`, `build.appId`, `app.setAppUserModelId(...)`, `<title>` HTML, marcas de agua y `User-Agent`.
   - **Conservar intacto** `"name"` en `package.json` y los prefijos de almacenamiento/configuración interna existentes.

---

## 🛡️ Protocolo Anti-Regresión

1. **Nunca usar `video.src = ""` tras `removeAttribute('src')`:** siempre dejar sin atributo `src` al llamar `.load()` antes de `hls.attachMedia()`.
2. **Limpiar estado del overlay al volver a Live:** si la vista previa 9:16 muestra un banner de gancho (`#hookBanner`), resetearlo junto con `#subtitlesBanner` al regresar a Live para que no quede pegado el título del último clip.
3. **Preservar compatibilidad PowerShell / CRLF en `.bat`:** tras editar instaladores o lanzadores `.bat` en Windows, validar saltos `\r\n` y ejecutar `node -c` en `main.js`, `preload.js` y `renderer/app.js`.
