import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Utilidades de PDF para las pruebas. Solo datos ficticios. */

/** Empresas ficticias: A, la de los contratos de mitigación y remediación; B, la del contrato de MOLD (C10). */
export const EMPRESA_A = "EMPRESA A RESTAURACION LLC";
export const EMPRESA_B = "EMPRESA B MOLD LLC";

/** PDF sintético de N páginas tamaño carta, con texto opcional por página: `{ página: [[texto, x, y], …] }`. */
export async function pdfSintetico(paginas: number, textos: Record<number, [string, number, number][]> = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.TimesRoman);
  for (let n = 1; n <= paginas; n++) {
    const pagina = pdf.addPage([612, 792]);
    for (const [texto, x, y] of textos[n] ?? []) pagina.drawText(texto, { x, y, size: 12, font: fuente });
  }
  return pdf.save();
}

export interface TextoEnPdf { pagina: number; x: number; y: number; texto: string; alto: number }

/** Textos escritos en un PDF, con su página y posición. */
export async function textosDePdf(bytes: Uint8Array): Promise<TextoEnPdf[]> {
  const doc = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const salida: TextoEnPdf[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    for (const it of (await (await doc.getPage(n)).getTextContent()).items) {
      if ("str" in it && it.str.trim()) {
        salida.push({ pagina: n, x: it.transform[4] as number, y: it.transform[5] as number, texto: it.str, alto: it.transform[3] as number });
      }
    }
  }
  return salida;
}

/**
 * Contrato sintético con lo que el lector reconoce (C8, C10, C11): "Client/Insured" y la empresa
 * en la pág. 1, y la línea "Dated this … , <año>, in …" en la pág. 4. Sin firmas.
 */
export function contratoSintetico(anio: string, empresa = EMPRESA_A, paginas = 8): Promise<Uint8Array> {
  return pdfSintetico(paginas, {
    1: [["Client/Insured:", 78, 643], [empresa, 67, 468]],
    // Como en el original: el año partido en trozos sobre la misma línea.
    4: [["Dated this", 78, 491.6], ["day of", 205, 491.6], [",", 310, 491.6], [anio.slice(0, 3), 316, 491.6],
      [anio.slice(3), 334, 491.6], [", in", 340, 491.6], [", Florida", 448, 491.6]],
  });
}
