---
name: estilos-subtitulos-reels
description: Implementa 8 estilos visuales de Títulos (Hook) y 8 estilos de Subtítulos (1 palabra con zoom pop, 1-2 palabras, 3 palabras con karaoke \kf y 5 palabras frase completa) sincronizados entre vista previa DOM 9:16 (Electron/Web) y renderizado ASS/Pillow con FFmpeg. Alias: /estilos-reels
---

# /estilos-subtitulos-reels - Suite de Estilos de Títulos y Subtítulos 9:16 (DOM + ASS/Pillow)

Esta skill implementa un sistema completo de estilos visuales intercambiables para **Títulos (`hookStyle`)** y **Subtítulos (`subtitleStyle`)** en editores de Reels `9:16` con Electron, HTML/CSS/JS y backend Python + Pillow + FFmpeg (`libass`).

---

## 📋 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Electron / Node.js + Frontend HTML/CSS/JS + Python 3.9+ (Pillow) + FFmpeg (libass)`
- **Requisitos previos:**
  - `node` (v18+) para verificar sintaxis JS (`node --check`).
  - `python` (3.9+) con `Pillow` (`PIL`) instalado para capas RGBA del Hook.
  - `ffmpeg` y `ffprobe` con soporte `libass` en `PATH` o carpeta `resources/bin`.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de aplicar cambios, verifica que el proyecto cuenta con los archivos y binarios esperados:

```powershell
# Verificar estructura mínima (adaptar rutas si el proyecto usa otro layout)
Test-Path "main.js"; Test-Path "renderer/index.html"; Test-Path "renderer/style.css"; Test-Path "renderer/app.js"; Test-Path "services/video_renderer.py"
node --version
ffmpeg -version | Select-Object -First 2
```

- *Si el proyecto no usa Electron o Python/FFmpeg:* avisar al usuario antes de modificar archivos y adaptar únicamente la capa Frontend o Backend correspondiente.

---

## 🛠️ Instrucciones de Implementación Paso a Paso

### 1. Definir Tablas Maestras en Python (`services/video_renderer.py`)
1. **`HOOK_STYLES` (8 estilos Pillow RGBA):**
   - `yellow_box`, `neon_green`, `red_alert`, `cyan_cyber`, `white_clean`, `purple_viral`, `gold_pro`, `transparent_shadow` (sin fondo, con `stroke_width=5` negro sobre texto blanco).
2. **`SUBTITLE_STYLES` (8 estilos ASS):**
   - Cada entrada define `has_box`, `box_color`, `base_color`, `active_color`, `outline_color` (formato ASS `&HAABBGGRR`), `outline`, `shadow`, `uppercase`, `max_words`, `max_chars`, `fontsize`, `bold`, `spacing`, `pop_scale` y `karaoke`.
   - **Modos de agrupación y animación:**
     - *1 palabra con zoom pop (`max_words=1`, `pop_scale=118..120`):* emite `{\fscx<pop>\fscy<pop>\t(0,90,\fscx100\fscy100)}`.
     - *1–2 o 3 palabras con resalte (`max_words=2..3`, `pop_scale=112..115`):* resalta la palabra activa con color + escala mayor.
     - *Karaoke barrido (`karaoke=True`):* configura `PrimaryColour` como color activo y `SecondaryColour` como color base para emitir `{\kf<cs>}` por palabra en un único evento de bloque.
     - *Frase completa (`max_words=5`, `uppercase=False`):* frases largas limpias respetando mayúsculas/minúsculas originales.
3. **CLI / `render_reel`:** aceptar `subtitle_style` como parámetro y como `sys.argv[11]` en `__main__`.

### 2. Reenviar Parámetro en Electron (`main.js`)
- En el handler IPC `export-reel`, leer `subtitleStyle = 'tiktok_neon'` y pasarlo al proceso Python después de `subPosY`.

### 3. Selectores y Nombres Comercialmente Seguros (`renderer/index.html`)
- Ubicar `#selectSubtitleStyle` en el Panel 2 (debajo de `Foto / Marco` y `Generar Subtítulos`, dentro de `#subtitleStyleBox`) y `#selectHookStyle` en el editor de metadata.
- **Regla comercial:** evitar marcas registradas (*TikTok*, *MrBeast*, *Hormozi*) en los textos visibles; usar nombres descriptivos genéricos (ej. *Neón Urbano*, *Impacto Dorado*, *Cian Extremo*, *Karaoke Barrido*) manteniendo intactos los `value` internos.

### 4. Estilos CSS WYSIWYG (`renderer/style.css`)
- Usar atributos `[data-hook-style="..."]` en `.hook-banner` y `[data-sub-style="..."]` en `.subtitles-banner` con `@keyframes subWordPop` para el zoom de entrada.
- Evitar subrayados (`text-decoration: underline`) salvo petición explícita del usuario.

### 5. Sincronización en Vivo y Estados de UI (`renderer/app.js`)
- Persistir `hookStyle` y `subtitleStyle` en `localStorage`.
- Agrupar `state.transcriptWords` en `renderLiveSubtitleAtTime(t)` usando `SUBTITLE_PREVIEW_CFG` con los mismos `maxWords` y `maxChars` que Python.
- Enviar `style: state.hookStyle` y `subtitleStyle: state.subtitleStyle` tanto en exportación individual como por lotes.

---

## ⚠️ Protocolo Anti-Regresión (Trampas Comunes)

1. **Desbordamiento que tapa `<select>` en Flex:** nunca dejar `height: 100%` sin `overflow-y: auto; min-height: 0;` en contenedores con tarjetas dinámicas (como `.view-clip-editor`), porque los selectores inferiores quedan tapados por barras hermanas (`#dailyUsageContainer`).
2. **Desaparición tras cambiar estilo:** si los subtítulos ya están visibles al cambiar `#selectSubtitleStyle`, refrescar el contenido sin activar un `setTimeout` que llame a `applyGlobalSubtitleModeUI()` y los oculte cuando `globalSubtitleMode === "off"`.
3. **Clips con transcripción previa en modo `off`:** al abrir un clip con `has_transcript === true`, cargar `trans_<id>.json` automáticamente aunque el modo global esté en `"off"` para que aparezcan los subtítulos, el botón `Regenerar Subtítulos` y `#subtitleStyleBox`.
4. **Visibilidad contextual:** ocultar `#subtitleStyleBox` (`display: none`) hasta que el clip tenga palabras transcritas (`hasWords`), y deshabilitar/grisar controles de media y espectro cuando no haya stream ni clip activo.

---

## ✅ Verificación Final

```powershell
node --check main.js
node --check renderer/app.js
python -c "from services.video_renderer import VideoRenderer, HOOK_STYLES, SUBTITLE_STYLES; assert len(HOOK_STYLES)==8 and len(SUBTITLE_STYLES)==8; print('OK')"
```
