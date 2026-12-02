---
name: kill-switch-electron
description: Implementa sistema de desactivación remota (Kill Switch), control de licencias y bloqueo selectivo por Machine ID mediante archivo JSON en GitHub/Gist con pantalla de bloqueo infranqueable y persistencia anti-bypass para aplicaciones Electron en Windows. Alias: /desactivar-remoto, /licencia-remota
---

# /kill-switch-electron - Desactivación Remota y Control de Licencias para Electron

Esta skill implementa un motor de **Kill Switch remoto y control de licencias** para aplicaciones de escritorio desarrolladas con **Electron en Windows**. Permite al creador suspender la app globalmente, bloquear máquinas específicas por su **Machine ID único**, o forzar la actualización a una versión mínima requerida, todo controlado mediante un simple archivo `control.json` alojado de forma gratuita en **GitHub** o **GitHub Gist**.

---

## 📋 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron` (Windows, macOS, Linux).
- **Entorno de control:** GitHub (Repositorio público/privado) o GitHub Gist (Secret Gist).
- **Requisitos previos:**
  - Node.js 18+ y Electron 20+.
  - Módulo `https` o `http` nativo de Node.js (cero dependencias externas npm).
  - Almacenamiento seguro en `%APPDATA%` (`app.getPath('userData')`).

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de inyectar los archivos, verificar que el proyecto actual sea una aplicación Electron válida:
1. Comprobar existencia de `package.json` con dependencia de `"electron"`.
2. Verificar la presencia de `main.js` (o entrypoint principal de Electron) y `preload.js`.
3. Si el proyecto no es de Electron, advertir al usuario y sugerir la adaptación correspondiente a su stack.

---

## 🏗️ Arquitectura del Sistema

```mermaid
flowchart TD
    A["SubiClip / App Electron"] -->|"1. Al iniciar + cada 10 min (con timestamp anti-cache)"| B["GitHub Raw / Gist: control.json"]
    B -->|"2. Responde JSON con reglas"| A
    A -->|"3. Evalúa reglas"| C{"¿Bloqueado?"|
    C -->|"global_active == false"| D["⛔ Bloqueo Global Inmediato"]
    C -->|"machine_id en blocked_machines"| E["🚫 Bloqueo Selectivo de Máquina"]
    C -->|"app_version < min_allowed_version"| F["🔄 Bloqueo por Versión Caducada"]
    C -->|"Todo en orden"| G["✅ Ejecución Normal"]
    D & E & F --> H["Persistir license_lock.json en disco (Anti-Bypass Offline)"]
    H --> I["Detener FFmpeg / Procesos + Mostrar Pantalla Infranqueable"]
```

---

## 📂 Archivos y Componentes Clave

### 1. `license_control.js` (Motor Central de Validación)
Maneja la lectura de la URL de control (desde archivo local `subiclip_control_url.txt` o variable de entorno `SUBICLIP_CONTROL_URL`), la consulta HTTP/HTTPS GET con cabeceras anti-caché y seguimiento de redirecciones 301/302, la comparación SemVer de versiones y la persistencia local de seguridad.

### 2. Estructura del Archivo Remoto `control.json` (GitHub / Gist)
```json
{
  "global_active": true,
  "global_message": "El software ha sido desactivado temporalmente por el administrador.",
  "blocked_machines": [
    "subi_a73d8f1e2c90_8421"
  ],
  "pro_machines": [
    "TWRS-XXXX-XXXX-XXXX",
    { "id": "sha256:9f86d081...", "exp": "2027-01-02" }
  ],
  "free_clip_limit": 3,
  "free_capture_limit": 5,
  "free_ai_limit": 5,
  "min_allowed_version": "1.0.0",
  "outdated_message": "Esta versión ha caducado. Por favor descarga la actualización más reciente.",
  "contact_info": "Soporte: contacto@tudominio.com | WhatsApp: +00 0000 0000"
}
```
> **Soporte dual en `pro_machines`:** admite tanto strings simples (`"*"`, `"TWRS-..."`, `"sha256:..."`) como objetos con vencimiento automático `{ "id": "sha256:...", "exp": "YYYY-MM-DD" }`. Al vencer la fecha, la licencia regresa automáticamente a plan gratuito sin intervención manual.

