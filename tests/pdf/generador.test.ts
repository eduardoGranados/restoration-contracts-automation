import { describe, expect, it } from "vitest";
import { ErrorDePlantilla } from "../../src/pdf/escribir.js";
import { generarPdfs } from "../../src/pdf/generador.js";
import { pdfSintetico, textosDePdf as textos } from "../ayudas/pdf.js";

describe("generarPdfs", () => {
  const plantillas = async () => ({ hojaDeTrabajo: await pdfSintetico(2), temperaturas: await pdfSintetico(1) });

  it("rellena cada documento sobre su base y conserva el nombre de archivo", async () => {
    const contrato = await pdfSintetico(8);
    const { archivos, avisos } = await generarPdfs([
      { plantilla: "HOJA_DE_TRABAJO", nombreArchivo: "HOJA.pdf", campos: { cliente: "ANA PEREZ", "item.afd.unit": "1" } },
      { plantilla: "TEMPERATURAS", nombreArchivo: "TEMP.pdf", campos: { "t1.f1.ext.temp": "75.92" } },
      { plantilla: "CONTRATO", nombreArchivo: "CONTRATO.pdf", campos: { nombre1: "ANA PEREZ" } },
    ], await plantillas(), contrato);
    expect(avisos).toEqual([]);
    expect(archivos.map((a) => a.nombre)).toEqual(["HOJA.pdf", "TEMP.pdf", "CONTRATO.pdf"]);
    const enContrato = await textos(archivos[2]?.bytes ?? new Uint8Array());
    expect(enContrato.map((e) => [e.pagina, e.texto])).toEqual([[4, "ANA PEREZ"], [8, "ANA PEREZ"]]);
  });

  it("C0: nunca genera un CONTRATO sin el contrato firmado del caso", async () => {
    await expect(generarPdfs([{ plantilla: "CONTRATO", nombreArchivo: "C.pdf", campos: {} }], await plantillas(), null))
      .rejects.toThrow(ErrorDePlantilla);
    for (const plantilla of ["CONTRATO_REMEDIACION", "CONTRATO_MOLD"] as const) {
      await expect(generarPdfs([{ plantilla, nombreArchivo: "C.pdf", campos: {} }], await plantillas(), null))
        .rejects.toThrow(ErrorDePlantilla);
    }
  });
});
