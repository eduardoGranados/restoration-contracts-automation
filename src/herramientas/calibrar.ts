/**
 * Herramienta de calibración (Fase 3, docs/07): rellena cada plantilla con TODOS sus campos y dibuja
 * la caja de cada uno, para revisar a ojo que el texto cae en su sitio y que no falta ni sobra nada.
 *
 *   npm run calibrar -- [--contrato <contrato firmado.pdf>]
 *
 * Genera en data/private/calibracion/ (fuera de git). HOJA y TEMPERATURAS usan datos ficticios.
 * El CONTRATO no tiene plantilla en blanco (C0): se calibra sobre un contrato firmado, solo con el
 * nombre de cada campo y la marca "CALIBRACIÓN - SIN VALIDEZ" en cada página, para que el resultado
 * nunca sea un documento utilizable. Bórralo tras revisarlo.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { degrees, rgb, StandardFonts, type PDFDocument } from "pdf-lib";
import { cargarArchivoEnv, cargarConfig, requerir } from "../config.js";
import { cargarPdf, rellenar } from "../pdf/escribir.js";
import { cargarPlantillas } from "../pdf/generador.js";
import type { MapaPlantilla } from "../pdf/mapa.js";
import { leerContratoFirmado } from "../pdf/contrato-firmado.js";
import { MAPAS_CONTRATO } from "../pdf/mapa-contrato.js";
import { MAPA_HOJA } from "../pdf/mapa-hoja.js";
import { MAPA_TEMPERATURAS } from "../pdf/mapa-temperaturas.js";

const CARPETA_PLANTILLAS = "data/private/plantillas";
const CARPETA_SALIDA = "data/private/calibracion";
const CONTRATO_POR_DEFECTO = "data/private/cases/case-01/entrada/CONTRATO(plantilla).pdf";

type Variante = "normal" | "largo";

/** Valores ficticios de ejemplo: típicos y deliberadamente largos (para probar reducción y recorte). */
function ejemplo(clave: string, v: Variante): string {
  const largo = v === "largo";
  const ultima = clave.split(".").at(-1) ?? clave;
  const fijos: Record<string, [string, string]> = {
    cliente: ["ANA PEREZ & LUIS GOMEZ", "MARIA FERNANDA RODRIGUEZ DE LA TORRE & JOSE ANTONIO HERNANDEZ MARTINEZ"],
    claim: ["998877665544", "99887766554433221100-AB"],
    direccion: ["100 MAIN ST, ORLANDO, FL 32801", "12345 NORTHWEST SOUTH BOULEVARD APT 1234, PORT SAINT LUCIE, FL 34953"],
    zona1: ["Living room", "Master Bedroom Closet Area"],
    zona2: ["Bedroom", "Second Floor Guest Bathroom"],
    fecha: ["11/20/2026", "12/31/2026"],
    temp: ["75.92", "100.00"],
    rh: ["66.81", "100.00"],
    dew: ["63.7", "100.0"],
    tipoClaim: ["Water leak", "Hurricane Ejemplo - Windstorm and water damage"],
    tecnicoPrincipal: ["TECNICO PRINCIPAL", "NOMBRE MUY LARGO DEL TECNICO PRINCIPAL"],
    tecnicoAyudante: ["TECNICO AYUDANTE", "NOMBRE MUY LARGO DEL TECNICO AYUDANTE"],
    zona: ["Bedroom", "Master Bedroom Closet"],
    area: ["16x14", "120.5x140.5"],
    altura: ["8", "12.5"],
    unit: ["2", "12"],
    dias: ["6", "6"],
    cantidad: ["1", "12"],
    color: ["Blue", "Blue"],
    medidas: ["40x60", "100.5x120.5"],
    ft2: ["2400", "12110.25"],
    total: ["2400", "12110.25"],
  };
  const par = fijos[clave] ?? fijos[ultima];
  if (par) return largo ? par[1] : par[0];
  if (clave.startsWith("item.")) return largo ? "120x140" : clave.length % 2 === 0 ? "x" : "15x8";
  return largo ? `${clave.toUpperCase()} TEXTO DE PRUEBA MUY LARGO PARA VER EL RECORTE` : clave;
}

