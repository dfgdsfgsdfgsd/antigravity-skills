---
name: licencias-serial-sha256
description: Convierte IDs de máquina crudos a formato serial profesional (ej. TWRS-XXXX-XXXX-XXXX), protege listas PRO/bloqueo con hash SHA-256 en Gists públicos, limpia la UI de licencia al usuario final y endurece builds Electron (ASAR + bloqueo DevTools). Alias: /blindar-licencia-electron
---

# /licencias-serial-sha256 - Licencias Seriales Ligadas a Hardware con SHA-256 y Hardening Electron

Esta skill se activa con `/licencias-serial-sha256` o su alias `/blindar-licencia-electron`. Evoluciona sistemas de licenciamiento desktop (como `/kill-switch-electron` y `/distribuir-app`) hacia un acabado comercial resistente a filtraciones en Gists públicos y sin exponer detalles técnicos al usuario final.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron + Frontend HTML/JS + Panel Admin estático`
- **Requisitos previos:**
  - Proyecto Electron con `telemetry.js` (Machine ID persistente), `license_control.js` (`pro_machines` / `blocked_machines` desde JSON remoto) y `package.json` (`electron-builder`).
  - Módulo nativo `crypto` de Node.js y `window.crypto.subtle` en el navegador para `admin.html`.

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de aplicar los cambios, comprobar que existen los módulos de telemetría, control de licencias y empaquetado:

```powershell
Test-Path "telemetry.js"; Test-Path "license_control.js"; Test-Path "package.json"
```

- *Si el proyecto no usa Electron o no gestiona licencias por Machine ID:* informar al usuario y aplicar únicamente el generador serial + comparador `sha256:` en Node.js.

---

## 🛠️ Procedimiento de Implementación Paso a Paso

### Paso 1: Formato Serial Legible y Retrocompatible (`telemetry.js`)

Reemplazar hashes crudos tipo `app_ae40bcdd...` por códigos comerciales en bloques de 4 caracteres con alfabeto sin ambigüedades (`0/O/I/1`):

```javascript
const SERIAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function formatHexToSerial(hexStr) {
  const bytes = Buffer.from(hexStr, 'hex');
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += SERIAL_ALPHABET[bytes[i % bytes.length] % SERIAL_ALPHABET.length];
  }
  return `TWRS-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
```
- **Migración sin pérdida:** si `telemetry_machine.json` ya tenía un ID anterior (`subi_...`), conservarlo en `legacy_machine_id` y derivar determinísticamente `machine_id = formatHexToSerial(sha256(legacy_machine_id))`.

---

### Paso 2: Validación Dual Directo + `sha256:` en `license_control.js` y `admin.html`

Para evitar que cualquiera que abra la URL del Gist público vea los códigos reales autorizados:
1. **En `admin.html`:** agregar checkbox activo por defecto que convierte el serial ingresado con `crypto.subtle.digest('SHA-256', ...)` en `sha256:<hex>` antes de añadirlo a `pro_machines`.
2. **En `license_control.js`:** usar un comparador unificado `matchesMachineList(list, [machine_id, legacy_machine_id])` que acepte `'*'`, coincidencia directa sin distinguir mayúsculas y entradas `sha256:<hex>` (calculadas con `crypto.createHash('sha256')`) tanto en `pro_machines` como en `blocked_machines`.

---

### Paso 3: UI Limpia para el Usuario Final (`index.html` + `app.js`)

1. **Acceso siempre visible:** fijar la barra/píldora clicable de plan (`GRATIS • Ver ID` / `⭐ PRO`) fuera de pestañas secundarias (con `flex-shrink: 0`) para que el cliente encuentre su código en 1 clic desde cualquier vista.
2. **Ocultar telemetría interna:** esconder tarjetas técnicas de CPU/RAM/FPS y nombres de motores (`FFmpeg`, `OpenCV`, `Whisper`, `Latido Activo`) del modal que abre el usuario final, dejando solo **Estado de Licencia**, **Machine ID + Copiar** y **Actualizaciones (OTA)**.
3. **Evitar IDs duplicados en botones de copiar:** usar IDs distintos para el botón de copia del modal de licencia y el de la pantalla de bloqueo (`#btnCopyLockMachineId`).

---

### Paso 4: Hardening de Empaquetado y Producción (`package.json` + `main.js`)

1. **En `package.json` (`build`):**
   - Declarar explícitamente `"asar": true`.
   - Excluir carpetas privadas de administración (`"!admin/*"`) manteniendo los archivos de configuración necesarios (`subiclip_control_url.txt`, `subiclip_telemetry_url.txt`).
2. **En `main.js`:**
   - Configurar `devTools: !app.isPackaged` en `webPreferences`.
   - Bloquear `F12` y `Ctrl+Shift+I/J/C` cuando `app.isPackaged` sea `true` y omitir `setupAutoReload()` en producción.

---

## 🛡️ Protocolo Anti-Regresión

1. **Retrocompatibilidad garantizada:** probar siempre que un ID viejo en texto plano, un serial nuevo y su `sha256:` en `pro_machines` activen `isPro = true`.
2. **Validación sintáctica y reinicio limpio:** ejecutar `node -c` en `main.js`, `telemetry.js`, `license_control.js` y `renderer/app.js` y reiniciar el proceso principal de Electron para aplicar cambios de `telemetry.js` y `main.js`.
