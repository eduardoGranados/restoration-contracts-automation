import { createCanvas } from "@napi-rs/canvas";
import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { FormularioContrato } from "../reglas/contrato.js";
import { RAYAS_CONTRATO } from "./mapa-contrato.js";

/**
 * C12: ¿trae el contrato la firma del segundo titular? Se dibuja cada página de firma en local
 * (C0: el contrato no se envía a Claude) y se cuentan los píxeles oscuros en la zona de esa firma,
 * entre la segunda línea "(Print Name)" y su línea "(Signature)".
 */

/** Zona de la firma, relativa a la raya `nombre2`: margen a los lados y distancia por debajo de la raya (pt). */
export const ZONA_SEGUNDA_FIRMA = { margen: 5, desde: 34, hasta: 83 } as const;
const ESCALA = 2;
/** Un píxel cuenta como tinta con luminancia por debajo de este valor (0–255). */
const LUMINANCIA_TINTA = 200;
/** Píxeles de tinta (a escala 2) a partir de los cuales hay firma. Zona vacía: 0; firma real: 1.200 o más. */
export const MINIMO_PIXELES_FIRMA = 100;

/** Píxeles oscuros de una imagen RGBA. */
export function pixelesDeTinta(rgba: Uint8ClampedArray): number {
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (0.299 * (rgba[i] ?? 255) + 0.587 * (rgba[i + 1] ?? 255) + 0.114 * (rgba[i + 2] ?? 255) < LUMINANCIA_TINTA) n++;
  }
  return n;
}

/** Por cada página de firma del formulario (en orden): ¿hay firma en la zona del segundo titular? */
export async function segundaFirmaPorPagina(doc: PDFDocumentProxy, formulario: FormularioContrato): Promise<boolean[]> {
  const resultado: boolean[] = [];
  for (const [numero, rayas] of RAYAS_CONTRATO[formulario]) {
    const raya = rayas["nombre2"];
    if (!raya) throw new Error(`El mapa ${formulario} no tiene la raya nombre2 en la pág. ${numero}`);
    const [x0, x1, y] = raya;
    const pagina = await doc.getPage(numero);
    const vista = pagina.getViewport({ scale: ESCALA });
    const lienzo = createCanvas(Math.ceil(vista.width), Math.ceil(vista.height));
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    // El lienzo de @napi-rs/canvas hace de canvas del navegador: pdfjs lo admite en Node.
    const parametros = { canvas: lienzo, canvasContext: ctx, viewport: vista };
    await pagina.render(parametros as unknown as Parameters<typeof pagina.render>[0]).promise;
    // Coordenadas PDF (origen abajo) → píxeles del lienzo (origen arriba).
    const alto = vista.height / ESCALA;
    const izquierda = Math.floor((x0 - ZONA_SEGUNDA_FIRMA.margen) * ESCALA);
    const derecha = Math.ceil((x1 + ZONA_SEGUNDA_FIRMA.margen) * ESCALA);
    const arriba = Math.floor((alto - (y - ZONA_SEGUNDA_FIRMA.desde)) * ESCALA);
    const abajo = Math.ceil((alto - (y - ZONA_SEGUNDA_FIRMA.hasta)) * ESCALA);
    const zona = ctx.getImageData(izquierda, arriba, derecha - izquierda, abajo - arriba);
    resultado.push(pixelesDeTinta(zona.data) >= MINIMO_PIXELES_FIRMA);
  }
  return resultado;
}
