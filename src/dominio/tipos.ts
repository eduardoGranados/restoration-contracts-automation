/**
 * Tipos internos que comparten el motor de reglas, el generador de PDF y el bot (docs/03).
 */

/** Un `CONTRATO*` por formulario de contrato, cada uno con sus posiciones (C10, C11). */
export type Plantilla = "HOJA_DE_TRABAJO" | "TEMPERATURAS" | "CONTRATO" | "CONTRATO_REMEDIACION" | "CONTRATO_MOLD";

/** Una lectura del medidor ya validada (real) o generada por R4 (inventada). */
export interface Lectura {
  zona: string;
  exterior: boolean;
  rh: number;
  tempF: number;
  /** Calculado con Magnus (R5). */
  dewPointF: number;
  origen: "foto" | "inventada";
  /** Identificador de la foto de origen (solo si `origen = "foto"`). */
  foto?: string;
  /**
   * Solo en lecturas de foto con confianza media o baja: qué duda hubo al leerla.
   * Se usan igual, con un aviso detallado por cada sitio donde se escriben (VALOR_DUDOSO).
   */
  duda?: string;
}

/** Foto recibida en el caso, antes de leerla. */
export interface FotoEntrada {
  id: string;
  /** Zona indicada por el usuario antes del grupo de fotos (Z1). */
  zona: string;
  mediaType: "image/jpeg" | "image/png";
  datos: Uint8Array;
}

export type NivelAviso = "info" | "advertencia" | "error";

/** Elemento del resumen de avisos que acompaña a cada respuesta. */
export interface Aviso {
  nivel: NivelAviso;
  /** Código estable para pruebas y evaluación, p. ej. "F1_SIN_FECHA". */
  codigo: string;
  mensaje: string;
  zona?: string;
  campo?: string;
}

/** Un documento listo para rellenar: plantilla, nombre de archivo y valor de cada campo. */
export interface DocumentoAGenerar {
  plantilla: Plantilla;
  nombreArchivo: string;
  /** Identificador del campo en el mapa de coordenadas → texto a escribir. */
  campos: Record<string, string>;
}

/** Resultado de procesar un caso: documentos generados + avisos. */
export interface ResultadoCaso {
  documentos: DocumentoAGenerar[];
  avisos: Aviso[];
}
