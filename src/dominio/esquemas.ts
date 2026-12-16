import { z } from "zod";
import { EsquemaItemId } from "./catalogo.js";

/**
 * Esquemas de salida de las dos llamadas a Claude (docs/04).
 * Se usan con salidas estructuradas: Claude solo puede devolver datos con esta forma.
 * Regla de oro: extraer, nunca inventar → lo que no está en el texto es `null` (R6).
 */

const FechaISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha en formato AAAA-MM-DD");

export const EsquemaItem = z.object({
  id: EsquemaItemId,
  /** "x" si solo se marca; si no, el valor tal cual ("4", "6x3", "15x8"). */
  valor: z.string(),
  zona: z.string().nullable(),
});

export const EsquemaZonaTexto = z.object({
  /** "" si el texto da medidas sin nombrar la zona (p. ej. MOLD: "20x8x8"). */
  nombre: z.string(),
  /** true para "front". */
  exterior: z.boolean(),
  /** "16x14x8" tal cual aparece. */
  dimensiones: z.string().nullable(),
  kits: z.number().int().nullable(),
  holes: z.number().int().nullable(),
});

export const EsquemaPeticionInventadas = z.object({
  textoOriginal: z.string(),
  cantidad: z.number().int().nullable(),
  zona: z.string().nullable(),
  exterior: z.boolean().nullable(),
  ambigua: z.boolean(),
});

export const EsquemaCasoExtraido = z.object({
  tipoCaso: z.enum(["REMEDIACION", "MOLD"]),
  /** Titulares en orden, sin "AND"/"&". */
  titulares: z.array(z.string()),
  direccion: z.string().nullable(),
  /** Ciudad de la dirección (C6). */
  ciudad: z.string().nullable(),
  /** Todos, en orden de aparición (el código usa el primero: C7). */
  telefonos: z.array(z.string()),
  correos: z.array(z.string()),
  /** Nombre completo tal cual (C1). */
  aseguradora: z.string().nullable(),
  poliza: z.string().nullable(),
  /** Valor con sentido, mayoritariamente numérico (R9). */
  claimNumber: z.string().nullable(),
  /** Fecha de trabajo explícita (F1). */
  fechaTrabajo: z
    .object({
      fecha: FechaISO,
      /** false → el código usa el año en curso. */
      anioIndicado: z.boolean(),
      evidencia: z.string(),
    })
    .nullable(),
  fechaPerdida: FechaISO.nullable(),
  /** H2 / C2. */
  tipoClaim: z
    .object({
      valor: z.string(),
      explicito: z.boolean(),
      justificacion: z.string(),
    })
    .nullable(),
  zonas: z.array(EsquemaZonaTexto),
  tarps: z.array(z.object({ cantidad: z.number().int(), medidas: z.string() })),
  /** MOLD: DIAS si el texto los indica (H7). */
  diasIndicados: z.number().int().nullable(),
  items: z.array(EsquemaItem),
  itemsNoReconocidos: z.array(z.string()),
  lecturasInventadas: z.array(EsquemaPeticionInventadas),
  dudas: z.array(z.string()),
});

export const EsquemaLecturaFoto = z.object({
  tieneLectura: z.boolean(),
  /** %RH */
  rh: z.number().nullable(),
  /** °F */
  tempF: z.number().nullable(),
  confianza: z.enum(["alta", "media", "baja"]),
  /** Por qué no hay lectura o por qué la confianza es baja. */
  motivo: z.string().nullable(),
});

export type CasoExtraido = z.infer<typeof EsquemaCasoExtraido>;
export type Item = z.infer<typeof EsquemaItem>;
export type ZonaTexto = z.infer<typeof EsquemaZonaTexto>;
export type PeticionInventadas = z.infer<typeof EsquemaPeticionInventadas>;
export type LecturaFoto = z.infer<typeof EsquemaLecturaFoto>;
