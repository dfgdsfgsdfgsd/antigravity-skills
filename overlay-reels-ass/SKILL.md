---
name: overlay-reels-ass
description: Renderizado 9:16 fiel al simulador DOM con Pillow RGBA (emojis a color sin tofu, caja redondeada con barra lateral), subtítulos ASS sin solapamientos y expresión de paneo plana anti-error -22 en FFmpeg. Alias: /exportar-reels-fiel
---

# /overlay-reels-ass - Overlay PNG Fiel al Simulador, Subtítulos ASS sin Solape y Paneo Plano FFmpeg

Esta skill se activa con `/overlay-reels-ass` o su alias `/exportar-reels-fiel`. Resuelve tres fallos críticos al exportar Reels/Shorts 9:16 con **Python + Pillow + FFmpeg (`libass`)** en Windows/Electron:

1. **`drawtext` no replica estilos CSS modernos ni emojis:** muestra fuente serif genérica, rectángulos sin radio ni barra lateral de acento y cuadros vacíos `□` (tofu) en emojis (`⚠️`, `⚡`, `🚨`).
2. **Subtítulos dobles apilados o ausentes en `libass`:** palabras seguidas de Whisper con el mismo `start` o duración `0` provocan que dos líneas `Dialogue:` se dibujen una encima de la otra; o fallan silenciosamente si `words` viene vacío o la caché previa estaba corrupta.
3. **Error `-22 (Invalid argument)` y archivos `.mp4` de 0 bytes al exportar paneos manuales:** más de ~100 `if(lt(t,...))` anidados recursivamente en el filtro `crop=` desbordan el parser de expresiones de FFmpeg.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Python 3.9+ + Pillow (PIL) + FFmpeg (con libass) + Node.js/Electron (opcional para pre-transcripción)`
- **Requisitos previos:**
  - `ffmpeg` y `ffprobe` disponibles en `PATH` con soporte `ass` y `libx264`.
  - `Pillow` instalado (`pip install pillow`).
  - En Windows: fuentes `C:\Windows\Fonts\segoeuib.ttf` (o `arialbd.ttf`) y `seguiemj.ttf` para emojis a color.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de modificar el renderizador o lanzar pruebas, comprobar que el entorno cumple con los binarios y librerías requeridos:

```powershell
python -c "import PIL; print('Pillow:', PIL.__version__)"
ffmpeg -filters 2>$null | findstr "ass overlay"
```

- *Si Pillow no está instalado:* ofrecer instalar `pip install pillow` o activar el fallback `drawtext` limpiando emojis con regex (`re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", "", text)`).
- *Si `libass` no está compilado en FFmpeg:* advertir antes de usar el filtro `ass=`.

---

## 🛠️ Procedimiento de Implementación Paso a Paso

### Paso 1: Overlay PNG RGBA `1080×1920` con Pillow + Color Emoji (`seguiemj.ttf`)

Sustituye `drawtext` para el título/gancho superior y la marca de agua generando una sola imagen transparente `1080×1920` RGBA y superponiéndola en un paso con `[vmain][1:v]overlay=0:0[vout]`:

1. **Separar corridas de texto vs emojis** (`_split_text_emoji_runs`):
   - Eliminar `\ufe0f` para evitar avances fantasma.
   - Dibujar texto con `segoeuib.ttf` (fallback `arialbd.ttf`) y emojis con `seguiemj.ttf` usando `embedded_color=True`.
2. **Estética exacta de tarjeta moderna (`.hook-banner`):**
   - Sombra suave inferior con `rounded_rectangle` (`rgba(0,0,0,125)`).
   - Caja oscura redondeada (`rgba(0,0,0,217)`, radio `20px`) con barra lateral de acento izquierda (`14px`, `#ffeb3b` o color tema) recortada limpiamente mediante máscara alfa `L`.
   - Envoltura multilínea automática (`_wrap_mixed_lines`) centrada respecto al área útil.
3. **Filtro FFmpeg en 1 paso:**
   ```text
   -i input.mp4 -i overlay.png -filter_complex "[0:v]crop=...,scale=1080:1920:flags=bicubic,ass='...'[vmain];[vmain][1:v]overlay=0:0[vout]" -map "[vout]" -map "0:a?"
   ```

---

### Paso 2: Subtítulos ASS con Cero Solapamiento (`BorderStyle=3`)

