# Plantilla: HOJA DE TRABAJO

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02). Basado en el análisis de los casos 01–04 (PDF de referencia vs. entrada).
> No incluir datos reales de clientes en este documento.

## Aplica a
Casos de **REMEDIACIÓN** y **MOLD** (en MOLD el archivo se llama "HOJA DE TRABAJO MOLD").

## Estructura de la plantilla
2 páginas, PDF plano.

**Página 1**
- Cabecera: CLIENTE · TIPO DE CLAIM · TÉCNICO PRINCIPAL · TÉCNICO AYUDANTE
- ZONA · AREA · ALTURA
- Cuadrícula para croquis
- **EQUIPOS** (UNIT / DIAS): Air Mover, Injector, Dehumidifier, AFD, Hidroxyl, PRV
- **INFORMACION DE TARP** (2 filas): Cant. · Color · Medidas · FT2 por tarp · Total tarp utilizado FT2
- **INSTALACION** (selec.): Boomlif, Sacos de arena, Madera
- **MATERIALES REMOVIDOS** (FT2/LF): Carpet, Padding, Glued Carpet, Vinyl, Hardwood, Laminate, Tile, Tack Strip, Drywall, Baseboard, Insolation, Vanity, Door Casing, Kitchen Cabinet, Content Top
- **CONTENTS**: Forniture SM/LG, Refrigerator, Dishwasher, Washer, Dryer, Stove (Gas/Electric)
- **DORS**: Single, Double, Single Bi-Fold, Double Bi-Fold
- **ANTI-MICROBIAL**: Floor, Walls, Ceiling, Thermal Fog
- **CLEANING SERVICES**: Deodorize, Carbon Filter, EPA Filter, General Clean Up
- **MICELLANEOUS**: Drill Holes, Thermal Imaging, Parales, Zipper, Filtro, Coveralls (FT2), Containment (FT2), 6 Mil Bags, Dumpster, HEPA Vacuum, Microfibras, Químico Oxyprep / Oxypar / Tape azul / Tape blanco
- **CÁLCULOS / FÓRMULA**: Air Mover, Air Scrubber, Dehumidifier

**Página 2**: cabecera repetida, Actividades a realizar (principal/ayudante + tiempo), Tiempo de viaje (ida/vuelta), Tiempo no productivo, Material llevado/devuelto, Notas del proceso, firmas.

## Observaciones de los casos de ejemplo
> Las ya confirmadas se recogen como reglas H1–H6 más abajo.

### Generales
- **Un documento por zona interior.** El caso 03 tiene 2 zonas y genera 2 hojas (`- BR` y `- LR`).
- **La página 2, la cuadrícula y CÁLCULOS quedan siempre vacíos.**
- CLIENTE sigue la misma regla de nombre que en TEMPERATURAS (2 titulares, `&`, segundo nombre recortado: "NOMBRE1 & NOMBRE2 B.").
- TÉCNICO PRINCIPAL y TÉCNICO AYUDANTE son **siempre las mismas 2 personas** en los 4 casos, aunque no aparecen en la entrada.
- Dimensiones `AxBxC` en la entrada → **AREA = `AxB`**, **ALTURA = `C`**. Sin dimensiones, ambos quedan vacíos.

### REMEDIACIÓN
- `1 kit` en la entrada → AIR MOVER, INJECTOR, DEHUMIDIFIER y AFD con **UNIT = 1**.
- **DIAS = número de filas de TEMPERATURAS para esa zona** (6, 6 y 5 en los casos 01–03).
- `N holes` → **DRILL HOLES = N**.
- TARP: `Tarp 40x60` → Cant. 1 · Color **Blue** (no viene en la entrada) · Medidas 40x60 · FT2 2400 · Total 2400.
  - En el caso 03 (2 zonas) el tarp aparece **solo en una de las hojas** (Bedroom). La entrada decía `60x40` y se escribió `40x60`.
- TIPO DE CLAIM:
  - Caso 01: `HURRICANE <NOMBRE>`, de "Type of Loss: HURRICANE <NOMBRE> – WIND DAMAGE".
  - Caso 02: `Hurricane <NOMBRE>`, aunque la entrada no lo menciona (¿copiado del caso 01?).
  - Caso 03: `Water Leak`, sin un dato explícito en la entrada.

### MOLD (caso 04)
- La entrada es una lista por secciones (Material removidos, Contents, Anti-microbial, Cleaning services, Miscellaneous).
- Los equipos se indican explícitamente: `1 dehu`, `2 afd`, `1 hidróxil`. **DIAS = 6** (no hay fotos en MOLD).
- `x` en la entrada → marca `x` en la casilla. Una medida (`6x3`, `15x8`, `3x7`) o una cantidad (`4`) → se escribe ese valor.
- Se usan sinónimos y abreviaturas: dehu → Dehumidifier, hidróxil → Hidroxyl, Filtros → Filtro, Bags → 6 Mil Bags, Contain → Containment, óxiprep → Oxyprep.
- ZONA queda vacía. TIPO DE CLAIM = `Water leak`.

