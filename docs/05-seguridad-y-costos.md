# 05 · Seguridad, datos y costos

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02). Complementa a [ADR-0002](adr/0002-canal-telegram.md), [ADR-0003](adr/0003-relleno-pdf-por-coordenadas.md) y [ADR-0004](adr/0004-sin-persistencia.md).

## 1. Credenciales

| Secreto | Dónde | Notas |
|---|---|---|
| `ANTHROPIC_API_KEY` | `.env` | Una clave **exclusiva** para este sistema, en un workspace propio de la Console con **límite de gasto mensual** |
| `TELEGRAM_BOT_TOKEN` | `.env` | Lo da @BotFather. Si se filtra, se revoca desde @BotFather y se genera otro |
| `AUTHORIZED_USER_IDS` | `.env` | Lista de IDs de Telegram separados por comas, mantenida a mano por el administrador |

- `.env` está en `.gitignore`. En el repositorio solo va un `.env.example` sin valores.
- Al pasar a un VPS, `.env` solo puede leerlo el usuario que ejecuta el servicio (`chmod 600`).

## 2. Acceso al bot

- **Solo chats privados.** Si añaden el bot a un grupo, ignora los mensajes y sale del grupo.
- **Usuarios no autorizados:** el bot responde una vez "No autorizado" y no procesa nada. En el registro técnico solo queda el ID, para que el administrador pueda autorizarlo si corresponde.
- Cada usuario tiene **su propio caso** en memoria. Un usuario no puede ver ni afectar el caso de otro.

## 3. Límites de entrada

Sirven para proteger la memoria, el coste y la estabilidad del bot:

| Límite | Valor (confirmado) | Si se supera |
|---|---|---|
| Fotos por caso | 60 | Se ignoran las sobrantes y se avisa |
| Tamaño por archivo | Fotos: 5 MB (límite de la API de Claude por imagen). Contrato: 20 MB (límite de la Bot API) | Se ignora y se avisa |
| Tipos aceptados | Fotos (JPEG, PNG o WebP; comprimidas o como archivo), un PDF de contrato | Otros archivos se ignoran y se avisa. Un segundo PDF sustituye al primero, con aviso |
| Caso abierto sin `/generar` | 60 min | Se descarta y se avisa al usuario |
| Casos simultáneos por usuario | 1 | `/nuevo` descarta el caso anterior |
| Texto del caso | 20.000 caracteres (un caso real ronda los 3.000) | El mensaje que lo supera no se añade y se avisa |

## 4. Datos y privacidad

Resumen de lo decidido:

| Dato | ¿Sale del equipo? | ¿Se guarda? |
|---|---|---|
| Texto del caso | Sí, a la API de Claude | No (retención estándar de Anthropic, aceptada) |
| Fotos del medidor | Sí, a la API de Claude | No (ídem) |
| **Contrato firmado** | **No** se envía a Claude | No |
| PDF generados | Solo de vuelta al chat | No |
| Todo lo anterior | Pasa por Telegram (canal) | En el historial del chat (aceptado) |

