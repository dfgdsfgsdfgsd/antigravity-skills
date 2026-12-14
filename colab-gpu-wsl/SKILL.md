---
name: colab-gpu-wsl
description: Orquesta Google Colab GPU T4 desde Windows/Electron vía WSL2 y google-colab-cli para descargar audio DVR de YouTube en 16 hilos, transcribir con faster-whisper CUDA sin errores de libcublas y extraer clips variados con Gemini AI. Alias: /colab-wsl, /gpu-colab
---

# Skill: Colab GPU vía WSL2 (`/colab-gpu-wsl`)

Arquitectura para ejecutar cargas pesadas de IA (Whisper CUDA + Gemini + FFmpeg) en una **GPU T4 gratuita/Pro de Google Colab** directamente desde una app de escritorio Windows/Electron, sin abrir el navegador.

## 1. Requisitos en Windows + WSL2 (Ubuntu)
1. Instalar WSL2 (`wsl --install`) y `google-colab-cli` dentro de Ubuntu con `pipx install google-colab-cli`.
2. Autenticar una vez en Ubuntu (`colab usage` / OAuth).
3. Desde Node/Electron, invocar siempre con `wsl -d Ubuntu -- bash -lc 'export PATH="$HOME/.local/bin:$PATH"; ...'` y convertir rutas Windows a `/mnt/<drive>/...`.

## 2. Ciclo de Vida Seguro de Sesión (`colab-gpu:start` / `stop`)
1. **Limpieza previa y final:** ejecutar `colab stop -s <nombre> >/dev/null 2>&1 || true` antes de `colab new -s <nombre> --gpu T4` y al terminar `colab download`, para no dejar VMs T4 abiertas gastando créditos.
2. **Cancelación limpia:** al cancelar desde la UI, matar el proceso hijo en Windows y lanzar `colab stop -s <nombre>` en segundo plano.
3. **Keep-Alive de salida:** imprimir un heartbeat cada ~10s (`[Colab-HB]`) para evitar timeouts por silencio del kernel durante cargas largas.

## 3. Dependencias CUDA en Colab (`faster-whisper`)
- Instalar en el runtime: `yt-dlp`, `faster-whisper`, `requests`, `nvidia-cublas-cu12`, `nvidia-cudnn-cu12`.
- Precargar dinámicamente `nvidia/cublas/lib/libcublas*.so*` y `nvidia/cudnn/lib/libcudnn*.so*` con `ctypes.CDLL(..., mode=ctypes.RTLD_GLOBAL)` antes de instanciar `WhisperModel(..., device="cuda", compute_type="float16")` (evita `Library libcublas.so.12 is not found`).
- Pasar `numpy.ndarray` float32 `16kHz` mono decodificado con `ffmpeg` directamente a `model.transcribe(...)` para evitar errores de `PyAV` (`metadata_errors`).

## 4. Descarga DVR Rápida y Selección Variada de Clips
- **Solo audio para analizar:** descargar los bloques `.ts` de audio en **16 hilos paralelos** (`ThreadPoolExecutor(max_workers=16)`) con `HTTPAdapter(pool_connections=16, pool_maxsize=16)` y `Connection: keep-alive`.
- **Video solo al final:** descargar el video únicamente de los **Top N** clips elegidos.
- **Anti-bloqueo YouTube en IP de Colab:** usar `extractor_args: {"youtube": {"player_client": ["tv", "android_vr", "web"]}}` y subir `/content/youtube_cookies.txt` si existe localmente.
- **Duración y variedad:** parametrizar `min_sec` / `max_sec` (ej. 25–55s, 60–90s, 90–120s). En el prompt de Gemini exigir separación entre clips, y en el fallback heurístico dividir la duración total en `top_clips` franjas iguales para no repetir la misma escena en secuencia.
