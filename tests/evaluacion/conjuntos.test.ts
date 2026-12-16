import { describe, expect, it } from "vitest";
import { procesarCaso } from "../../src/reglas/motor.js";
import { cargarSinteticos } from "../../src/evaluacion/conjuntos.js";

describe("casos sintéticos (eval/sinteticos)", () => {
  it("son 15 (S01–S15) y sus esperados cumplen el esquema", async () => {
    const casos = await cargarSinteticos();
    expect(casos.map((c) => c.id)).toEqual(Array.from({ length: 15 }, (_, i) => `S${String(i + 1).padStart(2, "0")}`));
    for (const c of casos) expect(c.texto.length, c.id).toBeGreaterThan(20);
  });

  it("solo usan datos ficticios: teléfonos 555 y correos de example.com", async () => {
    for (const c of await cargarSinteticos()) {
      for (const t of c.esperado.telefonos) expect(t.replace(/\D/g, ""), c.id).toMatch(/555\d{4}$/);
      for (const e of c.esperado.correos) expect(e, c.id).toMatch(/@example\.com$/);
    }
  });

  it("el motor de reglas acepta todos los esperados sin errores internos", async () => {
    for (const c of await cargarSinteticos()) {
      expect(() => procesarCaso({ caso: c.esperado, fotos: [], contratoFirmado: null, tecnicos: { principal: undefined, ayudante: undefined }, hoy: "2026-12-02" }), c.id)
        .not.toThrow();
    }
  });
});

describe("fotos negativas", () => {
  it("ignora archivos repetidos y admite lecturas esperadas opcionales", async () => {
    const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { cargarFotos } = await import("../../src/evaluacion/conjuntos.js");
    const raiz = await mkdtemp(join(tmpdir(), "neg-"));
    const casos = join(raiz, "cases");
    const neg = join(raiz, "neg");
    await mkdir(join(casos, "case-01", "entrada", "meter", "front"), { recursive: true });
    await mkdir(join(casos, "case-01", "esperado"), { recursive: true });
    await mkdir(neg);
    const fachada = new Uint8Array([1, 2, 3]);
    await writeFile(join(casos, "case-01", "entrada", "meter", "front", "f.jpeg"), fachada);
    await writeFile(join(casos, "case-01", "esperado", "lecturas.json"), JSON.stringify({
      "front/f.jpeg": { tieneLectura: false, rh: null, tempF: null, confianza: "alta", motivo: "fachada" },
    }));
    await writeFile(join(neg, "copia.jpeg"), fachada);
    await writeFile(join(neg, "a.jpeg"), new Uint8Array([4]));
    await writeFile(join(neg, "b.jpeg"), new Uint8Array([4]));
    await writeFile(join(neg, "legible.jpeg"), new Uint8Array([5]));
    await writeFile(join(neg, "lecturas.json"), JSON.stringify({
      "legible.jpeg": { tieneLectura: true, rh: 73.05, tempF: 75.72, confianza: "alta", motivo: null },
    }));
    const fotos = await cargarFotos(casos, neg);
    expect(fotos.map((f) => [f.id, f.esperado.tieneLectura])).toEqual([
      ["case-01/front/f.jpeg", false], ["negativas/a.jpeg", false], ["negativas/legible.jpeg", true],
    ]);
  });
});
