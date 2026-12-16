# 02 · Proceso actual

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02).

## Resumen

Un cliente de una aseguradora presenta un **reclamo por daños en su propiedad**. Para que la compañía de seguros inicie su proceso de respuesta, los datos del cliente y del siniestro deben organizarse y volcarse en **varios documentos PDF** a partir de **plantillas**.

## Lo que sabemos

| Aspecto | Descripción |
|---------|-------------|
| Dominio | Reclamos a aseguradoras por daños en propiedades (restauración) |
| Tipos de caso | **REMEDIACIÓN** (daño por agua/viento, secado) y **MOLD** (moho) |
| Entrada | Texto libre **no estructurado** y de formato variable + fotos del medidor de humedad agrupadas por **zona** (carpeta = zona). A veces un contrato PDF ya existente |
| Salida | Varios PDF rellenados a partir de plantillas: HOJA DE TRABAJO, TEMPERATURAS, CONTRATO |
| Plantillas | PDF **planos, sin campos de formulario**: el texto debe escribirse sobre coordenadas fijas |
| Casos de ejemplo | 4 casos reales (3 REMEDIACIÓN, 1 MOLD) con su entrada **y** los PDF finales hechos a mano → sirven como resultado esperado para evaluar |

## Reglas generales (confirmadas por el usuario)

1. La entrada no tiene un formato fijo ni la misma cantidad de datos: el sistema debe **interpretarla y organizarla**.
2. Si un dato no aparece en la entrada, **el campo se deja vacío** (no se inventa).
3. En REMEDIACIÓN, las fotos llegan separadas por zona (p. ej. `front`, `bedroom`, `garage`, `living room`). El nombre de la zona se usa para rellenar campos.
4. Las fotos muestran lecturas de un medidor de humedad; las que no contengan lecturas se **descartan**.
5. **Notificaciones:** cuando el sistema no puede determinar un dato importante, deja el campo vacío y **avisa al usuario**. Ejemplo: el tipo de claim. Cada caso procesado debe ir acompañado de un resumen de avisos.
6. **Fuente:** todos los valores se escriben en **Times Roman** en todos los documentos (HOJA DE TRABAJO, TEMPERATURAS y CONTRATO). *(Decisión del usuario, 2026-12-08; antes la HOJA y TEMPERATURAS usaban Helvetica.)*
7. **Tamaño mínimo de la letra:** si un valor no cabe, se reduce la letra como mucho hasta **8 pt en la HOJA DE TRABAJO y 9 pt en TEMPERATURAS y CONTRATO**; si aun así no cabe, se recorta y se avisa. *(Decisión del usuario, 2026-12-08: +2 pt sobre los mínimos anteriores, 6 y 7 pt.)* Única excepción: los dos nombres juntos en la primera línea "(Print Name)" del CONTRATO pueden bajar a 7 pt (C12).

## Tipo de caso y documentos generados

**Detección del tipo:** el caso es **MOLD** solo si el texto de entrada lo indica. En cualquier otro caso es **REMEDIACIÓN**.

| Tipo | HOJA DE TRABAJO | TEMPERATURAS | CONTRATO |
|------|-----------------|--------------|----------|
| REMEDIACIÓN | 1 por zona interior | 1 por cada par de zonas interiores | Solo si la entrada trae el contrato firmado (C0); de mitigación (8 págs.) o de remediación (9 págs., C11) |
| MOLD | 1 (por zona, si se nombran) | No | Solo si la entrada trae el contrato firmado (C0); formulario propio de MOLD (C10) |

**Nombres de archivo:**

| Documento | Patrón |
|-----------|--------|
| Hoja de trabajo (REMEDIACIÓN) | `HOJA DE TRABAJO - <cliente>.pdf`; con varias zonas: `HOJA DE TRABAJO - <cliente> - <zona abreviada>.pdf` |
| Hoja de trabajo (MOLD) | `HOJA DE TRABAJO MOLD - <cliente>.pdf` |
| Temperaturas | `PLANTILLA TEMPERATURAS - <cliente>.pdf`; con varios documentos: `PLANTILLA TEMPERATURAS 1- <cliente>.pdf`, `PLANTILLA TEMPERATURAS 2- <cliente>.pdf`… |
| Contrato | Según el formulario recibido: `CONTRATO MITIGACION - <cliente>.pdf`, `CONTRATO REMEDIACION - <cliente>.pdf` (C11) o `CONTRATO MOLD - <cliente>.pdf` (C10) |

- `<cliente>`: nombre del cliente con la regla R8 (2 titulares, `&`, segundo nombre recortado). Ejemplo: `NOMBRE1 & NOMBRE2 B`.
- `<zona abreviada>`: *propuesta* = iniciales de cada palabra de la zona en mayúsculas, con abreviaturas comunes del sector para nombres de una palabra. Ejemplos: Bedroom → `BR`, Living room → `LR`, Kitchen → `KIT`, Bathroom → `BA`, Garage → `GAR`. Si no hay abreviatura conocida, se usa el nombre completo.
- El sufijo `(TARP)` en el nombre del contrato de entrada no tiene significado para el sistema.

## Fecha inicial

