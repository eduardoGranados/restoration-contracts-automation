import { describe, expect, it } from "vitest";
import type { Lectura } from "../../src/dominio/tipos.js";
import { dewPointF } from "../../src/reglas/dewpoint.js";
import { documentosTemperaturas, filasDeTabla, numeroDeFilas } from "../../src/reglas/temperaturas.js";

const lectura = (tempF: number, rh: number, exterior = false, origen: Lectura["origen"] = "foto"): Lectura => ({
  zona: exterior ? "front" : "Bedroom", exterior, rh, tempF, dewPointF: dewPointF(tempF, rh), origen,
});

describe("TEMPERATURAS", () => {
  it("R3: filas = min(6, interiores, exteriores)", () => {
    expect(numeroDeFilas(4, 9)).toBe(4);
    expect(numeroDeFilas(9, 9)).toBe(6);
    expect(numeroDeFilas(5, 3)).toBe(3);
    expect(numeroDeFilas(5, 0)).toBe(0);
  });

  it("R1 + R2 + R3: toma las de menor temperatura, ordenadas, con fechas consecutivas", () => {
    const int = [lectura(75, 40), lectura(70, 50), lectura(72, 45)];
    const ext = [lectura(90, 60, true), lectura(80, 70, true), lectura(85, 65, true), lectura(78, 72, true)];
    const filas = filasDeTabla(int, ext, "2026-11-30");
    expect(filas.map((f) => [f.fecha, f.exterior.tempF, f.interior.tempF])).toEqual([
      ["2026-11-30", 78, 70],
      ["2026-12-01", 80, 72],
      ["2026-12-02", 85, 75],
    ]);
  });

  it("R7: 3 zonas → 2 documentos numerados; el exterior se repite en todas las tablas", () => {
    const ext = [lectura(80, 70, true), lectura(81, 69, true)];
    const tablas = ["Bedroom", "Kitchen", "Garage"].map((zona) => ({
      zona, filas: filasDeTabla([lectura(70, 50), lectura(71, 49)], ext, "2026-11-20"),
    }));
    const { documentos } = documentosTemperaturas({ cliente: "ANA PEREZ", claim: "123", direccion: "1 MAIN ST", tablas });
    expect(documentos.map((d) => d.nombreArchivo)).toEqual([
      "PLANTILLA TEMPERATURAS 1- ANA PEREZ.pdf",
      "PLANTILLA TEMPERATURAS 2- ANA PEREZ.pdf",
    ]);
    const [d1, d2] = documentos;
    expect(d1?.campos).toMatchObject({ zona1: "Bedroom", zona2: "Kitchen", "t2.f1.ext.temp": "80.00" });
    expect(d2?.campos).toMatchObject({ zona1: "Garage", zona2: "" });
    expect(d2?.campos["t2.f1.fecha"]).toBeUndefined();
  });

  it("formatea cabecera y filas (2 decimales; Dew Point con 1)", () => {
    const tablas = [{ zona: "Bedroom", filas: filasDeTabla([lectura(66.95, 55.86)], [lectura(80.1, 70, true)], "2026-11-20") }];
    const [doc] = documentosTemperaturas({ cliente: "ANA PEREZ", claim: "", direccion: "1 MAIN ST", tablas }).documentos;
    expect(doc?.nombreArchivo).toBe("PLANTILLA TEMPERATURAS - ANA PEREZ.pdf");
    expect(doc?.campos).toEqual({
      cliente: "ANA PEREZ", claim: "", direccion: "1 MAIN ST", zona1: "Bedroom", zona2: "",
      "t1.f1.fecha": "11/20/2026",
      "t1.f1.ext.temp": "80.10", "t1.f1.ext.rh": "70.00", "t1.f1.ext.dew": dewPointF(80.1, 70).toFixed(1),
      "t1.f1.int.temp": "66.95", "t1.f1.int.rh": "55.86", "t1.f1.int.dew": "50.7",
    });
  });

  it("R4.8: el resumen indica qué filas son inventadas", () => {
    const int = [lectura(70, 50), lectura(72, 48), lectura(74, 46, false, "inventada")];
    const ext = [lectura(80, 70, true), lectura(81, 70, true), lectura(82, 70, true)];
    const { avisos } = documentosTemperaturas({
      cliente: "ANA PEREZ", claim: "", direccion: "",
      tablas: [{ zona: "Bedroom", filas: filasDeTabla(int, ext, "2026-11-20") }],
    });
    expect(avisos).toEqual([expect.objectContaining({
      codigo: "R4_FILAS_INVENTADAS",
      mensaje: "TEMPERATURAS, tabla 1 (Bedroom): fila 3 con lecturas inventadas.",
    })]);
  });
});
