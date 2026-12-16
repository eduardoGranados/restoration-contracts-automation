import type { Aviso, NivelAviso } from "../dominio/tipos.js";

/**
 * Códigos estables de los avisos. Las pruebas y la evaluación comparan códigos, no mensajes.
 * El prefijo indica la regla de origen (docs/02 y docs/plantillas).
 */
export type CodigoAviso =
  // Extracción (docs/04)
  | "CLIENTE_SIN_NOMBRE"
  | "EXTRACCION_ITEM_NO_RECONOCIDO"
  | "EXTRACCION_DUDA"
  | "EXTRACCION_FALLIDA"
  // Fecha inicial (F1)
  | "F1_SIN_FECHA"
  | "F1_FECHA_NO_VALIDA"
  | "F1_ANIO_SUPUESTO"
  // Fotos y lecturas (docs/04, llamada 2)
  | "FOTOS_DESCARTADAS"
  | "FOTO_ERROR_LECTURA"
  | "FOTO_FUERA_DE_RANGO"
  | "FOTO_DUPLICADA"
  | "VALOR_DUDOSO"
  | "VALOR_DUDOSO_SIN_USAR"
  | "MOLD_FOTOS_IGNORADAS"
  // Zonas y entradas incompletas (Z1, Z2)
  | "Z1_ZONA_SIN_LECTURAS"
  | "Z2_SIN_EXTERIOR"
  | "Z2_SIN_ZONAS_INTERIORES"
  | "Z2_NADA_GENERADO"
  // TEMPERATURAS (R3, R4, R9)
  | "R3_FILAS_LIMITADAS_POR_EXTERIOR"
  | "R4_AMBIGUA"
  | "R4_CANTIDAD_NO_VALIDA"
  | "R4_ZONA_DESCONOCIDA"
  | "R4_SIN_LECTURAS_REALES"
  | "R4_PASO_POR_DEFECTO"
  | "R4_INVENTADAS"
  | "R4_FILAS_INVENTADAS"
  | "R9_SIN_CLAIM"
  // HOJA DE TRABAJO (H1–H7)
  | "H1_SIN_TECNICOS"
  | "H2_SIN_TIPO_CLAIM"
  | "H2_TIPO_DEDUCIDO"
  | "H3_EQUIPOS_SUMADOS"
  | "H4_DEMASIADOS_TARPS"
  | "H4_MEDIDAS_NO_VALIDAS"
  | "H6_DIMENSIONES_NO_VALIDAS"
  | "HOJA_ITEM_CONFLICTO"
  | "HOJA_ITEMS_SIN_ZONA"
  | "HOJA_ITEM_ZONA_DESCONOCIDA"
  // CONTRATO (C0–C12)
  | "C0_SIN_CONTRATO"
  | "C4_SIN_FECHA"
  | "C5_MAS_DE_DOS_TITULARES"
  | "C6_SIN_CIUDAD"
  | "C8_ANIO_IMPRESO"
  | "C8_ANIO_NO_LEIDO"
  | "C0_CONTRATO_NO_RECONOCIDO"
  | "C10_CONTRATO_OTRO_TIPO"
  | "C12_FIRMAS_NO_COMPROBADAS"
  | "C12_SEGUNDA_FIRMA_INCOMPLETA"
  // Generador de PDF (Fase 3)
  | "PDF_TEXTO_RECORTADO"
  | "PDF_CARACTER_NO_SOPORTADO";

export function aviso(
  nivel: NivelAviso,
  codigo: CodigoAviso,
  mensaje: string,
  extra: { zona?: string; campo?: string } = {},
): Aviso {
  return { nivel, codigo, mensaje, ...extra };
}
