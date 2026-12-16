# Plantilla: CONTRATO (Contrato de mitigación)

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02). Basado en el análisis de los casos 01 y 03.
> No incluir datos reales de clientes en este documento.

## Estructura
8 páginas, PDF plano, con membrete de la empresa de restauración.

**Empresas (anonimizadas):** en esta documentación y en el código, la **empresa A** es la de restauración, dueña de los contratos de mitigación y remediación. La **empresa B** es la del contrato de MOLD. Sus nombres reales no se versionan: el de la empresa B, que hace falta para reconocer su contrato, va en `.env` (`EMPRESA_CONTRATO_MOLD`, C10).

| Pág. | Sección | Campos a rellenar |
|------|---------|-------------------|
| 1 | Service Authorization Contract | Client/Insured · Policy Number · Address · Claim Number · Insurer · Damage caused by · Date of Loss |
| 2–3 | Direct Payment Authorization, Payments, Stop Work, aviso legal (Florida Lien Law) | — (solo texto legal + iniciales) |
| 4 | Cláusula de tarp + firmas | Dated this `<día>` day of `<mes>`, `<año>`, in `<ciudad>`, Florida · (Print Name) Owner/Agent ×2 · Address · Phone · E-mail · Claim |
| 5 | Exhibit "A" – lista de precios | — |
| 6 | Letter of Protection | Mismos 7 campos que la pág. 1 |
| 7 | Letter of Protection (cont.) | — |
| 8 | Notice to attorney + firmas | Mismos campos que la pág. 4 |

## ⚠️ Firmas e iniciales (crítico)

- El contrato contiene **firmas e iniciales del cliente** en todas las páginas, y la firma de la empresa en las páginas 4 y 8.
- En el caso 03, la entrada trae el contrato **firmado por los propios clientes**: firmas e iniciales distintas, y ningún dato rellenado. El PDF final es ese mismo documento con los datos escritos encima.
- En el caso 02 **no hay contrato** en la entrada ni en la salida.
- La antigua "plantilla" `CONTRATO(plantilla).pdf` era idéntica al contrato de entrada del caso 01, con firma e iniciales de un cliente ya puestas.** Si se usara para otros casos, se pondría la firma de una persona en el contrato de otra.

### Regla C0 (confirmada por el usuario)
- **C0.** El sistema **nunca crea, copia ni mueve firmas o iniciales**. El CONTRATO solo se genera **escribiendo los datos sobre el contrato firmado por ese cliente** que llega en la entrada del caso.
- Si la entrada **no trae** un contrato firmado, **no se genera CONTRATO** y se notifica.
- **No hay plantilla de CONTRATO.** El duplicado firmado se borró de `data/private/plantillas/`. Las posiciones de los campos se miden sobre el contrato de entrada del caso 01 y se guardan en un archivo de configuración. El sistema solo escribe sobre el contrato firmado de cada caso.

## Reglas confirmadas

### C1. Insurer
Se escribe el **nombre completo, tal como viene** en la entrada. Solo se abrevia si no cabe en el campo.

### C2. Damage caused by
Mismo valor que TIPO DE CLAIM de la hoja de trabajo (H2), **siempre capitalizado** (formato título: cada palabra con mayúscula inicial y el resto en minúsculas), **nunca todo en mayúsculas**. Ejemplos: `WATER LEAK` → `Water Leak`; `hurricane milton` → `Hurricane Milton`. *(Decisión del usuario, 2026-12-08; antes iba en mayúsculas.)*

### C3. Phone y E-mail
**Se rellenan** con los datos de la entrada. Si hay varios, ver la pregunta abierta. En los PDF de referencia quedaron vacíos por error.

### C4. Fecha "Dated this … day of …"
Es la **misma fecha inicial** que la fila 1 de TEMPERATURAS (origen: regla F1). Formato: día ordinal en inglés (`20th`) y mes en inglés (`November`).
Sin fecha inicial (F1), día y mes quedan vacíos, el resto del contrato se rellena igual y se avisa (`C4_SIN_FECHA`).

### C5. Nombres en la zona de firmas (págs. 4 y 8)
- Titular 1 → primera línea "(Print Name)". Titular 2 → segunda línea. **Sin `&`**.
- Con un solo titular, la segunda línea queda vacía.
- Excepción: si el contrato no trae la firma del segundo titular, los dos nombres van juntos en la primera línea (C12).
- En los campos *Client/Insured* (págs. 1 y 6) se mantiene la regla R8: ambos nombres, con `&` permitido.

