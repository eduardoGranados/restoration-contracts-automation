import { describe, expect, it } from "vitest";
import { anioDeLinea, formularioDe, leerContratoFirmado, nombraEmpresa } from "../../src/pdf/contrato-firmado.js";
import { contratoSintetico, EMPRESA_A, EMPRESA_B, pdfSintetico } from "../ayudas/pdf.js";

describe("contrato firmado (C0, C8)", () => {
  it.each([
    ["Dated this____day of____, 2026, in____, Florida", 2026],
    ["Dated this day of , 2025, in , Florida", 2025],
    ["Dated this day of , in , Florida", null],
  ])("lee el año impreso de «%s»", (linea, anio) => {
    expect(anioDeLinea(linea)).toBe(anio);
  });

  it("reconoce el formulario y lee el año impreso", async () => {
    expect(await leerContratoFirmado(await contratoSintetico("2025"), EMPRESA_B)).toEqual({ contrato: { formulario: "MITIGACION", anioImpreso: 2025, segundaFirma: [false, false] }, avisos: [] });
  });

  it("C10: el nombre de la empresa se busca sin distinguir mayúsculas ni espacios", () => {
    expect(nombraEmpresa("…by EMPRESA B MOLD LLC and…", "Empresa B Mold")).toBe(true);
    expect(nombraEmpresa("EMPRESAB  MOLD\nLLC", "empresa b mold llc")).toBe(true); // el PDF parte o junta palabras
    expect(nombraEmpresa("EMPRESA A RESTAURACION LLC", "EMPRESA B MOLD")).toBe(false);
    expect(nombraEmpresa("Q&A (MOLD) GROUP, LLC.", "Q&A (MOLD) GROUP, LLC.")).toBe(true); // caracteres especiales literales
    expect(nombraEmpresa("cualquier texto", "   ")).toBe(false);
  });

  it("C10: reconoce el contrato de MOLD por la empresa de la pág. 1", async () => {
    expect(await leerContratoFirmado(await contratoSintetico("2026", EMPRESA_B), EMPRESA_B))
      .toEqual({ contrato: { formulario: "MOLD", anioImpreso: 2026, segundaFirma: [false, false] }, avisos: [] });
    expect(formularioDe(`Client/Insured:\n${EMPRESA_B} and Client named above`, 8, EMPRESA_B)).toBe("MOLD");
    expect(formularioDe(`${EMPRESA_A} and Client`, 8, EMPRESA_B)).toBe("MITIGACION");
  });

  it("C11: el contrato de la empresa A de 9 páginas es el de remediación", async () => {
    expect(await leerContratoFirmado(await contratoSintetico("2026", undefined, 9), EMPRESA_B))
      .toEqual({ contrato: { formulario: "REMEDIACION", anioImpreso: 2026, segundaFirma: [false, false] }, avisos: [] });
    // Un contrato de MOLD con 9 páginas no es ninguno de los formularios conocidos.
    const r = await leerContratoFirmado(await contratoSintetico("2026", EMPRESA_B, 9), EMPRESA_B);
    expect(r.contrato).toBeNull();
    expect(r.avisos.map((a) => a.codigo)).toEqual(["C0_CONTRATO_NO_RECONOCIDO"]);
  });

  it("rechaza un PDF que no es el contrato", async () => {
    const r = await leerContratoFirmado(await pdfSintetico(1), EMPRESA_B);
    expect(r.contrato).toBeNull();
    expect(r.avisos.map((a) => a.codigo)).toEqual(["C0_CONTRATO_NO_RECONOCIDO"]);
    const sinCampos = await leerContratoFirmado(await pdfSintetico(8), EMPRESA_B);
    expect(sinCampos.contrato).toBeNull();
  });

  it("rechaza bytes que no son un PDF", async () => {
    const r = await leerContratoFirmado(new TextEncoder().encode("no es un pdf"), EMPRESA_B);
    expect(r.avisos.map((a) => a.codigo)).toEqual(["C0_CONTRATO_NO_RECONOCIDO"]);
  });
});
