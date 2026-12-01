---
name: subtitulos-ia-contexto
description: Arquitectura integral de transcripción Whisper en cola única con caché en disco, aislamiento anti-mezcla de subtítulos entre clips, extracción de audio de contexto previo y generación semántica viral con Google Gemini API. Alias: /whisper-gemini-clips
---

# /subtitulos-ia-contexto - Transcripción Whisper Sin Colas Zombis + Contexto Narrativo + Gemini AI

Esta skill resuelve los 4 cuellos de botella críticos al transcribir múltiples clips con IA en aplicaciones de edición de video y clipping en vivo (Electron + Node.js + Python):
1. **Colas zombis de Whisper en CPU:** Evita que múltiples clics rápidos lancen decenas de procesos `faster-whisper` simultáneos bloqueando el sistema.
2. **Mezcla de subtítulos entre clips:** Limpia el estado visual inmediatamente al cambiar de clip e incorpora guardas post-`await` anti-condición de carrera + caché en disco (`trans_<id>.json` y `meta_<id>.json`).
3. **Fallo silencioso de `vad_filter`:** Detecta dinámicamente si `onnxruntime` está instalado antes de activar VAD en `faster-whisper`.
4. **Clips cortos sin contexto ("Clímax sin historia"):** Extrae el audio previo al corte (`-vn -c:a copy`) y el título real de la transmisión para que Google Gemini redacte títulos, ganchos y copys virales específicos en lugar de frases genéricas.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack Compatible:** `Node.js (Electron / Express) + Python 3.10+ + FFmpeg + Frontend DOM`
- **Dependencias Python:** `faster-whisper`, `requests` (opcional: `onnxruntime` para VAD)
- **Binarios Requeridos:** `ffmpeg` en `PATH`
- **API Externa Opcional:** Google Gemini REST API (`GEMINI_API_KEY` en `.env` o UI), con fallback automático a motor heurístico local.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de implementar o diagnosticar el pipeline en un proyecto compatible:

```powershell
# Verificar Python, faster-whisper, requests y FFmpeg
python --version
python -c "import faster_whisper, requests; print('Python IA OK')"
ffmpeg -version | Select-Object -First 1
```

*Si falta `faster-whisper` o `requests`, instalar con `pip install faster-whisper requests`.*

---

## 🛠️ Arquitectura en 5 Pasos

### Paso 1: Cola Única de Whisper + Caché en Disco (Backend Node.js)

Nunca permitas que se acumulen procesos Python `transcriber.py` en paralelo al alternar clips:

```javascript
let activeTranscribeProc = null;

function stopActiveTranscribe() {
  if (activeTranscribeProc) {
    try {
      if (process.platform === 'win32' && activeTranscribeProc.pid) {
        execSync(`taskkill /F /T /PID ${activeTranscribeProc.pid}`, { stdio: 'ignore' });
      } else {
        activeTranscribeProc.kill('SIGKILL');
      }
    } catch (_) {}
    activeTranscribeProc = null;
  }
}

ipcMain.handle('transcribe', async (event, clipId) => {
  const cid = String(clipId);
  const transCachePath = path.join(BUFFER_DIR, `trans_${cid}.json`);

  // 1. Respuesta en 0ms si el clip ya fue transcrito
  if (fs.existsSync(transCachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(transCachePath, 'utf8'));
      if (cached && (cached.words?.length > 0 || cached.text)) return cached;
    } catch (_) {}
  }

  // 2. Cancelar transcripción previa antes de lanzar una nueva
  stopActiveTranscribe();

  return new Promise((resolve, reject) => {
    const proc = execFile('python', args, (err, stdout) => {
      if (activeTranscribeProc === proc) activeTranscribeProc = null;
      if (err) {
        if (err.killed || err.signal === 'SIGTERM' || err.signal === 'SIGKILL') {
          return resolve({ text: '', segments: [], words: [], aborted: true });
        }
        return reject(err);
      }
      const parsed = JSON.parse(stdout);
      if (parsed && !parsed.error && (parsed.words?.length > 0 || parsed.text)) {
        try { fs.writeFileSync(transCachePath, JSON.stringify(parsed), 'utf8'); } catch (_) {}
      }
      resolve(parsed);
    });
    activeTranscribeProc = proc;
  });
});
```

---

### Paso 2: Guarda `vad_filter` y Velocidad en `transcriber.py` (Python)

Evita el error `"Applying the VAD filter requires the onnxruntime package"` que deja la transcripción vacía sin aviso, y acelera inferencia en CPU usando `beam_size=1` y `cpu_threads=3`:

