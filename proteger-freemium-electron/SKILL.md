---
name: proteger-freemium-electron
description: Blindaje integral anti-bypass para apps Freemium en Electron: bloqueo nativo de captura de pantalla (setContentProtection), marca de agua en vista previa, topes diarios en captura/IA/exportación, lease PRO en RAM anti-firewall, Gist API sin caché CDN y vencimiento mensual automático. Alias: /blindar-freemium
---

# /proteger-freemium-electron - Blindaje Anti-Bypass Freemium + PRO en Electron

Esta skill se activa con `/proteger-freemium-electron` o `/blindar-freemium`. Complementa a `/kill-switch-electron` y `/licencias-serial-sha256` cerrando los 4 vectores clásicos de evasión en planes gratuitos o suscripciones mensuales de escritorio:

1. **Grabar el simulador/vista previa con OBS o Game Bar** sin pasar por el botón Exportar.
2. **Capturar o usar IA ilimitadamente** acumulando clips en disco.
3. **Bloquear GitHub en el Firewall de Windows** tras activar PRO para no perder `isPro: true` en RAM.
4. **Olvido de revocación mensual** o demoras de caché CDN (`gist.githubusercontent.com`) tras quitar PRO en el panel admin.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron + HTML5/CSS/JS` (Windows 10/11).
- **Requisitos previos:** `BrowserWindow` en `main.js`, módulo `license_control.js` con `%APPDATA%\daily_usage.json` y control remoto vía GitHub Gist (`admin.html`).

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Comprobar que existen el módulo de licencias y el entrypoint principal de Electron:

```powershell
Test-Path "package.json"; Test-Path "main.js"; Test-Path "license_control.js"
```

- *Si falta `license_control.js`:* ejecutar primero `/kill-switch-electron`.

---

## 🛠️ Procedimiento de Blindaje en 5 Capas

### 1. Protección Nativa Anti-Captura de Pantalla (`main.js` + `license_control.js`)
- En `createWindow()` y tras cada evaluación de licencia:
  ```javascript
  if (typeof mainWindow.setContentProtection === 'function') {
    mainWindow.setContentProtection(!licenseControl.getBlockState().isPro);
  }
  ```
- En Windows, OBS Studio, Xbox Game Bar y Discord ven la ventana **negra** en cuentas FREE y se desactiva al validar **PRO**.

### 2. Marca de Agua Visible en Vista Previa (`renderer/index.html` + `style.css` + `app.js`)
- Insertar `<div id="phoneWatermark" class="phone-watermark">` centrada sobre el contenedor de video/simulador con `pointer-events: none; transform: rotate(-16deg);`.
- Controlarla con `syncPhoneWatermarkUI(isPro)` (`display: isPro ? "none" : "block"`) al iniciar, al recibir `license:status` y al actualizar el plan.

### 3. Cuotas Diarias Parametrizadas (`capture`, `ai`, `export`) en `daily_usage.json`
- Usar helpers compartidos `checkDailyQuota(field, limit, isPro)` y `recordDailyQuota(field, timeField)` en `license_control.js`:
  - **Capturas (`F9` / Grabación manual):** ej. `5/día` (`free_capture_limit`).
  - **Transcripción IA (`transcribe`):** ej. `5/día` (`free_ai_limit`); respetar resultados cacheados en disco sin consumir cuota y detener bucles de cola automática en segundo plano cuando devuelva `daily_ai_limit_reached`.
  - **Exportaciones (`export-reel`):** ej. `3/día` (`free_clip_limit`).

### 4. Lease PRO en RAM Anti-Firewall + Fetch Sin Caché CDN
- Guardar `lastProVerifiedAt = Date.now()` al confirmar `isPro === true` desde la nube y exponer `enforceProValidity()`:
  - Si `Date.now() - lastProVerifiedAt > PRO_LEASE_TTL_MS` (ej. `30 * 60 * 1000`), degradar `isPro` a `false` aunque el `catch` de red falle por firewall o desconexión.
- Si la URL es `gist.githubusercontent.com/.../<gistId>/...`, consultar primero `https://api.github.com/gists/<gistId>?_t=...` (propagación en 0s) con fallback a `/raw/`.
- Invocar `ensureFreshLicense(..., 60000)` antes de `export-reel` y `ensureFreshLicense(..., 120000)` antes de `trigger-clip` / `start-manual-record`.

### 5. Vencimiento Mensual Automático (`{ id, exp }`) en `pro_machines` y `admin.html`
- Soportar tanto strings legados (`"sha256:..."`) como objetos `{ "id": "sha256:...", "exp": "YYYY-MM-DD" }`.
- En `admin.html`, añadir selector de duración (`30`, `90`, `365 días` o sin vencimiento) e índice seguro al eliminar (`removeProMachine(idx)`).

---

## 🛡️ Protocolo Anti-Regresión

1. **Nunca dejar recursión infinita en colas IA de fondo** al devolver `daily_ai_limit_reached`: cortar el loop inmediatamente en el frontend.
2. **Retrocompatibilidad de `pro_machines`:** aceptar entradas planas (string) junto a objetos `{ id, exp }`.
3. **No bloquear exports legítimos por error transitorio de red dentro del TTL:** `PRO_LEASE_TTL_MS` (30 min) absorbe microcortes reales mientras impide mantener PRO indefinidamente tras bloquear GitHub o hibernar el equipo.
