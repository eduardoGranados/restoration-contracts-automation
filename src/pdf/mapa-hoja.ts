import type { ItemId } from "../dominio/catalogo.js";
import { caja, type MapaPlantilla, type Posicion } from "./mapa.js";

/**
 * HOJADETRABAJO(plantilla).pdf — 2 páginas; solo se escribe en la 1 (la 2, la cuadrícula y
 * CÁLCULOS quedan vacíos). Medido con pdfjs-dist y contrastado con las referencias de los casos 03 y 04.
 */

const en = (p: Omit<Posicion, "pagina">): Posicion[] => [{ pagina: 1, ...p }];

// EQUIPOS: columnas UNIT y DIAS; línea base de cada fila.
const UNIT = caja(463.3, 499);
const DIAS = caja(499, 533.7);
const FILAS_EQUIPOS: Readonly<Record<string, number>> = {
  air_mover: 726.6, injector: 710.8, dehumidifier: 694.9, afd: 679.5, hidroxyl: 664.4, prv: 649.4,
};

// Cuadrícula inferior: columna de valor de cada sección; línea base = la de la etiqueta.
const MATERIALES = caja(141.2, 167.6);
const CONTENTS = caja(270.2, 296.6);
const ANTI_MICROBIAL = caja(384.1, 403.9);
const MISCELLANEOUS = caja(487.1, 516.6);

const CUADRICULA: Readonly<Record<string, { columna: { x: number; ancho: number }; y: number }>> = {
  carpet: { columna: MATERIALES, y: 265.2 },
  padding: { columna: MATERIALES, y: 252.3 },
  glued_carpet: { columna: MATERIALES, y: 239.6 },
  vinyl: { columna: MATERIALES, y: 226.8 },
  hardwood: { columna: MATERIALES, y: 214.1 },
  laminate: { columna: MATERIALES, y: 201.3 },
  tile: { columna: MATERIALES, y: 188.6 },
  tack_strip: { columna: MATERIALES, y: 175.8 },
  drywall: { columna: MATERIALES, y: 163.1 },
  baseboard: { columna: MATERIALES, y: 150.3 },
  insolation: { columna: MATERIALES, y: 137.6 },
  vanity: { columna: MATERIALES, y: 124.9 },
  door_casing: { columna: MATERIALES, y: 112.1 },
  kitchen_cabinet: { columna: MATERIALES, y: 99.3 },
  content_top: { columna: MATERIALES, y: 86.6 },

  forniture_sm: { columna: CONTENTS, y: 265.2 },
  forniture_lg: { columna: CONTENTS, y: 252.3 },
  refrigerator: { columna: CONTENTS, y: 239.6 },
  dishwasher: { columna: CONTENTS, y: 226.8 },
  washer: { columna: CONTENTS, y: 214.1 },
  dryer: { columna: CONTENTS, y: 201.3 },
  stove_gas: { columna: CONTENTS, y: 188.6 },
  stove_electric: { columna: CONTENTS, y: 175.8 },
  door_single: { columna: CONTENTS, y: 137.6 },
  door_double: { columna: CONTENTS, y: 124.9 },
  door_single_bifold: { columna: CONTENTS, y: 112.1 },
  door_double_bifold: { columna: CONTENTS, y: 99.3 },

  am_floor: { columna: ANTI_MICROBIAL, y: 265.2 },
  am_walls: { columna: ANTI_MICROBIAL, y: 252.3 },
  am_ceiling: { columna: ANTI_MICROBIAL, y: 239.6 },
  am_thermal_fog: { columna: ANTI_MICROBIAL, y: 226.8 },
  deodorize: { columna: ANTI_MICROBIAL, y: 201.3 },
  carbon_filter: { columna: ANTI_MICROBIAL, y: 188.6 },
  epa_filter: { columna: ANTI_MICROBIAL, y: 175.8 },
  general_clean_up: { columna: ANTI_MICROBIAL, y: 163.1 },

  drill_holes: { columna: MISCELLANEOUS, y: 265.2 },
  thermal_imaging: { columna: MISCELLANEOUS, y: 252.3 },
  parales: { columna: MISCELLANEOUS, y: 239.6 },
  zipper: { columna: MISCELLANEOUS, y: 226.8 },
  filtro: { columna: MISCELLANEOUS, y: 214.1 },
  coveralls: { columna: MISCELLANEOUS, y: 201.3 },
  containment: { columna: MISCELLANEOUS, y: 188.6 },
  mil_bags_6: { columna: MISCELLANEOUS, y: 175.8 },
  dumpster: { columna: MISCELLANEOUS, y: 163.1 },
  hepa_vacuum: { columna: MISCELLANEOUS, y: 150.3 },
  microfibras: { columna: MISCELLANEOUS, y: 137.6 },
  quimico_oxyprep: { columna: MISCELLANEOUS, y: 124 },
  quimico_oxypar: { columna: MISCELLANEOUS, y: 111 },
  quimico_tape_azul: { columna: MISCELLANEOUS, y: 98.9 },
  quimico_tape_blanco: { columna: MISCELLANEOUS, y: 85.5 },
};

