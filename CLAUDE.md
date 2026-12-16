# CLAUDE.md

## Proyecto
Sistema de agentes con la API de Claude en **TypeScript** para automatizar un proceso de trabajo relacionado con contratos de restauración.

## Forma de trabajo (acordada con el usuario)
- **Documentación primero**: no se escribe código hasta completar y revisar los documentos de `docs/` (índice en `docs/README.md`).
- Decisiones de arquitectura se registran como ADRs en `docs/adr/`.
- Idioma de la documentación y la conversación: español.
- No hacer commits sin que el usuario lo pida. Mensajes de commit **en inglés** (desde 2026-12-02).
- **Repositorio público** (2026-12-16): https://github.com/eduardoGranados/restoration-contracts-automation, licencia MIT. Historial reiniciado; el antiguo (con nombres de empresas) solo existe en local en `../restoration-contracts-historial.git` y nunca se publica. El usuario crea y gestiona GitHub a mano (push incluido): dar pasos, no ejecutar `gh`. Antes de cada commit, revisar el diff en busca de claves, tokens, IDs de Telegram y nombres reales de clientes o empresas. Despliegue con `git clone`/`git pull` (guías 08–10); plantillas y `.env` se copian aparte.

## Estado actual
- Fase: **desarrollo**. Documentación aprobada (2026-12-02). Fases 1 (base), 2 (motor de reglas, `src/reglas/`) y 3 (generador de PDF, `src/pdf/`, `npm run calibrar`, `npm run generar-esperado`) completadas. Fase 4 completada (llamadas en `src/claude/`, evaluación con `npm run evaluar`; modelo elegido: Haiku). Fase 5 completada (flujo en `src/flujo/`, `npm run procesar`). Fase 6 completada: bot en `src/bot/` (`npm run bot`, grammY, zona con `/zona` o pie de foto), probado desde el móvil del usuario. **Fase 7 en curso** (puesta en marcha): arranque manual con `caffeinate -i npm start`, guía en el README; periodo de prueba con casos reales. Plan en `docs/07-plan-de-desarrollo.md`.
- Definiendo plantillas una por una con preguntas al usuario: `docs/plantillas/temperaturas.md` casi cerrado (reglas R1–R9); `docs/plantillas/hoja-de-trabajo.md` casi cerrado (H1–H7); `docs/plantillas/contrato.md` casi cerrado (C0–C12; 3 formularios de contrato con su propio mapa: mitigación 8 págs., remediación 9 págs. (C11), MOLD (C10); 2 titulares con una sola firma → nombres juntos en la 1.ª línea, detección local de la firma (C12)). Reglas transversales (tipo de caso, documentos, nombres de archivo) en `02-proceso-actual.md`. Alcance v1 en `01-vision-y-alcance.md`. Entradas incompletas: reglas Z1–Z2 en `02` (generar lo que se pueda, avisar, el caso siempre se cierra). Siguiente: los pendientes listados en `03-arquitectura.md`.
- ⚠️ CONTRATO: el sistema nunca debe crear/copiar firmas o iniciales; solo rellenar datos sobre el contrato firmado por ese cliente que venga en la entrada (regla C0, confirmada). El duplicado firmado que había en `plantillas/` se borró; no hay plantilla de CONTRATO (coordenadas medidas sobre `case-01/entrada/`). Año impreso ≠ año en curso → avisar (C8).
- Plantillas (`data/private/plantillas/`) son PDF planos sin campos → relleno por coordenadas. Casos de ejemplo en `data/private/cases/case-0N/` (`entrada/` + PDF finales como referencia; los PDF de referencia contienen errores humanos conocidos).
- Fecha inicial: regla F1 en `02` (sin fecha de trabajo válida → se generan todos los documentos con los valores de fecha vacíos y aviso; desde 2026-12-09).
- Dew Point: fórmula de Magnus (R5); los valores de los PDF de referencia son incorrectos.
- Lecturas inventadas: método aprobado en R4 (código determinista, interiores y exteriores). Caso 03: se añadió `Fecha: 11/20/2026` a su datos.txt para cumplir F1.
- Documentos 01–07 en estado Revisado. Ejecutar evaluaciones con la API solo con aprobación del usuario.
- Arquitectura v1 (`docs/03-arquitectura.md`, ADRs 0001–0004, todos aceptados): bot de Telegram → Claude solo para extraer texto y leer fotos del medidor (salidas estructuradas, sin agente autónomo) → motor de reglas determinista → relleno local de PDF por coordenadas. Sin persistencia. El contrato firmado nunca se envía a Claude.

## Convenciones técnicas previstas
- Modelo configurable por llamada (candidatos: solo `claude-sonnet-5-5` y `claude-haiku-5-5`). **Decisión 2026-12-03: Haiku en las dos llamadas** (el cliente no aprueba Sonnet): extracción effort medium, fotos high. Se aceptan errores con confianza alta; los valores dudosos se escriben con aviso detallado por fila (`VALOR_DUDOSO`, R11 de temperaturas). Thinking adaptativo, `effort` explícito.
- Llamadas a Claude con salidas estructuradas (`client.messages.parse` + `zodOutputFormat`), sin herramientas ni agente (ADR-0001). Comprobar con `npm run check`.
- Pruebas en `tests/`, con la misma estructura que `src/` (`tests/<carpeta>/<módulo>.test.ts`; utilidades compartidas en `tests/ayudas/`), solo con datos ficticios. `no-console` activo (logs sin datos personales, ADR-0004).
- Datos reales de contratos solo en `data/private/` (ignorado por git); credenciales en `.env`.
- **Código anonimizado para poder publicarlo** (2026-12-16): los nombres reales de las empresas del cliente no van en código, tests ni docs. En docs y comentarios se llaman **empresa A** (restauración: contratos de mitigación y remediación) y **empresa B** (contrato de MOLD). El nombre de la empresa B va en `.env` (`EMPRESA_CONTRATO_MOLD`, C10). Tampoco precios ni otros datos comerciales.
