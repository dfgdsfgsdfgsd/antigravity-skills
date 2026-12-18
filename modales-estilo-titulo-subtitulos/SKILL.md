---
name: modales-estilo-titulo-subtitulos
description: Implementa modales flotantes arrastrables y redimensionables para Estilo de Título y Estilo de Subtítulos con vista previa en tiempo real al pasar el cursor (hover) en Diseño y Fuentes, color personalizado con paleta nativa, ancho ajustable hasta 10px de margen, caja con bloqueo de opacidad y arrastre vertical centrado sobre el video. Alias: /modales-titulo-subtitulos, /ui-titulo-subtitulos
---

# /modales-estilo-titulo-subtitulos - Modales Flotantes de Estilo para Título y Subtítulos

Esta skill estandariza la interfaz flotante de diseño en tiempo real para **Título** y **Subtítulo** sobre reproductores de video 9:16 (Electron, Web o Node Studio), sin tapar el video y manteniendo ambos overlays independientes de otros elementos (como tarjetas de comentarios).

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack Compatible:** HTML5 / CSS3 / JavaScript Vanilla (funciona en Electron, Web y servidores Node/Python).
- **Fuentes Incluidas:** `Segoe UI`, `Impact`, `Arial Black`, `Montserrat`, `Anton`, `Bebas Neue`, `Poppins`, `Luckiest Guy`, `Bangers`, `Trebuchet MS`, `Georgia`.
- **Dependencias Externas:** **0** (CSS + JS puro + `<input type="color">` nativo).

---

## 🛠️ Arquitectura y Reglas Clave

### 1. Modales Flotantes, Arrastrables y Redimensionables
- El contenedor padre (`.v3c-modal-backdrop`) usa `background: transparent; pointer-events: none;` para **no oscurecer ni tapar el reproductor de video** mientras se edita.
- La tarjeta (`.v3c-modal-card`) usa `pointer-events: auto; position: fixed; resize: both; overflow-y: auto;` con barra de desplazamiento delgada (`6px`, sin flechas) y esquina de redimensionado visible (`::-webkit-resizer`).
- Arrastrable desde la cabecera (`.v3c-modal-head`) con `e.preventDefault()`, `setPointerCapture` y límites dentro de `window.innerWidth` / `window.innerHeight`.
- Bloquear selección accidental de texto en la UI (`user-select: none` global, `user-select: text` solo en `input`/`textarea`).

### 2. Desplegable de Diseño con Vista Previa en Hover + Color Personalizado
- Usar un dropdown custom en lugar de `<select>` nativo para soportar `mouseenter` en cada opción y reflejar el diseño **en tiempo real** sobre el video sin necesidad de hacer clic.
- Incluir al final la opción **`Personalizado`** con icono arcoíris (`conic-gradient`) que al hacer clic dispara `input[type="color"].click()` y actualiza color, borde y swatch en tiempo real (`oninput`), soportando también exportación en backend (`custom:#RRGGBB`).
- No anular la selección de diseño cuando `Caja` está destildado: `Caja` solo controla si el fondo es transparente o negro con opacidad.

- **Botones Tipográficos con Hover en Tiempo Real:** cada botón de **Fuente** se renderiza con su propia `font-family` (incluyendo **Bangers**). `onmouseenter` aplica vista previa; `onclick` confirma.
- **Nitidez en Fuentes Display (`Bangers`, `Luckiest Guy`, `Anton`, `Bebas Neue`, `Impact`):** usar `font-weight: 400` y `letter-spacing: 1.2px` (evita el engrosamiento falso del navegador que junta letras) junto con `paint-order: stroke fill` y `-webkit-text-stroke` negro para lograr el contorno limpio estilo CapCut/Reels.

### 4. Escala Unificada, Ancho con Margen 10px y Bloqueo de Opacidad
- **Tamaño:** misma escala en ambos modales (`60%` a `180%`, valor inicial `80%`).
- **Ancho:** slider `30%` a `100%` (`100%` = `calc(100% - 20px)`, es decir **10 px** de margen por lado), con `box-sizing: border-box`, `overflow-wrap: break-word` y auto-ajuste de fuente si una palabra larga supera el ancho de la caja.
- **Caja + Opacidad:** al destildar `Caja`, deshabilitar el slider de opacidad (`disabled = true`, `opacity: 0.35`, `cursor: not-allowed`).
- **Arrastre Vertical Centrado:** mantener `left: 50%` fijo al arrastrar Título o Subtítulo sobre el video para que nunca se descentren horizontalmente; mostrar `cursor: ns-resize` y un contorno discontinuo al pasar el mouse o arrastrar (`.overlay:hover, .overlay.dragging { outline: 1.5px dashed rgba(255, 235, 59, 0.85); outline-offset: 3px; }`, usando verde `rgba(0, 230, 118, 0.85)` en Subtítulos).
- **Padding Simétrico:** evitar saltos de línea iniciales/finales dentro del HTML del overlay con `white-space: pre-line` para que el padding superior e inferior sean idénticos.

### 5. Estética Oscura de `vivo 3c` y Exportación Backend
- **Paleta del modal (`vivo 3c`):** fondo `#12161f` / `#161b22`, inputs y chips en `#0b0e14` / `#0d1117`, bordes `#21262d` / `#30363d`, acento amarillo `#ffeb3b` / `#eab308` en **Estilo de Título** y verde `#00e676` / `#10b981` en **Estilo de Subtítulos** (con borde activo verde y check `✓` en opciones de diseño).
- **Integración con Renderizador (`video_renderer.py` / Remotion):** cuando el usuario elige color **Personalizado**, enviar `custom:#RRGGBB` como identificador de estilo para que el motor de exportación (Pillow/FFmpeg o Remotion) aplique exactamente el mismo color sin cambiar la firma de comandos.

### 6. Arquitectura Unificada, Presets, Cierre Rápido y Persistencia
- **Lógica Unificada (`applyStyle(kind)`):** usar una tabla de IDs (`STYLE_TARGETS = { title, subtitle }`) y un único `applyCustomColor(kind, hex)` en lugar de duplicar funciones entre Título y Subtítulos.
- **Presets y Acciones Rápidas:** incluir botones de 1 clic (**Hormozi**, **MrBeast**, **Minimal**), **Copiar al otro** (`copyStyleToOther`) y **Restablecer** (`resetStyle`) sincronizando todos los controles con `syncModalInputs(kind)`.
- **Cierre con Clic Fuera y `Esc`:** cerrar listas desplegables al hacer clic fuera de `.v3c-design-wrap`; con la tecla `Escape`, cerrar primero cualquier lista abierta y, si no hay listas abiertas, cerrar el modal flotante.
- **Persistencia en `localStorage` (`200 ms` debounce):** guardar con `JSON.stringify` estados (`titleState`, `subState`), textos, visibilidad, posición Y de cada overlay y posición/tamaño (`ResizeObserver`) de ambos modales para restaurar todo al recargar.


