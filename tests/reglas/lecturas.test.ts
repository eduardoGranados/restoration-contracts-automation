import { describe, expect, it } from "vitest";
import type { LecturaFoto } from "../../src/dominio/esquemas.js";
import type { Lectura } from "../../src/dominio/tipos.js";
import { dewPointF } from "../../src/reglas/dewpoint.js";
import { DUDA_SIN_MOTIVO, inventarLecturas, ordenarPorTemperatura, validarFotos, type FotoLeida } from "../../src/reglas/lecturas.js";

const leida = (rh: number, tempF: number, confianza: LecturaFoto["confianza"] = "alta"): LecturaFoto =>
  ({ tieneLectura: true, rh, tempF, confianza, motivo: null });
const sinLectura: LecturaFoto = { tieneLectura: false, rh: null, tempF: null, confianza: "alta", motivo: "sin medidor" };
const esFront = (z: string) => z.toLowerCase() === "front";

const lectura = (tempF: number, rh: number, exterior = false): Lectura => ({
  zona: exterior ? "front" : "Bedroom", exterior, rh, tempF, dewPointF: dewPointF(tempF, rh), origen: "foto",
});

describe("validarFotos (docs/04)", () => {
  it("convierte las fotos válidas en lecturas con Dew Point y marca el exterior", () => {
    const fotos: FotoLeida[] = [
      { id: "f1", zona: "Bedroom", lectura: leida(55.86, 66.95) },
      { id: "f2", zona: "front", lectura: leida(70, 80) },
    ];
    const { lecturas, avisos } = validarFotos(fotos, esFront);
    expect(avisos).toEqual([]);
    expect(lecturas).toEqual([
      { zona: "Bedroom", exterior: false, rh: 55.86, tempF: 66.95, dewPointF: 50.7, origen: "foto", foto: "f1" },
      expect.objectContaining({ zona: "front", exterior: true, foto: "f2" }),
    ]);
  });

  it("descarta las fotos sin lectura y lo resume por zona", () => {
    const fotos: FotoLeida[] = [
      { id: "a", zona: "garage", lectura: sinLectura },
      { id: "b", zona: "Garage", lectura: sinLectura },
      { id: "c", zona: "garage", lectura: leida(50, 70) },
    ];
    const { lecturas, avisos } = validarFotos(fotos, esFront);
    expect(lecturas).toHaveLength(1);
    expect(avisos).toEqual([expect.objectContaining({
      codigo: "FOTOS_DESCARTADAS", mensaje: "garage: 2 de 3 fotos descartadas (sin lectura válida).",
    })]);
  });

  it("descarta lecturas fuera de rango y fallos de lectura, y avisa", () => {
    const fotos: FotoLeida[] = [
      { id: "a", zona: "Bedroom", lectura: leida(120, 70) },
      { id: "b", zona: "Bedroom", lectura: leida(50, 19.51) }, // 79.57 leído como 19.51 (caso real).
      { id: "c", zona: "Bedroom", lectura: leida(0, 70) },
      { id: "d", zona: "Bedroom", lectura: null },
    ];
    const { lecturas, avisos } = validarFotos(fotos, esFront);
    expect(lecturas).toEqual([]);
    expect(avisos.map((a) => a.codigo)).toEqual([
      "FOTO_FUERA_DE_RANGO", "FOTO_FUERA_DE_RANGO", "FOTO_FUERA_DE_RANGO", "FOTO_ERROR_LECTURA", "FOTOS_DESCARTADAS",
    ]);
  });

  it("descarta duplicados exactos de la misma zona y avisa", () => {
    const fotos: FotoLeida[] = [
      { id: "a", zona: "Bedroom", lectura: leida(50, 70) },
      { id: "b", zona: "bedroom", lectura: leida(50, 70) },
      { id: "c", zona: "Kitchen", lectura: leida(50, 70) },
    ];
    const { lecturas, avisos } = validarFotos(fotos, esFront);
    expect(lecturas.map((l) => l.foto)).toEqual(["a", "c"]);
    expect(avisos.map((a) => a.codigo)).toEqual(["FOTO_DUPLICADA"]);
  });

  it.each(["baja", "media"] as const)("usa las lecturas de confianza %s y las marca con la duda", (confianza) => {
    const conMotivo = { ...leida(50, 70, confianza), motivo: "el 7 podría ser 1. " }; // Sin el punto final.
    const { lecturas, avisos } = validarFotos([
      { id: "a", zona: "Bedroom", lectura: conMotivo },
      { id: "b", zona: "Bedroom", lectura: leida(51, 71, confianza) },
      { id: "c", zona: "Bedroom", lectura: leida(52, 72) },
    ], esFront);
    expect(lecturas.map((l) => l.duda)).toEqual(["el 7 podría ser 1", DUDA_SIN_MOTIVO, undefined]);
    expect(avisos).toEqual([]); // El aviso se da donde se escribe (VALOR_DUDOSO).
  });
});

