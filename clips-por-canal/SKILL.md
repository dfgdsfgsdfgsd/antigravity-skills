---
name: clips-por-canal
description: Organiza clips por transmisión o canal con nombre obligatorio de canal, metadatos fusionados en JSON, auto-filtro al cambiar de URL con selector de respaldo y exportación nombrada como Clip N - Canal.mp4. Alias: /filtrar-clips-canal
---

# /clips-por-canal - Organización de Clips y Exportación por Canal

Implementa y audita la separación limpia de clips por transmisión en aplicaciones Electron/Node + Python sin complicar la configuración con subcarpetas por canal.

---

## Ficha de Compatibilidad y Requisitos
- **Stack compatible:** Electron + Node.js + Frontend DOM (`index.html`, `app.js`) + Python (`video_renderer.py`).
- **Requisitos previos:** IPC de metadatos por clip (`save-clip-meta`, `get-clips`) y carpeta única de exportación (`exports/`).

---

## Paso 0: Verificación de Entorno
Antes de aplicar cambios, verifica en el workspace:
1. Que exista `main.js` con handlers `get-clips`, `save-clip-meta` y `export-reel`.
2. Que exista `renderer/index.html` y `renderer/app.js` con lista de clips y modal de carga de URL.
3. Si el proyecto no usa Electron/Python, adapta la persistencia al backend correspondiente (FastAPI/JSON) manteniendo las mismas 4 reglas.

---

## Procedimiento de Implementación (4 Reglas)

### 1. Nombre de Canal Obligatorio en el Modal de Alta
- En `renderer/index.html`, marca el campo de nombre/alias con `*` y `required` + un contenedor de error (`#modalNameValidationStatus`).
- En `submitAddStreamModal()`, valida `!rawName` antes de conectar: si está vacío, muestra aviso en rojo, enfoca el input y aborta (`return`).
- Limpia el borde rojo y el aviso en el evento `input`.

### 2. Persistencia No Destructiva de `stream_url` y `stream_alias`
- En `main.js` (`save-clip-meta`), **siempre fusionar** con el JSON existente (`Object.assign({}, existing, meta || {})`) para que guardar copys de IA nunca borre `stream_url`/`stream_alias` y viceversa.
- En `get-clips`, devolver `stream_url` y `stream_alias` leídos de `meta_<clip_id>.json`.
- Al crear un clip (`triggerClip` / `stopManualRecord`), guardar inmediatamente `{ stream_url, stream_alias }` antes de refrescar la bandeja.

### 3. Auto-Filtro al Conectar + Selector de Respaldo
- Agregar `<select id="clipsChannelFilter">` sobre la bandeja de clips.
- Al conectar o cambiar de URL (o video local), fijar `state.clipsChannelFilter = normalizeStreamFilterKey(url)` y recargar `loadClips()`.
- Al abrir la app sin conexión, mantener `"__all__"` (`Todos los canales (N)`) para poder editar/exportar clips previos sin estar en vivo.
- Agrupar clips antiguos sin metadato de canal bajo `"__untagged__"` (`Anteriores / Sin canal`).
- Cuando se muestra `"__all__"`, agregar una etiqueta discreta del canal en cada tarjeta.

### 4. Exportación Limpia: `Clip <N> - <Canal>.mp4`
- Pasar `outputName` desde `app.js` (priorizando `stream_alias`, con respaldo a título/gancho o `Clip <N>`).
- En `video_renderer.py`, sanitizar `custom_name` eliminando caracteres inválidos de Windows (`<>:"/\|?*`), emojis problemáticos y `#` (evita romper rutas `/exports/...`).
- Si el archivo `Clip <N> - <Canal>.mp4` ya existe en `exports/`, añadir `_{timestamp}` para no sobrescribir exportaciones previas.

---

## Protocolo Anti-Regresión
- Nunca sobrescribir `meta_<clipId>.json` sin leer y fusionar primero las claves existentes.
- Mantener el canal conectado visible en `#clipsChannelFilter` incluso cuando todavía tiene `0` clips.
- Verificar sintaxis con `node --check main.js`, `node --check renderer/app.js` y `python -m py_compile services/video_renderer.py`.