### F1. Origen de la fecha inicial
- La **fecha inicial** es la fecha de trabajo del caso. Se usa en la fila 1 de TEMPERATURAS (R2) y en "Dated this … day of …" del CONTRATO (C4).
- Se toma de una **fecha de trabajo explícita** en el texto: p. ej. `Fecha: 11/20/2026` o `20 de noviembre`. Si no indica el año, se usa **el año en curso**.
- **No** se deduce de otras fechas del texto (`Date Opened`, `Date Signed`, `Date Of Loss`…).
- **Sin fecha de trabajo** (no viene, o no es una fecha válida), en cualquier tipo de caso (REMEDIACIÓN con contrato de mitigación o de remediación, y MOLD): **se generan todos los documentos igual**, dejando **vacíos solo los valores que dependen de la fecha**, y se avisa. Es poco frecuente. *(Decisión del usuario, 2026-12-09; antes, en REMEDIACIÓN no se generaba nada.)*
  - TEMPERATURAS: la columna **DATE** queda vacía en todas las filas (R2). El resto (lecturas, orden, número de filas) no cambia. Aviso `F1_SIN_FECHA`.
  - CONTRATO: "Dated this … day of …" queda vacío (C4). Aviso `C4_SIN_FECHA`.
  - HOJA DE TRABAJO: no usa la fecha; no cambia.
  - Las fotos se leen igual.

## Zonas y entradas incompletas (REMEDIACIÓN)

### Z1. De dónde salen las zonas
- Las zonas se identifican **en el texto de entrada y en los nombres de las fotos** (la zona indicada en el chat antes de cada grupo de fotos).
- Una zona interior **válida** es la que tiene **al menos 1 foto con lectura legible**.
- El texto aporta los datos de cada zona (dimensiones, kit, holes). Se emparejan por nombre, sin distinguir mayúsculas ni minúsculas ("Bedroom" ↔ `bedroom`).
- Una zona **mencionada en el texto sin fotos**, o cuyas fotos no tienen ninguna lectura legible, **se ignora y se avisa**.

### Z2. Generar lo que se pueda
El sistema **siempre responde y cierra el caso** (v1). Genera los documentos que sea posible y avisa de lo que no pudo generar y por qué.

| Situación | TEMPERATURAS | HOJA DE TRABAJO | CONTRATO | Aviso |
|---|---|---|---|---|
| Todo correcto | ✔ | ✔ una por zona válida | ✔ si llegó firmado | — |
| Sin lecturas de `front` válidas | ✘ (0 filas) | ✔ por zona válida, con **DIAS vacío** | ✔ si llegó firmado | "Sin lecturas exteriores: no se generó TEMPERATURAS y DIAS quedó vacío" |
| Sin zonas interiores válidas | ✘ | ✘ | ✔ si llegó firmado | "Sin zonas interiores con lecturas: no se generaron TEMPERATURAS ni HOJA DE TRABAJO" |
| Se piden lecturas inventadas sin ninguna lectura real en la zona | — | — | — | "No se inventaron lecturas: no hay lecturas reales de referencia" |
| No se puede generar nada | — | — | — | El bot responde solo con los avisos |

- Las fotos descartadas por no tener lectura se cuentan en el resumen de avisos (p. ej. "garage: 2 de 7 fotos descartadas").
- La excepción de R3 (menos exteriores que interiores) solo aplica cuando hay **al menos 1** lectura exterior.
- En MOLD no aplica nada de esto: no usa fotos.

## Detalle por plantilla

- [TEMPERATURAS](plantillas/temperaturas.md)
- [HOJA DE TRABAJO](plantillas/hoja-de-trabajo.md)
- [CONTRATO](plantillas/contrato.md)

## Flujo (preliminar)

```
Datos del cliente/caso  →  Organizar y validar  →  Rellenar plantillas PDF  →  Paquete de documentos del reclamo
```

## Preguntas abiertas

### Entradas
- [ ] ¿En qué formato llegan los datos del caso? (hoja de cálculo, formulario, correo, PDF, fotos, notas…)
- [ ] ¿Quién los reúne y de dónde salen?
- [ ] ¿Siempre llegan completos o a veces falta información?

### Plantillas y salidas
- [ ] Lista de plantillas: nombre, propósito y si siempre se usan o depende del caso.
- [ ] ¿Son PDF con campos rellenables (formulario) o PDF planos que hay que editar?
- [ ] ¿Las plantillas dependen de la aseguradora?
- [ ] ¿Requieren firma del cliente u otra parte?
- [ ] ¿Qué se hace con los PDF terminados: se envían, se suben a un portal, se archivan?

### Personas, tiempos y sistemas
- [ ] ¿Quién hace hoy el trabajo y cuánto tarda por caso?
- [ ] ¿Dónde están los errores o cuellos de botella más frecuentes?
- [ ] Volumen: casos por semana/mes.
- [ ] Sistemas que intervienen (correo, Drive, software del sector, portal de la aseguradora…).

### Control y datos sensibles
- [ ] ¿Qué paso debe revisar siempre una persona antes de continuar?
- [ ] ¿Qué datos personales o sensibles contienen los casos? ¿Hay restricciones contractuales o legales sobre dónde se procesan?