1. **Sanitizar intervalos secuenciales antes de escribir `.ass`:**
   - Whisper a veces emite palabras con duración `0` y el mismo `start` que la siguiente (ej. `4.76 -> 4.76` y `4.76 -> 4.92`).
   - Al construir los eventos `Dialogue:`, forzar estrictamente `prev["end"] <= start < end`:
     ```python
     if events:
         prev = events[-1]
         if start < prev["end"]:
             prev["end"] = start
         if prev["end"] <= prev["start"]:
             mid = round(prev["start"] + 0.08, 2)
             prev["end"] = mid
             start = mid
     if end <= start:
         end = round(start + 0.12, 2)
     ```
2. **Estilo alineado al simulador DOM + fallback sin `words`:**
   - Usar `BorderStyle=3` con fondo oscuro semitransparente (`&HCC000000`), fuente `Segoe UI` Bold (`-1`) y palabra activa en verde neón (`&H0076E600&`, BGR de `#00e676`).
   - Si `data["words"]` viene vacío pero existe `data["text"]`, repartir palabras proporcionalmente según la duración obtenida con `ffprobe`.
   - Si se exporta desde Node/Electron (`export-reel`), validar que `trans_<id>.json` exista y tenga `words` o `text` antes de omitir Whisper, usando timeout `>= 120000` ms.

---

### Paso 3: Expresión de Crop Plana (`gte*lt`) + Limpieza de Archivos Rotos

Nunca generar cadenas recursivas `if(lt(t,...), ..., if(lt(t,...)))` cuando un usuario graba decenas o cientos de keyframes de paneo:

1. **Simplificar y acotar nodos** (`dx >= 12` o `dt >= 0.5`, máximo `60` keyframes por remuestreo uniforme).
2. **Construir suma plana (profundidad = 0):**
   ```python
   terms = [f"lt(t,{t0})*{x0}"]
   for k1, k2 in pairs:
       dt = max(0.02, round(t2 - t1, 2))
       terms.append(f"gte(t,{t1})*lt(t,{t2})*({x1}+({x2}-{x1})*(t-{t1})/{dt})")
   terms.append(f"gte(t,{t_last})*{x_last}")
   expr = "+".join(terms)
   ```
3. **Captura de stderr y limpieza en error:** ejecutar `subprocess.run(..., stderr=subprocess.PIPE, check=True, text=True)` y, en `except subprocess.CalledProcessError`, borrar `output_path` si quedó creado con `0` bytes para no ensuciar `exports/`.

---

### Paso 4: Paridad 1:1 de Escala, Centrado Vertical y Posición con el Visor DOM

Para que el video exportado (`1080×1920`) coincida visualmente con la vista previa del editor (~`235px` de ancho útil, escala `~4.6×`):

1. **Tamaños de fuente calibrados al visor (`100%`):**
   - **Título (`0.85rem` en CSS):** `txt_sz = round(64 * hook_scale)`, `em_sz = round(60 * hook_scale)` (tope `104px` / `98px`).
   - **Subtítulos (`0.95rem` en CSS):** `font_sz = round(70 * sub_scale)` en ASS (`PlayResX: 1080`, `PlayResY: 1920`).
2. **Centrado vertical real en mayúsculas + padding (`pad_x=44`, `pad_y=30`):**
   - Medir la tinta real de mayúsculas planas con `draw.textbbox((0, 0), "HM", font=txt_font)` (`cap_top`, `cap_bot`) para eliminar el espacio muerto de descendentes (`g, j, p, q, y`) y de tildes (`Á`).
   - Calcular `inked_h = max(0, len(lines) - 1) * line_h + max(20, cap_bot - cap_top)` (**nunca** `max(1, ...)` o añade una línea vacía extra en títulos de 1 línea).
   - Dibujar iniciando en `cur_y = box_y + pad_y - cap_top` y usar sombra inferior discreta (`+5px`, `alpha * 0.42`) para que la caja abrace el texto con margen idéntico arriba y abajo.
3. **Alineación vertical ASS (`MarginV`) vs CSS `bottom`:**
   - Como `libass` (`Alignment=2`) mide `MarginV` hasta la línea base mientras CSS `bottom` mide hasta el borde exterior inferior de la caja, sumar **`+ 34px`** a `margin_v` (`round(((100 - sub_pos_y) / 100) * 1920) + 34`).

---

## 🛡️ Protocolo Anti-Regresión

1. **Escapado de ruta ASS en Windows:** convertir `\` a `/` y `:` a `\:` dentro de comillas simples (`ass='D\:/Ruta con espacios/archivo.ass'`).
2. **Validación automática post-cambio:** verificar que todos los eventos `Dialogue:` cumplen `end > start` y `start >= prev_end`, y extraer 1 fotograma real con `ffmpeg` para inspeccionar visualmente título, emoji, subtítulos y marca de agua.
3. **Limpieza temporal:** borrar siempre `_subs_*.ass` y `_overlay_*.png` en el bloque `finally`.
