---
name: telemetria-freemium-dia1
description: Implementa paquete de bienvenida Día 1 (24 h con cuotas ampliadas y export sin marca de agua pasando a cuotas base y marca desde el Día 2+), banner UI solo al límite, setContentProtection solo en builds empaquetados y telemetría acumulativa por PC (uptime total, clips grabados y exportados) con resumen consolidado en Google Sheets. Alias: /bienvenida-freemium
---

# /telemetria-freemium-dia1 - Onboarding Día 1 y Telemetría Acumulativa en Electron

Esta skill se activa con `/telemetria-freemium-dia1` o `/bienvenida-freemium`. Extiende `/proteger-freemium-electron` y `/ota-telemetria-electron` con conversión amigable de primer día y métricas reales acumuladas por máquina en Google Sheets.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js 18+ + Electron + HTML5/CSS/JS + Google Apps Script` (opcional Python/FFmpeg si el renderizador recibe flag `is_pro` / `skipWatermark`).
- **Requisitos previos:** `telemetry.js` (`telemetry_machine.json` en `%APPDATA%` con `first_installed_at`), `license_control.js`, entrypoint `main.js` y hoja en Google Sheets para el endpoint webhook.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de editar código, comprobar que existen los módulos base en el proyecto:

```powershell
Test-Path "package.json"; Test-Path "main.js"; Test-Path "telemetry.js"; Test-Path "license_control.js"
```

- *Si falta `telemetry.js`:* implementar primero `/ota-telemetria-electron`.
- *Si falta `license_control.js`:* implementar primero `/proteger-freemium-electron`.
- *Compatibilidad de shell:* en Windows PowerShell usar `;` para encadenar comandos (no `&&` en PS 5.1).

---

## 🛠️ Procedimiento de Implementación en 5 Pasos

### 1. Ventana de Bienvenida de 24 Horas (`license_control.js`)
- Calcular la ventana de bienvenida con base en `first_installed_at` guardado en `telemetry_machine.json`:
  ```javascript
  const FIRST_DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
  function isFirstInstallDay(nowMs = Date.now()) {
    const installedMs = getFirstInstalledAtMs();
    if (installedMs === null) return false;
    const elapsed = nowMs - installedMs;
    return elapsed >= 0 && elapsed < FIRST_DAY_WINDOW_MS; // bloquea retroceso de reloj
  }
  ```
- Devolver cuotas diferenciadas según `isFirstInstallDay()`:
  - **Día 1 (primeras 24 h):** `8` capturas, `8` exports y `8` transcripciones IA.
  - **Día 2+ (pasadas 24 h):** `3` capturas, `3` exports y `3` transcripciones IA (sobrescribible vía Gist con `day1_*` y `free_*`).
- Exportar `isFirstInstallDay` y `setFirstInstalledAt` (invocando `setFirstInstalledAt(machineInfo.first_installed_at)` desde `startLicenseService`).

### 2. Exportación Limpia en Día 1 y Flag `skipExportWatermark` (`main.js`)
- Al invocar el renderizador (`export-reel`), separar la licencia PRO del regalo de primer día:
  ```javascript
  const isPro = Boolean(blockState && blockState.isPro === true);
  const isFirstDay = !isPro && licenseControl.isFirstInstallDay();
  const skipExportWatermark = isPro || isFirstDay;
  ```
- Pasar `String(skipExportWatermark)` al motor de renderizado para suprimir la marca de agua durante las primeras 24 h, pero registrar `isPro` y `firstDayGift: isFirstDay` reales en telemetría.
- Exponer `isFirstDay` y `skipExportWatermark` en `license:get-daily-usage`.
- Mantener `mainWindow.setContentProtection(app.isPackaged && !isPro)` para no bloquear capturas al desarrollador mientras ejecuta en modo dev (`iniciar.bat`).

### 3. UI No Intrusiva y Banner Solo al Límite (`renderer/index.html` + `style.css` + `app.js`)
- En `.phone-watermark`, usar presentación horizontal transparente sin tapar el video (`transform: none; background: transparent; border: none; text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);`).
- Mostrar `#phoneWatermark` (`"TowersClip FREE • Límite Diario Alcanzado"`) **solo** cuando `!isPro` y se agotó la cuota diaria (`usage.canExport === false || usage.allowed === false || (usage.capture && usage.capture.allowed === false)`).
- En la barra inferior, diferenciar el estado:
  - **Día 1:** `🎁 Día 1 (Sin marca): X/8 cap • Y/8 exp`
  - **Día 2+:** `🎬 FREE hoy: X/3 capturas • Y/3 exports`

### 4. Telemetría Acumulativa por PC y Cierre `session_end` (`telemetry.js` + `main.js`)
- Persistir en `telemetry_machine.json` los totales acumulados históricos:
  - `total_uptime_sec`, `total_clips_cut` y `total_reels_exported`.
- Usar `flushSessionUptime()` con incremento por `deltaSec = Math.floor((now - lastAccountedAtMs) / 1000)` avanzando `lastAccountedAtMs += deltaSec * 1000` (evita doble conteo y no pierde fracciones de segundo).
- Incrementar `total_clips_cut` en `recordEvent('clip_cut', ...)` y `total_reels_exported` en `recordEvent('reel_exported', ...)`.
- Llamar `res.resume()` dentro del callback `https.request` y en `main.js` interceptar `app.on('before-quit', ...)` con timeout máximo de `1.5 s` (`Promise.race`) para emitir `session_end` con flag anti-duplicado (`exitFlushed`) cuando existe endpoint configurado.

### 5. Google Apps Script con Bitácora + `Resumen Máquinas`
- Implementar `doPost(e)` protegido con `LockService.getScriptLock().waitLock(10000)`:
  - **Hoja 1 (bitácora cronológica):** `Fecha | Machine ID | Evento | Plan | Versión | Sesiones | Sesión Actual (min) | Tiempo Total Acum. (min) | Clips Grabados Totales | Reels Exportados Totales | SO / Hardware | Detalle`.
  - **Pestaña 2 (`Resumen Máquinas`):** buscar `machine_id` y actualizar o insertar 1 sola fila por usuario con `Primera Instalación | Última Conexión | Plan | Versión | Sesiones Totales | Tiempo Activo Total (min) | Clips Grabados Totales | Reels Exportados Totales | SO / Hardware | Último Evento`.

---

## 🛡️ Protocolo Anti-Regresión

1. **Nunca bloquear el cierre de la app offline:** limitar `flushSessionOnExit` a `1500 ms` máximo y guardar `telemetry_machine.json` de forma síncrona antes de cerrar.
2. **Guardia `exitFlushed`:** `before-quit` re-invoca `app.quit()` tras terminar el flush; proteger `flushSessionOnExit` con bandera para no duplicar filas `session_end`.
3. **Anti-rollback de reloj:** exigir `elapsed >= 0 && elapsed < FIRST_DAY_WINDOW_MS` para impedir extender el Día 1 atrasando la fecha de Windows.
4. **Cuidar retorno de funciones IPC de captura:** verificar siempre que `cutClipFromBuffer()` retorne `{ success: true, ... }` (y no solo `clip_id`) para que `recordClipCapture()` y `telemetry.recordEvent('clip_cut')` contabilicen cada captura.