### 3. Pantalla de Bloqueo Infranqueable (`renderer/index.html` y `renderer/style.css`)
- Modal fijado a pantalla completa (`z-index: 99999999`, `backdrop-filter: blur(12px)`).
- Bloquea cualquier interacción con el resto de la interfaz.
- Muestra el motivo exacto, datos de contacto y el **Machine ID** en una caja con botón de un clic para copiar al portapapeles.
- Botones de acción: `🔄 Reintentar Verificación` y `✕ Cerrar Programa`.

### 4. Blindaje en `main.js` y `preload.js`
- Detención de procesos pesados (FFmpeg, streaming, WebSockets) al detectar la desactivación.
- Los handlers IPC de inicio de stream o clipeo verifican `licenseControl.getBlockState().isBlocked` antes de proceder.
- El atajo global (ej. `F9`) se inhabilita para evitar llamadas indebidas.

---

## 🔒 Protocolo de Seguridad Anti-Bypass

1. **Anti-Desconexión de Cable (Offline Bypass de Bloqueo):**
   - Si un usuario apaga el WiFi o retira el cable de red después de ser bloqueado, el archivo local `license_lock.json` en `%APPDATA%` mantendrá la app bloqueada permanentemente hasta que el administrador lo desbloquee en GitHub y vuelva a conectarse.
2. **Caducidad de Sesión PRO en RAM (`Lease` Anti-Firewall / Anti-Hibernación):**
   - Nunca conservar `isPro: true` indefinidamente en memoria si falla internet o el usuario bloquea GitHub en el Firewall de Windows.
   - Registrar `lastProVerifiedAt = Date.now()` en cada validación exitosa y verificar en `enforceProValidity()` un `PRO_LEASE_TTL_MS` (ej. `30 min`). Si vence el lease o expira `proExpiresAt`, degradar al instante a **FREE**, reactivar marca de agua y activar `setContentProtection(true)`.
3. **Lectura en Tiempo Real Sin Caché CDN (Gist API + Fallback Raw):**
   - `gist.githubusercontent.com/.../raw/` sufre demoras CDN de 1 a 5 minutos tras editar un Gist. Si la URL apunta a Gist, consultar primero `https://api.github.com/gists/<gistId>?_t=...` (propagación instantánea en 0s) y usar la URL `/raw/` solo como respaldo; añadir además sondeo cada **3 min** y `ensureFreshLicense(maxAgeMs = 60000)` antes de exportar o capturar.
4. **Protección Anti-Grabación de Pantalla y Marca en Vista Previa (FREE):**
   - Aplicar `mainWindow.setContentProtection(!isPro)` para que OBS, Xbox Game Bar y Discord capturen pantalla negra en plan gratuito (liberándolo automáticamente al activar PRO).
   - Superponer marca de agua en la vista previa (`9:16`) y aplicar topes diarios compartidos en `daily_usage.json` no solo al exportar, sino también al capturar (`F9`/grabación manual) y transcribir con IA.
5. **Auto-Desbloqueo Limpio:**
   - En cuanto el administrador retira el ID de `blocked_machines` o reactiva `global_active: true`, el siguiente ciclo de sondeo o el botón de reintento elimina `license_lock.json` y restaura el acceso al instante.

---

## ⚡ Comandos y Acciones Rápidas

| Acción Deseada | Cambio en GitHub `control.json` | Resultado en los Equipos |
| :--- | :--- | :--- |
| **Apagar la app para todos** | `"global_active": false` | Todos los programas se bloquean en ≤ 10 min. |
| **Suspender a un cliente específico** | Añadir su `machine_id` en `"blocked_machines"` | Solo esa PC queda bloqueada; los demás siguen. |
| **Desbloquear a un cliente** | Quitar su `machine_id` de `"blocked_machines"` | Se reactiva automáticamente en la próxima consulta. |
| **Forzar actualización** | `"min_allowed_version": "1.1.0"` | Quien tenga `< 1.1.0` verá aviso de actualización obligatoria. |
