---
name: compartir-telegram-nube
description: Implementa exportación y envío multi-destino de Reels 9:16 y packs editables: Telegram Bot (video 9:16 + título y descripción/hashtags separados), Bandeja en la Nube $0 con Google Apps Script Resumable Upload y packs .zip rápidos sin recomprimir video. Alias: /enviar-telegram, /bandeja-nube
---

# Skill: Exportación y Envío Multi-Destino (`/compartir-telegram-nube`)

Patrón de exportación y colaboración para suites de video/Reels con **3 destinos**: **Usuario del mismo programa (Nube por ID)**, **Pack `.zip` Local** y **Telegram Bot**.

## 1. Flujo UX en 2 Pasos
1. Al pulsar **Compartir**, mostrar primero las 3 opciones de destino (`Nube por ID`, `.zip Local`, `Telegram`).
2. Si el usuario elige **Telegram** y aún no configuró `Bot Token` + `Chat ID`, abrir primero la configuración (con modal de ayuda separado en `z-index` superior y `user-select: text` en hijos) antes de pasar a seleccionar los clips.
3. Una vez elegido el destino, activar el modo selección mostrando el botón de acción específico (`☁️ Enviar a Nube (N)`, `💾 Guardar .zip (N)` o `✈️ Enviar a Telegram (N)`).

## 2. Envío a Telegram (Reel 9:16 + Mensajes Separados)
- Nunca enviar el crudo 16:9 del búfer: si al clip le falta `title`/`description`, generarlos con IA a partir de su transcripción, **renderizar primero el Reel 9:16** (con hook, subtítulos quemados aunque el auto-subtítulo CPU local esté en `off` si ya tiene `has_transcript`, y estilos por clip) y luego subir ese `.mp4` (< 50 MB límite de Bot API).
- Enviar **3 mensajes por clip** para copiar con 1 toque desde el celular:
  1. `sendVideo` con el Reel 9:16 limpio.
  2. `sendMessage` con solo el **Título**.
  3. `sendMessage` con **Descripción** + línea en blanco + **Hashtags**.
- Si se usa un grupo y el bot se promueve a Admin, Telegram migra el chat a Supergrupo y cambia el ID a `-100...`.

## 3. Bandeja en la Nube ($0 USD con Google Apps Script)
- Usar *Resumable Upload* (`create_upload_url` con `ScriptApp.getOAuthToken()` -> `PUT` directo desde Python por bloques) para superar el límite de ~50 MB de `doPost` en Apps Script.
- Registrar metadatos en una pestaña `BandejaPacks` en Google Sheets y filtrar estrictamente en `check_inbox` por `target === my_id` (exigiendo `target_id` obligatorio).
- Incluir auto-limpieza periódica (`cleanupOldCloudPacks` con TTL de 7 días) para no saturar los 15 GB gratuitos de Drive.

## 4. Packs `.zip` Rápidos e Ida y Vuelta
- Guardar `.mp4`/`.jpg` con `ZIP_STORED` (sin recomprimir) y `.json` con `ZIP_DEFLATED`.
- Soportar modo **Solo cambios** (omite `.mp4`/`.jpg`, ~pocos KB), guardar estilos por clip en `meta_<id>.json` (`editorStyles`) sin pisar el `localStorage` global del destinatario, y actualizar clips existentes en el lugar sin duplicar.
