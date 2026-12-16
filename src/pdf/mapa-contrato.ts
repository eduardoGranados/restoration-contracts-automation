import { caja, type MapaPlantilla, type Posicion } from "./mapa.js";

/**
 * CONTRATO firmado del caso. Tres formularios con el mismo texto y otras posiciones (C10, C11);
 * un mapa por formulario (C8):
 * - mitigación (empresa A, 8 págs.): medido sobre el contrato de entrada del caso 01, contrastado con el del caso 03;
 * - remediación (empresa A, 9 págs.): medido sobre el contrato de entrada del caso 05;
 * - MOLD (empresa B, 8 págs.): medido sobre el contrato de entrada del caso 04.
 * Solo se escribe texto: nunca se crean, copian ni mueven firmas o iniciales (C0).
 */

import type { FormularioContrato } from "../reglas/contrato.js";

const p = (pagina: number, x: number, hasta: number, y: number, extra: Partial<Posicion> = {}): Posicion =>
  ({ pagina, ...caja(x, hasta), y, ...extra });

const centro = { alinear: "centro" } as const;
const dosLineas = { lineas: 2, interlineado: 14.5 } as const;

/** Service Authorization (pág. 1) y Letter of Protection: 7 campos tras su etiqueta (3 pt de separación). */
interface Cabecera {
  /** Línea base del primer campo (Client/Insured); los siguientes van 22 pt más abajo cada uno. */
  y: number;
  /** Inicio del valor de cada campo, en el orden de `CAMPOS_CABECERA`. */
  x: readonly number[];
  hasta: number;
}

const CAMPOS_CABECERA = ["cliente", "poliza", "direccion", "claim", "aseguradora", "danio", "fechaPerdida"] as const;
const PASO_CABECERA = 22;

const X_PAG1 = [162.0, 170.9, 127.6, 172.4, 124.8, 187.7, 147.6];
const X_PAG6 = [159.2, 160.3, 122.1, 162.7, 119.2, 177.4, 147.1];

/**
 * Páginas de firma (C9: págs. 4 y 8, o 4 y 9 en el de remediación): cada valor va centrado sobre la raya de su campo y pegado a ella.
 * [x0, x1, borde superior de la raya].
 */
type Raya = readonly [x0: number, x1: number, y: number];
type Rayas = Readonly<Record<string, Raya>>;

interface Geometria {
  paginas: number;
  /** [página, cabecera]: Service Authorization y Letter of Protection. */
  cabeceras: readonly (readonly [number, Cabecera])[];
  /** [página, rayas]: las dos páginas de firma. */
  rayas: readonly (readonly [number, Rayas])[];
}

const CABECERAS_MITIGACION: Geometria["cabeceras"] = [
  [1, { y: 643.4, x: X_PAG1, hasta: 540 }],
  [6, { y: 616.4, x: X_PAG6, hasta: 545 }],
];

const RAYAS_P4_MITIGACION: Rayas = {
  dia: [127.0, 204.8, 490.3],
  mes: [234.6, 310.0, 490.3],
  ciudad: [355.4, 448.4, 490.3],
  nombre1: [77.2, 275.2, 427.8],
  direccion: [329.2, 521.2, 427.8],
  telefono: [329.2, 521.2, 377.4],
  correo: [328.8, 520.8, 328.7],
  nombre2: [79.2, 283.2, 270.3],
  claim: [324.8, 528.8, 269.4],
};

const GEOMETRIA: Readonly<Record<FormularioContrato, Geometria>> = {
  MITIGACION: {
    paginas: 8,
    cabeceras: CABECERAS_MITIGACION,
    rayas: [
      [4, RAYAS_P4_MITIGACION],
      [8, {
        dia: [124.4, 202.1, 382.1],
        mes: [231.9, 307.4, 382.1],
        ciudad: [352.8, 445.8, 382.1],
        nombre1: [74.5, 272.5, 319.7],
        direccion: [326.5, 518.5, 319.7],
        telefono: [326.5, 518.5, 269.2],
        correo: [332.5, 524.5, 211.5],
        nombre2: [76.6, 280.6, 162.1],
        claim: [328.5, 532.5, 152.2],
      }],
    ],
  },
  // C11: como el de mitigación con 2 págs. de precios (5–6) en medio; la Letter of Protection pasa a la pág. 7
  // (mismas posiciones) y la última página de firma a la 9 (10 pt a la izquierda y 20 pt más arriba).
  REMEDIACION: {
    paginas: 9,
    cabeceras: [[1, { y: 643.4, x: X_PAG1, hasta: 540 }], [7, { y: 616.4, x: X_PAG6, hasta: 545 }]],
    rayas: [
      [4, RAYAS_P4_MITIGACION],
      [9, {
        dia: [114.4, 192.1, 402.1],
        mes: [221.9, 297.4, 402.1],
        ciudad: [342.8, 435.8, 402.1],
        nombre1: [64.5, 262.5, 339.7],
        direccion: [316.5, 508.5, 339.7],
        telefono: [316.5, 508.5, 289.2],
        correo: [322.5, 514.5, 231.5],
        nombre2: [66.6, 270.6, 182.1],
        claim: [318.5, 522.5, 172.2],
      }],
    ],
  },
  // C10: mismas etiquetas que el de mitigación; solo cambia la altura (y en la pág. 6, "Date of Loss" 1,5 pt a la izquierda).
  MOLD: {
    paginas: 8,
    cabeceras: [[1, { y: 614.4, x: X_PAG1, hasta: 540 }], [6, { y: 606.4, x: [...X_PAG6.slice(0, 6), 145.6], hasta: 545 }]],
    rayas: [
      [4, {
        dia: [137.0, 214.8, 510.3],
        mes: [244.6, 320.0, 510.3],
        ciudad: [365.4, 458.4, 510.3],
        nombre1: [87.2, 285.2, 447.8],
        direccion: [339.2, 531.2, 447.8],
        telefono: [339.2, 531.2, 397.4],
        correo: [338.8, 530.8, 348.7],
        nombre2: [89.2, 293.2, 290.3],
        claim: [334.8, 538.8, 289.4],
      }],
      [8, {
        dia: [142.4, 220.1, 382.1],
        mes: [249.9, 325.4, 382.1],
        ciudad: [370.8, 463.8, 382.1],
        nombre1: [92.5, 290.5, 319.7],
        direccion: [344.5, 536.5, 319.7],
        telefono: [344.5, 536.5, 269.2],
        correo: [350.5, 542.5, 211.5],
        nombre2: [94.6, 298.6, 162.1],
        claim: [346.5, 550.5, 152.2],
      }],
    ],
  },
};

