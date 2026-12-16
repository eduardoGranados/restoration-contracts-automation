import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { ajustarTexto, cargarPdf, ErrorDePlantilla, recuadrosATapar, rellenar, type Medidor } from "../../src/pdf/escribir.js";
import { MAPAS } from "../../src/pdf/generador.js";
import type { MapaPlantilla } from "../../src/pdf/mapa.js";
import { pdfSintetico, textosDePdf as textos } from "../ayudas/pdf.js";

/** Medidor sintético: cada carácter mide medio tamaño de letra. */
const medir: Medidor = (t, tamano) => t.length * tamano * 0.5;
const mapaBase = { tamano: 10, tamanoMinimo: 6 };

describe("ajustarTexto", () => {
  it("si cabe, lo deja igual y al tamaño máximo", () => {
    expect(ajustarTexto("ABCD", { pagina: 1, x: 0, y: 0, ancho: 100 }, mapaBase, medir))
      .toEqual({ lineas: ["ABCD"], tamano: 10, recortado: false });
  });

  it("reduce la letra antes de recortar", () => {
    // 20 caracteres × 0.5 × t ≤ 70 → t ≤ 7
    const r = ajustarTexto("A".repeat(20), { pagina: 1, x: 0, y: 0, ancho: 70 }, mapaBase, medir);
    expect(r).toEqual({ lineas: ["A".repeat(20)], tamano: 7, recortado: false });
  });

  it("R8: con 2 titulares, recorta primero el segundo a iniciales", () => {
    const texto = "ANA PEREZ & LUIS GOMEZ"; // 22 car.; ancho para 19 a tamaño 6 → 57
    const r = ajustarTexto(texto, { pagina: 1, x: 0, y: 0, ancho: 57 }, mapaBase, medir);
    expect(r).toEqual({ lineas: ["ANA PEREZ & LUIS G."], tamano: 6, recortado: true });
  });

  it("si nada más funciona, corta por el final con «…»", () => {
    const r = ajustarTexto("EJEMPLO INSURANCE COMPANY", { pagina: 1, x: 0, y: 0, ancho: 30 }, mapaBase, medir);
    expect(r.recortado).toBe(true);
    // 30 de ancho / (6 × 0.5) = 10 caracteres, elipsis incluida.
    expect(r.lineas).toEqual(["EJEMPLO I…"]);
  });

  it("una posición puede tener su propio mínimo de letra (C12)", () => {
    // 20 caracteres × 0.5 × t ≤ 40 → t ≤ 4: con el mínimo del mapa (6) se recorta; con el de la posición (4), no.
    const pos = { pagina: 1, x: 0, y: 0, ancho: 40 };
    expect(ajustarTexto("A".repeat(20), pos, mapaBase, medir).recortado).toBe(true);
    expect(ajustarTexto("A".repeat(20), { ...pos, tamanoMinimo: 4 }, mapaBase, medir))
      .toEqual({ lineas: ["A".repeat(20)], tamano: 4, recortado: false });
  });

  it("reparte en varias líneas cuando la posición lo permite", () => {
    const r = ajustarTexto("100 MAIN ST ORLANDO FL", { pagina: 1, x: 0, y: 0, ancho: 60, lineas: 2 }, mapaBase, medir);
    expect(r).toEqual({ lineas: ["100 MAIN ST", "ORLANDO FL"], tamano: 10, recortado: false });
  });
});

