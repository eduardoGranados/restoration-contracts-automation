# restoration-contracts-automation

Sistema que genera los PDF de los reclamos de restauración (HOJA DE TRABAJO, TEMPERATURAS y CONTRATO) a partir del texto y las fotos del medidor de cada caso. Usa la API de Claude y está escrito en TypeScript.

> Estado: **Fase 7, periodo de prueba** con casos reales. Plan en [docs/07-plan-de-desarrollo.md](docs/07-plan-de-desarrollo.md).

## Puesta en marcha (bot de Telegram)

El bot funciona en este Mac mientras está abierta la terminal donde se arrancó. Para instalarlo en otra máquina: [Ubuntu](docs/08-instalacion-ubuntu.md) (servicio systemd), [Windows](docs/09-instalacion-windows.md) (manual o con tarea programada) o [Google Cloud](docs/10-despliegue-google-cloud.md) (máquina gratuita, arranque manual por SSH). Si el Mac se duerme o se apaga, deja de responder hasta que vuelvas a arrancarlo. Los mensajes enviados mientras tanto esperan en Telegram unas 24 horas.

### 1. Antes de la primera vez
1. **Node.js ≥ 22** (`node -v`) y `npm install` en la carpeta del proyecto.
2. **Plantillas en blanco** en `data/private/plantillas/`:
   - `HOJADETRABAJO(plantilla).pdf`
   - `TEMPERATURAS(plantilla).pdf`
   - El CONTRATO no tiene plantilla: se rellena el contrato firmado que llega con cada caso.
