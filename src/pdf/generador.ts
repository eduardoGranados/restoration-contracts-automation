import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Aviso, DocumentoAGenerar, Plantilla } from "../dominio/tipos.js";
import { cargarPdf, ErrorDePlantilla, rellenar } from "./escribir.js";
import type { MapaPlantilla } from "./mapa.js";
import { MAPA_CONTRATO, MAPA_CONTRATO_MOLD, MAPA_CONTRATO_REMEDIACION } from "./mapa-contrato.js";
import { MAPA_HOJA } from "./mapa-hoja.js";
import { MAPA_TEMPERATURAS } from "./mapa-temperaturas.js";

export const MAPAS: Readonly<Record<Plantilla, MapaPlantilla>> = {
  HOJA_DE_TRABAJO: MAPA_HOJA,
  TEMPERATURAS: MAPA_TEMPERATURAS,
  CONTRATO: MAPA_CONTRATO,
  CONTRATO_REMEDIACION: MAPA_CONTRATO_REMEDIACION,
  CONTRATO_MOLD: MAPA_CONTRATO_MOLD,
};

/** Plantillas en blanco (no incluye el CONTRATO: no hay plantilla, C0). */
export interface Plantillas {
  hojaDeTrabajo: Uint8Array;
  temperaturas: Uint8Array;
}

export const ARCHIVOS_PLANTILLA = {
  hojaDeTrabajo: "HOJADETRABAJO(plantilla).pdf",
  temperaturas: "TEMPERATURAS(plantilla).pdf",
} as const;

export async function cargarPlantillas(carpeta: string): Promise<Plantillas> {
  return {
    hojaDeTrabajo: new Uint8Array(await readFile(join(carpeta, ARCHIVOS_PLANTILLA.hojaDeTrabajo))),
    temperaturas: new Uint8Array(await readFile(join(carpeta, ARCHIVOS_PLANTILLA.temperaturas))),
  };
}

export interface ArchivoGenerado {
  nombre: string;
  bytes: Uint8Array;
}

/**
 * Rellena cada documento sobre su base: la plantilla en blanco o, para el CONTRATO, el contrato
 * firmado de este caso (C0). Todo en local; nada se guarda en disco.
 */
export async function generarPdfs(
  documentos: readonly DocumentoAGenerar[],
  plantillas: Plantillas,
  contratoFirmado: Uint8Array | null,
): Promise<{ archivos: ArchivoGenerado[]; avisos: Aviso[] }> {
  const archivos: ArchivoGenerado[] = [];
  const avisos: Aviso[] = [];
  for (const doc of documentos) {
    const base = baseDe(doc.plantilla, plantillas, contratoFirmado);
    const pdf = await cargarPdf(base);
    avisos.push(...(await rellenar(pdf, MAPAS[doc.plantilla], doc.campos, doc.nombreArchivo)));
    archivos.push({ nombre: doc.nombreArchivo, bytes: await pdf.save() });
  }
  return { archivos, avisos };
}

function baseDe(plantilla: Plantilla, plantillas: Plantillas, contratoFirmado: Uint8Array | null): Uint8Array {
  switch (plantilla) {
    case "HOJA_DE_TRABAJO":
      return plantillas.hojaDeTrabajo;
    case "TEMPERATURAS":
      return plantillas.temperaturas;
    case "CONTRATO":
    case "CONTRATO_REMEDIACION":
    case "CONTRATO_MOLD":
      if (contratoFirmado === null) {
        throw new ErrorDePlantilla("CONTRATO sin contrato firmado del caso (C0): el motor no debió pedirlo.");
      }
      return contratoFirmado;
  }
}