describe("rellenar", () => {
  const mapa: MapaPlantilla = {
    nombre: "PRUEBA", fuente: "TimesRoman", tamano: 11, tamanoMinimo: 6, paginas: 2,
    campos: {
      nombre: [{ pagina: 1, x: 100, y: 700, ancho: 200 }, { pagina: 2, x: 50, y: 300, ancho: 200 }],
      corto: [{ pagina: 1, x: 100, y: 600, ancho: 30 }],
      centrado: [{ pagina: 1, x: 100, y: 500, ancho: 100, alinear: "centro" }],
      hacia_arriba: [{ pagina: 1, x: 100, y: 400, ancho: 60, lineas: 2, interlineado: 14, crecer: "arriba" }],
    },
  };

  it("C9: con crecer «arriba», la última línea va en `y` y las anteriores encima", async () => {
    const una = await cargarPdf(await pdfSintetico(2));
    await rellenar(una, mapa, { hacia_arriba: "100 MAIN" }, "doc.pdf");
    expect((await textos(await una.save())).map((e) => [e.y, e.texto])).toEqual([[400, "100 MAIN"]]);

    const dos = await cargarPdf(await pdfSintetico(2));
    await rellenar(dos, mapa, { hacia_arriba: "100 MAIN STREET ORLANDO" }, "doc.pdf");
    const lineas = await textos(await dos.save());
    expect(lineas.map((e) => e.y)).toEqual([414, 400]); // La primera encima; la última sobre la raya.
    expect(lineas.map((e) => e.texto).join(" ")).toBe("100 MAIN STREET ORLANDO");
  });

  it("escribe cada campo en todas sus posiciones y omite los vacíos", async () => {
    const pdf = await cargarPdf(await pdfSintetico(2));
    const avisos = await rellenar(pdf, mapa, { nombre: "ANA PEREZ", corto: "  " }, "doc.pdf");
    expect(avisos).toEqual([]);
    const t = await textos(await pdf.save());
    expect(t.map(({ pagina, x, y, texto }) => [pagina, x, y, texto])).toEqual([[1, 100, 700, "ANA PEREZ"], [2, 50, 300, "ANA PEREZ"]]);
  });

  it("centra cuando se pide", async () => {
    const pdf = await cargarPdf(await pdfSintetico(2));
    await rellenar(pdf, mapa, { centrado: "X" }, "doc.pdf");
    const [x] = (await textos(await pdf.save())).map((e) => e.x);
    expect(x).toBeGreaterThan(140);
    expect(x).toBeLessThan(150);
  });

  it("avisa cuando recorta y cuando sustituye caracteres", async () => {
    const pdf = await cargarPdf(await pdfSintetico(2));
    const avisos = await rellenar(pdf, mapa, { corto: "TEXTO DEMASIADO LARGO", nombre: "PEREZ ✓" }, "doc.pdf");
    expect(avisos.map((a) => a.codigo).sort()).toEqual(["PDF_CARACTER_NO_SOPORTADO", "PDF_TEXTO_RECORTADO"]);
    const t = await textos(await pdf.save());
    expect(t.find((e) => e.y === 600)?.texto.endsWith("…")).toBe(true);
    expect(t.find((e) => e.y === 700)?.texto).toBe("PEREZ ?");
  });

  it("admite acentos y ñ (WinAnsi)", async () => {
    const pdf = await cargarPdf(await pdfSintetico(2));
    expect(await rellenar(pdf, mapa, { nombre: "JOSÉ PEÑA" }, "doc.pdf")).toEqual([]);
  });

  it("rechaza un campo sin posición y una plantilla con otro número de páginas", async () => {
    const pdf = await cargarPdf(await pdfSintetico(2));
    await expect(rellenar(pdf, mapa, { inexistente: "x" }, "doc.pdf")).rejects.toThrow(ErrorDePlantilla);
    const otro = await cargarPdf(await pdfSintetico(1));
    await expect(rellenar(otro, mapa, {}, "doc.pdf")).rejects.toThrow(/2 páginas/);
  });
});

describe("R10 · sin tablas ni filas vacías (TEMPERATURAS)", () => {
  const T = MAPAS.TEMPERATURAS;
  const filas = (tabla: number, n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`t${tabla}.f${i + 1}.fecha`, "11/20/2026"]));

  it("las tablas ocultables usan campos del mapa y están dentro de la página", () => {
    for (const t of T.tablas ?? []) {
      expect(t.x0).toBeGreaterThan(0);
      expect(t.x1).toBeLessThan(612);
      expect(t.abajo).toBeLessThan(t.arriba);
      for (const f of t.filas) expect(T.campos).toHaveProperty([f.claveFila]);
    }
    expect(T.tablas).toHaveLength(2);
  });

  it("con 2 tablas completas no tapa nada", () => {
    expect(recuadrosATapar(T, { ...filas(1, 6), ...filas(2, 6) })).toEqual([]);
  });

  it("1 zona con 4 filas: tapa las filas 5–6 y la tabla 2 entera", () => {
    const r = recuadrosATapar(T, { zona1: "Bedroom", zona2: "", ...filas(1, 4) });
    expect(r).toHaveLength(2);
    const [resto1, tabla2] = r;
    // Debajo de la línea que cierra la fila 4 (392.76) hasta el borde inferior de la tabla.
    expect(resto1?.y).toBeCloseTo(345.24 - 1);
    expect((resto1?.y ?? 0) + (resto1?.alto ?? 0)).toBeCloseTo(392.76);
    // Tabla 2 entera, cabecera incluida.
    expect(tabla2?.y).toBeCloseTo(147.96 - 1);
    expect((tabla2?.y ?? 0) + (tabla2?.alto ?? 0)).toBeCloseTo(318.84 + 1);
  });

  it("no tapa nunca la cabecera de la página (Zone 2 se ve)", () => {
    const r = recuadrosATapar(T, filas(1, 1));
    for (const q of r) expect(q.y + q.alto).toBeLessThan(530);
  });

  it("dibuja los recuadros blancos al rellenar", async () => {
    const pdf = await cargarPdf(await pdfSintetico(1));
    await rellenar(pdf, T, { ...filas(1, 3) }, "doc.pdf");
    const doc = await getDocument({ data: await pdf.save(), verbosity: 0 }).promise;
    const ops = await (await doc.getPage(1)).getOperatorList();
    // 2 recuadros (filas 4–6 de la tabla 1 y tabla 2) en blanco.
    const blancos = ops.fnArray.filter((f, i) => f === OPS.setFillRGBColor && String(ops.argsArray[i]?.[0]) === "#ffffff");
    expect(blancos).toHaveLength(2);
  });
});
