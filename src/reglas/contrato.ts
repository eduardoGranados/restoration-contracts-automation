import type { CasoExtraido } from "../dominio/esquemas.js";
import type { Aviso } from "../dominio/tipos.js";
import { aviso } from "./avisos.js";

/** Formularios de contrato válidos (C10, C11). Mitigación y remediación: empresa A; MOLD: empresa B. */
export type FormularioContrato = "MITIGACION" | "REMEDIACION" | "MOLD";
import { diaOrdinal, esFechaValida, formatoUS, mesIngles } from "./fechas.js";
import { formatoTitulo } from "./texto.js";

/**
 * Datos que el generador de PDF lee localmente del contrato firmado (C0, C8).
 * El contrato nunca se envía a Claude. `anioImpreso = null` si no se pudo leer.
 */
export interface ContratoFirmado {
  /** Formulario recibido (C10, C11): decide el mapa de coordenadas y el nombre del archivo. */
  formulario: FormularioContrato;
  anioImpreso: number | null;
  /**
   * C12: por cada página de firma, ¿hay firma en la zona del segundo titular?
   * `null` si no se pudo comprobar.
   */
  segundaFirma: readonly boolean[] | null;
}

/**
 * C5 y C12: nombres de las líneas "(Print Name)". Con 2 o más titulares y sin la segunda firma
 * en ninguna página de firma, los dos van juntos en la primera línea.
 */
function nombresDeFirma(
  titulares: readonly string[],
  segundaFirma: readonly boolean[] | null,
): { nombre1: string; nombre2: string; nombresJuntos: string; avisos: Aviso[] } {
  const [t1 = "", t2 = ""] = titulares;
  if (titulares.length < 2) return { nombre1: t1, nombre2: "", nombresJuntos: "", avisos: [] };
  if (segundaFirma === null) {
    return {
      nombre1: t1, nombre2: t2, nombresJuntos: "",
      avisos: [aviso("advertencia", "C12_FIRMAS_NO_COMPROBADAS",
        "No se pudo comprobar si el CONTRATO trae la firma del segundo titular: los nombres van en líneas separadas. Revísalo.",
        { campo: "nombre2" })],
    };
  }
  // Juntos van en su propio campo, en la misma línea que `nombre1` pero con mínimo de letra de 7 pt.
  if (segundaFirma.every((f) => !f)) return { nombre1: "", nombre2: "", nombresJuntos: `${t1} & ${t2}`, avisos: [] };
  if (segundaFirma.every((f) => f)) return { nombre1: t1, nombre2: t2, nombresJuntos: "", avisos: [] };
  return {
    nombre1: t1, nombre2: t2, nombresJuntos: "",
    avisos: [aviso("advertencia", "C12_SEGUNDA_FIRMA_INCOMPLETA",
      "La firma del segundo titular solo aparece en una de las páginas de firma del CONTRATO: los nombres van en líneas separadas. Revísalo.",
      { campo: "nombre2" })],
  };
}

export interface DatosContrato {
  caso: CasoExtraido;
  cliente: string;
  tipoClaim: string;
  fechaInicial: string | null;
  contrato: ContratoFirmado;
  anioActual: number;
}

/**
 * Campos que se escriben sobre el contrato firmado (C1–C7). Las claves se repiten en varias
 * páginas (p. ej. `direccion` y `claim` en las págs. 1, 4, 6 y 8): lo resuelve el mapa de coordenadas.
 * Claves: `cliente`, `poliza`, `direccion`, `claim`, `aseguradora`, `danio`, `fechaPerdida`,
 * `dia`, `mes`, `ciudad`, `nombre1`, `nombre2`, `nombresJuntos` (C12), `telefono`, `correo`.
 */
export function camposContrato(d: DatosContrato): { campos: Record<string, string>; avisos: Aviso[] } {
  const { caso } = d;
  const avisos: Aviso[] = [];
  const titulares = caso.titulares.map((t) => t.trim()).filter((t) => t.length > 0);

  if (titulares.length > 2) {
    avisos.push(aviso("advertencia", "C5_MAS_DE_DOS_TITULARES",
      `Hay ${titulares.length} titulares y el contrato tiene 2 líneas "(Print Name)": se escribieron los 2 primeros.`,
      { campo: "nombre2" }));
  }
  if (d.fechaInicial === null) {
    avisos.push(aviso("advertencia", "C4_SIN_FECHA",
      'No hay fecha de trabajo: "Dated this … day of …" quedó vacío en el CONTRATO.', { campo: "dia" }));
  }
  if (caso.ciudad === null || caso.ciudad.trim() === "") {
    avisos.push(aviso("advertencia", "C6_SIN_CIUDAD",
      "No se encontró la ciudad de la dirección: quedó vacía en el CONTRATO.", { campo: "ciudad" }));
  }
  if (d.contrato.anioImpreso === null) {
    avisos.push(aviso("advertencia", "C8_ANIO_NO_LEIDO",
      "No se pudo leer el año impreso del CONTRATO: revísalo.", { campo: "anio" }));
  } else if (d.contrato.anioImpreso !== d.anioActual) {
    avisos.push(aviso("advertencia", "C8_ANIO_IMPRESO",
      `El CONTRATO tiene impreso el año ${d.contrato.anioImpreso} en lugar de ${d.anioActual}. No se modificó.`,
      { campo: "anio" }));
  }

  const firma = nombresDeFirma(titulares, d.contrato.segundaFirma);
  avisos.push(...firma.avisos);

  const fechaPerdida = caso.fechaPerdida !== null && esFechaValida(caso.fechaPerdida)
    ? formatoUS(caso.fechaPerdida)
    : "";

  return {
    campos: {
      cliente: d.cliente,
      poliza: caso.poliza ?? "",
      direccion: caso.direccion ?? "",
      claim: caso.claimNumber ?? "",
      aseguradora: caso.aseguradora ?? "",
      danio: formatoTitulo(d.tipoClaim), // C2: capitalizado, nunca todo en mayúsculas.
      fechaPerdida,
      dia: d.fechaInicial === null ? "" : diaOrdinal(d.fechaInicial),
      mes: d.fechaInicial === null ? "" : mesIngles(d.fechaInicial),
      ciudad: caso.ciudad === null ? "" : formatoTitulo(caso.ciudad),
      nombre1: firma.nombre1,
      nombre2: firma.nombre2,
      nombresJuntos: firma.nombresJuntos,
      telefono: caso.telefonos[0]?.trim() ?? "",
      correo: caso.correos[0]?.trim() ?? "",
    },
    avisos,
  };
}
