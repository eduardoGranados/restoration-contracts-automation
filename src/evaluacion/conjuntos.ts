import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import { EsquemaCasoExtraido, EsquemaLecturaFoto, type CasoExtraido, type LecturaFoto } from "../dominio/esquemas.js";
import { tipoDeImagen, type Foto } from "../claude/medidor.js";

/**
 * Conjuntos de evaluación (docs/06):
 *   eval/sinteticos/SNN/            datos.txt + esperado.json (ficticios, en git)
 *   data/private/cases/case-NN/     entrada/datos.txt, entrada/meter/<zona>/*, esperado/{caso,lecturas}.json
 *   data/private/eval/fotos-negativas/   fotos sin medidor o ilegibles (las aporta el usuario).
 *       Cuentan como «sin lectura» salvo que su lecturas.json opcional ({ "<archivo>": LecturaFoto })
 *       diga otra cosa. Los archivos idénticos a otra foto ya cargada se ignoran (no se cuentan dos veces).
 */

export const CARPETA_SINTETICOS = "eval/sinteticos";
export const CARPETA_CASOS = "data/private/cases";
export const CARPETA_NEGATIVAS = "data/private/eval/fotos-negativas";

export interface CasoEvaluacion {
  id: string;
  real: boolean;
  texto: string;
  zonasIndicadas: string[];
  esperado: CasoExtraido;
}

export interface FotoEvaluacion extends Foto {
  esperado: LecturaFoto;
}

const EsquemaSintetico = z.object({
  pruebaDe: z.string(),
  zonasIndicadas: z.array(z.string()),
  caso: EsquemaCasoExtraido,
});

const huella = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const leerJson = async (ruta: string): Promise<unknown> => JSON.parse(await readFile(ruta, "utf8"));
const subcarpetas = async (ruta: string) =>
  existsSync(ruta) ? (await readdir(ruta, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];

export async function cargarSinteticos(carpeta = CARPETA_SINTETICOS): Promise<CasoEvaluacion[]> {
  const casos: CasoEvaluacion[] = [];
  for (const id of await subcarpetas(carpeta)) {
    const e = EsquemaSintetico.parse(await leerJson(join(carpeta, id, "esperado.json")));
    casos.push({ id, real: false, texto: await readFile(join(carpeta, id, "datos.txt"), "utf8"), zonasIndicadas: e.zonasIndicadas, esperado: e.caso });
  }
  return casos;
}

export async function cargarReales(carpeta = CARPETA_CASOS): Promise<CasoEvaluacion[]> {
  const casos: CasoEvaluacion[] = [];
  for (const id of await subcarpetas(carpeta)) {
    const ruta = join(carpeta, id);
    if (!existsSync(join(ruta, "esperado", "caso.json"))) continue;
    casos.push({
      id,
      real: true,
      texto: await readFile(join(ruta, "entrada", "datos.txt"), "utf8"),
      zonasIndicadas: await subcarpetas(join(ruta, "entrada", "meter")),
      esperado: EsquemaCasoExtraido.parse(await leerJson(join(ruta, "esperado", "caso.json"))),
    });
  }
  return casos;
}

export async function cargarFotos(carpeta = CARPETA_CASOS, negativas = CARPETA_NEGATIVAS): Promise<FotoEvaluacion[]> {
  const fotos: FotoEvaluacion[] = [];
  for (const id of await subcarpetas(carpeta)) {
    const rutaLecturas = join(carpeta, id, "esperado", "lecturas.json");
    if (!existsSync(rutaLecturas)) continue;
    const lecturas = z.record(z.string(), EsquemaLecturaFoto).parse(await leerJson(rutaLecturas));
    for (const [clave, esperado] of Object.entries(lecturas)) {
      const [zona = "", nombre = ""] = clave.split("/");
      const bytes = new Uint8Array(await readFile(join(carpeta, id, "entrada", "meter", zona, nombre)));
      fotos.push({ id: `${id}/${clave}`, zona, nombre, bytes, esperado });
    }
  }
  if (existsSync(negativas)) {
    const rutaLecturas = join(negativas, "lecturas.json");
    const lecturas = existsSync(rutaLecturas)
      ? z.record(z.string(), EsquemaLecturaFoto).parse(await leerJson(rutaLecturas))
      : {};
    const vistas = new Set(fotos.map((f) => huella(f.bytes)));
    for (const nombre of (await readdir(negativas)).sort()) {
      if (tipoDeImagen(nombre) === null) continue;
      const bytes = new Uint8Array(await readFile(join(negativas, nombre)));
      if (vistas.has(huella(bytes))) continue;
      vistas.add(huella(bytes));
      fotos.push({
        id: `negativas/${nombre}`, zona: "negativas", nombre: basename(nombre), bytes,
        esperado: lecturas[nombre] ?? { tieneLectura: false, rh: null, tempF: null, confianza: "alta", motivo: "foto negativa" },
      });
    }
  }
  return fotos;
}
