import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { LADO_MAXIMO, reducirImagen, tamanoReducido, TOKENS_MAXIMOS, tokensDeImagen } from "../../src/claude/imagen.js";

/** Imagen sintética de un color: datos ficticios, nunca fotos reales. */
async function imagen(ancho: number, alto: number, formato: "jpeg" | "png" | "webp" = "jpeg", orientacion?: number) {
  let s = sharp({ create: { width: ancho, height: alto, channels: 3, background: { r: 200, g: 120, b: 40 } } });
  if (orientacion) s = s.withMetadata({ orientation: orientacion });
  return new Uint8Array(await s.toFormat(formato).toBuffer());
}

const medidas = async (bytes: Uint8Array) => {
  const m = await sharp(bytes).metadata();
  return { ancho: m.width, alto: m.height, formato: m.format, orientacion: m.orientation };
};

describe("tamanoReducido", () => {
  it("las imágenes que ya caben no se tocan (foto de Telegram ~1280 px)", () => {
    expect(tamanoReducido(1280, 960)).toBeNull();
    expect(tamanoReducido(1920, 1080)).toBeNull();
  });

  it.each([
    [4000, 3000],
    [3000, 4000],
    [4032, 3024],
    [8000, 1000],
    [2577, 100],
  ])("%i×%i: cabe en los dos límites y conserva la proporción", (ancho, alto) => {
    const t = tamanoReducido(ancho, alto);
    expect(t).not.toBeNull();
    if (!t) return;
    expect(Math.max(t.ancho, t.alto)).toBeLessThanOrEqual(LADO_MAXIMO);
    expect(tokensDeImagen(t.ancho, t.alto)).toBeLessThanOrEqual(TOKENS_MAXIMOS);
    expect(Math.abs(t.ancho / t.alto - ancho / alto) / (ancho / alto)).toBeLessThan(0.02);
    // Y no se reduce de más: casi todo el presupuesto de tokens se aprovecha.
    if (Math.max(t.ancho, t.alto) < LADO_MAXIMO - 30) expect(tokensDeImagen(t.ancho, t.alto)).toBeGreaterThan(TOKENS_MAXIMOS * 0.9);
  });
});

describe("reducirImagen", () => {
  it("una foto grande se reduce a JPEG dentro de los límites y pesa mucho menos", async () => {
    const original = await imagen(4000, 3000, "png");
    const r = await reducirImagen({ bytes: original, tipo: "image/png" });
    expect(r.tipo).toBe("image/jpeg");
    const m = await medidas(r.bytes);
    expect(m.formato).toBe("jpeg");
    expect(tokensDeImagen(m.ancho ?? 0, m.alto ?? 0)).toBeLessThanOrEqual(TOKENS_MAXIMOS);
    expect(r.bytes.byteLength).toBeLessThan(original.byteLength);
  });

  it.each(["jpeg", "webp"] as const)("también reduce %s", async (formato) => {
    const r = await reducirImagen({ bytes: await imagen(3000, 4000, formato), tipo: `image/${formato}` });
    expect(r.tipo).toBe("image/jpeg");
    expect((await medidas(r.bytes)).alto).toBeLessThanOrEqual(LADO_MAXIMO);
  });

  it("una foto que ya cabe se devuelve sin cambios (mismos bytes)", async () => {
    const original = { bytes: await imagen(1280, 960), tipo: "image/jpeg" };
    expect(await reducirImagen(original)).toBe(original);
  });

  it("aplica la orientación EXIF: una foto girada 90° queda en vertical y sin etiqueta", async () => {
    // 4000×3000 almacenada con orientación 6 = se ve como 3000×4000.
    const r = await reducirImagen({ bytes: await imagen(4000, 3000, "jpeg", 6), tipo: "image/jpeg" });
    const m = await medidas(r.bytes);
    expect(m.alto).toBeGreaterThan(m.ancho ?? 0);
    expect(m.orientacion ?? 1).toBe(1);
  });

  it("GIF e imágenes que no se pueden decodificar se devuelven tal cual", async () => {
    const gif = { bytes: new Uint8Array([1, 2, 3]), tipo: "image/gif" };
    expect(await reducirImagen(gif)).toBe(gif);
    const rota = { bytes: new Uint8Array([1, 2, 3]), tipo: "image/jpeg" };
    expect(await reducirImagen(rota)).toBe(rota);
  });
});
