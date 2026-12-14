---
name: texto-sin-cortes
description: Previene textos cortados, desbordes horizontales y botones truncados en modales, tarjetas y UI HTML/CSS/Electron mediante reglas de wrapping, min-width: 0 y flex-wrap. Alias: /no-overflow, /anti-recorte
---

# Skill: Texto Sin Cortes (`/texto-sin-cortes`)

Reglas obligatorias al diseñar o editar modales, tarjetas, botones multilínea y barras de herramientas en interfaces HTML/CSS (Electron/Web) para evitar que el texto se corte o se salga del contenedor.

## 1. Botones y tarjetas con subtítulos o texto largo
- Las clases base como `.btn` suelen definir `white-space: nowrap`. Si un botón tiene título + descripción o texto largo:
  - Aplicar **`white-space: normal;`** tanto al botón como al `<span>` interno.
  - Agregar **`width: 100%; box-sizing: border-box; line-height: 1.35; text-align: left;`**.
  - Si puede incluir URLs, IDs o tokens largos, añadir **`overflow-wrap: anywhere;`**.

## 2. Contenedores Flex y Grid
- Todo hijo directo de `display: flex` o `display: grid` que contenga texto truncable (`text-overflow: ellipsis`) o multilínea debe llevar **`min-width: 0;`**. Sin `min-width: 0`, el texto largo empuja el contenedor fuera del modal.
- En barras o footers con 3 o más botones, agregar **`flex-wrap: wrap; gap: 8px;`**.

## 3. Modales y paneles estrechos
- Usar `width: min(92vw, <ancho>px);` en lugar de anchos fijos rígidos.
- En listas de clips o tarjetas con título en una sola línea: combinar `overflow: hidden; text-overflow: ellipsis; white-space: nowrap;` **junto con `title="..."`** para que el usuario pueda leer el texto completo al pasar el mouse.

## 4. Checklist de verificación antes de terminar
1. ¿Algún botón `.btn` tiene más de 4–5 palabras o 2 líneas? → Verificar `white-space: normal`.
2. ¿Hay textos dentro de `flex` sin `min-width: 0`? → Agregar `min-width: 0`.
3. ¿El footer del modal tiene varios botones? → Verificar `flex-wrap: wrap`.
