import { describe, expect, it } from "vitest";
import { camposHoja, type DatosHoja } from "../../src/reglas/hoja.js";

describe("HOJA DE TRABAJO", () => {
  const base: DatosHoja = {
    cliente: "ANA PEREZ & LUIS GOMEZ", tipoClaim: "Water leak",
    tecnicos: { principal: "TECNICO UNO", ayudante: "TECNICO DOS" },
    zona: "Bedroom", dimensiones: "16x14x8", kits: 1, holes: 3, items: [], tarps: [], dias: 6,
  };

  it("H1/H3/H5/H6: cabecera, kit, DIAS, drill holes y dimensiones", () => {
    const { campos, avisos } = camposHoja(base);
    expect(avisos).toEqual([]);
    expect(campos).toEqual({
      cliente: "ANA PEREZ & LUIS GOMEZ", tipoClaim: "Water leak",
      tecnicoPrincipal: "TECNICO UNO", tecnicoAyudante: "TECNICO DOS",
      zona: "Bedroom", area: "16x14", altura: "8",
      "item.air_mover.unit": "1", "item.air_mover.dias": "6",
      "item.injector.unit": "1", "item.injector.dias": "6",
      "item.dehumidifier.unit": "1", "item.dehumidifier.dias": "6",
      "item.afd.unit": "1", "item.afd.dias": "6",
      "item.drill_holes": "3",
    });
  });

  it("H3: N kits → N de cada equipo; sin DIAS (Z2) → vacío", () => {
    const { campos } = camposHoja({ ...base, kits: 2, dias: null });
    expect(campos["item.dehumidifier.unit"]).toBe("2");
    expect(campos["item.dehumidifier.dias"]).toBe("");
  });

  it("H4: tarp en Blue, medidas tal cual, FT2 y total", () => {
    const { campos } = camposHoja({ ...base, tarps: [{ cantidad: 1, medidas: "60x40" }] });
    expect(campos).toMatchObject({
      "tarp.1.cantidad": "1", "tarp.1.color": "Blue", "tarp.1.medidas": "60x40",
      "tarp.1.ft2": "2400", "tarp.1.total": "2400",
    });
  });

  it("H4: más de 2 tarps o medidas sin formato → aviso", () => {
    const tarps = [1, 2, 3].map(() => ({ cantidad: 1, medidas: "grande" }));
    const { campos, avisos } = camposHoja({ ...base, tarps });
    expect(campos["tarp.3.medidas"]).toBeUndefined();
    expect(campos["tarp.1.ft2"]).toBe("");
    expect(avisos.map((a) => a.codigo)).toEqual(["H4_DEMASIADOS_TARPS", "H4_MEDIDAS_NO_VALIDAS", "H4_MEDIDAS_NO_VALIDAS"]);
  });

  it("H6: dimensiones sin formato → vacías y aviso", () => {
    const { campos, avisos } = camposHoja({ ...base, dimensiones: "habitación grande" });
    expect([campos.area, campos.altura]).toEqual(["", ""]);
    expect(avisos.map((a) => a.codigo)).toEqual(["H6_DIMENSIONES_NO_VALIDAS"]);
  });

  it("H7: notación x / valor y equipos sueltos con DIAS", () => {
    const { campos } = camposHoja({
      ...base, zona: "", dimensiones: null, kits: null, holes: null, dias: 6,
      items: [
        { id: "dehumidifier", valor: "1", zona: null },
        { id: "afd", valor: "2", zona: null },
        { id: "drywall", valor: "6x3", zona: null },
        { id: "am_walls", valor: "x", zona: null },
      ],
    });
    expect(campos).toMatchObject({
      "item.dehumidifier.unit": "1", "item.dehumidifier.dias": "6",
      "item.afd.unit": "2", "item.afd.dias": "6",
      "item.drywall": "6x3", "item.am_walls": "x",
    });
    expect(campos["item.air_mover.unit"]).toBeUndefined();
  });

  it("H3: equipos del kit + equipos sueltos → se suman las unidades y se avisa", () => {
    const { campos, avisos } = camposHoja({
      ...base,
      items: [
        { id: "dehumidifier", valor: "2", zona: null },
        { id: "dehumidifier", valor: "1", zona: null },
        { id: "hidroxyl", valor: "1", zona: null },
      ],
    });
    expect(campos["item.dehumidifier.unit"]).toBe("4");
    expect(campos["item.dehumidifier.dias"]).toBe("6");
    expect(campos["item.air_mover.unit"]).toBe("1");
    expect(campos["item.hidroxyl.unit"]).toBe("1");
    expect(avisos.map((a) => a.codigo)).toEqual(["H3_EQUIPOS_SUMADOS", "H3_EQUIPOS_SUMADOS"]);
    expect(avisos[1]?.mensaje).toBe("«dehumidifier» (Bedroom): se sumaron 1 kit + el texto (3) y el texto (1) = 4.");
  });

  it("equipos con un valor no numérico → no se suman; manda el primero y se avisa", () => {
    const { campos, avisos } = camposHoja({ ...base, items: [{ id: "afd", valor: "x", zona: null }] });
    expect(campos["item.afd.unit"]).toBe("1");
    expect(avisos.map((a) => a.codigo)).toEqual(["HOJA_ITEM_CONFLICTO"]);
  });

  it("fuera de EQUIPOS, dos valores distintos → manda el primero y avisa", () => {
    const { campos, avisos } = camposHoja({ ...base, items: [{ id: "drill_holes", valor: "5", zona: null }] });
    expect(campos["item.drill_holes"]).toBe("3");
    expect(avisos.map((a) => a.codigo)).toEqual(["HOJA_ITEM_CONFLICTO"]);
  });

  it("el mismo valor repetido no genera aviso", () => {
    const { avisos } = camposHoja({ ...base, items: [{ id: "drill_holes", valor: "3", zona: null }] });
    expect(avisos).toEqual([]);
  });
});
