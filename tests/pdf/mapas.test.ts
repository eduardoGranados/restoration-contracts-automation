import { describe, expect, it } from "vitest";
import { SECCIONES } from "../../src/dominio/catalogo.js";
import type { CasoExtraido } from "../../src/dominio/esquemas.js";
import type { Plantilla } from "../../src/dominio/tipos.js";
import { procesarCaso } from "../../src/reglas/motor.js";
import { MAPAS } from "../../src/pdf/generador.js";
import { MAPAS_CONTRATO, RAYAS_CONTRATO, SOBRE_RAYA } from "../../src/pdf/mapa-contrato.js";
import type { MapaPlantilla } from "../../src/pdf/mapa.js";

describe("mapas de coordenadas", () => {
  const todas = Object.values(MAPAS);

  it.each(todas.map((m) => [m.nombre, m] as const))("%s: todas las posiciones caen dentro de la página", (_n, mapa) => {
    for (const [clave, posiciones] of Object.entries(mapa.campos)) {
      for (const p of posiciones) {
        expect(p.pagina, clave).toBeGreaterThanOrEqual(1);
        expect(p.pagina, clave).toBeLessThanOrEqual(mapa.paginas);
        expect(p.x, clave).toBeGreaterThan(0);
        expect(p.x + p.ancho, clave).toBeLessThanOrEqual(612);
        expect(p.y, clave).toBeGreaterThan(0);
        expect(p.y, clave).toBeLessThan(792);
        expect(p.ancho, clave).toBeGreaterThan(5);
      }
    }
  });

  it("HOJA DE TRABAJO: hay posición para cada casilla del catálogo y para el tarp", () => {
    const claves = Object.keys(MAPAS.HOJA_DE_TRABAJO.campos);
    for (const id of SECCIONES.equipos) expect(claves).toEqual(expect.arrayContaining([`item.${id}.unit`, `item.${id}.dias`]));
    const resto = Object.entries(SECCIONES).filter(([s]) => s !== "equipos").flatMap(([, ids]) => ids);
    for (const id of resto) expect(claves).toContain(`item.${id}`);
    for (const fila of [1, 2]) {
      for (const c of ["cantidad", "color", "medidas", "ft2", "total"]) expect(claves).toContain(`tarp.${fila}.${c}`);
    }
  });

  it("regla general 7: tamaño mínimo de la letra", () => {
    expect(Object.fromEntries(Object.entries(MAPAS).map(([n, m]) => [n, m.tamanoMinimo]))).toEqual({
      HOJA_DE_TRABAJO: 8, TEMPERATURAS: 9, CONTRATO: 9, CONTRATO_REMEDIACION: 9, CONTRATO_MOLD: 9,
    });
    // Única excepción por posición: los nombres juntos de C12 (7 pt), en el mismo sitio que `nombre1`.
    const excepciones = Object.values(MAPAS).flatMap((m) =>
      Object.entries(m.campos).flatMap(([campo, ps]) => ps.filter((p) => p.tamanoMinimo !== undefined).map((p) => [campo, p.tamanoMinimo])));
    expect(new Set(excepciones.map(([campo, t]) => `${campo}:${t}`))).toEqual(new Set(["nombresJuntos:7"]));
    for (const formulario of ["MITIGACION", "REMEDIACION", "MOLD"] as const) {
      const m = MAPAS_CONTRATO[formulario].campos;
      expect(m.nombresJuntos?.map((p) => ({ ...p, tamanoMinimo: undefined }))).toEqual(m.nombre1);
    }
  });

  it("regla general 6: todos los documentos se escriben en Times Roman", () => {
    expect(Object.values(MAPAS).map((m) => m.fuente)).toEqual(Object.values(MAPAS).map(() => "TimesRoman"));
  });

  it("TEMPERATURAS: 2 tablas × 6 filas × 7 columnas + cabecera", () => {
    expect(Object.keys(MAPAS.TEMPERATURAS.campos)).toHaveLength(2 * 6 * 7 + 5);
  });

  it("CONTRATO: los datos repetidos se escriben en todas sus páginas", () => {
    const paginas = (clave: string) => MAPAS.CONTRATO.campos[clave]?.map((p) => p.pagina);
    expect(paginas("cliente")).toEqual([1, 6]);
    expect(paginas("direccion")).toEqual([1, 6, 4, 8]);
    expect(paginas("claim")).toEqual([1, 6, 4, 8]);
    expect(paginas("nombre1")).toEqual([4, 8]);
  });

  it.each([["CONTRATO", "MITIGACION"], ["CONTRATO_REMEDIACION", "REMEDIACION"], ["CONTRATO_MOLD", "MOLD"]] as const)(
    "C9 (%s): en las páginas de firma cada valor va centrado sobre la raya de su campo y pegado a ella", (plantilla, formulario) => {
    const mapa = MAPAS[plantilla];
    for (const [pagina, rayas] of RAYAS_CONTRATO[formulario]) {
      for (const [campo, [x0, x1, y]] of Object.entries(rayas)) {
        const pos = mapa.campos[campo]?.find((p) => p.pagina === pagina);
        expect(pos, `${campo} p${pagina}`).toBeDefined();
        expect(pos?.alinear, `${campo} p${pagina}`).toBe("centro");
        expect((pos?.x ?? 0) + (pos?.ancho ?? 0) / 2, `${campo} p${pagina}`).toBeCloseTo((x0 + x1) / 2, 5);
        expect(pos?.y, `${campo} p${pagina}`).toBeCloseTo(y + SOBRE_RAYA, 5);
      }
      // Ningún campo de una página de firma queda fuera de las rayas medidas (C12: `nombresJuntos` usa la de `nombre1`).
      const enPagina = Object.entries(mapa.campos).filter(([, ps]) => ps.some((p) => p.pagina === pagina)).map(([c]) => c);
      expect(enPagina.sort()).toEqual([...Object.keys(rayas), "nombresJuntos"].sort());
    }
    expect(mapa.campos.direccion?.find((p) => p.pagina === 4)).toMatchObject({ lineas: 2, crecer: "arriba" });
  });

  it("C10, C11: los tres contratos tienen los mismos campos, en sus propias posiciones", () => {
    const { CONTRATO, CONTRATO_REMEDIACION, CONTRATO_MOLD } = MAPAS;
    const paginas = (m: MapaPlantilla, clave: string) => m.campos[clave]?.map((p) => p.pagina);
    for (const otro of [CONTRATO_REMEDIACION, CONTRATO_MOLD]) {
      expect(Object.keys(otro.campos).sort()).toEqual(Object.keys(CONTRATO.campos).sort());
    }
    expect(paginas(CONTRATO_MOLD, "direccion")).toEqual([1, 6, 4, 8]);
    expect(paginas(CONTRATO_REMEDIACION, "direccion")).toEqual([1, 7, 4, 9]);
    expect(paginas(CONTRATO_REMEDIACION, "nombre1")).toEqual([4, 9]);
    expect([CONTRATO.paginas, CONTRATO_REMEDIACION.paginas, CONTRATO_MOLD.paginas]).toEqual([8, 9, 8]);
    // MOLD: pág. 1, 29 pt más abajo; pág. 6, 10 pt más abajo.
    expect(CONTRATO_MOLD.campos.cliente?.map((p) => p.y)).toEqual([614.4, 606.4]);
    expect(CONTRATO_MOLD.campos.fechaPerdida?.map((p) => [p.x, p.y])).toEqual([[147.6, 482.4], [145.6, 474.4]]);
    expect(CONTRATO.campos.fechaPerdida?.map((p) => [p.x, p.y])).toEqual([[147.6, 511.4], [147.1, 484.4]]);
    // Remediación: págs. 1 y 4 como el de mitigación; la Letter of Protection en la 7 con las mismas posiciones.
    const sinPagina = (m: MapaPlantilla, clave: string, pagina: number) =>
      m.campos[clave]?.filter((p) => p.pagina === pagina).map((p) => ({ ...p, pagina: 0 }));
    for (const clave of Object.keys(CONTRATO.campos)) {
      expect(sinPagina(CONTRATO_REMEDIACION, clave, 1), clave).toEqual(sinPagina(CONTRATO, clave, 1));
      expect(sinPagina(CONTRATO_REMEDIACION, clave, 4), clave).toEqual(sinPagina(CONTRATO, clave, 4));
      expect(sinPagina(CONTRATO_REMEDIACION, clave, 7), clave).toEqual(sinPagina(CONTRATO, clave, 6));
    }
  });

  it("todo campo que produce el motor tiene posición en su mapa", () => {
    const zona = (nombre: string) => ({ nombre, exterior: false, dimensiones: "16x14x8", kits: 1, holes: 2 });
    const caso: CasoExtraido = {
      tipoCaso: "REMEDIACION", titulares: ["ANA PEREZ", "LUIS GOMEZ"], direccion: "100 MAIN ST", ciudad: "ORLANDO",
      telefonos: ["(407) 555-0100"], correos: ["ana@example.com"], aseguradora: "EJEMPLO", poliza: "P1", claimNumber: "1",
      fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "x" }, fechaPerdida: "2026-10-01",
      tipoClaim: { valor: "Water leak", explicito: true, justificacion: "" },
      zonas: [zona("Bedroom"), zona("Kitchen"), { ...zona("front"), exterior: true }],
      tarps: [{ cantidad: 1, medidas: "40x60" }, { cantidad: 1, medidas: "20x30" }], diasIndicados: null,
      items: Object.entries(SECCIONES).filter(([s]) => s !== "equipos").flatMap(([, ids]) => ids)
        .map((id) => ({ id, valor: "x", zona: null })),
      itemsNoReconocidos: [], lecturasInventadas: [], dudas: [],
    };
    const lectura = (zona: string, t: number) => ({
      id: `${zona}${t}`, zona, lectura: { tieneLectura: true, rh: 50, tempF: t, confianza: "alta" as const, motivo: null },
    });
    const fotos = ["Bedroom", "Kitchen", "front"].flatMap((z) => [70, 71, 72, 73, 74, 75].map((t) => lectura(z, t)));
    const r = procesarCaso({ caso, fotos, contratoFirmado: { formulario: "MITIGACION", anioImpreso: 2026, segundaFirma: [true, true] }, tecnicos: { principal: "A", ayudante: "B" }, hoy: "2026-12-02" });
    const plantillas = new Set<Plantilla>();
    for (const doc of r.documentos) {
      plantillas.add(doc.plantilla);
      for (const clave of Object.keys(doc.campos)) expect(MAPAS[doc.plantilla].campos, `${doc.plantilla}: ${clave}`).toHaveProperty([clave]);
    }
    expect([...plantillas].sort()).toEqual(["CONTRATO", "HOJA_DE_TRABAJO", "TEMPERATURAS"]);
    // Los otros contratos (C10, C11) usan las mismas claves.
    for (const clave of Object.keys(r.documentos.find((d) => d.plantilla === "CONTRATO")?.campos ?? {})) {
      expect(MAPAS.CONTRATO_REMEDIACION.campos, `CONTRATO_REMEDIACION: ${clave}`).toHaveProperty([clave]);
      expect(MAPAS.CONTRATO_MOLD.campos, `CONTRATO_MOLD: ${clave}`).toHaveProperty([clave]);
    }
  });
});