## Reglas confirmadas

### H1. Técnicos
TÉCNICO PRINCIPAL y TÉCNICO AYUDANTE son **siempre los mismos** (valores fijos de configuración, no se extraen de la entrada).

### H2. Tipo de claim
- **Se deduce del texto de entrada.**
- Valores comunes: **Windstorm**, **Hurricane**, **Water leak**.
- Se admite un valor nuevo **solo si aparece en el texto de entrada**.
- **Huracanes:** si el texto trae el nombre del huracán, se incluye (p. ej. `Hurricane <Nombre>`). Si no, se escribe solo `Hurricane`.
- **Criterio de deducción** (aprobado):
  1. Menciona un huracán → **Hurricane** (+ nombre si existe).
  2. Menciona viento o tormenta → **Windstorm**.
  3. Menciona daño por agua o filtración → **Water leak**.
- Si el texto **no da ninguna pista** del tipo de claim, el campo se deja **vacío** y se **notifica** al usuario.

### H3. Equipos (REMEDIACIÓN)
- `1 kit` = **1** Air Mover + **1** Injector + **1** Dehumidifier + **1** AFD. `N kits` = **N** de cada uno.
- **DIAS = número de filas de TEMPERATURAS de esa zona.**
- **Equipos de varias fuentes se suman** (confirmado por el usuario, 2026-12-02): si una zona trae kits y además equipos sueltos (p. ej. `1 kit` + `2 dehu`), las unidades se suman (Dehumidifier = 3) y el resumen de avisos lo indica. Solo se suman cantidades numéricas.
- Fuera de EQUIPOS (p. ej. `3 holes` y "drill holes 5"), si una casilla recibe dos valores distintos, manda el primero y se avisa.

### H4. Tarp
- Es común que **no haya tarp**. En ese caso, la sección queda vacía.
- Cuando lo hay, las medidas suelen ser `40x60`.
- Medidas: se escriben **con la misma notación de la entrada** (`60x40` se queda `60x40`).
- **FT2 por tarp = largo × ancho.**
- **Total tarp utilizado FT2 = FT2 por tarp.**
- Color: siempre **Blue**.
- Con varias zonas, el tarp se pone **en una sola hoja**. No importa en cuál.

### H5. Drill holes
`N holes` → DRILL HOLES = N.

### H6. Dimensiones
`AxBxC` → AREA = `AxB`, ALTURA = `C`. Sin dimensiones en la entrada, ambos campos quedan vacíos.

### H7. MOLD
> MOLD es hoy el caso más sencillo, pero es probable que gane complejidad. Hay que diseñarlo para que sea fácil de ampliar.
- **ZONA:** si el texto de entrada nombra una zona, se escribe. Si no, el campo queda vacío.
- **DIAS = 6** por defecto, salvo que la entrada indique otro número.
- **Equipos:** normalmente llegan detallados uno a uno (`1 dehu`, `2 afd`, `1 hidróxil`). Si aparece `kit`, se aplica H3 (1 kit = 1 Air Mover + 1 Injector + 1 Dehumidifier + 1 AFD).
- **Notación de la entrada:**
  - `x` → marcar la casilla con `x`.
  - El ítem **nombrado sin nada más** (p. ej. `EPA filter`, `General clean up`) → también se marca con `x`. Vale en **MOLD y en REMEDIACIÓN** (confirmado por el usuario, 2026-12-02).
  - Una cifra o medida (`4`, `6x3`, `15x8`) → se escribe tal cual en la casilla.
  - Por ahora no hay otras notaciones.
- **Sinónimos y abreviaturas:** el sistema debe asociar términos informales a la casilla correcta. Ejemplos: dehu → Dehumidifier, hidróxil → Hidroxyl, Filtros → Filtro, Bags → 6 Mil Bags, Contain → Containment, óxiprep → Químico Oxyprep, Párales → Parales.
- La entrada se organiza por las mismas secciones que la plantilla: Materiales removidos, Contents, Anti-microbial, Cleaning services, Miscellaneous.

## Errores conocidos en los PDF de referencia
- Caso 02: TIPO DE CLAIM `Hurricane <NOMBRE>` sin respaldo en la entrada (probablemente falta el dato). **Se ignora este campo al evaluar.**
- Caso 03: medidas del tarp invertidas respecto a la entrada (`40x60` vs `60x40`). Es irrelevante según el usuario.

## Preguntas abiertas
- ~~MOLD con varias zonas~~ → una hoja por zona, como en REMEDIACIÓN (confirmado por el usuario, 2026-12-02).
- ~~REMEDIACIÓN con ítems de la hoja~~ → sí: la entrada puede traer materiales removidos, anti-microbial, etc. Se marcan con la misma notación que en MOLD (H7): `x`, una cifra o medida, o el ítem solo nombrado (→ `x`).
