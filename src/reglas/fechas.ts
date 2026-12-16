import type { CasoExtraido } from "../dominio/esquemas.js";
import type { Aviso } from "../dominio/tipos.js";
import { aviso } from "./avisos.js";

/** Fechas en formato ISO `AAAA-MM-DD`, operadas en UTC para no depender de la zona horaria. */

const MESES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

interface Partes { anio: number; mes: number; dia: number }

function partes(iso: string): Partes | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  const valida = f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia;
  return valida ? { anio, mes, dia } : null;
}

function exigir(iso: string): Partes {
  const p = partes(iso);
  if (!p) throw new RangeError(`Fecha no válida: ${iso}`);
  return p;
}

const dos = (n: number) => String(n).padStart(2, "0");

export function esFechaValida(iso: string): boolean {
  return partes(iso) !== null;
}

/** R2: fecha + n días. */
export function sumarDias(iso: string, dias: number): string {
  const { anio, mes, dia } = exigir(iso);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/** `MM/DD/YYYY` (TEMPERATURAS y Date of Loss). */
export function formatoUS(iso: string): string {
  const { anio, mes, dia } = exigir(iso);
  return `${dos(mes)}/${dos(dia)}/${anio}`;
}

/** C4: día ordinal en inglés ("1st", "2nd", "11th", "20th", "23rd"). */
export function diaOrdinal(iso: string): string {
  const { dia } = exigir(iso);
  const resto100 = dia % 100;
  if (resto100 >= 11 && resto100 <= 13) return `${dia}th`;
  const sufijo = { 1: "st", 2: "nd", 3: "rd" }[dia % 10] ?? "th";
  return `${dia}${sufijo}`;
}

/** C4: mes en inglés ("November"). */
export function mesIngles(iso: string): string {
  const { mes } = exigir(iso);
  return MESES[mes - 1] ?? "";
}

/**
 * F1: fecha inicial del caso a partir de la fecha de trabajo extraída.
 * Sin año indicado → año en curso. Devuelve `null` si no hay fecha o no es válida;
 * qué hacer entonces (no generar nada en REMEDIACIÓN) lo decide el motor.
 */
export function resolverFechaInicial(
  fechaTrabajo: CasoExtraido["fechaTrabajo"],
  anioActual: number,
): { fecha: string | null; avisos: Aviso[] } {
  if (fechaTrabajo === null) return { fecha: null, avisos: [] };
  const p = partes(fechaTrabajo.fecha);
  if (!p) {
    return {
      fecha: null,
      avisos: [aviso("error", "F1_FECHA_NO_VALIDA",
        `La fecha de trabajo «${fechaTrabajo.evidencia}» no es una fecha válida.`, { campo: "fecha" })],
    };
  }
  if (fechaTrabajo.anioIndicado) return { fecha: fechaTrabajo.fecha, avisos: [] };

  const conAnio = `${anioActual}-${dos(p.mes)}-${dos(p.dia)}`;
  if (!esFechaValida(conAnio)) {
    return {
      fecha: null,
      avisos: [aviso("error", "F1_FECHA_NO_VALIDA",
        `La fecha de trabajo «${fechaTrabajo.evidencia}» no existe en ${anioActual}.`, { campo: "fecha" })],
    };
  }
  return {
    fecha: conAnio,
    avisos: [aviso("info", "F1_ANIO_SUPUESTO",
      `La fecha de trabajo «${fechaTrabajo.evidencia}» no indica el año: se usó ${anioActual}.`, { campo: "fecha" })],
  };
}
