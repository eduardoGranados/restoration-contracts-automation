import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { Aviso } from "../dominio/tipos.js";
import { aviso } from "../reglas/avisos.js";
import type { MapaPlantilla, Posicion } from "./mapa.js";

export class ErrorDePlantilla extends Error {
  override name = "ErrorDePlantilla";
}

/** Ancho de un texto a un tamaño dado. Se inyecta para poder probar el ajuste sin PDF. */
export type Medidor = (texto: string, tamano: number) => number;

export interface Ajuste {
  lineas: string[];
  tamano: number;
  recortado: boolean;
}

const PASO = 0.5;
const ELIPSIS = "…";

/** Reparte el texto en ≤ `maxLineas` líneas de ≤ `ancho`. `null` si no cabe. */
function partir(texto: string, tamano: number, ancho: number, maxLineas: number, medir: Medidor): string[] | null {
  if (maxLineas === 1) return medir(texto, tamano) <= ancho ? [texto] : null;
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(" ")) {
    const candidata = actual === "" ? palabra : `${actual} ${palabra}`;
    if (medir(candidata, tamano) <= ancho) {
      actual = candidata;
      continue;
    }
    if (actual === "" || medir(palabra, tamano) > ancho) return null;
    lineas.push(actual);
    actual = palabra;
  }
  lineas.push(actual);
  return lineas.length <= maxLineas ? lineas : null;
}

/**
 * Candidatos cada vez más cortos para un texto que no cabe:
 * 1. R8: con 2 titulares ("A & B"), se recorta el segundo dejando la inicial de sus últimas palabras.
 * 2. Recorte por el final con "…".
 */
function* recortes(texto: string): Generator<string> {
  const i = texto.indexOf(" & ");
  if (i >= 0) {
    const primero = texto.slice(0, i + 3);
    const palabras = texto.slice(i + 3).split(" ");
    for (let n = palabras.length - 1; n >= 1; n--) {
      const inicial = (palabras[n] ?? "").charAt(0);
      palabras[n] = inicial === "" ? "" : `${inicial}.`;
      yield primero + palabras.filter((p) => p !== "").join(" ");
    }
  }
  for (let n = texto.length - 1; n > 0; n--) yield texto.slice(0, n).trimEnd() + ELIPSIS;
}

/** Reduce la letra hasta el mínimo; si aun así no cabe, recorta (y lo marca). */
export function ajustarTexto(
  texto: string,
  posicion: Posicion,
  mapa: Pick<MapaPlantilla, "tamano" | "tamanoMinimo">,
  medir: Medidor,
): Ajuste {
  const maxLineas = posicion.lineas ?? 1;
  const maximo = posicion.tamano ?? mapa.tamano;
  const minimo = Math.min(posicion.tamanoMinimo ?? mapa.tamanoMinimo, maximo);
  for (let t = maximo; t >= minimo; t -= PASO) {
    const lineas = partir(texto, t, posicion.ancho, maxLineas, medir);
    if (lineas) return { lineas, tamano: t, recortado: false };
  }
  for (const corto of recortes(texto)) {
    const lineas = partir(corto, minimo, posicion.ancho, maxLineas, medir);
    if (lineas) return { lineas, tamano: minimo, recortado: true };
  }
  return { lineas: [], tamano: minimo, recortado: true };
}

/** Sustituye los caracteres que la fuente estándar no puede codificar (WinAnsi). */
function codificable(texto: string, fuente: PDFFont): { texto: string; sustituidos: boolean } {
  let sustituidos = false;
  const limpio = [...texto.normalize("NFC").replace(/\s+/g, " ").trim()]
    .map((c) => {
      try {
        fuente.encodeText(c);
        return c;
      } catch {
        sustituidos = true;
        return "?";
      }
    })
    .join("");
  return { texto: limpio, sustituidos };
}

/** Margen del recuadro blanco: cubre el borde antialiasado de las líneas tapadas. */
const MARGEN_TAPA = 1;

/**
 * Rectángulos a tapar en blanco (R10): de cada tabla, lo que queda por debajo de la última fila
 * con datos; si no tiene ninguna, la tabla entera.
 */
