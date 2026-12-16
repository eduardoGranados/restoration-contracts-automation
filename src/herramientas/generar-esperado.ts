/**
 * Genera los PDF de un caso a partir de sus datos esperados escritos a mano, sin llamar a Claude
 * (Fase 3, docs/07): sirve para comparar el resultado con los PDF de referencia.
 *
 *   npm run generar-esperado -- data/private/cases/case-01 [data/private/cases/case-02 …]
 *
 * Lee de cada carpeta:
 *   esperado/caso.json       CasoExtraido (lo que debería devolver la llamada 1)
 *   esperado/lecturas.json   { "<zona>/<foto>": LecturaFoto } (lo que debería devolver la llamada 2)
 *   entrada/*.pdf            contrato firmado, si lo hay
 * y deja los PDF y avisos.txt en <carpeta>/generado/ (dentro de data/private, fuera de git).
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import { cargarArchivoEnv, cargarConfig, requerir } from "../config.js";
import { EsquemaCasoExtraido, EsquemaLecturaFoto } from "../dominio/esquemas.js";
import type { Aviso } from "../dominio/tipos.js";
import { leerContratoFirmado } from "../pdf/contrato-firmado.js";
import { cargarPlantillas, generarPdfs } from "../pdf/generador.js";
import type { FotoLeida } from "../reglas/lecturas.js";
import { procesarCaso } from "../reglas/motor.js";
import { resumenAvisos } from "../flujo/resumen.js";

const CARPETA_PLANTILLAS = "data/private/plantillas";
const EsquemaLecturas = z.record(z.string(), EsquemaLecturaFoto);

async function leerJson<T>(ruta: string, esquema: z.ZodType<T>): Promise<T> {
  return esquema.parse(JSON.parse(await readFile(ruta, "utf8")));
}

cargarArchivoEnv();
const config = cargarConfig();

async function generar(carpeta: string): Promise<void> {
  const caso = await leerJson(join(carpeta, "esperado", "caso.json"), EsquemaCasoExtraido);
  const rutaLecturas = join(carpeta, "esperado", "lecturas.json");
  const lecturas = existsSync(rutaLecturas) ? await leerJson(rutaLecturas, EsquemaLecturas) : {};
  const fotos: FotoLeida[] = Object.entries(lecturas).map(([ruta, lectura]) => ({
    id: basename(ruta),
    zona: ruta.split("/")[0] ?? "",
    lectura,
  }));

  const entrada = join(carpeta, "entrada");
  const pdfs = (await readdir(entrada)).filter((f) => f.toLowerCase().endsWith(".pdf"));
  const avisos: Aviso[] = [];
  let bytesContrato: Uint8Array | null = null;
  let contratoFirmado = null;
  if (pdfs[0] !== undefined) {
    bytesContrato = new Uint8Array(await readFile(join(entrada, pdfs[0])));
    const r = await leerContratoFirmado(bytesContrato, requerir(config, "empresaContratoMold"));
    avisos.push(...r.avisos);
    contratoFirmado = r.contrato;
  }

  const resultado = procesarCaso({
    caso,
    fotos,
    contratoFirmado,
    tecnicos: { principal: config.tecnicoPrincipal, ayudante: config.tecnicoAyudante },
    hoy: new Date().toLocaleDateString("sv-SE"),
  });
  avisos.push(...resultado.avisos);

  const { archivos, avisos: avisosPdf } = await generarPdfs(
    resultado.documentos, await cargarPlantillas(CARPETA_PLANTILLAS), contratoFirmado ? bytesContrato : null);
  avisos.push(...avisosPdf);

  const salida = join(carpeta, "generado");
  await rm(salida, { recursive: true, force: true });
  await mkdir(salida, { recursive: true });
  for (const a of archivos) await writeFile(join(salida, a.nombre), a.bytes);
  const resumen = resumenAvisos(archivos.map((a) => a.nombre), avisos);
  await writeFile(join(salida, "avisos.txt"), `${resumen}\n`);

  process.stdout.write(`\n== ${carpeta}\n${resumen}\n`);
}

const carpetas = process.argv.slice(2);
if (carpetas.length === 0) {
  process.stderr.write("Uso: npm run generar-esperado -- <carpeta de caso> […]\n");
  process.exit(1);
}
for (const c of carpetas) await generar(c);
