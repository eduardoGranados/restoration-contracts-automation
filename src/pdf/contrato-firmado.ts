import { getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { Aviso } from "../dominio/tipos.js";
import { aviso } from "../reglas/avisos.js";
import type { ContratoFirmado } from "../reglas/contrato.js";
import { segundaFirmaPorPagina } from "./firmas.js";
import { MAPAS_CONTRATO } from "./mapa-contrato.js";

/**
 * Lee localmente el contrato firmado que llega con el caso (el contrato nunca se envía a Claude):
 * comprueba que es uno de los formularios esperados (C8, C10), lee el año impreso en "Dated this … , <año>, in …"
 * y comprueba si trae la firma del segundo titular (C12).
 */

interface ElementoTexto { x: number; y: number; texto: string }

async function textoPorPagina(doc: PDFDocumentProxy): Promise<ElementoTexto[][]> {
  const paginas: ElementoTexto[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const contenido = await (await doc.getPage(n)).getTextContent();
    paginas.push(contenido.items.flatMap((it) =>
      "str" in it ? [{ x: it.transform[4] as number, y: it.transform[5] as number, texto: it.str }] : []));
  }
  return paginas;
}

/** Une los textos de una misma línea (misma altura), ordenados de izquierda a derecha. */
function lineas(elementos: readonly ElementoTexto[]): string[] {
  const porAltura = new Map<number, ElementoTexto[]>();
  for (const e of elementos) {
    const y = Math.round(e.y);
    porAltura.set(y, [...(porAltura.get(y) ?? []), e]);
  }
  return [...porAltura.values()].map((l) => l.sort((a, b) => a.x - b.x).map((e) => e.texto).join(""));
}

/** Año impreso en la línea "Dated this … day of …, <año>, in …, Florida". */
export function anioDeLinea(linea: string): number | null {
  const m = /day\s*of.*?(\d{4})\s*,\s*in/i.exec(linea.replace(/_/g, " "));
  return m ? Number(m[1]) : null;
}

/** ¿Aparece el nombre de la empresa en el texto? Sin distinguir mayúsculas ni espacios (el PDF los parte a su manera). */
export function nombraEmpresa(texto: string, empresa: string): boolean {
  const palabras = empresa.trim().split(/\s+/).filter((p) => p.length > 0);
  if (palabras.length === 0) return false;
  const patron = palabras.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
  return new RegExp(patron, "i").test(texto);
}

/**
 * C10, C11: el formulario se reconoce por la empresa impresa en la pág. 1 (empresa B, la de `EMPRESA_CONTRATO_MOLD`
 * → MOLD) y, en los de la empresa A, por el número de páginas (9 → remediación; si no, mitigación).
 */
export function formularioDe(textoPagina1: string, paginas: number, empresaMold: string): ContratoFirmado["formulario"] {
  if (nombraEmpresa(textoPagina1, empresaMold)) return "MOLD";
  return paginas === MAPAS_CONTRATO.REMEDIACION.paginas ? "REMEDIACION" : "MITIGACION";
}

export async function leerContratoFirmado(
  bytes: Uint8Array,
  empresaMold: string,
): Promise<{ contrato: ContratoFirmado | null; avisos: Aviso[] }> {
  const noReconocido = (motivo: string) => ({
    contrato: null,
    avisos: [aviso("error", "C0_CONTRATO_NO_RECONOCIDO",
      `El PDF recibido no parece el contrato de mitigación (${motivo}): no se generó CONTRATO.`)],
  });
  let tarea: PDFDocumentLoadingTask | null = null;
  try {
    let doc: PDFDocumentProxy;
    let paginas: ElementoTexto[][];
    try {
      // pdfjs se queda con el buffer: se le pasa una copia.
      tarea = getDocument({ data: bytes.slice(), verbosity: 0 });
      doc = await tarea.promise;
      paginas = await textoPorPagina(doc);
    } catch {
      return noReconocido("no se pudo leer el PDF");
    }
    const pagina1 = lineas(paginas[0] ?? []).join("\n");
    const formulario = formularioDe(pagina1, paginas.length, empresaMold);
    const esperadas = MAPAS_CONTRATO[formulario].paginas;
    if (paginas.length !== esperadas) {
      return noReconocido(`tiene ${paginas.length} páginas y se esperaban ${esperadas}`);
    }
    const pagina4 = lineas(paginas[3] ?? []);
    if (!/Client\/Insured/i.test(pagina1) || !pagina4.some((l) => /Dated\s*this/i.test(l))) {
      return noReconocido("no tiene los campos esperados");
    }
    const lineaFecha = pagina4.find((l) => /Dated\s*this/i.test(l)) ?? "";
    // C12: si no se puede dibujar, null (el motor usa C5 y avisa).
    const segundaFirma = await segundaFirmaPorPagina(doc, formulario).catch(() => null);
    return { contrato: { formulario, anioImpreso: anioDeLinea(lineaFecha), segundaFirma }, avisos: [] };
  } finally {
    await tarea?.destroy();
  }
}
