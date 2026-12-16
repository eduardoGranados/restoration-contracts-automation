import { describe, expect, it } from "vitest";
import { abreviaturasUnicas, archivoContrato, archivoHoja, archivoHojaMold, archivoTemperaturas } from "../../src/reglas/archivos.js";
import { dewPointF } from "../../src/reglas/dewpoint.js";
import { diaOrdinal, formatoUS, mesIngles, resolverFechaInicial, sumarDias } from "../../src/reglas/fechas.js";
import { redondear } from "../../src/reglas/numeros.js";
import {
  acortar,
  abreviarZona, claveZona, formatoTitulo, ft2DeMedidas, limpiarParaArchivo, nombreCliente, parseDimensiones,
} from "../../src/reglas/texto.js";

describe("R5 · Dew Point (Magnus)", () => {
  it("coincide con el ejemplo documentado", () => {
    expect(dewPointF(66.95, 55.86)).toBe(50.7);
  });

  it("con RH 100 % el Dew Point es la propia temperatura", () => {
    expect(dewPointF(70, 100)).toBe(70);
  });

  it("rechaza RH fuera de (0, 100]", () => {
    expect(() => dewPointF(70, 0)).toThrow(RangeError);
    expect(() => dewPointF(70, 101)).toThrow(RangeError);
  });

  it("redondea a 1 decimal", () => {
    const v = dewPointF(80.12, 43.21);
    expect(redondear(v, 1)).toBe(v);
  });
});

describe("Fechas (R2, F1, C4)", () => {
  it("suma días cruzando meses, años y bisiestos", () => {
    expect(sumarDias("2026-11-28", 3)).toBe("2026-12-01");
    expect(sumarDias("2026-12-30", 2)).toBe("2027-01-01");
    expect(sumarDias("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("formatea MM/DD/YYYY", () => {
    expect(formatoUS("2026-11-05")).toBe("11/05/2026");
  });

  it.each([
    [1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [11, "11th"], [12, "12th"],
    [13, "13th"], [20, "20th"], [21, "21st"], [22, "22nd"], [23, "23rd"], [31, "31st"],
  ])("día %i → %s", (dia, esperado) => {
    expect(diaOrdinal(`2026-01-${String(dia).padStart(2, "0")}`)).toBe(esperado);
  });

  it("mes en inglés", () => {
    expect(mesIngles("2026-11-20")).toBe("November");
  });

  describe("F1 · fecha inicial", () => {
    it("sin fecha de trabajo → null, sin aviso (decide el motor)", () => {
      expect(resolverFechaInicial(null, 2026)).toEqual({ fecha: null, avisos: [] });
    });

    it("con año → la fecha tal cual", () => {
      const r = resolverFechaInicial({ fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" }, 2026);
      expect(r).toEqual({ fecha: "2026-11-20", avisos: [] });
    });

    it("sin año → año en curso y aviso informativo", () => {
      const r = resolverFechaInicial({ fecha: "2020-03-15", anioIndicado: false, evidencia: "15 de marzo" }, 2026);
      expect(r.fecha).toBe("2026-03-15");
      expect(r.avisos.map((a) => a.codigo)).toEqual(["F1_ANIO_SUPUESTO"]);
    });

    it("fecha imposible → null y aviso de error", () => {
      const r = resolverFechaInicial({ fecha: "2026-02-30", anioIndicado: true, evidencia: "30 feb" }, 2026);
      expect(r.fecha).toBeNull();
      expect(r.avisos.map((a) => a.codigo)).toEqual(["F1_FECHA_NO_VALIDA"]);
    });

    it("29 de febrero sin año en un año no bisiesto → no válida", () => {
      const r = resolverFechaInicial({ fecha: "2028-02-29", anioIndicado: false, evidencia: "29 feb" }, 2026);
      expect(r.fecha).toBeNull();
    });
  });
});

describe("Textos (R8, C6, H4, H6, docs/02)", () => {
  it("R8: une los titulares con & y limpia espacios", () => {
    expect(nombreCliente(["ANA  PEREZ ", "LUIS GOMEZ"])).toBe("ANA PEREZ & LUIS GOMEZ");
    expect(nombreCliente(["ANA PEREZ"])).toBe("ANA PEREZ");
    expect(nombreCliente([" ", ""])).toBe("");
  });

  it("empareja zonas sin distinguir mayúsculas ni espacios", () => {
    expect(claveZona("  Living   Room ")).toBe(claveZona("living room"));
  });

  it.each([
    ["Bedroom", "BR"], ["living room", "LR"], ["Kitchen", "KIT"], ["BATHROOM", "BA"], ["garage", "GAR"],
    ["Master Bedroom", "MB"], ["Laundry", "LAUNDRY"],
  ])("abrevia %s → %s", (zona, esperado) => {
    expect(abreviarZona(zona)).toBe(esperado);
  });

  it("abreviaturas repetidas → nombre completo", () => {
    expect(abreviaturasUnicas(["Master Bedroom", "Main Bath", "Kitchen"], abreviarZona))
      .toEqual(["MASTER BEDROOM", "MAIN BATH", "KIT"]);
  });

  it("C6: formato título", () => {
    expect(formatoTitulo("ST PETERSBURG")).toBe("St Petersburg");
    expect(formatoTitulo("winter-park")).toBe("Winter-Park");
  });

  it("quita caracteres no válidos en nombres de archivo", () => {
    expect(limpiarParaArchivo('ANA/PEREZ: "X"')).toBe("ANAPEREZ X");
  });

  it.each([
    ["16x14x8", { area: "16x14", altura: "8" }],
    ["16 X 14 x 8", { area: "16x14", altura: "8" }],
    ["12.5x10x8", { area: "12.5x10", altura: "8" }],
    ["16'x14'x8'", { area: "16x14", altura: "8" }],
    ["16x14", { area: "16x14", altura: "" }],
    ["grande", null],
  ])("H6: dimensiones %s", (texto, esperado) => {
    expect(parseDimensiones(texto)).toEqual(esperado);
  });

  it("H4: FT2 = largo × ancho", () => {
    expect(ft2DeMedidas("40x60")).toBe(2400);
    expect(ft2DeMedidas("60 X 40")).toBe(2400);
    expect(ft2DeMedidas("40")).toBeNull();
  });
});

describe("Nombres de archivo (docs/02)", () => {
  const c = "ANA PEREZ & LUIS GOMEZ";
  it("siguen los patrones acordados", () => {
    expect(archivoHoja(c)).toBe("HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(archivoHoja(c, "BR")).toBe("HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ - BR.pdf");
    expect(archivoHojaMold(c)).toBe("HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(archivoTemperaturas(c, null)).toBe("PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(archivoTemperaturas(c, 2)).toBe("PLANTILLA TEMPERATURAS 2- ANA PEREZ & LUIS GOMEZ.pdf");
    expect(archivoContrato(c)).toBe("CONTRATO MITIGACION - ANA PEREZ & LUIS GOMEZ.pdf");
  });

  it("sin cliente → SIN NOMBRE", () => {
    expect(archivoHoja("")).toBe("HOJA DE TRABAJO - SIN NOMBRE.pdf");
  });
});

describe("acortar (textos de Claude en los avisos)", () => {
  it("quita el punto final, une espacios y recorta con «…»", () => {
    expect(acortar("  °F,  primer dígito: 8 o 9.  ", 50)).toBe("°F, primer dígito: 8 o 9");
    expect(acortar("abcdefghij", 6)).toBe("abcde…");
    expect(acortar("", 10)).toBe("");
  });
});
