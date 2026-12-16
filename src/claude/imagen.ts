import sharp from "sharp";

/**
 * Reducción de fotos antes de enviarlas a Claude (docs/04, 2026-12-15).
 * Límite del nivel de alta resolución de Haiku 5.5: Claude reduciría la imagen a este
 * mismo tamaño, así que la lectura no cambia; solo baja el tráfico de salida.
 */
export const LADO_MAXIMO = 2576;
export const TOKENS_MAXIMOS = 4784;
export const CALIDAD_JPEG = 85;

const REDUCIBLES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Tokens de imagen que cuesta una imagen de ese tamaño. */
export function tokensDeImagen(ancho: number, alto: number): number {
  return Math.ceil(ancho / 28) * Math.ceil(alto / 28);
}

/** Tamaño final: el mayor que cabe en los dos límites, con la misma proporción. `null` si ya cabe. */
export function tamanoReducido(ancho: number, alto: number): { ancho: number; alto: number } | null {
  if (Math.max(ancho, alto) <= LADO_MAXIMO && tokensDeImagen(ancho, alto) <= TOKENS_MAXIMOS) return null;
  let escala = Math.min(LADO_MAXIMO / Math.max(ancho, alto), Math.sqrt((TOKENS_MAXIMOS * 28 * 28) / (ancho * alto)));
  const medida = (e: number) => ({ ancho: Math.max(1, Math.floor(ancho * e)), alto: Math.max(1, Math.floor(alto * e)) });
  let t = medida(escala);
  // El redondeo hacia arriba de los tokens puede pasarse por poco: se ajusta.
  while (tokensDeImagen(t.ancho, t.alto) > TOKENS_MAXIMOS) {
    escala *= 0.99;
    t = medida(escala);
  }
  return t;
}

export interface Imagen<T extends string = string> {
  bytes: Uint8Array;
  tipo: T;
}

/**
 * Devuelve la imagen reducida (JPEG) si supera el límite; si no, la original.
 * GIF e imágenes que no se pueden decodificar se devuelven tal cual.
 */
export async function reducirImagen<T extends string>(imagen: Imagen<T>): Promise<Imagen<T | "image/jpeg">> {
  if (!REDUCIBLES.has(imagen.tipo)) return imagen;
  const meta = await sharp(imagen.bytes).metadata().catch(() => null);
  if (!meta?.width || !meta.height) return imagen;
  // Con orientación EXIF 5–8 la foto se ve girada 90°: ancho y alto se intercambian.
  const girada = (meta.orientation ?? 1) >= 5;
  const [ancho, alto] = girada ? [meta.height, meta.width] : [meta.width, meta.height];
  const destino = tamanoReducido(ancho, alto);
  if (destino === null) return imagen;
  const bytes = await sharp(imagen.bytes)
    .rotate() // aplica la orientación EXIF: la imagen reducida no la conserva
    .resize(destino.ancho, destino.alto, { fit: "fill" })
    .jpeg({ quality: CALIDAD_JPEG })
    .toBuffer();
  return { bytes: new Uint8Array(bytes), tipo: "image/jpeg" };
}
