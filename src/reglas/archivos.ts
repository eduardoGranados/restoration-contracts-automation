import { limpiarParaArchivo } from "./texto.js";

/** Nombres de archivo (docs/02). `cliente` ya viene con la regla R8. */

const SIN_NOMBRE = "SIN NOMBRE";
const parte = (texto: string) => limpiarParaArchivo(texto) || SIN_NOMBRE;

export function archivoHoja(cliente: string, zonaAbreviada?: string): string {
  const sufijo = zonaAbreviada === undefined ? "" : ` - ${parte(zonaAbreviada)}`;
  return `HOJA DE TRABAJO - ${parte(cliente)}${sufijo}.pdf`;
}

export function archivoHojaMold(cliente: string, zonaAbreviada?: string): string {
  const sufijo = zonaAbreviada === undefined ? "" : ` - ${parte(zonaAbreviada)}`;
  return `HOJA DE TRABAJO MOLD - ${parte(cliente)}${sufijo}.pdf`;
}

/** `numero = null` cuando hay un solo documento de TEMPERATURAS. */
export function archivoTemperaturas(cliente: string, numero: number | null): string {
  return numero === null
    ? `PLANTILLA TEMPERATURAS - ${parte(cliente)}.pdf`
    : `PLANTILLA TEMPERATURAS ${numero}- ${parte(cliente)}.pdf`;
}

/** C10, C11: el nombre sigue al formulario recibido (MITIGACION, REMEDIACION o MOLD). */
export function archivoContrato(cliente: string, formulario: "MITIGACION" | "REMEDIACION" | "MOLD" = "MITIGACION"): string {
  return `CONTRATO ${formulario} - ${parte(cliente)}.pdf`;
}

/** Garantiza abreviaturas distintas: si dos zonas coinciden, se usa el nombre completo. */
export function abreviaturasUnicas(nombres: readonly string[], abreviar: (n: string) => string): string[] {
  const abreviadas = nombres.map(abreviar);
  return abreviadas.map((a, i) =>
    abreviadas.indexOf(a) !== abreviadas.lastIndexOf(a) ? (nombres[i] ?? a).trim().toUpperCase() : a,
  );
}