### C6. Ciudad ("… in `<ciudad>`, Florida")
- Es la ciudad de la **dirección de la propiedad** de la entrada.
- Formato libre. Por defecto, en **formato título** (p. ej. `St Petersburg` para `ST PETERSBURG`), sin abreviar ni desarrollar.
- Lo importante es que **quepa y se vea bien** en el hueco.

### C7. Phone y E-mail con varios valores
Se usa **solo el primer teléfono** y **el primer correo** que aparecen en la entrada.

### C8. Versión del formulario y año impreso
- Todas las versiones de un mismo formulario tienen **los campos en el mismo sitio**: basta un mapa de coordenadas por formulario (mitigación, remediación y MOLD; C10, C11).
- El año impreso en "Dated this … day of …, `<año>`" debe ser **el año en curso**. Un año distinto (p. ej. `2025`) es un error de quien preparó el documento.
- El sistema **no modifica** el año impreso: genera el contrato y **avisa** de la discrepancia. *(El sistema lee el año del PDF localmente; el contrato no se envía a Claude.)*

### C9. Posición de los valores en las págs. 4 y 8 (decisión del usuario, 2026-12-08)
Afecta a la fecha (día y mes), la ciudad, los nombres, la dirección, el teléfono, el correo y el claim.
- Cada valor va **centrado horizontalmente** sobre la línea de su campo.
- Cada valor va **lo más cerca posible de la línea**: la línea base del texto queda 1,5 pt por encima del borde superior de la línea.
- **Varias líneas** (la dirección): la última línea va sobre la línea del campo y las anteriores encima. Si la dirección cabe en una línea, va sobre la línea, no flotando encima.
- Las posiciones salen de las líneas dibujadas en el contrato: medidas en los contratos de los casos 01 y 03, que coinciden (C8).
- Las líneas de firma no se tocan (C0).

### C10. Contrato de MOLD (decisión del usuario, 2026-12-08)
Los casos MOLD usan un contrato distinto: el de la **empresa B** (ejemplo en blanco: `case-04/entrada/`). Llega con el caso igual que el de mitigación (C0) y se rellena con **los mismos campos y reglas** (C1–C9).
- **Mismo formulario, otras posiciones**: 8 páginas con el mismo texto que el de mitigación, pero desplazado. Pág. 1: campos 29 pt más abajo. Pág. 6: 10 pt más abajo. Pág. 4: líneas 10 pt a la derecha y 20 pt más arriba. Pág. 8: líneas 18 pt a la derecha. Por eso tiene **su propio mapa de coordenadas**: C8 ("un único mapa") vale dentro de cada formulario.
- **Detección**: el sistema reconoce el formulario por la empresa impresa en la pág. 1 (nombre de la empresa B → MOLD) y, en los de la empresa A, por el número de páginas (8 → mitigación, 9 → remediación, C11).
  - El nombre de la empresa B va en `.env` (`EMPRESA_CONTRATO_MOLD`), no en el código (decisión del usuario, 2026-12-16, para poder publicar el código). Se compara sin distinguir mayúsculas ni espacios.
  - El bot no arranca sin esa variable: sin ella, un contrato de MOLD se tomaría por uno de mitigación. Usa siempre el mapa del formulario recibido. Un PDF que no encaja en ninguno no se rellena (`C0_CONTRATO_NO_RECONOCIDO`).
- **No coincide con el tipo de caso** (contrato MOLD en un caso de REMEDIACIÓN, o uno de la empresa A en un caso MOLD): se rellena igual, con el mapa del formulario recibido, y se **avisa** (`C10_CONTRATO_OTRO_TIPO`).
- **Nombre del archivo**: `CONTRATO MOLD - <cliente>.pdf`.
- La pág. 5 (Exhibit "A", con el precio del test de moho) viene impresa: no se toca. Las iniciales, firmas y sellos tampoco (C0).

### C11. Contrato de remediación de 9 páginas (decisión del usuario, 2026-12-08)
Además del contrato de mitigación de 8 páginas, la empresa A tiene un **contrato de remediación de 9 páginas** (ejemplo: `case-05/entrada/`). Los dos son entradas válidas para los casos de REMEDIACIÓN y se rellenan con **los mismos campos y reglas** (C1–C9).
- **Diferencias con el de mitigación**: la lista de precios (Exhibit "A") ocupa 2 páginas (5 y 6), así que el resto se corre una página.
  - Págs. 1 y 4: iguales que en el de mitigación, mismas posiciones.
  - Pág. 7 (Letter of Protection): la pág. 6 del de mitigación, mismas posiciones.
  - Pág. 9 (última página de firma): la pág. 8 del de mitigación, con las líneas 10 pt a la izquierda y 20 pt más arriba.
