import { describe, expect, it } from "vitest";
import type { CasoExtraido, LecturaFoto } from "../../src/dominio/esquemas.js";
import { activaEscalada, compararCaso, compararFoto } from "../../src/evaluacion/comparar.js";

const base: CasoExtraido = {
  tipoCaso: "REMEDIACION", titulares: ["ANA PEREZ"], direccion: "100 MAIN ST, ORLANDO, FL 32801", ciudad: "ORLANDO",
  telefonos: ["(407) 555-0100"], correos: ["ana@example.com"], aseguradora: "EJEMPLO INSURANCE", poliza: "P-1",
  claimNumber: "123", fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" },
  fechaPerdida: "2026-10-01", tipoClaim: { valor: "Water leak", explicito: false, justificacion: "agua" },
  zonas: [{ nombre: "Bedroom", exterior: false, dimensiones: "16x14x8", kits: 1, holes: 2 }],
  tarps: [{ cantidad: 1, medidas: "40x60" }], diasIndicados: null,
  items: [{ id: "afd", valor: "2", zona: null }], itemsNoReconocidos: [], lecturasInventadas: [], dudas: [],
};

describe("compararCaso", () => {
  it("normaliza mayúsculas, espacios, teléfonos y medidas; ignora los textos libres", () => {
    const obtenido: CasoExtraido = {
      ...base,
      titulares: ["Ana  Perez"], telefonos: ["+1 407.555.0100"], direccion: "100 MAIN ST ORLANDO, FL 32801",
      items: [{ id: "afd", valor: "2", zona: "Bedroom" }], correos: ["ANA@example.com "],
      fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "otra cita" },
      tipoClaim: { valor: "WATER LEAK", explicito: true, justificacion: "otra" },
      zonas: [{ nombre: "bedroom", exterior: false, dimensiones: "16 x 14 x 8", kits: 1, holes: 2 }],
      dudas: ["una duda"],
    };
    expect(compararCaso(base, obtenido)).toEqual([]);
  });

  it("sin año indicado, solo cuentan mes y día", () => {
    const e = { ...base, fechaTrabajo: { fecha: "2000-11-21", anioIndicado: false, evidencia: "" } };
    const o = { ...base, fechaTrabajo: { fecha: "2026-11-21", anioIndicado: false, evidencia: "" } };
    expect(compararCaso(e, o)).toEqual([]);
  });

  it("listas sin orden en zonas e ítems; con orden en titulares", () => {
    const dos = { ...base, zonas: [...base.zonas, { nombre: "front", exterior: true, dimensiones: null, kits: null, holes: null }] };
    expect(compararCaso(dos, { ...dos, zonas: [...dos.zonas].reverse() })).toEqual([]);
    const titulares = { ...base, titulares: ["ANA PEREZ", "LUIS GOMEZ"] };
    expect(compararCaso(titulares, { ...titulares, titulares: ["LUIS GOMEZ", "ANA PEREZ"] }).map((f) => f.campo)).toEqual(["titulares"]);
  });

  it("detecta cada campo distinto", () => {
    const o: CasoExtraido = { ...base, claimNumber: "Pendiente", items: [{ id: "afd", valor: "3", zona: null }], tipoClaim: null };
    expect(compararCaso(base, o).map((f) => f.campo)).toEqual(["claimNumber", "tipoClaim", "items"]);
  });
});

describe("activaEscalada", () => {
  it("dudas, ítems no reconocidos o peticiones ambiguas", () => {
    expect(activaEscalada(base)).toBe(false);
    expect(activaEscalada({ ...base, dudas: ["x"] })).toBe(true);
    expect(activaEscalada({ ...base, itemsNoReconocidos: ["x"] })).toBe(true);
    expect(activaEscalada({ ...base, lecturasInventadas: [{ textoOriginal: "", cantidad: 2, zona: null, exterior: null, ambigua: true }] })).toBe(true);
  });
});

describe("compararFoto", () => {
  const leida = (rh: number, tempF: number, confianza: LecturaFoto["confianza"] = "alta"): LecturaFoto =>
    ({ tieneLectura: true, rh, tempF, confianza, motivo: null });
  const sin: LecturaFoto = { tieneLectura: false, rh: null, tempF: null, confianza: "alta", motivo: "x" };

  it("acierto exacto con 2 decimales", () => {
    expect(compararFoto(leida(55.86, 66.95), leida(55.86, 66.95))).toBe("acierto");
    expect(compararFoto(leida(32, 90.12), leida(32.0, 90.12))).toBe("acierto");
    expect(compararFoto(leida(93.97, 70), leida(93.87, 70))).toBe("fallo");
  });

  it("foto dudosa: vale cualquier lectura avisada con confianza baja; sin aviso y distinta es fallo", () => {
    const dudosa = leida(86.93, 70.72, "baja");
    expect(compararFoto(dudosa, leida(86.98, 70.71, "baja"))).toBe("acierto");
    expect(compararFoto(dudosa, leida(86.93, 70.72))).toBe("acierto");
    expect(compararFoto(dudosa, leida(86.98, 70.71, "media"))).toBe("acierto");
    expect(compararFoto(dudosa, leida(86.98, 70.71))).toBe("fallo");
  });

  it("foto clara leída mal pero avisada: avisada (no es acierto)", () => {
    expect(compararFoto(leida(73.05, 75.72), leida(73.06, 75.72, "baja"))).toBe("avisada");
  });

  it("falsos positivos y negativos", () => {
    expect(compararFoto(sin, leida(50, 70))).toBe("falso_positivo");
    expect(compararFoto(sin, sin)).toBe("acierto");
    expect(compararFoto(leida(50, 70), sin)).toBe("falso_negativo");
    expect(compararFoto(leida(50, 70), null)).toBe("falso_negativo");
  });
});