3. **Clave de Anthropic.**
   - Crea en la [Console](https://console.anthropic.com) un workspace solo para este sistema, con **límite de gasto mensual** (docs/05).
   - Crea una clave en ese workspace.
   - Gasto medido: ~0,01 USD por caso con 10–20 fotos.
4. **Bot de Telegram.**
   - En @BotFather: `/newbot`, un nombre y un usuario que termine en `bot`. Te da el **token**.
   - Recomendado: en la mini app de BotFather (botón «Open»), *Allow groups* → off.
5. **`.env`**: `cp .env.example .env` y rellena estos valores:
   - `ANTHROPIC_API_KEY` y `TELEGRAM_BOT_TOKEN`.
   - `TECNICO_PRINCIPAL` y `TECNICO_AYUDANTE` (van en la HOJA DE TRABAJO).
   - `AUTHORIZED_USER_IDS`: tu ID numérico de Telegram. Lo da @userinfobot, o el propio bot cuando le escribe alguien no autorizado.
   - `.env` nunca va a git. Si el token o la clave se filtran, revócalos: el token en @BotFather (`/revoke`) y la clave en la Console.

### 2. Arrancar y parar
```bash
caffeinate -i npm start   # compila y arranca; caffeinate evita que el Mac se duerma mientras funciona
```
- Verás una línea `{"evento":"arranque",…}`: el bot ya está escuchando.
- Para pararlo: **Ctrl+C** en esa terminal, o cierra la ventana.
- Solo puede haber **un** proceso del bot a la vez con el mismo token.
- `npm run bot` arranca la versión de desarrollo, sin compilar.

### 3. Añadir o quitar usuarios
1. La persona escribe al bot. Si no está autorizada, el bot le responde con su ID.
2. Añade ese ID a `AUTHORIZED_USER_IDS` en `.env`, separado por comas: `AUTHORIZED_USER_IDS=111,222`.
3. **Reinicia el bot** (Ctrl+C y `caffeinate -i npm start`): la lista solo se lee al arrancar.

### 4. Uso diario
`/nuevo` → texto del caso → `/zona <nombre>` + fotos (por cada zona; la exterior es `front`) → PDF del contrato firmado (opcional) → `/generar`.
- **Otros comandos:**
  - `/estado`: qué lleva el caso.
  - `/cancelar`: descarta el caso.
  - `/ayuda`.
- **La zona** también se puede escribir como pie de la foto o del álbum.
- **Lecturas inventadas:** hay que decir la zona («inventa 2 lecturas en Bedroom»).
- **Resumen de avisos:** llega con los PDF. Revisa siempre «Errores» y «Valores dudosos» antes de enviar nada a la aseguradora.
- **Riesgo aceptado (docs/06):** algunas lecturas del medidor pueden salir mal sin aviso. Revisar los PDF sigue siendo responsabilidad del usuario.

### 5. Registro técnico
La terminal muestra una línea JSON por evento: arranque, caso nuevo, caso generado (con fotos, documentos, segundos, tokens y coste) y errores.
- No contiene datos de los casos, solo cifras e IDs de Telegram.
- Para guardarlo en un archivo: `caffeinate -i npm start >> data/private/bot.log`.

### 6. Problemas frecuentes
| Mensaje o síntoma | Qué hacer |
|---|---|
| `Telegram rechazó TELEGRAM_BOT_TOKEN` | Revisa el token en `.env` o genera otro en @BotFather |
| `Ya hay otro proceso del bot funcionando` | Cierra la otra terminal (o el otro equipo) donde está el bot |
| `Falta la plantilla …` | Copia las plantillas en blanco a `data/private/plantillas/` |
| `AUTHORIZED_USER_IDS está vacío` / `Falta ANTHROPIC_API_KEY` | Completa `.env` |
| El bot no responde | ¿Está abierta la terminal con el bot? ¿El Mac está despierto? ¿Tu ID está en `AUTHORIZED_USER_IDS`? |
| «Error interno» al generar | El caso se descartó: reenvíalo con `/nuevo`. Si se repite, anota la hora y avisa (ver abajo) |
| Error de la API (529, saturada) | Espera unos minutos y vuelve a `/generar` el caso |

### 7. Periodo de prueba: cómo reportar una incidencia
Anota:
- la fecha y hora;
- qué esperabas y qué salió;
- el aviso del resumen, si lo hubo.

Si es posible, guarda el caso como carpeta en `data/private/cases/` (`datos.txt`, `meter/<zona>/` y el contrato). Así se puede reproducir con `npm run procesar`. No compartas datos de clientes fuera de `data/private/`. Si la incidencia afecta a una regla, primero se documenta en `docs/` y después se corrige el código.

## Documentación

Toda decisión se documenta antes de codificar. Índice en [docs/README.md](docs/README.md).

## Desarrollo

Requisitos: Node.js ≥ 22.

```bash
npm install          # dependencias
cp .env.example .env # configuración (no se sube a git)
npm run check        # tipos + linter + pruebas
npm test             # solo pruebas
npm run calibrar     # PDF de calibración en data/private/calibracion/ (revisión visual)
npm run generar-esperado -- data/private/cases/case-01   # PDF de un caso con sus datos esperados (sin Claude)
npm start                                                    # bot compilado (producción; ver «Puesta en marcha»)
npm run bot                                                  # bot sin compilar (desarrollo; Ctrl+C para pararlo)
npm run procesar -- data/private/cases/case-01               # simulación: no llama a la API
npm run procesar -- data/private/cases/case-01 --confirmar   # caso completo: PDF + avisos en <caso>/salida/
npm run evaluar -- --llamada extraccion --modelo claude-haiku-5-5   # simulación: no llama a la API
npm run evaluar -- --llamada fotos --modelo claude-haiku-5-5 --confirmar   # llama a la API (con aprobación)
```

### Estructura

```
src/
  config.ts          Configuración desde .env, validada
  dominio/
    catalogo.ts      Catálogo de casillas de la HOJA DE TRABAJO
    esquemas.ts      Esquemas de salida de las llamadas a Claude (docs/04)
    tipos.ts         Tipos internos: Lectura, Aviso, DocumentoAGenerar…
  reglas/            Motor de reglas determinista, sin IA (Fase 2)
    motor.ts         procesarCaso(): caso + lecturas → documentos + avisos
    lecturas.ts      Validación de fotos, orden (R1) y lecturas inventadas (R4)
    temperaturas.ts  R2, R3, R7
    hoja.ts          H1–H7
    contrato.ts      C1–C8
    dewpoint.ts      Magnus (R5)
    fechas.ts, texto.ts, archivos.ts, avisos.ts, numeros.ts
  pdf/               Generador de PDF local (Fase 3, ADR-0003)
    mapa-*.ts        Mapas de coordenadas de cada plantilla
    escribir.ts      Ajuste (reducir letra / recortar) y escritura con pdf-lib
    contrato-firmado.ts  Reconoce el contrato firmado y lee el año impreso (pdfjs-dist)
    generador.ts     generarPdfs(): documentos del motor → PDF
  claude/            Llamadas a Claude con salida estructurada (Fase 4, ADR-0001)
    llamada.ts       Llamada genérica: modelo, effort, respaldo y fallos controlados
    extractor.ts     Llamada 1: texto del caso → CasoExtraido
    medidor.ts       Llamada 2: foto → LecturaFoto (una llamada por foto)
    precios.ts       Precios y coste de las llamadas
  flujo/             Flujo completo de un caso, independiente del canal (Fase 5)
    procesar.ts      extracción → fotos → motor → PDF
    resumen.ts       Resumen de avisos para el usuario
    carpeta.ts       Lee una carpeta de caso (datos.txt, meter/<zona>/, contrato)
  bot/               Bot de Telegram (Fase 6, ADR-0002)
    sesion.ts        Casos en memoria, uno por usuario, con límites y caducidad
    bot.ts           Adaptador de Telegram (grammY): comandos, fotos, contrato, /generar
    registro.ts      Registro técnico sin datos personales
    main.ts          Arranque: npm start / npm run bot
  evaluacion/        Comparador y carga de los conjuntos de evaluación (docs/06)
  herramientas/
    calibrar.ts           Herramienta de calibración
    generar-esperado.ts   PDF de un caso a partir de sus datos esperados
    evaluar.ts            Evaluación de las llamadas a Claude
    procesar-caso.ts      Procesa una carpeta de caso de principio a fin
eval/sinteticos/     15 casos sintéticos con datos ficticios (docs/06)
data/private/        Casos reales, plantillas e informes de evaluación (fuera de git)
```

### Datos reales
Los casos reales solo pueden estar en `data/private/`, que está excluida de git. Las pruebas versionadas usan siempre datos ficticios.
