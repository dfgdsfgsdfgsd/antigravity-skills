---
name: manual-visual
description: Genera un Manual de Usuario práctico e ilustrado (.md y .docx) capturando pantallas reales de la aplicación Electron/Web en modo offscreen, anotando mapas visuales numerados con Pillow e incrustando los PNG en Microsoft Word. Alias: /manual-con-capturas
---

# /manual-visual - Generador de Manual de Usuario con Capturas Reales (.md + .docx)

Esta skill se activa con `/manual-visual` o `/manual-con-capturas` (o cuando el usuario pide *"crea un tutorial de cómo usar el programa con capturas de pantalla"*). A diferencia de `/armar-libro` (orientado a arquitectura e ingeniería dual), **`/manual-visual` documenta la operación paso a paso para el usuario final** usando capturas auténticas de la UI del proyecto.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron` *(o HTML/Frontend Web)* `+ Python (Pillow + python-docx)`
- **Requisitos previos:**
  - Frontend HTML/CSS/JS local del proyecto (ej. `renderer/index.html`, `index.html`).
  - Binario de Electron instalado en `node_modules/electron/dist/electron.exe` (para apps Electron) o navegador headless.
  - Python con **Pillow** (`PIL`) y compilador DOCX de `/armar-libro` (`C:\Users\Daniel\.gemini\config\skills\armar-libro\scripts\md_to_docx.py`).

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de ejecutar capturas, verificar que el proyecto tiene interfaz HTML, Electron y librerías de imagen/DOCX:

```powershell
Test-Path "node_modules\electron\dist\electron.exe"; python -c "import PIL, docx; print('OK PIL + docx')"
```

- *Si falta `electron.exe`:* usar Playwright/Chromium/Edge headless contra la URL local del proyecto.
- *Si falta `PIL` o `python-docx`:* instalar con `pip install pillow python-docx`.

---

## 🛠️ Procedimiento de Ejecución en 5 Pasos

### Paso 1: Auditar la UI Real, Botones y Atajos de Teclado
1. Inspeccionar `renderer/index.html`, `renderer/app.js` y `main.js` para listar con exactitud:
   - Nombres literales de botones, pestañas y modales.
   - Flujos principales (instalación/SmartScreen, conexión de datos/stream, acción principal, edición, exportación y licencia/OTA).
   - Atajos de teclado reales (`globalShortcut`, `keydown` listeners) y rutas reales de salida (ej. `Videos\<App>`).

### Paso 2: Capturar Pantallas Reales en Electron Offscreen (`offscreen: true`)
Crear un script temporal **en la carpeta scratch** (sin ensuciar el repositorio del proyecto) que:
1. Registre mocks limpios de `ipcMain.handle(...)` respetando los tipos exactos que espera `preload.js` (timestamps reales, `Machine ID`, estado de versión, listas guardadas en `localStorage`).
2. Abra un `BrowserWindow` oculto con `webPreferences: { offscreen: true, preload: ... }`, `setFrameRate(60)` y listener `paint`.
3. Para cada estado clave (vista principal, modales principales, pestaña de edición, configuración/licencia):
   - Ejecute cambios en el DOM (`executeJavaScript`).
   - Espere dos `requestAnimationFrame`, dispare `win.webContents.invalidate()`, espere a que incremente `paintCount` + `500 ms` de asentamiento para transiciones CSS y guarde `latestImage.toPNG()` en `assets/screenshots/`.
4. **Inspección visual obligatoria:** abrir cada `.png` generado para verificar que no haya frames repetidos de un modal anterior ni textos `Invalid Date` o listas vacías.

### Paso 3: Crear Mapa Numerado y Recortes Específicos por Sección con Pillow
1. Cargar la captura completa con Pillow y leer las dimensiones reales `w, h = img.size` *(en Windows con escalado DPI 125% una ventana `1400x860` genera `1750x1030`)*.
2. **Vista panorámica (`01_mapa_interfaz.png`):** dibujar badges numerados (`1`, `2`, `3`...) usando **coordenadas proporcionales** `(w * fx, h * fy)` con aro oscuro exterior y relleno de alto contraste.
3. **Recortes dedicados por sección (clave para Word):** además del mapa general, recortar en imágenes separadas cada zona clave para que el texto y los botones se vean grandes y legibles al insertarse en DOCX:
   - Barra superior dividida en bloques funcionales (`02a_...`, `02b_...`).
   - Cada panel de trabajo individual (`04_panel1_...`, `05_panel2_...`, `06a/06b_panel3_...`).
   - Modales recortados ajustadamente alrededor de su tarjeta, eliminando márgenes oscuros vacíos alrededor.
4. Volver a abrir todas las imágenes recortadas para confirmar que ningún círculo tapa textos y no quedaron bordes cortados o píxeles de paneles vecinos.

### Paso 4: Redactar el Manual Dual (`.md` + `.docx`) y Blindar `.gitignore`
1. Escribir `MANUAL_USUARIO_<NOMBRE>.md` con tabla mapeada a los números de `01_mapa_interfaz.png`, paso a paso ilustrado con `![Descripción](assets/screenshots/...)`, nota de Windows SmartScreen y tabla final de atajos de teclado verificados.
2. Si `.gitignore` bloquea `*.png`, añadir la excepción:
   ```gitignore
   !assets/screenshots/*.png
   ```
3. Compilar a Word con el motor de `/armar-libro` (que incrusta automáticamente `![alt](path)`):
   ```powershell
   python "C:\Users\Daniel\.gemini\config\skills\armar-libro\scripts\md_to_docx.py" "MANUAL_USUARIO_<NOMBRE>.md"
   ```
4. Verificar que las imágenes quedaron embebidas dentro del `.docx`:
   ```powershell
   python -c "from docx import Document; print(len(Document('MANUAL_USUARIO_<NOMBRE>.docx').inline_shapes))"
   ```
5. Si existe `HISTORIAL_VERSIONES_LIBRO.txt`, registrar la nueva edición.

### Paso 5: Limpieza Final
- Eliminar capturas intermedias sin anotar que ya no se referencien en el Markdown y mantener los scripts de captura en la carpeta temporal fuera del proyecto.

---

## 🛡️ Protocolo Anti-Regresión

1. **Bug del frame congelado en Electron oculto:** Sin `offscreen: true` ni espera explícita de `paint` + `invalidate()`, `capturePage()` suele devolver el frame del estado anterior al cambiar de modal. Verifica siempre tamaños de archivo e inspecciona cada PNG.
2. **Desfasaje de anotaciones por DPI de Windows:** Nunca usar coordenadas absolutas asumidas; calcular siempre sobre `w, h = img.size`.
3. **Capturas excluidas silenciosamente de Git:** Revisar `.gitignore` antes de `git add` cuando el proyecto tenga reglas globales `*.png`.
4. **Cero alucinaciones en atajos y rutas:** Documentar únicamente botones, teclas y carpetas verificadas en el código fuente actual.
