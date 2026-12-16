import { extname } from "node:path";
import { EsquemaLecturaFoto, type LecturaFoto } from "../dominio/esquemas.js";
import type { FotoLeida } from "../reglas/lecturas.js";
import type { OpcionesLlamada } from "./extractor.js";
import { reducirImagen } from "./imagen.js";
import { llamarEstructurado, type ClienteClaude, type Resultado } from "./llamada.js";

/** Llamada 2 · Lector del medidor, una llamada por foto (docs/04). La zona no se envía. */

export const SYSTEM_MEDIDOR = `La imagen debería mostrar un medidor de humedad y temperatura digital ERAY (cuerpo naranja). En su pantalla hay dos líneas: la superior, con la etiqueta %RH, es la humedad relativa; la inferior es la temperatura en °F. Ambas con 2 decimales.

Orientación: en el medidor derecho, la punta del sensor (tubo metálico con rejilla negra) está ARRIBA y el logo ERAY y el botón de encendido están ABAJO. Muchas fotos se toman con el medidor boca abajo (el sensor apunta hacia abajo): entonces la pantalla está girada 180° y los dígitos se ven invertidos. Antes de leer, decide la orientación por el sensor y el logo, y lee los dígitos como se verían con el medidor derecho. La foto también puede estar girada 90°.

Si la pantalla se ve, devuelve los dos valores. Si algún dígito es dudoso (borroso, tapado por un reflejo, a medio cambiar, pequeño…), devuelve tu mejor lectura con confianza = "baja" y di en "motivo" qué dígito es dudoso: el usuario lo revisará. El motivo es una frase corta (como mucho 15 palabras) que solo dice qué línea, qué dígito y qué otro valor podría ser, p. ej. "°F, primer dígito: 8 o 9". No describas la orientación ni la calidad de la foto. Usa confianza = "alta" solo si todos los dígitos se leen con nitidez. No uses "media". Si no hay medidor, la pantalla no se ve o falta alguno de los dos valores, indica tieneLectura = false, deja rh y tempF en null y explica el motivo.`;

const TIPOS = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
} as const;

type TipoImagen = (typeof TIPOS)[keyof typeof TIPOS];

/** Límite de la API por imagen. */
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

export function tipoDeImagen(nombre: string): TipoImagen | null {
  return TIPOS[extname(nombre).toLowerCase() as keyof typeof TIPOS] ?? null;
}

export interface Foto {
  id: string;
  /** Zona indicada en el chat (Z1): no se envía a Claude. */
  zona: string;
  nombre: string;
  bytes: Uint8Array;
}

export async function leerFoto(
  cliente: ClienteClaude,
  opciones: OpcionesLlamada,
  foto: Pick<Foto, "nombre" | "bytes">,
): Promise<Resultado<LecturaFoto>> {
  const tipo = tipoDeImagen(foto.nombre);
  if (tipo === null) return { ok: false, motivo: "formato de imagen no admitido", uso: null };
  if (foto.bytes.byteLength > MAX_BYTES_IMAGEN) return { ok: false, motivo: "imagen de más de 5 MB", uso: null };
  const imagen = await reducirImagen({ bytes: foto.bytes, tipo });
  return llamarEstructurado(cliente, {
    ...opciones,
    system: SYSTEM_MEDIDOR,
    contenido: [
      {
        type: "image",
        source: { type: "base64", media_type: imagen.tipo, data: Buffer.from(imagen.bytes).toString("base64") },
      },
      { type: "text", text: "Lee el medidor de esta foto." },
    ],
    esquema: EsquemaLecturaFoto,
    maxTokens: 4000,
  });
}

/** Ejecuta `fn` sobre cada elemento con como mucho `limite` a la vez, conservando el orden. */
export async function conLimite<T, R>(items: readonly T[], limite: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const salida: R[] = new Array<R>(items.length);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < items.length) {
      const i = siguiente++;
      salida[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, items.length)) }, trabajador));
  return salida;
}

/**
 * Lee todas las fotos en paralelo con límite. Un fallo afecta solo a su foto: queda con
 * `lectura: null` y el motor la descarta con aviso (FOTO_ERROR_LECTURA).
 */
export async function leerFotos(
  cliente: ClienteClaude,
  opciones: OpcionesLlamada,
  fotos: readonly Foto[],
  concurrencia = 4,
): Promise<{ fotos: FotoLeida[]; resultados: Resultado<LecturaFoto>[] }> {
  const resultados = await conLimite(fotos, concurrencia, (f) => leerFoto(cliente, opciones, f));
  return {
    fotos: fotos.map((f, i) => {
      const r = resultados[i];
      return { id: f.id, zona: f.zona, lectura: r?.ok ? r.datos : null };
    }),
    resultados,
  };
}