describe("R1 · orden", () => {
  it("ordena por temperatura ascendente conservando RH y Dew Point", () => {
    const orden = ordenarPorTemperatura([lectura(72, 50), lectura(68, 60), lectura(70, 55)]);
    expect(orden.map((l) => [l.tempF, l.rh])).toEqual([[68, 60], [70, 55], [72, 50]]);
  });
});

describe("R4 · lecturas inventadas", () => {
  it("una por encima de la máxima (paso medio) y el resto en el mayor hueco", () => {
    const reales = [lectura(66, 60), lectura(68, 58), lectura(70, 56), lectura(72, 54)];
    const r = inventarLecturas(reales, 2);
    expect(r?.pasoPorDefecto).toBe(false);
    // Encima: 72 + 2 = 74 °F, 54 − 2 = 52 %. Huecos iguales → el de menor temperatura (66–68).
    expect(r?.nuevas.map((l) => [l.tempF, l.rh, l.origen])).toEqual([[74, 52, "inventada"], [67, 59, "inventada"]]);
    expect(r?.nuevas[0]?.dewPointF).toBe(dewPointF(74, 52));
  });

  it("con saltos grandes no se dispara: tope +3 °F / −5 %RH y el resto dentro del rango", () => {
    // Forma del caso 01: el paso medio sería +8.75 °F y −13 %RH.
    const reales = [lectura(65.42, 70.22), lectura(66.95, 55.86), lectura(74.69, 40.41), lectura(91.68, 30.66)];
    const r = inventarLecturas(reales, 2);
    const [encima, enHueco] = r?.nuevas ?? [];
    expect([encima?.tempF, encima?.rh]).toEqual([94.68, 25.66]);
    expect(enHueco?.tempF).toBeCloseTo(83.19, 1);
    expect(enHueco?.rh).toBeCloseTo(35.54, 1);
  });

  it("varias en huecos: cada una parte el mayor hueco que queda", () => {
    const r = inventarLecturas([lectura(60, 60), lectura(80, 40)], 3);
    expect(r?.nuevas.map((l) => l.tempF)).toEqual([83, 70, 65]);
  });

  it("es determinista", () => {
    const reales = [lectura(66.31, 61.2), lectura(69.07, 57.9), lectura(70.55, 55.43)];
    expect(inventarLecturas(reales, 3)).toEqual(inventarLecturas([...reales].reverse(), 3));
  });

  it("con 1 lectura real usa el paso por defecto: interior +3 °F y −5 % RH", () => {
    const r = inventarLecturas([lectura(70, 50)], 2);
    expect(r?.pasoPorDefecto).toBe(true);
    expect(r?.nuevas.map((l) => [l.tempF, l.rh])).toEqual([[73, 45], [76, 40]]);
  });

  it("con 1 lectura real exterior: +3 °F y RH sin cambio", () => {
    const r = inventarLecturas([lectura(80, 70, true)], 2);
    expect(r?.nuevas.map((l) => [l.tempF, l.rh, l.exterior])).toEqual([[83, 70, true], [86, 70, true]]);
  });

  it("limita la RH a 20–100 %", () => {
    const r = inventarLecturas([lectura(70, 30), lectura(72, 22)], 1);
    expect(r?.nuevas.map((l) => l.rh)).toEqual([20]);
  });

  it("redondea a 2 decimales", () => {
    const r = inventarLecturas([lectura(66.01, 60), lectura(67.04, 59.97)], 1);
    expect(r?.nuevas[0]?.tempF).toBe(68.07);
    expect(r?.nuevas[0]?.rh).toBe(59.94);
  });

  it("sin lecturas reales no inventa nada (Z2)", () => {
    expect(inventarLecturas([], 2)).toBeNull();
  });
});

describe("rango de temperatura (32–115 °F)", () => {
  it("las inventadas no pasan de 115 °F", () => {
    const r = inventarLecturas([lectura(114, 40)], 2);
    expect(r?.nuevas.map((l) => l.tempF)).toEqual([115, 115]);
  });

  it("acepta los extremos del rango", () => {
    const { lecturas } = validarFotos([
      { id: "a", zona: "Bedroom", lectura: leida(50, 32) },
      { id: "b", zona: "Bedroom", lectura: leida(50, 115) },
      { id: "c", zona: "Bedroom", lectura: leida(50, 31.99) },
    ], esFront);
    expect(lecturas.map((l) => l.foto)).toEqual(["a", "b"]);
  });
});
