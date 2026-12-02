---
name: ota-dual-repo
description: Arquitectura Dual-Repo ($0 USD) para actualizaciones OTA en Electron con electron-updater sin exponer el código fuente (repositorio privado de código + repositorio público exclusivo para Releases con .exe, .blockmap y latest.yml). Alias: /ota-repo-privado
---

# /ota-dual-repo - Actualizaciones OTA sin Exponer tu Código Fuente (Repo Privado + Releases Público)

Esta skill se activa con `/ota-dual-repo` o `/ota-repo-privado`. Complementa a `/ota-telemetria-electron` resolviendo el dilema de seguridad al publicar actualizaciones automáticas (`electron-updater`) en GitHub: **si haces público tu repositorio para que los usuarios descarguen actualizaciones sin token, expones tu código fuente; pero si lo dejas privado, `electron-updater` recibe error 404/401 en las PCs de tus clientes**.

---

## 💻 Ficha de Compatibilidad y Requisitos

- **Stack compatible:** `Node.js + Electron + electron-builder + electron-updater`
- **Requisitos previos:**
  - Dependencia `electron-updater` instalada en `package.json`.
  - Cuenta de GitHub con:
    1. **Repositorio Privado** para el código fuente (`mi-app-codigo`).
    2. **Repositorio Público** inicializado solo con `README.md` para alojar los artefactos binarios (`mi-app-releases`).

---

## 🛡️ Paso 0: Verificación de Entorno (Guarda de Seguridad)

Antes de configurar el canal de publicaciones OTA, comprobar `package.json` y el módulo `updater`:

```powershell
Test-Path "package.json"; Select-String -Path "package.json" -Pattern "electron-updater|publish"
```

- *Si `electron-updater` no está en `package.json`:* instalarlo primero o activar primero la arquitectura base `/ota-telemetria-electron`.

---

## 🛠️ Procedimiento de Implementación en 4 Pasos

### Paso 1: Mantener el Código Fuente 100% Privado

- Verifica que el repositorio principal del proyecto (`origin`) sea **Private** en GitHub (`Settings -> Danger Zone -> Visibility`).
- Nunca guardes allí instaladores pesados ni subas tokens privados de administración.

---

### Paso 2: Crear el Repositorio Público Exclusivo para Releases

1. Crea en GitHub un segundo repositorio público (ej. `<owner>/<app>-releases`) marcado como **Public** y con **Add a README file**.
2. No subas ningún archivo `.js`, `.py`, `.html` ni carpetas `admin/` a ese repositorio; solo usará su pestaña **Releases**.

---

### Paso 3: Configurar `build.publish` en `package.json` y Verificar `app-update.yml`

Apunta `build.publish` hacia el repositorio público de Releases:

```json
"build": {
  "publish": {
    "provider": "github",
    "owner": "<github_owner>",
    "repo": "<app>-releases"
  }
}
```

Tras compilar con `electron-builder --win`, confirmar obligatoriamente que `dist\win-unpacked\resources\app-update.yml` contenga:
```yaml
owner: <github_owner>
repo: <app>-releases
provider: github
```

---

### Paso 4: Flujo de Publicación de Nueva Versión (`1.0.0 -> 1.0.1`)

Cuando lances una nueva versión hacia tus usuarios:
1. Subir `"version"` en `package.json` (ej. `"1.0.1"`).
2. Ejecutar el compilador (`npm run build:win` o `compilar_instalador.bat`).
3. Ir a `github.com/<owner>/<app>-releases/releases` → **Draft a new release** → Tag `v1.0.1`.
4. Adjuntar obligatoriamente los **3 archivos de `dist/`**:
   - `<ProductName> Setup 1.0.1.exe`
   - `<ProductName> Setup 1.0.1.exe.blockmap`
   - **`latest.yml`** *(imprescindible: contiene el número de versión y hash SHA-512; sin este archivo el cliente no detecta la actualización)*.
5. Publicar con **Publish release**.

---

## 🛡️ Protocolo Anti-Regresión

1. **Nunca hardcodear tokens GitHub (`GH_TOKEN`) dentro del cliente** para leer releases de un repo privado: cualquiera podría extraer el token del ejecutable y acceder a tu cuenta o código fuente.
2. **Validar visibilidad antes de distribuir:** confirmar que el repo de código siga en **Private** y el de releases en **Public**.
3. **Emparejar `version` + tag:** la versión de `package.json` (`1.0.1`) debe coincidir con la de `latest.yml` generado en la misma compilación del `.exe`.
