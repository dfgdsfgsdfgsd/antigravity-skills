---
name: bienvenida-freemium
description: Alias de /telemetria-freemium-dia1. Implementa paquete de bienvenida Día 1 (24 h con cuotas ampliadas y export sin marca pasando a cuotas base y marca desde el Día 2+), banner solo al límite y telemetría acumulativa por PC con resumen en Google Sheets.
---

# /bienvenida-freemium (Alias de /telemetria-freemium-dia1)

Este comando es un alias directo de [telemetria-freemium-dia1](../telemetria-freemium-dia1/SKILL.md).

Lee y sigue íntegramente las instrucciones de `C:\Users\Daniel\.gemini\config\skills\telemetria-freemium-dia1\SKILL.md` para:
- Configurar las primeras 24 h desde `first_installed_at` con cuotas ampliadas (`8/8/8`) y exportación limpia sin marca de agua.
- Reducir automáticamente desde el Día 2+ (`3/3/3`) activando marca de agua en exportaciones y banner horizontal solo cuando se alcance el límite diario.
- Acumular `total_uptime_sec`, `total_clips_cut`, `total_reels_exported` y `session_end` hacia Google Sheets con hoja consolidada `Resumen Máquinas`.
