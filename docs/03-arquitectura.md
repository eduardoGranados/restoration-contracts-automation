# 03 · Arquitectura (v1)

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02). Decisiones en [adr/](adr/).

## Vista general

```
 Usuario autorizado (Telegram)
        │  /nuevo · texto · zona + fotos · contrato firmado · /generar
        ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │ 1. Bot de Telegram (adaptador del canal)            ADR-0002     │
 │    - autorización por ID · sesión en memoria por chat            │
 └──────────────┬───────────────────────────────────────────────────┘
                ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │ 2. Extracción del texto ── Claude (salida estructurada) ADR-0001 │
 │    texto libre → CasoExtraido (Zod)                              │
 ├──────────────────────────────────────────────────────────────────┤
 │ 3. Lectura de fotos ─────── Claude (visión + salida estructurada)│
 │  foto → {tieneLectura, rh, tempF, confianza} · sin lectura: fuera│
 ├──────────────────────────────────────────────────────────────────┤
 │ 4. Motor de reglas ──────── código determinista, sin IA          │
 │   R1–R9 · H1–H7 · C0–C7 · Z1–Z2 · Dew Point · lecturas inventadas│
 │    → lista de documentos a generar + avisos                      │
 ├──────────────────────────────────────────────────────────────────┤
 │ 5. Rellenado de PDF ────── código local, por coordenadas ADR-0003│
 │  plantillas + mapas de campos · contrato firmado (no va a Claude)│
 └──────────────┬───────────────────────────────────────────────────┘
                ▼
   Respuesta en el chat: PDF + resumen de avisos → se borra todo  ADR-0004
```

## Componentes

| # | Componente | Responsabilidad | Usa IA |
|---|------------|-----------------|--------|
| 1 | Bot | Recibir mensajes, validar el usuario, agrupar fotos por zona, responder | No |
| 2 | Extractor de texto | Convertir el texto del caso en datos estructurados según un esquema | Sí |
| 3 | Lector de medidor | Por foto: ¿hay lectura? → %RH y °F | Sí |
| 4 | Motor de reglas | Aplicar todas las reglas documentadas y generar avisos | No |
| 5 | Generador de PDF | Escribir los valores en las coordenadas de cada plantilla | No |

## Datos intermedios (borrador)
- **CasoExtraido:** tipo de caso (MOLD/REMEDIACIÓN), titulares, dirección, ciudad, teléfono y correo (el primero de cada uno), aseguradora, póliza, claim, fecha inicial, fecha de pérdida, tipo de claim y su justificación, zonas (nombre, dimensiones, kits, agujeros), tarp, ítems de MOLD (sección, ítem, valor o `x`), petición de lecturas inventadas (texto original + interpretación), lista de dudas.
- **Lectura:** zona, tieneLectura, rh, tempF, confianza.
- **Documento a generar:** plantilla, nombre de archivo, valores por campo.
- **Aviso:** campo, motivo (no encontrado, ambiguo, recortado, inventado…).

## Tecnología prevista
- TypeScript / Node.js.
- `@anthropic-ai/sdk` con **modelo configurable por llamada** (candidatos: `claude-sonnet-5-5` y `claude-haiku-5-5`; elegido Haiku en las dos llamadas, ver [06](06-evaluacion.md)) y salidas estructuradas con Zod (`zodOutputFormat`).
- Librería de bots de Telegram para TypeScript (candidata: grammY).
- `pdf-lib` para escribir sobre PDF y `pdfjs-dist` para leerlos (decididas, ADR-0003).
- Configuración en `.env`: token del bot, clave de API, IDs autorizados.

## Organización del código (2026-12-16)
- `src/`: solo código de producción, una carpeta por componente: `bot/`, `claude/`, `flujo/`, `reglas/`, `pdf/`, `dominio/`, `evaluacion/` y `herramientas/` (scripts de `npm run`).
- `tests/`: las pruebas, con **la misma estructura que `src/`**. La prueba de `src/<carpeta>/<módulo>.ts` es `tests/<carpeta>/<módulo>.test.ts`. Con un módulo por archivo de prueba, cada prueba se encuentra donde se espera. Hay dos excepciones:
  - `tests/reglas/basicas.test.ts` agrupa las funciones pequeñas de `archivos`, `dewpoint`, `fechas` y `numeros`.
  - `tests/flujo/flujo.test.ts` prueba el flujo completo (`procesar`, `carpeta` y `resumen` juntos).
- `tests/ayudas/`: utilidades compartidas de las pruebas: PDF sintéticos (`pdf.ts`) y cliente falso de Claude (`claude.ts`). Ninguna prueba llama a la API ni usa datos reales.
- `eval/`: casos sintéticos para `npm run evaluar`.

## Despliegue
- **v1:** en el ordenador del usuario. El bot funciona mientras el proceso está en marcha.
- **Después:** un VPS. Con long polling no se necesita dominio ni HTTPS público. Guías de instalación: Ubuntu como servicio systemd ([08](08-instalacion-ubuntu.md)) y Windows, manual o con tarea programada ([09](09-instalacion-windows.md)).
- **Opción gratuita (2026-12-16):** una máquina e2-micro de Google Cloud dentro del nivel gratuito, con el bot arrancado y parado a mano por SSH en `tmux`, la forma de trabajo que prefiere el usuario ([10](10-despliegue-google-cloud.md)). Lo único que puede costar algo es el tráfico de salida por encima de 1 GB/mes.

## Pendiente
- ~~Regla de la fecha inicial~~ → F1.
- ~~Método de cálculo del Dew Point~~ → Magnus (R5).
- ~~Quién genera las lecturas inventadas~~ → el código (R4).
- Medición de las coordenadas de cada plantilla (CONTRATO: sobre el contrato de entrada del caso 01; un único mapa, C8).