```python
vad_available = False
try:
    import onnxruntime
    vad_available = True
except Exception:
    vad_available = False

model = faster_whisper.WhisperModel("tiny", device="cpu", compute_type="int8", cpu_threads=3)
segments, info = model.transcribe(
    audio_or_video_path,
    language=language,
    beam_size=1,
    word_timestamps=True,
    vad_filter=vad_available
)
```

---

### Paso 3: Contexto Narrativo Previo Sin Duplicar el Clip

Cuando un clip dura 30–60s y solo contiene el remate, extrae únicamente los segmentos `.ts` **anteriores** al corte (hasta 90s previos) mediante stream copy de audio (`-vn -c:a copy`):

```javascript
const contextWindow = selectSegmentsForDuration(tsFiles, durationSec + 90);
const preCount = Math.max(0, contextWindow.length - selected.length);
if (preCount >= 1) {
  const preContextSegments = contextWindow.slice(0, preCount);
  // Escribir concat y ejecutar ffmpeg -y -f concat -safe 0 -i concat_ctx.txt -vn -c:a copy context.m4a
}
```

En `transcriber.py`, procesa `context_path` solo si pesa >30 KB y con `word_timestamps=False, beam_size=1` para mantener la latencia mínima.

---

### Paso 4: Aislamiento Visual y Guardas Anti-Carrera en Frontend

1. **Limpieza síncrona al cambiar de clip (`switchToClip`):**
   ```javascript
   state.transcriptWords = [];
   state.lastTranscriptText = "";
   state.lastContextText = "";
   elements.subtitlesBanner.removeAttribute("data-word");
   elements.subtitlesBanner.innerHTML = `<span style="opacity:0.7;">🎙️ Transcribiendo...</span>`;
   ```
2. **Validación tras cada `await` en `autoProcessClip(clipId)`:**
   ```javascript
   const targetClipId = String(clipId);
   const transData = await window.electronAPI.transcribe(targetClipId);
   if (!transData || transData.aborted || state.viewMode916 !== "clip" || state.activeClipId !== targetClipId) {
     return;
   }
   ```
3. **Diferir arranque de IA:** Lanzar `autoProcessClip(idStr)` ~500 ms después de iniciar `<video>` para que Python no compita por CPU en el decodificado inicial del primer fotograma.
4. **Caché de metadatos (`meta_<id>.json`):** Guardar los copys generados por Gemini por `clipId` para restaurar título, hook y hashtags en 0 ms al regresar a un clip ya revisado.

---

### Paso 5: Google Gemini REST API con Fallback de Modelos Vigentes y Emojis Diversos

Usar la REST API directa (`responseMimeType: "application/json"`) priorizando modelos activos vigentes y con conmutación automática al heurístico local si no hay API key o falla la red:

- **Orden recomendado de modelos:** `["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash"]` (evitar `gemini-2.0-flash` / `gemini-1.5-flash` si retornan `404 NOT_FOUND`).
- **Prompt estructurado con contexto:** Pasar `TEMA DEL STREAM`, `CONTEXTO PREVIO` y `MOMENTO EXACTO DEL CLIP`, exigiendo:
  - `title`: Máximo 50 caracteres con emoji inicial contextual variado (`🔥, ⚡, 🎯, 💡, 🤯, 👑, 🚨, 🤤, 🛠️`).
  - `hook`: 3–6 palabras en MAYÚSCULAS + 1 emoji de impacto.
  - `description`: Pregunta intrigante basada en la situación + CTA contextual con emoji variado (`💬, 🚀, 📌, 👀, ✨, ⚠️`).
  - `hashtags`: 5–7 etiquetas acordes al tema real (aceptando tanto string como array JSON y normalizando a string separado por espacios).

---

## 🛡️ Protocolo Anti-Regresión

1. **Limpieza integral de sidecars:** Al borrar un clip (`delete-clip` / `clear-all-clips`), eliminar junto al `.mp4` sus archivos `thumb_*.jpg`, `traj_*.json`, `context_*.m4a`, `trans_*.json` y `meta_*.json`.
2. **Privacidad de claves:** Añadir `.env` y `.env.*` al `.gitignore` antes de hacer commit cuando el usuario configure su `GEMINI_API_KEY` dentro del proyecto.
3. **Respetar la UI en Electron:** Nunca usar `window.prompt()` para pedir API keys (Chromium en Electron lo bloquea); usar un modal HTML in-app con botón Pegar y enlace externo vía `shell.openExternal`.
4. **Límite de procesos en salida:** Invocar `stopActiveTranscribe()` dentro de `before-quit`, `will-quit` y `SIGINT` para no dejar procesos Python huérfanos.