export function recuadrosATapar(
  mapa: MapaPlantilla,
  campos: Readonly<Record<string, string>>,
): { pagina: number; x: number; y: number; ancho: number; alto: number }[] {
  const conDatos = (clave: string) => (campos[clave] ?? "").trim() !== "";
  return (mapa.tablas ?? []).flatMap((t) => {
    const ultima = t.filas.findLastIndex((f) => conDatos(f.claveFila));
    if (ultima === t.filas.length - 1) return [];
    const techo = ultima < 0 ? t.arriba + MARGEN_TAPA : (t.filas[ultima]?.debajoDeLinea ?? t.arriba);
    const suelo = t.abajo - MARGEN_TAPA;
    return [{
      pagina: t.pagina,
      x: t.x0 - MARGEN_TAPA,
      y: suelo,
      ancho: t.x1 - t.x0 + 2 * MARGEN_TAPA,
      alto: techo - suelo,
    }];
  });
}

/**
 * Escribe los campos sobre el PDF según el mapa. Solo añade texto y, en las tablas del mapa,
 * recuadros blancos que tapan las filas sin datos (R10): no toca nada más del documento.
 * Un campo sin posición en el mapa es un error de programación (las pruebas lo impiden).
 */
export async function rellenar(
  pdf: PDFDocument,
  mapa: MapaPlantilla,
  campos: Readonly<Record<string, string>>,
  nombreDocumento: string,
): Promise<Aviso[]> {
  if (pdf.getPageCount() !== mapa.paginas) {
    throw new ErrorDePlantilla(
      `${mapa.nombre}: se esperaban ${mapa.paginas} páginas y el PDF tiene ${pdf.getPageCount()}.`);
  }
  const fuente = await pdf.embedFont(StandardFonts[mapa.fuente]);
  const medir: Medidor = (t, tamano) => fuente.widthOfTextAtSize(t, tamano);
  const avisos: Aviso[] = [];

  for (const r of recuadrosATapar(mapa, campos)) {
    pdf.getPage(r.pagina - 1).drawRectangle({
      x: r.x, y: r.y, width: r.ancho, height: r.alto, color: rgb(1, 1, 1), borderWidth: 0,
    });
  }

  for (const [clave, valor] of Object.entries(campos)) {
    const { texto, sustituidos } = codificable(valor, fuente);
    if (texto === "") continue;
    const posiciones = mapa.campos[clave];
    if (!posiciones) throw new ErrorDePlantilla(`${mapa.nombre}: el campo «${clave}» no tiene posición en el mapa.`);
    if (sustituidos) {
      avisos.push(aviso("advertencia", "PDF_CARACTER_NO_SOPORTADO",
        `${nombreDocumento}: «${clave}» tiene caracteres que la fuente no admite; se escribieron como «?».`,
        { campo: clave }));
    }
    let recortadoComo: string | null = null;
    for (const pos of posiciones) {
      const ajuste = ajustarTexto(texto, pos, mapa, medir);
      if (ajuste.recortado) recortadoComo = ajuste.lineas.join(" ");
      const pagina = pdf.getPage(pos.pagina - 1);
      const interlineado = pos.interlineado ?? ajuste.tamano * 1.2;
      const n = ajuste.lineas.length;
      ajuste.lineas.forEach((linea, i) => {
        const ancho = medir(linea, ajuste.tamano);
        const x = pos.alinear === "centro" ? pos.x + (pos.ancho - ancho) / 2 : pos.x;
        const y = pos.crecer === "arriba" ? pos.y + (n - 1 - i) * interlineado : pos.y - i * interlineado;
        pagina.drawText(linea, { x, y, size: ajuste.tamano, font: fuente, color: rgb(0, 0, 0) });
      });
    }
    if (recortadoComo !== null) {
      avisos.push(aviso("advertencia", "PDF_TEXTO_RECORTADO",
        `${nombreDocumento}: «${clave}» no cabía; se escribió «${recortadoComo}».`, { campo: clave }));
    }
  }
  return avisos;
}

/** Carga un PDF sin tocar sus metadatos. Los PDF cifrados no se admiten. */
export async function cargarPdf(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { updateMetadata: false });
}
