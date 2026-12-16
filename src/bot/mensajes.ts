import type { RechazoFoto, RechazoTexto } from "./sesion.js";
import { LIMITES } from "./sesion.js";

/** Textos del bot para el usuario (español, texto plano: sin Markdown para no tener que escapar). */

export const AYUDA = [
  "Cómo enviar un caso:",
  "1. /nuevo para empezar.",
  "2. El texto del caso (en uno o varios mensajes).",
  "3. /zona <nombre> (p. ej. /zona Bedroom) y luego las fotos de esa zona. También puedes escribir la zona como pie de la foto o del álbum.",
  "4. Repite el paso 3 con cada zona (la exterior es «front»).",
  "5. Si hay contrato firmado, envía el PDF.",
  "6. /generar para recibir los PDF y el resumen de avisos.",
  "",
  "Otros comandos: /estado (qué lleva el caso), /cancelar (descarta el caso), /ayuda.",
  "Para inventar lecturas, di la zona: «inventa 2 lecturas en Bedroom».",
].join("\n");

export const SIN_CASO = "No hay ningún caso abierto. Envía /nuevo para empezar.";

export const noAutorizado = (id: number) =>
  `No autorizado. Tu ID de Telegram es ${id}: pídele al administrador que lo añada si debes usar este bot.`;

export const rechazoTexto: Record<RechazoTexto, string> = {
  demasiado_largo: `El texto del caso pasa de ${LIMITES.caracteresTexto} caracteres: no se añadió este mensaje.`,
  procesando: "El caso se está procesando: espera al resultado.",
};

export const rechazoFoto = (motivo: RechazoFoto, maxFotos: number): string => ({
  sin_zona: "Indica primero la zona con /zona <nombre> (o como pie de la foto): estas fotos no se añadieron.",
  limite_fotos: `El caso ya tiene ${maxFotos} fotos (el máximo): las demás se ignoraron.`,
  demasiado_grande: `Hay fotos de más de ${LIMITES.bytesFoto / 1024 / 1024} MB: se ignoraron. Envíalas como foto (no como archivo) o reduce su tamaño.`,
  procesando: "El caso se está procesando: estas fotos no se añadieron.",
})[motivo];

/** Telegram admite hasta 4096 caracteres por mensaje: parte por líneas (y una línea larga, a trozos). */
export function partirMensaje(texto: string, max = 4000): string[] {
  const partes: string[] = [];
  let actual = "";
  for (const linea of texto.split("\n")) {
    const trozos = linea.length > max ? (linea.match(new RegExp(`[\\s\\S]{1,${max}}`, "g")) ?? []) : [linea];
    for (const t of trozos) {
      if (actual.length > 0 && actual.length + 1 + t.length > max) {
        partes.push(actual);
        actual = t;
      } else {
        actual = actual.length > 0 ? `${actual}\n${t}` : t;
      }
    }
  }
  if (actual.trim().length > 0) partes.push(actual);
  return partes;
}
