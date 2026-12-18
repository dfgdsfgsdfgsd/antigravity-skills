---
name: crash-logs-electron
description: Captura automática de crashes, excepciones no controladas y errores de renderizado en aplicaciones Electron (Node.js + BrowserWindow), guardando crash_logs.log rotado en %APPDATA% y enviando eventos app_crash al endpoint de telemetría (Google Sheets / Webhook). Alias: /crash-report, /reportar-crashes
---

# /crash-logs-electron - Captura y Reporte Automático de Crashes y Logs

Esta skill agrega un sistema de **reporte automático de errores y caídas** sobre aplicaciones **Electron**, complementando a `/ota-telemetria-electron`. Permite detectar fallos reales en las PCs de los usuarios sin pedirles capturas de pantalla ni archivos manuales.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack Compatible:** Electron (v18+), Node.js (v16+), Windows / macOS / Linux.
- **Requisitos Previos:** `telemetry.js` (con `buildPayload` y `postPayload`), `main.js`, `preload.js` y código del renderer (`app.js`).
- **Almacenamiento Local:** `%APPDATA%\<AppName>\crash_logs.log` (con rotación automática para no llenar el disco).

---

## 🛠️ Arquitectura en 4 Puntos

### 1. Logger Rotado y Envío con Timeout (`telemetry.js`)
- Escribir cada error en `crash_logs.log` dentro de `app.getPath('userData')` con fecha ISO, versión, origen (`source`), mensaje y stack trace.
- Si `crash_logs.log` supera `512 KB`, truncar conservando los últimos `128 KB`.
- Enviar `app_crash` al webhook configurado usando `Promise.race` con tope de `2000 ms` para no bloquear el cierre ni fallar si el usuario está offline:

```javascript
async function reportCrash(source, errOrMsg, extraStack = '') {
  const message =
    errOrMsg && typeof errOrMsg === 'object' && errOrMsg.message
      ? String(errOrMsg.message)
      : String(errOrMsg || 'Error desconocido');
  const stack =
    errOrMsg && typeof errOrMsg === 'object' && errOrMsg.stack
      ? String(errOrMsg.stack)
      : String(extraStack || '');

  appendCrashLog(source, message, stack);
  const compactDetail = `[${source}] ${message} | ${stack.replace(/\s+/g, ' ').slice(0, 350)}`.trim();
  const payload = buildPayload('app_crash', compactDetail);
  if (!telemetryUrl) return;
  await Promise.race([
    postPayload(payload, 2000),
    new Promise((resolve) => setTimeout(resolve, 2000))
  ]);
}
```

### 2. Captura en el Proceso Principal (`main.js`)
- Interceptar excepciones globales de Node.js y caídas del proceso de renderizado de Chromium:

```javascript
mainWindow.webContents.on('render-process-gone', (event, details) => {
  telemetry.reportCrash('renderer_gone', `reason=${details.reason} exitCode=${details.exitCode}`);
});

ipcMain.on('telemetry-crash', (event, payload) => {
  if (!payload) return;
  telemetry.reportCrash(payload.source || 'renderer', payload.message || 'Error UI', payload.stack || '');
});

process.on('uncaughtException', (err) => {
  telemetry.reportCrash('main_uncaughtException', err);
});

process.on('unhandledRejection', (reason) => {
  telemetry.reportCrash('main_unhandledRejection', reason);
});
```

### 3. Puente Seguro en `preload.js`
```javascript
reportCrash(source, message, stack = '') {
  ipcRenderer.send('telemetry-crash', { source, message, stack });
}
```

### 4. Captura en la Interfaz (`app.js`)
```javascript
window.addEventListener('error', (event) => {
  if (window.electronTelemetry?.reportCrash) {
    const stk = event.error?.stack || `${event.filename || ''}:${event.lineno || 0}`;
    window.electronTelemetry.reportCrash('renderer_error', event.message || 'Error JS', stk);
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (window.electronTelemetry?.reportCrash) {
    const reason = event.reason;
    window.electronTelemetry.reportCrash(
      'renderer_unhandledrejection',
      reason?.message || String(reason || 'Unhandled rejection'),
      reason?.stack || ''
    );
  }
});
```

---

## 🛡️ Protocolo Anti-Regresión
1. **Nunca lanzar excepciones dentro de `reportCrash`:** envolver lectura/escritura de disco en `try/catch` para evitar bucles infinitos de `uncaughtException`.
2. **Rotación obligatoria de `crash_logs.log`:** limitar a `512 KB` para no consumir espacio en discos de usuarios.
3. **Recorte de `detail` (máx. ~350 caracteres):** evita rechazos por tamaño en Google Apps Script o webhooks HTTP.
