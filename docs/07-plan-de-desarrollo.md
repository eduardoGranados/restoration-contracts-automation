# 07 · Plan de desarrollo (v1)

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02).

## Principios
- **De dentro hacia fuera:** primero las reglas y los PDF (sin IA), después Claude y por último Telegram. Cada fase se puede probar por sí sola, sin las siguientes.
- **Cada fase termina con algo comprobable.** ✋ marca los puntos en los que **el usuario revisa o aprueba** antes de seguir.
- **Ninguna llamada de pago a la API** sin aprobación del usuario.
- Sin commits salvo que el usuario los pida.

## Fases

### Fase 0 · Cierre de la documentación
- El usuario revisa los documentos 01–07, las plantillas y los ADR. ✋
- Los documentos pasan de "Borrador" a "Revisado". **Hasta entonces no se escribe código** (acuerdo de trabajo).

### Fase 1 · Base del proyecto
- Proyecto Node.js + TypeScript con estructura de carpetas, linter y pruebas (Vitest).
- Carga de configuración desde `.env` y `.env.example` sin valores.
- Tipos compartidos: `CasoExtraido`, `LecturaFoto`, `Aviso`, `DocumentoAGenerar`, con los esquemas Zod del [04](04-agentes-y-herramientas.md).
- **Resultado:** el proyecto compila y las pruebas vacías se ejecutan.

### Fase 2 · Motor de reglas (sin IA)
- Implementar todas las reglas documentadas:
  - R1–R9, R4 (lecturas inventadas), R5 (Dew Point).
  - H1–H7, C0–C8, Z1–Z2, F1.
  - Nombres de archivo y avisos.
- Pruebas unitarias del **nivel 1** de la evaluación ([06](06-evaluacion.md)), al menos una por regla y los casos límite de Z2.
- **Resultado:** a partir de un `CasoExtraido` y unas lecturas escritas a mano, el motor produce la lista correcta de documentos, valores y avisos. Coste: 0.
- ✅ **Hecho (2026-12-02):** `src/reglas/`; `npm run check` con 117 pruebas.

**Decisiones de implementación (Fase 2)** — aprobadas por el usuario (2026-12-02) — detalles que los documentos no fijaban:
1. ✅ **Nombre del cliente en los archivos:** los 2 titulares completos (`ANA PEREZ & LUIS GOMEZ`). El recorte del segundo nombre (R8) solo se aplica en el PDF, cuando no cabe.
2. ✅ **Dos valores para la misma casilla** (confirmado por el usuario): en EQUIPOS se **suman** las unidades (`1 kit` + `2 dehu` → Dehumidifier = 3) y se avisa (H3). En las demás casillas (p. ej. `3 holes` y "drill holes 5") manda el primero y se avisa.
3. ✅ **Ítems sin zona con varias hojas:** van a la primera hoja, igual que el tarp (H4), con aviso. Ítems de una zona que no tiene hoja: no se escriben y se avisa.
4. ✅ **Petición de lecturas inventadas sin zona:** ~~si solo hay 1 zona interior válida, se aplica a ella~~ → sustituida (2026-12-02) por la regla estricta de R4: sin zona escrita no se inventa nada.
5. ✅ **Zona abreviada repetida** (p. ej. "Master Bedroom" y "Main Bath" → `MB`): se usa el nombre completo en mayúsculas.
6. ✅ **Fotos:** RH = 0 se trata como fuera de rango (no es físico y Magnus no lo admite). Un fallo de la llamada a Claude en una foto la descarta con aviso.
7. ✅ **Técnicos (H1):** se configuran en `.env` (`TECNICO_PRINCIPAL`, `TECNICO_AYUDANTE`), porque son datos personales. Si faltan, quedan vacíos y se avisa.
8. ✅ **Más de 2 tarps:** se escriben los 2 primeros (la hoja tiene 2 filas) y se avisa.
9. ✅ **MOLD con varias zonas:** una hoja por zona (supuesto actual de H7, pregunta abierta en la plantilla).
10. ✅ **Identificadores de campo** (`cliente`, `t1.f1.ext.temp`, `item.<id>.unit`…): definidos en `src/reglas/`. El mapa de coordenadas de la Fase 3 usará estas claves.

