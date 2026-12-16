import { describe, expect, it } from "vitest";
import { ITEM_IDS } from "../../src/dominio/catalogo.js";
import { aCasoExtraido, extraerCaso, mensajeExtraccion, SYSTEM_EXTRACTOR, type CasoClaude } from "../../src/claude/extractor.js";
import { clienteFalso, respuestaClaude as respuesta } from "../ayudas/claude.js";

describe("extractor (llamada 1)", () => {
  it("el prompt de sistema incluye todo el catálogo y no tiene datos variables", () => {
    for (const id of ITEM_IDS) expect(SYSTEM_EXTRACTOR).toContain(`- ${id}:`);
    expect(SYSTEM_EXTRACTOR).not.toMatch(/20\d\d-\d\d-\d\d/);
  });

  it("envía el texto como dato, delimitado, junto con las zonas indicadas", async () => {
    const casoVacio: CasoClaude = {
      tipoCaso: "REMEDIACION", titulares: [], direccion: null, ciudad: null, telefonos: [], correos: [], aseguradora: null,
      poliza: null, claimNumber: null, fechaTrabajo: null, fechaPerdida: null, tipoClaim: null, zonas: [], tarps: [],
      diasIndicados: null, items: [], itemsNoReconocidos: [], lecturasInventadas: [], dudas: [],
    };
    const { cliente, peticiones } = clienteFalso(() => respuesta(casoVacio));
    await extraerCaso(cliente, { modelo: "claude-sonnet-5-5", effort: "medium" }, "Cliente: ANA PEREZ", ["Bedroom", "front"]);
    const p = peticiones[0] as { messages: { content: { text: string }[] }[]; system: string; model: string };
    expect(p.model).toBe("claude-sonnet-5-5");
    expect(p.system).toBe(SYSTEM_EXTRACTOR);
    expect(p.messages[0]?.content[0]?.text).toBe(mensajeExtraccion("Cliente: ANA PEREZ", ["Bedroom", "front"]));
    expect(mensajeExtraccion("x", [])).toContain("<zonas_indicadas>(ninguna)</zonas_indicadas>");
  });
});

describe("aCasoExtraido (fecha de trabajo en partes)", () => {
  const caso = (fechaTrabajo: CasoClaude["fechaTrabajo"]): CasoClaude => ({
    tipoCaso: "REMEDIACION", titulares: [], direccion: null, ciudad: null, telefonos: [], correos: [], aseguradora: null,
    poliza: null, claimNumber: null, fechaTrabajo, fechaPerdida: null, tipoClaim: null, zonas: [], tarps: [],
    diasIndicados: null, items: [], itemsNoReconocidos: [], lecturasInventadas: [], dudas: [],
  });

  it("con año: fecha ISO y anioIndicado", () => {
    expect(aCasoExtraido(caso({ dia: 20, mes: 11, anio: 2026, evidencia: "Fecha: 11/20/2026" }))?.fechaTrabajo)
      .toEqual({ fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" });
  });

  it("sin año: año de relleno y anioIndicado = false (el motor pone el año en curso)", () => {
    expect(aCasoExtraido(caso({ dia: 21, mes: 11, anio: 0, evidencia: "21 de noviembre" }))?.fechaTrabajo)
      .toEqual({ fecha: "2000-11-21", anioIndicado: false, evidencia: "21 de noviembre" });
  });

  it("año de 2 cifras, sin fecha y fechas sin forma de fecha", () => {
    expect(aCasoExtraido(caso({ dia: 5, mes: 1, anio: 26, evidencia: "" }))?.fechaTrabajo?.fecha).toBe("2026-01-05");
    expect(aCasoExtraido(caso(null))?.fechaTrabajo).toBeNull();
    expect(aCasoExtraido(caso({ dia: 120, mes: 11, anio: 2026, evidencia: "" }))).toBeNull();
  });
});
