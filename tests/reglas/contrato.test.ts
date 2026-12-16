import { describe, expect, it } from "vitest";
import type { CasoExtraido } from "../../src/dominio/esquemas.js";
import { camposContrato } from "../../src/reglas/contrato.js";

describe("CONTRATO", () => {
  const caso: CasoExtraido = {
    tipoCaso: "REMEDIACION",
    titulares: ["ANA PEREZ", "LUIS GOMEZ"],
    direccion: "100 MAIN ST, ST PETERSBURG, FL 33701",
    ciudad: "ST PETERSBURG",
    telefonos: ["(727) 555-0100", "(727) 555-0199"],
    correos: ["ana@example.com", "luis@example.com"],
    aseguradora: "EJEMPLO INSURANCE COMPANY",
    poliza: "POL123",
    claimNumber: "998877",
    fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" },
    fechaPerdida: "2026-10-01",
    tipoClaim: { valor: "Hurricane Ejemplo", explicito: true, justificacion: "Type of Loss" },
    zonas: [], tarps: [], diasIndicados: null, items: [], itemsNoReconocidos: [], lecturasInventadas: [], dudas: [],
  };
  const datos = {
    caso, cliente: "ANA PEREZ & LUIS GOMEZ", tipoClaim: "Hurricane Ejemplo", fechaInicial: "2026-11-20",
    contrato: { formulario: "MITIGACION" as const, anioImpreso: 2026, segundaFirma: [true, true] }, anioActual: 2026,
  };

  it("C1–C7: rellena todos los campos", () => {
    const { campos, avisos } = camposContrato(datos);
    expect(avisos).toEqual([]);
    expect(campos).toEqual({
      cliente: "ANA PEREZ & LUIS GOMEZ", poliza: "POL123", direccion: "100 MAIN ST, ST PETERSBURG, FL 33701",
      claim: "998877", aseguradora: "EJEMPLO INSURANCE COMPANY", danio: "Hurricane Ejemplo",
      fechaPerdida: "10/01/2026", dia: "20th", mes: "November", ciudad: "St Petersburg",
      nombre1: "ANA PEREZ", nombre2: "LUIS GOMEZ", nombresJuntos: "", telefono: "(727) 555-0100", correo: "ana@example.com",
    });
  });

  it.each([["WATER LEAK", "Water Leak"], ["hurricane milton", "Hurricane Milton"], ["Water leak", "Water Leak"]])(
    "C2: Damage caused by va capitalizado, nunca todo en mayúsculas («%s» → «%s»)", (tipoClaim, esperado) => {
    expect(camposContrato({ ...datos, tipoClaim }).campos.danio).toBe(esperado);
  });

  it("C5: un solo titular → segunda línea vacía", () => {
    const { campos } = camposContrato({ ...datos, caso: { ...caso, titulares: ["ANA PEREZ"] } });
    expect([campos.nombre1, campos.nombre2]).toEqual(["ANA PEREZ", ""]);
  });

  describe("C12: dos titulares y una sola firma", () => {
    const conFirmas = (segundaFirma: readonly boolean[] | null, titulares = ["ANA PEREZ", "LUIS GOMEZ"]) =>
      camposContrato({ ...datos, caso: { ...caso, titulares }, contrato: { ...datos.contrato, segundaFirma } });
    const nombres = (r: ReturnType<typeof camposContrato>) => [r.campos.nombre1, r.campos.nombre2, r.campos.nombresJuntos];
    const codigos = (r: ReturnType<typeof camposContrato>) => r.avisos.map((a) => a.codigo);

    it("sin la segunda firma en ninguna página → los dos nombres juntos en la primera línea, sin aviso", () => {
      const r = conFirmas([false, false]);
      expect(nombres(r)).toEqual(["", "", "ANA PEREZ & LUIS GOMEZ"]);
      expect(codigos(r)).toEqual([]);
    });

    it("con la segunda firma en las dos páginas → un nombre por línea (C5)", () => {
      expect(nombres(conFirmas([true, true]))).toEqual(["ANA PEREZ", "LUIS GOMEZ", ""]);
    });

    it("con la segunda firma en una sola página → un nombre por línea y aviso", () => {
      const r = conFirmas([true, false]);
      expect(nombres(r)).toEqual(["ANA PEREZ", "LUIS GOMEZ", ""]);
      expect(codigos(r)).toEqual(["C12_SEGUNDA_FIRMA_INCOMPLETA"]);
    });

    it("sin poder comprobar las firmas → un nombre por línea y aviso", () => {
      const r = conFirmas(null);
      expect(nombres(r)).toEqual(["ANA PEREZ", "LUIS GOMEZ", ""]);
      expect(codigos(r)).toEqual(["C12_FIRMAS_NO_COMPROBADAS"]);
    });

    it("con un solo titular no cambia nada ni avisa, se comprueben o no las firmas", () => {
      for (const f of [[false, false], [true, true], null]) {
        const r = conFirmas(f, ["ANA PEREZ"]);
        expect(nombres(r)).toEqual(["ANA PEREZ", "", ""]);
        expect(codigos(r)).toEqual([]);
      }
    });

    it("con 3 titulares y una sola firma → los 2 primeros juntos, con el aviso de C5", () => {
      const r = conFirmas([false, false], ["ANA PEREZ", "LUIS GOMEZ", "EVA RUIZ"]);
      expect(nombres(r)).toEqual(["", "", "ANA PEREZ & LUIS GOMEZ"]);
      expect(codigos(r)).toEqual(["C5_MAS_DE_DOS_TITULARES"]);
    });
  });

  it("C8: año impreso distinto del año en curso → aviso, sin modificarlo", () => {
    const { avisos } = camposContrato({ ...datos, contrato: { formulario: "MITIGACION", anioImpreso: 2025, segundaFirma: [true, true] } });
    expect(avisos.map((a) => a.codigo)).toEqual(["C8_ANIO_IMPRESO"]);
  });

  it("C4/C6: sin fecha ni ciudad → vacíos y avisos", () => {
    const { campos, avisos } = camposContrato({ ...datos, fechaInicial: null, caso: { ...caso, ciudad: null } });
    expect([campos.dia, campos.mes, campos.ciudad]).toEqual(["", "", ""]);
    expect(avisos.map((a) => a.codigo)).toEqual(["C4_SIN_FECHA", "C6_SIN_CIUDAD"]);
  });
});
