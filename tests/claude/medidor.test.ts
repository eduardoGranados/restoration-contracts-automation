import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { LecturaFoto } from "../../src/dominio/esquemas.js";
import { LADO_MAXIMO } from "../../src/claude/imagen.js";
import { conLimite, leerFoto, leerFotos, MAX_BYTES_IMAGEN, tipoDeImagen, type Foto } from "../../src/claude/medidor.js";
import { clienteFalso, respuestaClaude as respuesta } from "../ayudas/claude.js";

const lecturaOk: LecturaFoto = { tieneLectura: true, rh: 55.86, tempF: 66.95, confianza: "alta", motivo: null };
const opciones = { modelo: "claude-haiku-5-5", effort: "low" } as const;

describe("medidor (llamada 2)", () => {
  const foto = (id: string, nombre = `${id}.jpeg`): Foto => ({ id, zona: "Bedroom", nombre, bytes: new Uint8Array([1, 2, 3]) });

  it("reconoce los formatos admitidos", () => {
    expect(tipoDeImagen("a.JPG")).toBe("image/jpeg");
    expect(tipoDeImagen("a.png")).toBe("image/png");
    expect(tipoDeImagen("a.heic")).toBeNull();
  });

  it("no llama a Claude con formatos no admitidos ni imágenes demasiado grandes", async () => {
    const { cliente, peticiones } = clienteFalso(() => respuesta(lecturaOk));
    expect((await leerFoto(cliente, opciones, foto("a", "a.heic"))).ok).toBe(false);
    const grande = { nombre: "b.jpg", bytes: new Uint8Array(MAX_BYTES_IMAGEN + 1) };
    expect((await leerFoto(cliente, opciones, grande)).ok).toBe(false);
    expect(peticiones).toHaveLength(0);
  });

  it("envía solo la imagen y la instrucción: nunca la zona", async () => {
    const { cliente, peticiones } = clienteFalso(() => respuesta(lecturaOk));
    await leerFoto(cliente, opciones, foto("a"));
    const texto = JSON.stringify(peticiones[0]);
    expect(texto).toContain('"media_type":"image/jpeg"');
    expect(texto).not.toContain("Bedroom");
  });

  it("una foto grande se envía reducida y como JPEG (docs/04, reducción de fotos)", async () => {
    const png = new Uint8Array(await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#c87828" } }).png().toBuffer());
    const { cliente, peticiones } = clienteFalso(() => respuesta(lecturaOk));
    await leerFoto(cliente, opciones, { nombre: "a.png", bytes: png });
    const p = peticiones[0] as { messages: { content: { source?: { media_type: string; data: string } }[] }[] };
    const fuente = p.messages[0]?.content[0]?.source;
    expect(fuente?.media_type).toBe("image/jpeg");
    const m = await sharp(Buffer.from(fuente?.data ?? "", "base64")).metadata();
    expect(Math.max(m.width, m.height)).toBeLessThanOrEqual(LADO_MAXIMO);
  });

  it("un fallo afecta solo a su foto y se conserva el orden", async () => {
    let n = 0;
    const { cliente } = clienteFalso(() => (++n === 2 ? respuesta(null) : respuesta(lecturaOk)));
    const { fotos } = await leerFotos(cliente, opciones, [foto("a"), foto("b"), foto("c")], 1);
    expect(fotos.map((f) => [f.id, f.lectura === null])).toEqual([["a", false], ["b", true], ["c", false]]);
  });

  it("conLimite no supera el límite de concurrencia", async () => {
    let activas = 0;
    let maximo = 0;
    const r = await conLimite([1, 2, 3, 4, 5, 6, 7], 3, async (x) => {
      maximo = Math.max(maximo, ++activas);
      await new Promise((ok) => setTimeout(ok, 5));
      activas--;
      return x * 2;
    });
    expect(r).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(maximo).toBe(3);
  });
});
