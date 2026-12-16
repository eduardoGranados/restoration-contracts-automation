import { caja, type MapaPlantilla, type Posicion, type TablaOcultable } from "./mapa.js";

/**
 * TEMPERATURAS(plantilla).pdf — 1 página. Medido con pdfjs-dist sobre la plantilla
 * y contrastado con el PDF de referencia del caso 03.
 */

/** Columnas de las tablas (bordes de las celdas). */
const COLUMNAS = {
  fecha: caja(172.5, 232),
  "ext.temp": caja(261.4, 304.4),
  "ext.rh": caja(304.4, 344.6),
  "ext.dew": caja(344.6, 384.7),
  "int.temp": caja(384.7, 426.6),
  "int.rh": caja(426.6, 476.4),
  "int.dew": caja(476.4, 516.5),
} as const;

/** Línea base de cada fila = la del "2" impreso en "# Of Staff". */
const FILAS: Readonly<Record<1 | 2, readonly number[]>> = {
  1: [472.4, 448.7, 424.9, 401.2, 377.4, 353.6],
  2: [275.2, 251.4, 227.6, 203.9, 180.1, 156.4],
};

/**
 * Geometría de las tablas para R10, medida sobre las líneas de la plantilla (rectángulos de
 * 0.96 pt): borde superior de la cabecera, y borde inferior de la línea bajo cada fila.
 */
const GEOMETRIA: Readonly<Record<1 | 2, { arriba: number; lineas: readonly number[] }>> = {
  1: { arriba: 516.12, lineas: [464.04, 440.28, 416.52, 392.76, 369.0, 345.24] },
  2: { arriba: 318.84, lineas: [266.76, 243.0, 219.24, 195.48, 171.72, 147.96] },
};

const tablas: TablaOcultable[] = ([1, 2] as const).map((t) => ({
  pagina: 1,
  x0: 74.88,
  x1: 517.32,
  arriba: GEOMETRIA[t].arriba,
  abajo: GEOMETRIA[t].lineas[5] ?? 0,
  filas: GEOMETRIA[t].lineas.map((debajoDeLinea, i) => ({ claveFila: `t${t}.f${i + 1}.fecha`, debajoDeLinea })),
}));

const una = (p: Omit<Posicion, "pagina">): Posicion[] => [{ pagina: 1, ...p }];

const campos: Record<string, Posicion[]> = {
  cliente: una({ ...caja(169.5, 383), y: 603.5 }),
  claim: una({ ...caja(428.6, 516), y: 603.5 }),
  direccion: una({ ...caja(169.5, 516), y: 576 }),
  zona1: una({ ...caja(169.5, 303), y: 547.5 }),
  zona2: una({ ...caja(387.3, 516), y: 547.5 }),
};
for (const tabla of [1, 2] as const) {
  FILAS[tabla].forEach((y, i) => {
    for (const [columna, c] of Object.entries(COLUMNAS)) {
      campos[`t${tabla}.f${i + 1}.${columna}`] = una({ ...c, y, alinear: "centro" });
    }
  });
}

export const MAPA_TEMPERATURAS: MapaPlantilla = {
  nombre: "TEMPERATURAS",
  fuente: "TimesRoman",
  tamano: 11,
  tamanoMinimo: 9,
  paginas: 1,
  campos,
  tablas,
};
