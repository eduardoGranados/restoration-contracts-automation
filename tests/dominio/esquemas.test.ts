import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { describe, expect, it } from "vitest";
import { EsquemaCasoExtraido, EsquemaLecturaFoto, type CasoExtraido } from "../../src/dominio/esquemas.js";

/** Caso ficticio (no usar datos reales en pruebas versionadas). */
const casoValido: CasoExtraido = {
  tipoCaso: "REMEDIACION",
  titulares: ["ANA PEREZ", "LUIS GOMEZ"],
  direccion: "100 MAIN ST, ORLANDO, FL 32801",
  ciudad: "ORLANDO",
  telefonos: ["(407) 555-0100"],
  correos: ["ana@example.com"],
  aseguradora: "EJEMPLO INSURANCE COMPANY",
  poliza: "POL123",
  claimNumber: "998877",
  fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" },
  fechaPerdida: "2026-10-01",
  tipoClaim: { valor: "Water leak", explicito: false, justificacion: "Menciona daño por agua" },
  zonas: [
    { nombre: "Bedroom", exterior: false, dimensiones: "16x14x8", kits: 1, holes: 3 },
    { nombre: "front", exterior: true, dimensiones: null, kits: null, holes: null },
  ],
  tarps: [{ cantidad: 1, medidas: "40x60" }],
  diasIndicados: null,
  items: [{ id: "drywall", valor: "6x3", zona: null }],
  itemsNoReconocidos: [],
  lecturasInventadas: [
    { textoOriginal: "inventa 2", cantidad: 2, zona: "Bedroom", exterior: false, ambigua: false },
  ],
  dudas: [],
};

describe("EsquemaCasoExtraido", () => {
  it("acepta un caso completo", () => {
    expect(EsquemaCasoExtraido.parse(casoValido)).toEqual(casoValido);
  });

  it("acepta campos ausentes como null (R6)", () => {
    const r = EsquemaCasoExtraido.safeParse({
      ...casoValido,
      claimNumber: null,
      fechaTrabajo: null,
      tipoClaim: null,
    });
    expect(r.success).toBe(true);
  });

  it("rechaza fechas que no estén en formato ISO", () => {
    const r = EsquemaCasoExtraido.safeParse({ ...casoValido, fechaPerdida: "10/01/2026" });
    expect(r.success).toBe(false);
  });

  it("rechaza ítems fuera del catálogo", () => {
    const r = EsquemaCasoExtraido.safeParse({
      ...casoValido,
      items: [{ id: "ozono", valor: "x", zona: null }],
    });
    expect(r.success).toBe(false);
  });
});

describe("EsquemaLecturaFoto", () => {
  it("acepta una foto sin lectura", () => {
    const r = EsquemaLecturaFoto.safeParse({
      tieneLectura: false, rh: null, tempF: null, confianza: "alta", motivo: "No hay medidor",
    });
    expect(r.success).toBe(true);
  });
});

describe("compatibilidad con salidas estructuradas del SDK", () => {
  it.each([
    ["CasoExtraido", EsquemaCasoExtraido],
    ["LecturaFoto", EsquemaLecturaFoto],
  ])("%s se convierte en un formato de salida válido", (_nombre, esquema) => {
    const formato = zodOutputFormat(esquema);
    expect(formato.type).toBe("json_schema");
    expect(formato.schema).toBeTypeOf("object");
  });
});
