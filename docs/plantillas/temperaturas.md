# Plantilla: TEMPERATURAS (Daily Moisture Readings)

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02). Basado en el análisis de los casos 01–03 y las respuestas del usuario.
> No incluir datos reales de clientes en este documento.

## Aplica a
Solo casos de **REMEDIACIÓN**. Los casos **MOLD no llevan TEMPERATURAS** (confirmado).

## Estructura de la plantilla
1 página, PDF plano (sin campos de formulario).

**Cabecera**: Costumer Name · Claim # · Address · Zone 1 · Zone 2

**Dos tablas de 6 filas.** Columnas de cada fila:

| Columna | Contenido |
|---------|-----------|
| DAY | Texto impreso "Mon Tue Wed Thru Fri Sat Sun" (no se marca el día) |
| DATE | Fecha `MM/DD/YYYY` |
| # Of Staff | Viene impreso `2` |
| Exterior Temp# / RH% / Dew Point | Lecturas de la zona exterior (`front`) |
| Interior Temp# / RH% / Dew Point | Lecturas de una zona interior |

## Lectura del medidor (fotos)
- Medidor de humedad y temperatura (ERAY): **línea superior = %RH** y **línea inferior = temperatura en °F**, ambas con 2 decimales.
- Algunas fotos están **giradas 180°**, así que el sistema debe leerlas igual.
- Una foto sin lectura del medidor se descarta.
- Una lectura fuera de **32–115 °F** (interior o exterior) se descarta con aviso: es un error de lectura (ver [04](../04-agentes-y-herramientas.md#lo-que-valida-el-código-después)).
- La carpeta `front` corresponde a **Exterior**. Las demás carpetas son zonas **interiores**, y su nombre va en *Zone 1* / *Zone 2*.

## Reglas confirmadas

### R1. Orden de las lecturas
Las lecturas exteriores se **ordenan por temperatura de menor a mayor**, y cada una conserva su RH% y su Dew Point. Las lecturas interiores se ordenan igual, **de forma independiente**. La fila *i* contiene la *i*-ésima lectura exterior y la *i*-ésima interior.

### R2. Fechas
- Fila 1 = la fecha indicada en los datos de entrada (p. ej. `Fecha: 11/20/2026`).
- Cada fila siguiente = la fecha anterior **+ 1 día**.
- **Sin fecha inicial** (F1 en `02`): la columna DATE queda **vacía** en todas las filas y se avisa; el resto de la tabla se rellena igual.

### R3. Número de filas (por tabla)
- **Máximo 6 filas** por tabla.
- Por defecto, filas = número de lecturas interiores válidas de la zona (fotos con datos del medidor), más las inventadas si la entrada las pide (R4). Tope: 6.
- Si hay más lecturas que filas, se toman **las de menor temperatura** (ordenadas de menor a mayor). Esto vale tanto para el exterior como para el interior.
- **Excepción:** si hay **menos lecturas exteriores que interiores**, las filas = número de lecturas exteriores. Es poco frecuente.
- En resumen: `filas = min(6, lecturas interiores de la zona, lecturas exteriores)`.

### R4. Datos inventados (solo si la entrada lo pide)
- Solo se agregan si el texto de entrada lo pide de forma explícita.
- La petición llega en lenguaje informal (ejemplo real: *"inventate las 2 que faltan"*). El sistema debe interpretarla, pero solo si dice la zona (ver abajo): el ejemplo real, sin zona, hoy no inventaría nada.
- Deben ser **coherentes con las lecturas reales**: quedan dentro del rango real, y como mucho una ligeramente por encima de la máxima.
- Se pueden pedir para **zonas interiores y también para el exterior** (`front`).
- **La petición debe decir la zona** (regla estricta, decisión del usuario 2026-12-02): p. ej. *"inventa 2 lecturas en Bedroom"*, *"inventa 2 en cocina"*, *"inventa 2 en front"*. Vale cualquier idioma; el sistema la asocia al nombre de la zona del caso ("cocina" → Kitchen).
  - **Sin zona, no se inventa nada** aunque el caso tenga una sola zona interior, y se avisa con la frase sugerida: *"inventar N lecturas en <zona>"*. No se deduce por la posición de la frase en el texto.
  - Si la zona escrita no coincide con ninguna zona del caso, tampoco se inventa nada y se avisa.
- **Interpretación (v1):** como el caso se cierra al responder, el sistema no pregunta. El **resumen de avisos** indica qué se inventó (p. ej. "2 lecturas interiores inventadas en Bedroom") o por qué no.

**Método "dentro del rango" (aprobado 2026-12-02). Lo aplica el código, no Claude:**
1. Con las lecturas reales de la zona ya ordenadas (R1) se calcula el paso medio entre consecutivas, con tope: temperatura como mucho +3 °F; RH entre −5 % y +5 %.
2. La **primera** lectura inventada es la última real más ese paso: la única que puede quedar por encima de la máxima real (+3 °F como mucho).
3. Las **demás** van al punto medio del mayor hueco de temperatura entre lecturas consecutivas (reales o ya inventadas), con la RH interpolada. Si hay huecos iguales, el de menor temperatura.
   - Motivo: seguir la tendencia sin tope generaba valores irreales (en el caso 01, 100.43 °F y 109.19 °F con RH 20 %).
   - Límites: RH entre 20 % y 100 %, temperatura como mucho 115 °F; 2 decimales.
4. Con **1 sola lectura real** se usa un paso por defecto y se avisa:
   - Interior: +3 °F y −5 % RH.
   - Exterior: +3 °F y RH sin cambio.
5. Sin variación aleatoria: mismos datos de entrada → mismas lecturas.
6. Dew Point con R5. Después se reordena todo (R1) con un tope de 6 filas (R3).
7. Sin ninguna lectura real en la zona no se inventa nada y se avisa (Z2).
8. El resumen de avisos indica qué filas son inventadas. **El PDF no las marca.**

### R7. Varias zonas: un documento por cada par de zonas
- Cada documento admite **2 zonas interiores** (Zone 1 → tabla 1, Zone 2 → tabla 2).
- Con más de 2 zonas se generan más documentos. Por ejemplo, con 3 zonas: documento 1 con 2 zonas y 2 tablas, y documento 2 con 1 zona y 1 tabla.
- Las lecturas **exteriores se repiten** en todas las tablas.
- **No importa** qué zona va como Zone 1 o Zone 2, ni cuál queda en el segundo documento.

### R10. No se ven tablas ni filas vacías (confirmado 2026-12-02)
- **Con 1 sola zona** en el documento solo se ve la tabla 1. La tabla 2 no se ve (ni su cabecera).
- La etiqueta **Zone 2** de la cabecera sí se ve, con su línea **vacía**.
- Si una tabla tiene **menos de 6 filas con datos**, solo se ven esas filas. La tabla termina con el borde de la última fila con datos.
- Una tabla sin ninguna fila con datos no se ve.
- **Cómo se hace:** la plantilla es un PDF plano, así que lo que sobra se tapa con un recuadro blanco dibujado encima.
  - Al ver o imprimir el PDF no se nota.
  - El texto de la plantilla sigue debajo; por ejemplo, «Mon Tue Wed Thru Fri Sat Sun» aparece si se copia el texto del PDF. Debajo solo queda plantilla vacía, nunca datos del cliente.

### R11. Valores dudosos (decisión del usuario, 2026-12-03)
- Una lectura de foto con algún dígito dudoso **se escribe igual** en la tabla.
- El resumen de avisos dice, por cada lectura dudosa: documento, tabla y zona, fila y fecha, Exterior o Interior, valores escritos (°F, %, DP), foto de origen y la duda. Así el cliente la encuentra y la corrige a mano.
- Si se corrige Temp o RH, hay que recalcular el Dew Point (R5) y revisar el orden de las filas (R1).
- Las lecturas exteriores se repiten en todas las tablas (R7): un solo aviso con todos los sitios donde aparece.
- **El PDF no las marca** (igual que las inventadas, R4.8).
- Detalle en [04](../04-agentes-y-herramientas.md#lo-que-valida-el-código-después).

### R8. Nombre del cliente
- Se escriben **siempre los 2 titulares** si la entrada trae 2.
- `AND` se puede sustituir por `&`.
- El segundo nombre se puede **recortar** si no cabe en el campo.

### R5. Dew Point
Se **calcula con la fórmula de Magnus** a partir de la temperatura y la RH de esa misma lectura (confirmado por el usuario):

```
t  = (T°F − 32) × 5/9                      (a °C)
γ  = ln(RH/100) + (a · t) / (b + t)        a = 17.62, b = 243.12 °C
Td = (b · γ) / (a − γ)                     (°C)
Dew Point = Td × 9/5 + 32                  (a °F, redondeado a 1 decimal)
```

Ejemplo: T = 66.95 °F, RH = 55.86 % → Dew Point ≈ 50.7 °F.

### R6. Campos ausentes
Si un dato no aparece en la entrada (p. ej. Claim #), el campo se deja **vacío**. Si aparece, se rellena siempre.

### R9. Valores repetidos o no válidos
- Si un dato aparece varias veces, **no vale el último**: vale el que tenga sentido para ese campo.
- **Claim #** (también "Claim Number", "Claims Number", "número de claim") es una cifra **mayoritariamente numérica**. Textos como `Pendiente` no son válidos y se ignoran.
- Si ningún valor es válido, el campo queda vacío (R6).

## Observaciones de los casos de ejemplo

### Caso con 2 zonas interiores (caso 03)
- Ambas tablas tienen 5 filas (5 fotos por zona interior), aunque había 9 fotos exteriores. Se usaron las 5 exteriores de menor temperatura (R3).

### Caso 01: datos inventados
- 4 fotos interiores y 6 filas: las 2 filas extra son inventadas, porque la entrada dice *"inventate las 2 que faltan"* (R4). Con la regla estricta de R4, esa entrada ya no basta: tendría que decir *"…en Bedroom"*.
- La entrada trae `Claim Number: Pendiente` y, más abajo, `Claim Number: <número>`. Vale el número (R9).

### Errores conocidos en los PDF de referencia (confirmados)
No deben tomarse como comportamiento esperado. Lo correcto es lo que dice el texto de entrada:
- Caso 01: *Claim #* vacío.
- Caso 02: *Claim #* vacío, *Address* del caso 01 y un solo titular en el nombre.
- Casos 01–03: **todos los Dew Point son incorrectos**. Al evaluar, ese campo se comprueba contra la fórmula de R5, no contra el PDF.

## Preguntas abiertas
- Fecha inicial: resuelto, ver regla F1 en [02-proceso-actual.md](../02-proceso-actual.md).
- Dew Point: resuelto (R5, Magnus).