- Tiene **su propio mapa de coordenadas**.
- Las págs. 5 y 6 vienen con los precios impresos: no se tocan. Las iniciales y firmas tampoco (C0).
- **Nombre del archivo**: `CONTRATO REMEDIACION - <cliente>.pdf`.

### C12. Dos titulares y una sola firma (decisión del usuario, 2026-12-15)
Hay casos con 2 titulares en los que el contrato llega firmado por **uno solo**. Entonces los dos nombres van **juntos en la primera línea "(Print Name)"**, encima de la única firma, como `NOMBRE1 & NOMBRE2`. La segunda línea queda vacía. Vale para las dos páginas de firma y para los tres formularios.
- **Detección automática y local** (C0: el contrato no se envía a Claude). El sistema dibuja cada página de firma y cuenta los píxeles oscuros en la zona de la firma del segundo titular: entre la segunda línea "(Print Name)" y su línea "(Signature)".
  - La zona sale de la segunda línea "(Print Name)" de cada mapa (`nombre2`, de x0 − 5 a x1 + 5 pt). En altura va de 34 a 83 pt por debajo de esa línea, para dejar fuera la etiqueta "(Print Name) Owner/Agent" y la línea de la firma.
  - Se dibuja a 2× y cuenta como tinta un píxel con luminancia < 200. Con **100 píxeles o más** hay firma.
  - Medido en los casos de ejemplo: la zona vacía da 0 y una firma da entre 1.200 y 4.700. La primera firma, aunque sea grande, no entra en esa zona (caso 05).
  - La firma puede ser una imagen, trazos o una anotación: al dibujar la página da igual.
- **Decisión**, solo con 2 o más titulares:
  - Ninguna página de firma tiene la segunda firma → nombres juntos en la primera línea. Sin aviso.
  - Las dos la tienen → regla C5, un nombre por línea.
  - Solo una la tiene → regla C5 y aviso `C12_SEGUNDA_FIRMA_INCOMPLETA`, para revisar el contrato.
  - No se pudo dibujar el contrato → regla C5 y aviso `C12_FIRMAS_NO_COMPROBADAS`.
- Con más de 2 titulares y una sola firma se escriben los 2 primeros juntos, y sigue el aviso `C5_MAS_DE_DOS_TITULARES`.
- **Tamaño de letra** (decisión del usuario, 2026-12-15): solo para los dos nombres juntos, la letra puede bajar hasta **7 pt**, en vez del mínimo de 9 pt del CONTRATO (regla general 7). Llegar a 7 pt debería ser muy raro: dos nombres muy largos. Si ni así caben, se recortan y se avisa, como siempre.

## Observaciones de los casos de ejemplo

| Campo | Caso 01 | Caso 03 | Observación |
|-------|---------|---------|-------------|
| Client/Insured | 1 titular | `NOMBRE1 & NOMBRE2` completo | Igual que R8, pero aquí sin recortar |
| Policy Number | ✔ | ✔ | Tal cual |
| Address | ✔ | ✔ | Tal cual |
| Claim Number | vacío (error conocido) | ✔ | R9 |
| Insurer | `<NOMBRE> INSURANCE COMPANY` (completo) | `<NOMBRE>` (entrada: `<NOMBRE> INSURANCE`) | ¿Nombre completo o abreviado? |
| Damage caused by | `HURRICANE <NOMBRE>` | `WATER LEAK` | = TIPO DE CLAIM de la hoja de trabajo; ahora capitalizado, no en mayúsculas (C2) |
| Date of Loss | ✔ | ✔ | `MM/DD/YYYY` |
| Dated this … day of … | `20th` `November` | `20th` `November` | Misma fecha inicial que TEMPERATURAS (⏰ pendiente) |
| … in `<ciudad>` | ciudad de la dirección | ciudad de la dirección, con "ST" desarrollado a "Saint" | Ciudad de la dirección; abreviaturas expandidas |
| Print Name | 1 nombre | los 2 nombres en la **primera** línea; la segunda queda vacía | — |
| Address (firma) | ✔ (en 2 líneas) | ✔ (en 2 líneas) | — |
| Phone / E-mail | **vacíos** | **vacíos** | Aunque la entrada sí los trae |
| Claim (firma) | vacío | ✔ | — |
| Año impreso | 2026 | 2025 | Viene impreso; no se toca. 2025 es un error (ver C8) |

## Errores conocidos en los PDF de referencia (confirmados)
- Casos 01 y 03: Phone y E-mail vacíos.
- Caso 01: Claim Number vacío.
- Caso 03: los dos nombres juntos en la primera línea "(Print Name)" (ver C5).

## Preguntas abiertas
- Fecha inicial: resuelto, ver regla F1 en [02-proceso-actual.md](../02-proceso-actual.md).
