/**
 * Mapa de coordenadas de una plantilla (ADR-0003): dónde se escribe cada campo que produce
 * el motor de reglas. Unidades PDF (1/72"), origen abajo a la izquierda, `y` = línea base.
 */
export interface Posicion {
  /** 1 = primera página. */
  pagina: number;
  x: number;
  y: number;
  /** Ancho disponible desde `x`. El texto se reduce o se recorta para no salirse. */
  ancho: number;
  alinear?: "izquierda" | "centro";
  /** Tamaño de letra máximo; si falta, el del mapa. */
  tamano?: number;
  /** Tamaño de letra mínimo; si falta, el del mapa (excepción: C12 del CONTRATO). */
  tamanoMinimo?: number;
  /** Líneas disponibles (p. ej. la dirección en la zona de firmas). Por defecto 1. */
  lineas?: number;
  /** Separación entre líneas cuando `lineas > 1`. */
  interlineado?: number;
  /**
   * Hacia dónde se añaden las líneas cuando hay más de una. Por defecto "abajo": `y` es la
   * primera línea. Con "arriba", `y` es la última línea (la que va sobre la raya del campo) y las
   * anteriores se escriben encima: si el texto cabe en una línea, queda sobre la raya (C9).
   */
  crecer?: "abajo" | "arriba";
}

export interface MapaPlantilla {
  nombre: string;
  /** Fuente estándar de PDF (no hay que incrustar archivos). Todos los documentos usan Times Roman (regla general 6 de docs/02). */
  fuente: "TimesRoman";
  tamano: number;
  tamanoMinimo: number;
  /** Número de páginas esperado: protege contra usar la plantilla equivocada. */
  paginas: number;
  /** Un campo puede escribirse en varias posiciones (p. ej. el CONTRATO repite datos). */
  campos: Readonly<Record<string, readonly Posicion[]>>;
  /** Tablas cuyas filas sin datos no deben verse (R10 de TEMPERATURAS). */
  tablas?: readonly TablaOcultable[];
}

/**
 * Tabla de la plantilla que se recorta tapando con blanco lo que no tiene datos.
 * Las filas se rellenan de arriba abajo; la que tiene datos se reconoce por `claveFila`.
 */
export interface TablaOcultable {
  pagina: number;
  /** Bordes exteriores de la tabla (incluidas las líneas). */
  x0: number;
  x1: number;
  arriba: number;
  abajo: number;
  filas: readonly {
    /** Campo que indica que la fila tiene datos. */
    claveFila: string;
    /** Borde inferior de la línea que cierra la fila: lo de debajo se tapa. */
    debajoDeLinea: number;
  }[];
}

/** Caja horizontal [desde, hasta] → { x, ancho }. */
export const caja = (desde: number, hasta: number) => ({ x: desde, ancho: hasta - desde });
