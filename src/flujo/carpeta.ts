import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Foto } from "../claude/medidor.js";
import type { EntradaCaso } from "./procesar.js";

/**
 * Lee una carpeta de caso (Fase 5, docs/07):
 *
 *   datos.txt              texto del caso
 *   meter/<zona>/<foto>    fotos del medidor; el nombre de la carpeta es la zona (Z1)
 *   *.pdf                  contrato firmado, si lo hay (C0)
 *
 * Si la carpeta tiene `entrada/datos.txt` (estructura de data/private/cases), se usa `entrada/`.
 */
export async function leerCarpetaCaso(carpeta: string): Promise<{ entrada: EntradaCaso; base: string; notas: string[] }> {
  const base = !existsSync(join(carpeta, "datos.txt")) && existsSync(join(carpeta, "entrada", "datos.txt"))
    ? join(carpeta, "entrada")
    : carpeta;
  const rutaTexto = join(base, "datos.txt");
  if (!existsSync(rutaTexto)) throw new Error(`No existe ${rutaTexto}`);
  const texto = await readFile(rutaTexto, "utf8");
  const notas: string[] = [];

  const fotos: Foto[] = [];
  const meter = join(base, "meter");
  if (existsSync(meter)) {
    for (const zona of await visibles(meter)) {
      const carpetaZona = join(meter, zona);
      if (!(await stat(carpetaZona)).isDirectory()) continue;
      for (const nombre of await visibles(carpetaZona)) {
        const ruta = join(carpetaZona, nombre);
        if (!(await stat(ruta)).isFile()) continue;
        fotos.push({ id: nombre, zona, nombre, bytes: new Uint8Array(await readFile(ruta)) });
      }
    }
  }

  const pdfs = (await visibles(base)).filter((f) => f.toLowerCase().endsWith(".pdf"));
  let contratoPdf: Uint8Array | null = null;
  if (pdfs[0] !== undefined) {
    contratoPdf = new Uint8Array(await readFile(join(base, pdfs[0])));
    if (pdfs.length > 1) notas.push(`Hay ${pdfs.length} PDF en la carpeta: se usó «${pdfs[0]}» como contrato firmado.`);
  }
  return { entrada: { texto, fotos, contratoPdf }, base, notas };
}

/** Entradas sin ocultos (.DS_Store…), en orden alfabético para que el resultado sea estable. */
async function visibles(carpeta: string): Promise<string[]> {
  return (await readdir(carpeta)).filter((n) => !n.startsWith(".")).sort((a, b) => a.localeCompare(b));
}
