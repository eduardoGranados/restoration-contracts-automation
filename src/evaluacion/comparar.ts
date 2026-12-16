import type { CasoExtraido, LecturaFoto } from "../dominio/esquemas.js";

/**
 * Comparación de la evaluación (docs/06): acierto campo a campo después de normalizar
 * mayúsculas, espacios y formato. Los textos libres (evidencia, justificación, dudas,
 * texto original de la petición) no se comparan: no llegan al PDF.
 */

export interface Fallo {
  campo: string;
  esperado: unknown;
  obtenido: unknown;
}

const texto = (s: string | null | undefined) =>
  s === null || s === undefined ? null : s.normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
/** Solo dígitos, sin el prefijo de país +1. */
const digitos = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const medidas = (s: string | null) => (s === null ? null : s.toLowerCase().replace(/\s+/g, "").replace(/[×*]/g, "x"));

/** Lista sin orden: se compara como multiconjunto de claves normalizadas. */
const multiconjunto = (claves: readonly string[]) => [...claves].sort();

function igual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function compararCaso(esperado: CasoExtraido, obtenido: CasoExtraido): Fallo[] {
  const fallos: Fallo[] = [];
  const comparar = (campo: string, e: unknown, o: unknown) => {
    if (!igual(e, o)) fallos.push({ campo, esperado: e, obtenido: o });
  };

  comparar("tipoCaso", esperado.tipoCaso, obtenido.tipoCaso);
  comparar("titulares", esperado.titulares.map(texto), obtenido.titulares.map(texto));
  // Una coma o un punto de más o de menos (p. ej. "LUCIE. FL") no cambia la dirección.
  const direccion = (d: string | null) => texto(d?.replace(/\s*[.,]\s*/g, " ") ?? null);
  comparar("direccion", direccion(esperado.direccion), direccion(obtenido.direccion));
  comparar("ciudad", texto(esperado.ciudad), texto(obtenido.ciudad));
  comparar("telefonos", esperado.telefonos.map(digitos), obtenido.telefonos.map(digitos));
  comparar("correos", esperado.correos.map((c) => c.trim().toLowerCase()), obtenido.correos.map((c) => c.trim().toLowerCase()));
  comparar("aseguradora", texto(esperado.aseguradora), texto(obtenido.aseguradora));
  comparar("poliza", texto(esperado.poliza), texto(obtenido.poliza));
  comparar("claimNumber", texto(esperado.claimNumber), texto(obtenido.claimNumber));

  // Sin año indicado, el año es un marcador: solo cuentan mes y día.
  const fecha = (f: CasoExtraido["fechaTrabajo"]) =>
    f === null ? null : { fecha: f.anioIndicado ? f.fecha : f.fecha.slice(5), anioIndicado: f.anioIndicado };
  comparar("fechaTrabajo", fecha(esperado.fechaTrabajo), fecha(obtenido.fechaTrabajo));
  comparar("fechaPerdida", esperado.fechaPerdida, obtenido.fechaPerdida);
  // Solo el valor llega al PDF; `explicito` solo cambia el tipo de aviso.
  comparar("tipoClaim", texto(esperado.tipoClaim?.valor), texto(obtenido.tipoClaim?.valor));

  const zona = (z: CasoExtraido["zonas"][number]) =>
    `${texto(z.nombre) ?? ""}|${String(z.exterior)}|${medidas(z.dimensiones) ?? "-"}|${String(z.kits)}|${String(z.holes)}`;
  comparar("zonas", multiconjunto(esperado.zonas.map(zona)), multiconjunto(obtenido.zonas.map(zona)));
  const tarp = (t: CasoExtraido["tarps"][number]) => `${String(t.cantidad)}|${medidas(t.medidas) ?? ""}`;
  comparar("tarps", multiconjunto(esperado.tarps.map(tarp)), multiconjunto(obtenido.tarps.map(tarp)));
  comparar("diasIndicados", esperado.diasIndicados, obtenido.diasIndicados);

  // Con una sola zona interior, asociar el ítem a ella o a ninguna da el mismo PDF.
  const interiores = esperado.zonas.filter((z) => !z.exterior).map((z) => texto(z.nombre));
  const unica = interiores.length === 1 ? interiores[0] : undefined;
  const zonaItem = (z: string | null) => (texto(z) === unica ? null : texto(z));
  const item = (i: CasoExtraido["items"][number]) => `${i.id}|${medidas(i.valor) ?? ""}|${zonaItem(i.zona) ?? "-"}`;
  comparar("items", multiconjunto(esperado.items.map(item)), multiconjunto(obtenido.items.map(item)));
  // El texto copiado puede variar: cuenta cuántos hay, no cómo se escribieron.
  comparar("itemsNoReconocidos", esperado.itemsNoReconocidos.length, obtenido.itemsNoReconocidos.length);

  const peticion = (p: CasoExtraido["lecturasInventadas"][number]) =>
    `${String(p.cantidad)}|${texto(p.zona) ?? "-"}|${String(p.exterior)}|${String(p.ambigua)}`;
  comparar("lecturasInventadas",
    multiconjunto(esperado.lecturasInventadas.map(peticion)), multiconjunto(obtenido.lecturasInventadas.map(peticion)));
  return fallos;
}

/** Docs/06: activa la repetición con Sonnet si Haiku duda o no puede asignar algo. */
export function activaEscalada(caso: CasoExtraido): boolean {
  return caso.dudas.length > 0
    || caso.itemsNoReconocidos.length > 0
    || caso.lecturasInventadas.some((p) => p.ambigua);
}

/**
 * - acierto: valor exacto (2 decimales); o, en una foto dudosa (esperado sin confianza alta),
 *   cualquier lectura avisada (confianza media o baja): el usuario la revisará.
 * - avisada: valor distinto, pero avisado (el aviso pide revisarlo).
 * - fallo: valor distinto sin aviso. Es el error peligroso: llega al PDF sin que nadie lo revise.
 * - falso_positivo / falso_negativo: lectura en una foto sin ella, o al revés.
 */
export type ResultadoFoto = "acierto" | "avisada" | "fallo" | "falso_positivo" | "falso_negativo";

export function compararFoto(esperado: LecturaFoto, obtenido: LecturaFoto | null): ResultadoFoto {
  const leida = obtenido?.tieneLectura === true && obtenido.rh !== null && obtenido.tempF !== null;
  if (!esperado.tieneLectura) return leida ? "falso_positivo" : "acierto";
  if (!leida) return "falso_negativo";
  const dos = (n: number | null) => (n === null ? null : n.toFixed(2));
  if (dos(esperado.rh) === dos(obtenido.rh) && dos(esperado.tempF) === dos(obtenido.tempF)) return "acierto";
  // El motor avisa de toda lectura que no tenga confianza alta.
  if (obtenido.confianza !== "alta") return esperado.confianza === "alta" ? "avisada" : "acierto";
  return "fallo";
}