- **Todo en memoria** (2026-12-03): las fotos, el texto y el contrato se descargan a la memoria del proceso y se descartan al responder, al cancelar, al caducar el caso o si hay error. No se escribe nada en disco, así que no hay carpeta temporal que limpiar. Con los límites de arriba, un caso ocupa como mucho ~300 MB.
- **Tráfico de salida** (2026-12-15): las fotos grandes se reducen antes de enviarlas a Claude, al tamaño que el modelo usaría de todos modos ([04](04-agentes-y-herramientas.md#implementación-fase-4-2026-12-02)). Así una foto enviada como archivo no sube 3–5 MB, lo que importa si el bot corre en un servidor con tráfico de salida limitado. La reducción se hace en memoria, como el resto.
- **Registros técnicos sin datos personales:** fecha y hora, ID de Telegram, nº de fotos, nº de documentos generados, duración, tokens usados y tipo de error. Nunca nombres, direcciones, teléfonos, correos, pólizas, claims, texto del caso ni imágenes.
- **Firmas (C0):** el sistema nunca crea, copia ni mueve firmas. Solo escribe texto sobre el contrato firmado de ese caso.

## 5. Acciones irreversibles y aprobación humana

En la v1 el sistema **no realiza ninguna acción irreversible ni externa**: no envía nada a aseguradoras ni a terceros, ni modifica sistemas. Solo devuelve archivos a quien los pidió. Por eso no hay pasos de aprobación. Revisar los PDF antes de enviarlos a la aseguradora sigue siendo responsabilidad del usuario.

## 6. Costos estimados

Estimación inicial calculada con `claude-opus-5-5` (4 USD / 20 USD por millón de tokens de entrada / salida; el thinking se factura como salida). Es el escenario más caro: los candidatos reales son más baratos (ver *Opciones de modelo*).

| Llamada | Entrada aprox. | Salida aprox. (thinking + JSON) | Coste aprox. |
|---|---|---|---|
| Extracción del texto (1 por caso, effort `medium`) | ~3.000 tokens | ~3.000–4.000 tokens | ~0,07–0,09 USD |
| Lectura de una foto (effort `low`) | ~2.000 tokens (foto ~1.600) | ~300–600 tokens | ~0,015–0,02 USD |

| Escenario | Fotos | Coste por caso |
|---|---|---|
| Caso MOLD (sin fotos) | 0 | ~0,10 USD |
| REMEDIACIÓN típica (1 zona) | ~10 | ~0,25–0,30 USD |
| REMEDIACIÓN grande (2–3 zonas) | ~25 | ~0,45–0,60 USD |

**Al mes**, con 2–30 casos por semana (≈ 9–130 casos): **≈ 3–80 USD**.

- Son estimaciones. Las cifras reales se medirán en la evaluación ([06](06-evaluacion.md)) con el uso de tokens que devuelve cada respuesta.
- **Control de gasto:** límite mensual en el workspace de la Console y, en el registro técnico, los tokens de cada caso para detectar desviaciones.
  - **Límite configurado: 4 USD al mes** (usuario, 2026-12-03). Con el coste medido de Haiku (~0,01 USD por caso) da para unos 400 casos al mes; el uso previsto es de 9–130.
  - Las evaluaciones (`npm run evaluar`) gastan del mismo workspace: una evaluación completa de fotos cuesta ~0,09 USD.
  - Si se alcanza el límite, la API rechaza las llamadas. El bot responde «No se pudieron extraer los datos del texto (error de la API…)» y no genera nada hasta el mes siguiente o hasta que se suba el límite.
- Telegram es gratuito. El VPS futuro costaría unos 5–10 USD al mes.

### Opciones de modelo para reducir costes

Cada llamada puede usar un modelo distinto: el modelo es **configurable por llamada**. **Solo se evaluarán Sonnet 5.5 y Haiku 5.5** (decisión del usuario). Opus queda solo como referencia de precio.

| Modelo | Entrada / salida (USD por millón) | Extracción (1/caso) | Foto (c/u) |
|---|---|---|---|
| `claude-opus-5-5` | 4 / 20 | ~0,08 | ~0,018 |
| `claude-sonnet-5-5` | 2 / 10 | ~0,04 | ~0,009 |
| `claude-haiku-5-5` | 0,10 / 0,50 | ~0,002 | ~0,0005 |

| Combinación | Caso típico (10 fotos) | Mes (≈130 casos) |
|---|---|---|
| Opus en ambas | ~0,26 USD | ~34–80 USD |
| Sonnet en ambas | ~0,13 USD | ~17–40 USD |
| **Sonnet (extracción) + Haiku (fotos)** | **~0,045 USD** | **~6–10 USD** |
| Haiku en ambas | ~0,007 USD | ~1–2 USD |

**Criterio de elección:** se elige el modelo **más barato que supere la evaluación** ([06](06-evaluacion.md)) en cada llamada. Un error en una lectura o en un dato del contrato cuesta más que la diferencia de precio.
- Fotos: deben acertar el 100 % de las lecturas de los casos de ejemplo.
- Extracción: deben acertar todos los campos.

**Decisión (2026-12-03): Haiku en ambas.** El cliente no aprueba Sonnet por ahora, aunque Haiku no alcanza el criterio de las fotos. Se aceptan sus errores con confianza alta y los valores dudosos se avisan en detalle (ver [06](06-evaluacion.md#decisión-2026-12-03-haiku-con-riesgo-aceptado)).
- Coste medido con Haiku: ~0,0005 USD por foto con effort `high` y ~0,0013 USD por extracción, unos **0,011 USD por caso con 20 fotos**.
- Con Sonnet sería ~0,25 USD por caso con 20 fotos.

Otras palancas descartadas:
- **Batch API** (−50 %): procesa en diferido, a veces durante horas. No sirve para un bot que responde al momento.
- **Prompt caching:** los prompts son demasiado cortos para que el caché tenga efecto.
