import { PDFDocument, rgb } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { leerContratoFirmado } from "../../src/pdf/contrato-firmado.js";
import { RAYAS_CONTRATO } from "../../src/pdf/mapa-contrato.js";
import type { FormularioContrato } from "../../src/reglas/contrato.js";
import { contratoSintetico, EMPRESA_A, EMPRESA_B } from "../ayudas/pdf.js";

describe("C12: detección de la firma del segundo titular", () => {
  /** Dibuja un garabato (firma ficticia) sobre la raya indicada de las páginas de firma elegidas. */
  async function firmar(bytes: Uint8Array, formulario: FormularioContrato, raya: "nombre1" | "nombre2", paginas: number[]) {
    const pdf = await PDFDocument.load(bytes);
    for (const [numero, rayas] of RAYAS_CONTRATO[formulario]) {
      const r = rayas[raya];
      if (!paginas.includes(numero) || !r) continue;
      const [x0, , y] = r;
      // La firma del titular de esta raya va debajo de ella, sobre su línea "(Signature)".
      const base = y - 75;
      pdf.getPage(numero - 1).drawSvgPath("M 0 0 C 20 -30 40 30 60 0 S 100 -25 120 5", {
        x: x0 + 20, y: base + 15, borderWidth: 1.5, borderColor: rgb(0.1, 0.1, 0.1),
      });
    }
    return new Uint8Array(await pdf.save());
  }
  const leer = async (bytes: Uint8Array) => (await leerContratoFirmado(bytes, EMPRESA_B)).contrato?.segundaFirma;

  it.each([
    ["MITIGACION", EMPRESA_A, 8],
    ["REMEDIACION", EMPRESA_A, 9],
    ["MOLD", EMPRESA_B, 8],
  ] as const)("%s: encuentra la segunda firma en cada página de firma", async (formulario, empresa, paginas) => {
    const base = await contratoSintetico("2026", empresa, paginas);
    const [p1, p2] = RAYAS_CONTRATO[formulario].map(([n]) => n);
    expect(await leer(base)).toEqual([false, false]);
    expect(await leer(await firmar(base, formulario, "nombre2", [p1 ?? 0, p2 ?? 0]))).toEqual([true, true]);
    expect(await leer(await firmar(base, formulario, "nombre2", [p2 ?? 0]))).toEqual([false, true]);
  });

  it("la primera firma no cuenta como segunda", async () => {
    const base = await contratoSintetico("2026");
    expect(await leer(await firmar(base, "MITIGACION", "nombre1", [4, 8]))).toEqual([false, false]);
  });
});