### Fase 3 · Generador de PDF (sin IA)
- Mapas de coordenadas de HOJA DE TRABAJO, TEMPERATURAS y CONTRATO, medidos con ayuda de `pdfjs-dist` y ajustados a mano.
- Escritura con `pdf-lib`: reducción de la fuente y recorte cuando el texto no cabe, y aviso.
- CONTRATO: escritura sobre el contrato firmado del caso y detección del año impreso (C8).
- **Herramienta de calibración:** genera cada plantilla con todos los campos rellenos con textos de ejemplo largos.
- Revisión visual de la calibración por el usuario. ✋
- Generación de los 4 casos reales a partir de datos escritos a mano (sin Claude) y revisión visual por el usuario. ✋
- **Resultado:** los PDF son correctos y están bien alineados. Coste: 0.
- ✅ **Completada (2026-12-02):** mapas, escritura, lector del contrato firmado (C8 detectado en local) y herramienta de calibración (`npm run calibrar`) hechos; revisión visual de la calibración hecha.
  - Fuente estándar de PDF, sin incrustar archivos de fuentes. Al principio Helvetica (HOJA, TEMPERATURAS) y Times (CONTRATO); desde 2026-12-08, Times Roman en todos (regla general 6 de `02`).
  - Texto que no cabe: se reduce la letra hasta un mínimo (regla general 7 de `02`); si aún no cabe, se recorta (R8: primero el segundo titular a iniciales; después "…") y se avisa.
  - CONTRATO: se comprueba que el PDF recibido es el formulario esperado (8 páginas, campos reconocibles); si no, no se genera y se avisa.
  - La calibración del CONTRATO se hace sobre un contrato firmado, pero solo con el nombre de cada campo y la marca "CALIBRACIÓN - SIN VALIDEZ" en cada página (C0).
  - Calibración aprobada por el usuario. Casos reales generados con `npm run generar-esperado` (lecturas tomadas a mano de las fotos) en `data/private/cases/case-0N/generado/`; pendiente su revisión. ✋
  - R4 cambiado a "dentro del rango" (decisión del usuario, 2026-12-02): el método anterior daba lecturas irreales en el caso 01.
  - PDF de los casos reales aprobados por el usuario (2026-12-02).
  - Nueva regla R10 de TEMPERATURAS (2026-12-02): sin tabla 2 con una sola zona y sin filas vacías. Se tapa con recuadros blancos; la etiqueta Zone 2 se queda visible y vacía.

### Fase 4 · Llamadas a Claude y evaluación
- Extractor del caso y lector del medidor (llamadas 1 y 2 del [04](04-agentes-y-herramientas.md)), con el modelo configurable.
- Preparar los conjuntos de evaluación:
  - Esperados de los 4 casos reales (con las correcciones conocidas). Revisión por el usuario. ✋
  - 14 casos sintéticos con datos ficticios.
  - Lecturas esperadas de las 45 fotos. Revisión por el usuario. ✋
  - 5–10 fotos negativas que aporta el usuario. ✋