/** CONTRATO: solo el nombre del campo entre corchetes (nunca datos que parezcan reales). */
function marcador(clave: string, v: Variante): string {
  return v === "largo" ? `[${clave}] ${"X".repeat(70)}` : `[${clave}]`;
}

function dibujarCajas(pdf: PDFDocument, mapa: MapaPlantilla): void {
  for (const posiciones of Object.values(mapa.campos)) {
    for (const p of posiciones) {
      const tamano = p.tamano ?? mapa.tamano;
      const lineas = p.lineas ?? 1;
      const inter = p.interlineado ?? tamano * 1.2;
      pdf.getPage(p.pagina - 1).drawRectangle({
        x: p.x, y: p.y - 3 - (lineas - 1) * inter, width: p.ancho, height: tamano + 3 + (lineas - 1) * inter,
        borderColor: rgb(0.9, 0.1, 0.1), borderWidth: 0.4, opacity: 0, borderOpacity: 0.7,
      });
    }
  }
}

async function marcaDeAgua(pdf: PDFDocument): Promise<void> {
  const fuente = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const pagina of pdf.getPages()) {
    pagina.drawText("CALIBRACIÓN - SIN VALIDEZ", {
      x: 90, y: 200, size: 46, font: fuente, color: rgb(0.9, 0.1, 0.1), opacity: 0.35, rotate: degrees(40),
    });
  }
}

async function calibrar(
  base: Uint8Array, mapa: MapaPlantilla, v: Variante, valor: (clave: string, v: Variante) => string,
): Promise<{ bytes: Uint8Array; recortes: number }> {
  const pdf = await cargarPdf(base);
  dibujarCajas(pdf, mapa);
  const campos = Object.fromEntries(Object.keys(mapa.campos).map((k) => [k, valor(k, v)]));
  const avisos = await rellenar(pdf, mapa, campos, mapa.nombre);
  if (Object.values(MAPAS_CONTRATO).includes(mapa)) await marcaDeAgua(pdf);
  return { bytes: await pdf.save(), recortes: avisos.filter((a) => a.codigo === "PDF_TEXTO_RECORTADO").length };
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { contrato: { type: "string" } } });
  const plantillas = await cargarPlantillas(CARPETA_PLANTILLAS);
  const rutaContrato = values.contrato ?? CONTRATO_POR_DEFECTO;
  await mkdir(CARPETA_SALIDA, { recursive: true });

  const trabajos: [string, Uint8Array, MapaPlantilla, typeof ejemplo][] = [
    ["HOJA DE TRABAJO", plantillas.hojaDeTrabajo, MAPA_HOJA, ejemplo],
    ["TEMPERATURAS", plantillas.temperaturas, MAPA_TEMPERATURAS, ejemplo],
  ];
  if (existsSync(rutaContrato)) {
    const bytes = new Uint8Array(await readFile(rutaContrato));
    // C10: el mapa depende del formulario recibido.
    cargarArchivoEnv();
    const { contrato } = await leerContratoFirmado(bytes, requerir(cargarConfig(), "empresaContratoMold"));
    const mapa = MAPAS_CONTRATO[contrato?.formulario ?? "MITIGACION"];
    trabajos.push([mapa.nombre, bytes, mapa, marcador]);
  } else {
    process.stdout.write(`(sin contrato firmado en ${rutaContrato}: se omite el CONTRATO)\n`);
  }

  for (const [nombre, base, mapa, valor] of trabajos) {
    for (const v of ["normal", "largo"] as const) {
      const { bytes, recortes } = await calibrar(base, mapa, v, valor);
      const archivo = `CALIBRACION - ${nombre}${v === "largo" ? " (textos largos)" : ""}.pdf`;
      await writeFile(join(CARPETA_SALIDA, archivo), bytes);
      process.stdout.write(`${archivo}: ${Object.keys(mapa.campos).length} campos, ${recortes} recortados\n`);
    }
  }
}

await main();