/** Línea base del texto por encima del borde superior de la raya (C9: lo más cerca posible). */
export const SOBRE_RAYA = 1.5;
/** Margen a cada lado dentro de la raya, para que el texto no toque sus extremos. */
const MARGEN_RAYA = 2;

const cabecera = (pagina: number, c: Cabecera): Record<string, Posicion> =>
  Object.fromEntries(CAMPOS_CABECERA.map((campo, i) =>
    [campo, p(pagina, c.x[i] ?? 0, c.hasta, c.y - i * PASO_CABECERA)]));

const sobreRaya = (pagina: number, campo: string, [x0, x1, y]: Raya): Posicion => ({
  ...p(pagina, x0 + MARGEN_RAYA, x1 - MARGEN_RAYA, y + SOBRE_RAYA, centro),
  ...(campo === "direccion" ? { ...dosLineas, crecer: "arriba" as const } : {}),
});

/** C12: los dos nombres juntos en la primera línea "(Print Name)" pueden bajar hasta este tamaño. */
export const TAMANO_MINIMO_NOMBRES_JUNTOS = 7;

const firmas = (pagina: number, rayas: Rayas): Record<string, Posicion> => {
  const campos = Object.fromEntries(Object.entries(rayas).map(([campo, raya]) => [campo, sobreRaya(pagina, campo, raya)]));
  // C12: misma posición que `nombre1`, con un mínimo de letra menor.
  const nombre1 = rayas["nombre1"];
  if (nombre1) campos["nombresJuntos"] = { ...sobreRaya(pagina, "nombre1", nombre1), tamanoMinimo: TAMANO_MINIMO_NOMBRES_JUNTOS };
  return campos;
};

const NOMBRES: Readonly<Record<FormularioContrato, string>> = {
  MITIGACION: "CONTRATO",
  REMEDIACION: "CONTRATO REMEDIACION",
  MOLD: "CONTRATO MOLD",
};

function mapa(formulario: FormularioContrato): MapaPlantilla {
  const g = GEOMETRIA[formulario];
  const campos: Record<string, Posicion[]> = {};
  const grupos = [
    ...g.cabeceras.map(([pagina, c]) => cabecera(pagina, c)),
    ...g.rayas.map(([pagina, r]) => firmas(pagina, r)),
  ];
  for (const grupo of grupos) {
    for (const [clave, posicion] of Object.entries(grupo)) {
      (campos[clave] ??= []).push(posicion);
    }
  }
  return { nombre: NOMBRES[formulario], fuente: "TimesRoman", tamano: 12, tamanoMinimo: 9, paginas: g.paginas, campos };
}

/** Rayas de las páginas de firma por formulario: [página, rayas] (para las pruebas). */
export const RAYAS_CONTRATO: Readonly<Record<FormularioContrato, Geometria["rayas"]>> = {
  MITIGACION: GEOMETRIA.MITIGACION.rayas,
  REMEDIACION: GEOMETRIA.REMEDIACION.rayas,
  MOLD: GEOMETRIA.MOLD.rayas,
};

export const MAPAS_CONTRATO: Readonly<Record<FormularioContrato, MapaPlantilla>> = {
  MITIGACION: mapa("MITIGACION"),
  REMEDIACION: mapa("REMEDIACION"),
  MOLD: mapa("MOLD"),
};
export const MAPA_CONTRATO = MAPAS_CONTRATO.MITIGACION;
export const MAPA_CONTRATO_REMEDIACION = MAPAS_CONTRATO.REMEDIACION;
export const MAPA_CONTRATO_MOLD = MAPAS_CONTRATO.MOLD;
