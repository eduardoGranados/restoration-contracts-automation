import { redondear } from "./numeros.js";

/** R8: todos los titulares unidos con `&`. El recorte por espacio lo hace el generador de PDF. */
export function nombreCliente(titulares: readonly string[]): string {
  return titulares
    .map((t) => t.trim().replace(/\s+/g, " "))
    .filter((t) => t.length > 0)
    .join(" & ");
}

/** Clave para emparejar zonas sin distinguir mayúsculas ni espacios (Z1). */
export function claveZona(nombre: string): string {
  return nombre.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Abreviaturas comunes del sector para el nombre de archivo (docs/02). */
const ABREVIATURAS: Readonly<Record<string, string>> = {
  bedroom: "BR",
  "living room": "LR",
  kitchen: "KIT",
  bathroom: "BA",
  garage: "GAR",
};

/**
 * Zona abreviada para el nombre de archivo: abreviatura conocida; si no, iniciales de cada palabra;
 * con una sola palabra sin abreviatura conocida, el nombre completo.
 */
export function abreviarZona(nombre: string): string {
  const clave = claveZona(nombre);
  const conocida = ABREVIATURAS[clave];
  if (conocida !== undefined) return conocida;
  const palabras = clave.split(" ").filter((p) => p.length > 0);
  if (palabras.length > 1) return palabras.map((p) => p.charAt(0).toUpperCase()).join("");
  return clave.toUpperCase();
}

/** C6: formato título ("ST PETERSBURG" → "St Petersburg"). */
export function formatoTitulo(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|[\s-])(\p{L})/gu, (_m: string, sep: string, letra: string) => sep + letra.toUpperCase());
}

/** Quita los caracteres que no admite un nombre de archivo. */
export function limpiarParaArchivo(texto: string): string {
  return texto.replace(/[/\\:*?"<>|\p{Cc}]/gu, "").replace(/\s+/g, " ").trim();
}

/** Separa "16x14x8", "16 X 14 x 8", "16'x14'" en sus números (como texto, sin reformatear). */
function partesNumericas(texto: string): string[] | null {
  const limpio = texto.replace(/feet|pies|ft|'/gi, "").trim();
  const partes = limpio.split(/\s*[x×*]\s*/i);
  return partes.every((p) => /^\d+(\.\d+)?$/.test(p)) ? partes : null;
}

/** H6: "AxBxC" → AREA "AxB", ALTURA "C". "AxB" → solo AREA. Otro formato → null. */
export function parseDimensiones(texto: string): { area: string; altura: string } | null {
  const p = partesNumericas(texto);
  if (!p) return null;
  const [a, b, c] = p;
  if (p.length === 3 && a && b && c) return { area: `${a}x${b}`, altura: c };
  if (p.length === 2 && a && b) return { area: `${a}x${b}`, altura: "" };
  return null;
}

/** H4: FT2 = largo × ancho a partir de "40x60". */
export function ft2DeMedidas(texto: string): number | null {
  const p = partesNumericas(texto);
  if (!p || p.length !== 2) return null;
  return redondear(Number(p[0]) * Number(p[1]), 2);
}

/** Recorta un texto de Claude para el resumen de avisos: sin punto final y con «…» si pasa de `max`. */
export function acortar(texto: string, max: number): string {
  const limpio = texto.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");
  return limpio.length <= max ? limpio : `${limpio.slice(0, max - 1).trimEnd()}…`;
}