// INSTALACION: columnas SELEC.
const INSTALACION: Readonly<Record<string, { columna: { x: number; ancho: number }; y: number }>> = {
  boomlif: { columna: caja(179.5, 220.4), y: 323 },
  sacos_de_arena: { columna: caja(179.5, 220.4), y: 309.3 },
  madera: { columna: caja(338.4, 379.3), y: 323 },
};

// INFORMACION DE TARP: 5 columnas × 2 filas.
const COLUMNAS_TARP = {
  cantidad: caja(72.2, 111.3),
  color: caja(111.3, 183),
  medidas: caja(183, 303.6),
  ft2: caja(303.6, 384.1),
  total: caja(384.1, 539.9),
} as const;
const FILAS_TARP = [374.4, 358.2];

const campos: Record<string, Posicion[]> = {
  cliente: en({ ...caja(118.7, 296), y: 689 }),
  tipoClaim: en({ ...caja(155.5, 297), y: 670.3 }),
  tecnicoPrincipal: en({ ...caja(178.8, 302), y: 654.1 }),
  tecnicoAyudante: en({ ...caja(181.7, 305), y: 634.2 }),
  zona: en({ ...caja(105.5, 172), y: 610.3 }),
  area: en({ ...caja(207, 398), y: 610.3 }),
  altura: en({ ...caja(448, 535), y: 610.3 }),
};
for (const [id, y] of Object.entries(FILAS_EQUIPOS)) {
  campos[`item.${id}.unit`] = en({ ...UNIT, y, alinear: "centro" });
  campos[`item.${id}.dias`] = en({ ...DIAS, y, alinear: "centro" });
}
for (const [id, { columna, y }] of Object.entries({ ...CUADRICULA, ...INSTALACION })) {
  const tamano = id in INSTALACION ? 11 : 9;
  campos[`item.${id}`] = en({ ...columna, y, alinear: "centro", tamano });
}
FILAS_TARP.forEach((y, i) => {
  for (const [columna, c] of Object.entries(COLUMNAS_TARP)) {
    campos[`tarp.${i + 1}.${columna}`] = en({ ...c, y, alinear: "centro" });
  }
});

export const MAPA_HOJA: MapaPlantilla = {
  nombre: "HOJA DE TRABAJO",
  fuente: "TimesRoman",
  tamano: 11,
  tamanoMinimo: 8,
  paginas: 2,
  campos,
};

/** Ítems de la cuadrícula e instalación con posición (para comprobar que cubren el catálogo). */
export const ITEMS_CON_POSICION = [...Object.keys(CUADRICULA), ...Object.keys(INSTALACION)] as ItemId[];