- Ejecutar la evaluación con Haiku y Sonnet (< 5 USD). **Aprobación del usuario antes de ejecutarla.** ✋
- Elegir el modelo de cada llamada según los criterios del [06](06-evaluacion.md), con escalada si procede. Decisión con el usuario. ✋
- Actualizar el [05](05-seguridad-y-costos.md) con los costes reales.
- **Resultado:** modelos elegidos, con evidencia y coste medido.
- 🔄 **En curso (2026-12-02):**
  - Hecho: llamadas 1 y 2 en `src/claude/` (con pruebas sin red), comparador y conjuntos de evaluación en `src/evaluacion/`, 14 casos sintéticos en `eval/sinteticos/` y `npm run evaluar` (simulación sin `--confirmar`).
  - Coste estimado de la evaluación completa: ~0,09 USD (Haiku) + ~1,8 USD (Sonnet) en extracción, y ~0,08 + ~1,6 USD en fotos.
  - Para reducir costes (decisión del usuario, 2026-12-02): primero **solo Haiku** en las dos llamadas (~0,18 USD, aprobado). Sonnet solo con los casos o fotos en que Haiku falle (`--solo`), con nueva aprobación; con todo el conjunto, solo si Haiku falla mucho.
  - **1.ª evaluación con Haiku (2026-12-02, 0,12 USD):**
    - Extracción: 2 de 18 casos correctos. Fallos casi todos del prompt: dirección sin ciudad (47), año marcador mal usado (15), descripciones del daño tomadas como ítems, Windstorm por «Broken Shingles» y cantidad de lecturas inventadas sin leer.
    - Fotos: 34 de 49 correctas, 0 falsos positivos y 22 lecturas equivocadas sin aviso. Causas: medidor boca abajo, leído con los dígitos invertidos, y confianza «media» en lecturas dudosas, que no se avisaba.
    - Corregido: fecha en partes, prompts, y aviso también con confianza media.
  - **2.ª evaluación con Haiku (2026-12-02, 0,14 USD):**
    - Extracción: 16 de 18 casos correctos. Los 2 fallos activan la escalada: un correo de envío de documentos tomado como del cliente (corregido en el prompt) y una coma en la dirección (el comparador ya la ignora).
    - Fotos (effort low): 38 de 49 correctas, 0 falsos positivos y 1 falso negativo. 4 lecturas equivocadas sin aviso, en 2 fotos (p. ej. 87.76 leído como 87.16 con confianza alta), y 27 equivocadas pero avisadas. No cumple el criterio.
  - **3.ª evaluación con Haiku (2026-12-02, 0,15 USD):**
    - Extracción: 16 de 18. Un error real en S07 (en 1 de 3 ejecuciones asignó «inventa las 2 que faltan» al front, con 2 zonas interiores) y una diferencia de puntuación en la dirección (el comparador ya la ignora).
    - **La escalada no sirve:** Haiku siempre escribe algo en `dudas`, así que se activaría en el 100 % de los casos (54 de 54).
    - Fotos con effort high: 37 de 49, 6 lecturas equivocadas sin aviso. Más razonamiento no mejora a Haiku en fotos.
  - **Decisión (2026-12-03): Haiku en las dos llamadas** (el cliente no aprueba Sonnet). Se aceptan los errores con confianza alta, y los valores dudosos se escriben con un aviso detallado por fila (`VALOR_DUDOSO`). Ver [06](06-evaluacion.md#decisión-2026-12-03-haiku-con-riesgo-aceptado).
  - Coste total de las evaluaciones: ~0,56 USD.

### Fase 5 · Flujo completo por línea de comandos
- Comando local que procesa una carpeta de caso (`datos.txt` + `meter/<zona>/` + contrato) de principio a fin y deja los PDF y el resumen de avisos en una carpeta de salida.
- Permite probar el sistema completo **sin Telegram**, con los casos de `data/private/`.
- Evaluación del **nivel 4** con los 4 casos reales y revisión visual por el usuario. ✋
- **Resultado:** el sistema funciona de extremo a extremo en local.
- 🔄 **En curso (2026-12-03):**
  - `src/flujo/procesar.ts`: flujo completo independiente del canal (extracción → fotos → motor → PDF), en memoria. Lo reutilizará el bot en la Fase 6.
  - Si la extracción falla no se genera nada (aviso `EXTRACCION_FALLIDA`).
  - **Ahorro:** las fotos solo se envían a Claude en REMEDIACIÓN. En MOLD no se leen, porque no se usarían. (Hasta 2026-12-09 tampoco se leían sin fecha de trabajo; con la nueva F1 sí se usan.)
  - `src/flujo/resumen.ts`: resumen de avisos agrupado en «Errores», «Revisar antes de enviar» y «Para tu información». Lo usarán también el CLI y el bot.
  - `npm run procesar -- <carpeta> [--salida <carpeta>] [--confirmar]`:
    - Lee `datos.txt`, `meter/<zona>/` y el PDF del contrato; acepta también `<caso>/entrada/`.
    - Deja los PDF y `avisos.txt` en `<caso>/salida/`.
    - Sin `--confirmar` no llama a la API (muestra fotos, zonas y coste estimado).
  - Coste estimado de los 4 casos reales: ~0,033 USD.
  - **Ejecución de los 4 casos reales (2026-12-03, 0,032 USD, 49 llamadas, ~30 s por caso):**
    - Comparación con los PDF generados desde los esperados revisados: HOJAS DE TRABAJO y CONTRATOS sin diferencias, salvo la puntuación de una dirección (caso 03: comas en lugar de puntos).
    - TEMPERATURAS: 13 valores distintos de las fotos. 12 tenían aviso `VALOR_DUDOSO` y 1 no (caso 02, 87.76 leído como 87.16 con confianza alta: el riesgo aceptado).
    - Un valor dudoso absurdo: 19.51 °F en interior (la foto dice 79.57). Tenía aviso, pero el rango de entonces (0–150 °F) no lo descartaba. **Rango reducido a 32–115 °F** (decisión del usuario, 2026-12-03).
    - Corregido: doble punto al final de la duda en el aviso.
  - Revisión visual de los PDF: aprobada por el usuario (2026-12-03). ✅
  - **Avisos más cortos (2026-12-03):**
    - Sección «Valores dudosos» con la instrucción una sola vez, y un aviso por lectura con todos sus sitios.
    - Nombre corto del documento.
    - Prompts que piden dudas cortas y sin repetir avisos del sistema, con recorte en el código.
    - **4.ª evaluación de fotos con Haiku, effort high (2026-12-03, 0,086 USD)**, para medir el prompt nuevo:
      - 36 de 49 fotos correctas; 116 aciertos de 147.
      - 7 lecturas equivocadas sin aviso, en 4 fotos (antes 6, en 3 fotos). La foto nueva falló en 1 de 3 repeticiones (84.43 leído como 84.93).
      - 24 equivocadas pero avisadas; 0 falsos positivos y 0 falsos negativos.
      - Equivalente a la 3.ª evaluación (37 de 49, 6 sin aviso): el prompt nuevo no empeora la lectura.
      - Motivos de duda: media de 10 palabras y como mucho 113 caracteres (antes, párrafos), p. ej. «°F, primer dígito: 9 u 8».

### Fase 6 · Bot de Telegram ✅
- Comandos y flujo del [ADR-0002](adr/0002-canal-telegram.md): `/nuevo`, texto, zona + fotos, contrato, `/generar`.
- Lista de usuarios autorizados, solo chats privados, límites del [05](05-seguridad-y-costos.md) (60 fotos, 60 min, 1 caso por usuario).
- Carpeta temporal por caso con borrado garantizado y registros técnicos sin datos personales (ADR-0004).
- Respuesta: PDF + resumen de avisos.
- Pruebas con el móvil del usuario y con el bot ejecutándose en su computadora. ✋
- Comprobar si las fotos comprimidas por Telegram se leen igual de bien. Si no, exigir enviarlas como archivo.
- **Resultado:** v1 utilizable desde Telegram.
- 🔄 **En curso (2026-12-03). Diseño:**
  - Zona con `/zona` o pie de foto (ADR-0002 revisado).
  - grammY con long polling.
  - Casos en memoria (doc 05).
  - El estado de cada caso es una clase pura en `src/bot/sesion.ts`, probada sin Telegram. `src/bot/bot.ts` solo conecta Telegram con la sesión y con `src/flujo/`.
  - Arranque: `npm run bot`.
  - Hecho:
    - `src/bot/sesion.ts`: casos en memoria, uno por usuario, con los límites del doc 05 y caducidad a los 60 min.
    - `src/bot/bot.ts`:
      - Solo chats privados; sale de los grupos.
      - A un no autorizado le responde una vez con su ID.
      - Confirma las fotos agrupadas (un mensaje por álbum).
      - `/generar` se procesa en segundo plano, para no bloquear a los demás usuarios; luego envía los PDF y el resumen y descarta el caso.
    - `src/bot/registro.ts`: registro técnico en JSON, solo con cifras e IDs (el tipo no admite texto del caso).
    - 17 pruebas (sesión, y bot con la API de Telegram interceptada, sin red).
  - **Prueba con el móvil del usuario (2026-12-03): funciona bien.** ✅
    - Caso con 10 fotos: 3 PDF en 34 s, por 0,0067 USD.
    - El registro técnico solo tenía cifras e IDs.
    - Fotos enviadas comprimidas, sin problemas de lectura según el usuario. Se mantiene aceptar fotos comprimidas y como archivo (ADR-0002).

### Fase 7 · Puesta en marcha 🔄
- Guía en el `README.md`:
  - Cómo crear el bot con @BotFather.
  - Cómo configurar `.env`.
  - Cómo añadir usuarios autorizados.
  - Cómo arrancar y detener el bot.
- Periodo de prueba con casos reales del día a día. Las incidencias se corrigen y, si afectan a una regla, se documentan primero.
- **Más adelante (fuera de la v1):** paso a un VPS, con una lista de comprobación de seguridad del servidor.
- 🔄 **En curso (2026-12-03):**
  - Arranque **manual en una terminal** del Mac del usuario (decisión del usuario), con `caffeinate -i npm start` para que el Mac no se duerma. Se descartó un servicio automático (launchd).
  - `npm start` compila (`dist/`) y arranca sin `tsx`.
  - Errores de arranque explicados: token rechazado, otro proceso con el mismo token, plantilla ausente, configuración incompleta.
  - Guía en el `README.md`: preparación, arrancar y parar, usuarios, uso diario, registro técnico, problemas frecuentes y cómo reportar incidencias.
  - Límite de gasto del workspace en la Console: **4 USD al mes** (confirmado por el usuario, 2026-12-03). ✅
  - Pendiente: periodo de prueba con casos reales y probar la guía de Ubuntu (doc 08). ✋

## Dependencias entre fases

```
0 → 1 → 2 → 3 ─┐
          └→ 4 ─┴→ 5 → 6 → 7
```

La fase 4 solo necesita los tipos de la 1 y la 2, así que puede avanzar en paralelo a la 3.

## Lo que necesitará el usuario
| Qué | Cuándo |
|---|---|
| Revisar la documentación | Fase 0 |
| Clave de API de Anthropic en un workspace con límite de gasto | Antes de la fase 4 |
| Revisar los esperados de los casos reales y de las fotos; aportar fotos negativas | Fase 4 |
| Token del bot (@BotFather) y su ID de Telegram | Antes de la fase 6 |
| Revisiones visuales de los PDF | Fases 3 y 5 |
