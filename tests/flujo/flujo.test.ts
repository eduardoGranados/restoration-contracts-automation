import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SYSTEM_EXTRACTOR, type CasoClaude } from "../../src/claude/extractor.js";
import type { ClienteClaude } from "../../src/claude/llamada.js";
import type { Foto } from "../../src/claude/medidor.js";
import type { LecturaFoto } from "../../src/dominio/esquemas.js";
import { leerCarpetaCaso } from "../../src/flujo/carpeta.js";
import { hayQueLeerFotos, procesarEntrada, zonasDeFotos, type DependenciasFlujo } from "../../src/flujo/procesar.js";
import { resumenAvisos } from "../../src/flujo/resumen.js";
import { clienteFalso, respuestaClaude } from "../ayudas/claude.js";
import { EMPRESA_B, pdfSintetico } from "../ayudas/pdf.js";

/** Datos ficticios. */
const casoClaude: CasoClaude = {
  tipoCaso: "REMEDIACION",
  titulares: ["ANA PEREZ"],
  direccion: "100 MAIN ST, ORLANDO, FL 32801",
  ciudad: "ORLANDO",
  telefonos: ["(407) 555-0100"],
  correos: ["ana@example.com"],
  aseguradora: "EJEMPLO INSURANCE COMPANY",
  poliza: "POL123",
  claimNumber: "998877",
  fechaTrabajo: { dia: 20, mes: 11, anio: 2026, evidencia: "Fecha: 11/20/2026" },
  fechaPerdida: "2026-10-01",
  tipoClaim: { valor: "Water leak", explicito: true, justificacion: "Water leak" },
  zonas: [
    { nombre: "Bedroom", exterior: false, dimensiones: "16x14x8", kits: 1, holes: 3 },
    { nombre: "front", exterior: true, dimensiones: null, kits: null, holes: null },
  ],
  tarps: [],
  diasIndicados: null,
  items: [],
  itemsNoReconocidos: [],
  lecturasInventadas: [],
  dudas: [],
};

/** Cliente falso: nunca llama a la API. Responde según el prompt de sistema. */
function clienteDelFlujo(caso: CasoClaude | null, lecturas: Record<string, LecturaFoto>) {
  const peticiones: { system: string; texto: string }[] = [];
  const { cliente } = clienteFalso((params) => {
    const system = String(params["system"]);
    const texto = JSON.stringify(params["messages"]);
    peticiones.push({ system, texto });
    if (system === SYSTEM_EXTRACTOR) return respuestaClaude(caso);
    // El medidor no recibe ni la zona ni el nombre: se identifica la foto por sus bytes.
    const clave = Object.keys(lecturas).find((k) => texto.includes(Buffer.from(k).toString("base64")));
    return respuestaClaude(clave ? lecturas[clave] : null);
  });
  return { cliente, peticiones };
}

const lectura = (rh: number, tempF: number, confianza: LecturaFoto["confianza"] = "alta"): LecturaFoto =>
  ({ tieneLectura: true, rh, tempF, confianza, motivo: confianza === "alta" ? null : "el 4 podría ser 9" });

/** Los bytes de cada foto son su id: así el cliente falso sabe qué lectura devolver. */
const foto = (zona: string, id: string): Foto => ({ id: `${id}.jpg`, zona, nombre: `${id}.jpg`, bytes: Buffer.from(id) });

async function dependencias(cliente: ClienteClaude): Promise<DependenciasFlujo> {
  return {
    cliente,
    extraccion: { modelo: "claude-haiku-5-5", effort: "medium" },
    fotos: { modelo: "claude-haiku-5-5", effort: "high" },
    plantillas: { hojaDeTrabajo: await pdfSintetico(2), temperaturas: await pdfSintetico(1) },
    tecnicos: { principal: "TECNICO UNO", ayudante: "TECNICO DOS" },
    empresaContratoMold: EMPRESA_B,
    hoy: "2026-12-03",
  };
}

const fotosCaso = [foto("bedroom", "b1"), foto("bedroom", "b2"), foto("front", "f1"), foto("front", "f2")];
const lecturasCaso = { b1: lectura(60, 70), b2: lectura(58, 71, "baja"), f1: lectura(70, 80), f2: lectura(69, 81) };

describe("flujo completo (cliente falso)", () => {
  it("REMEDIACIÓN: extrae, lee cada foto, aplica las reglas y genera los PDF", async () => {
    const { cliente, peticiones } = clienteDelFlujo(casoClaude, lecturasCaso);
    const r = await procesarEntrada({ texto: "Fecha: 11/20/2026 …", fotos: fotosCaso, contratoPdf: null }, await dependencias(cliente));
    expect(r.archivos.map((a) => a.nombre)).toEqual(["HOJA DE TRABAJO - ANA PEREZ.pdf", "PLANTILLA TEMPERATURAS - ANA PEREZ.pdf"]);
    expect(r.usos).toHaveLength(5);
    expect(r.fotosLeidas).toBe(4);
    expect(peticiones[0]?.texto).toContain("bedroom, front"); // Zonas indicadas para la extracción.
    expect(r.avisos.map((a) => a.codigo)).toEqual(expect.arrayContaining(["VALOR_DUDOSO", "C0_SIN_CONTRATO"]));
  });

  it("MOLD: no envía las fotos a Claude (no se usarían)", async () => {
    const { cliente, peticiones } = clienteDelFlujo({ ...casoClaude, tipoCaso: "MOLD" }, lecturasCaso);
    const r = await procesarEntrada({ texto: "…", fotos: fotosCaso, contratoPdf: null }, await dependencias(cliente));
    expect(peticiones).toHaveLength(1);
    expect(r.fotosLeidas).toBe(0);
    expect(r.avisos.map((a) => a.codigo)).toContain("MOLD_FOTOS_IGNORADAS");
  });

  it("sin fecha de trabajo (F1): lee las fotos y genera todo, con la fecha vacía y aviso", async () => {
    const { cliente, peticiones } = clienteDelFlujo({ ...casoClaude, fechaTrabajo: null }, lecturasCaso);
    const r = await procesarEntrada({ texto: "…", fotos: fotosCaso, contratoPdf: null }, await dependencias(cliente));
    expect(peticiones).toHaveLength(1 + fotosCaso.length);
    expect(r.archivos.length).toBeGreaterThan(0);
    expect(r.avisos.map((a) => [a.nivel, a.codigo])).toContainEqual(["advertencia", "F1_SIN_FECHA"]);
  });

  it("si la extracción falla no se genera nada y se avisa", async () => {
    const { cliente, peticiones } = clienteDelFlujo(null, lecturasCaso);
    const r = await procesarEntrada({ texto: "…", fotos: fotosCaso, contratoPdf: null }, await dependencias(cliente));
    expect(peticiones).toHaveLength(1);
    expect(r.archivos).toEqual([]);
    expect(r.avisos.map((a) => [a.nivel, a.codigo])).toEqual([["error", "EXTRACCION_FALLIDA"]]);
  });

  it("el contrato firmado nunca se envía a Claude", async () => {
    const contrato = Buffer.from("CONTRATO-FIRMADO-NO-ENVIAR");
    const { cliente, peticiones } = clienteDelFlujo(casoClaude, lecturasCaso);
    const r = await procesarEntrada({ texto: "…", fotos: fotosCaso, contratoPdf: contrato }, await dependencias(cliente));
    const enviado = peticiones.map((p) => p.texto).join("\n");
    expect(enviado).not.toContain(contrato.toString("base64"));
    expect(enviado).not.toContain("CONTRATO-FIRMADO");
    expect(r.avisos.map((a) => a.codigo)).toContain("C0_CONTRATO_NO_RECONOCIDO"); // Bytes que no son un contrato.
  });
});

describe("piezas del flujo", () => {
  it("zonas de las fotos: en orden de llegada y sin repetir (sin distinguir mayúsculas)", () => {
    expect(zonasDeFotos([{ zona: "Bedroom" }, { zona: "front" }, { zona: "bedroom " }])).toEqual(["Bedroom", "front"]);
  });

  it("solo se leen fotos en REMEDIACIÓN, con o sin fecha (F1)", () => {
    const base = { ...casoClaude, fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "" } };
    expect(hayQueLeerFotos(base)).toBe(true);
    expect(hayQueLeerFotos({ ...base, tipoCaso: "MOLD" })).toBe(false);
    expect(hayQueLeerFotos({ ...base, fechaTrabajo: null })).toBe(true);
  });

  it("resumen: archivos y avisos agrupados por gravedad", () => {
    const texto = resumenAvisos(["A.pdf"], [
      { nivel: "info", codigo: "C0_SIN_CONTRATO", mensaje: "sin contrato" },
      { nivel: "advertencia", codigo: "VALOR_DUDOSO", mensaje: "revisa la fila 2" },
    ]);
    expect(texto).toBe("Archivos generados (1):\n- A.pdf\n\nValores dudosos (1):\n" +
      "Compruébalos en la foto. Si corriges °F o %, recalcula el Dew Point (DP) y revisa el orden de las filas (de menor a mayor °F).\n" +
      "- revisa la fila 2\n\nPara tu información (1):\n- sin contrato");
    expect(resumenAvisos([], [])).toBe("No se generó ningún archivo.\n\nSin avisos.");
  });
});

describe("leerCarpetaCaso", () => {
  let carpeta = "";
  afterEach(async () => { await rm(carpeta, { recursive: true, force: true }); });

  it("lee datos.txt, meter/<zona>/ y el contrato; ignora ocultos; acepta la estructura con entrada/", async () => {
    carpeta = await mkdtemp(join(tmpdir(), "caso-"));
    const base = join(carpeta, "entrada");
    await mkdir(join(base, "meter", "front"), { recursive: true });
    await mkdir(join(base, "meter", "bedroom"), { recursive: true });
    await writeFile(join(base, "datos.txt"), "Cliente: ANA PEREZ");
    await writeFile(join(base, "meter", "bedroom", "b.jpg"), "b");
    await writeFile(join(base, "meter", "front", "a.jpg"), "a");
    await writeFile(join(base, "meter", "front", ".DS_Store"), "x");
    await writeFile(join(base, "contrato.pdf"), "pdf");
    await writeFile(join(base, "otro.pdf"), "pdf");

    const { entrada, base: usada, notas } = await leerCarpetaCaso(carpeta);
    expect(usada).toBe(base);
    expect(entrada.texto).toBe("Cliente: ANA PEREZ");
    expect(entrada.fotos.map((f) => `${f.zona}/${f.nombre}`)).toEqual(["bedroom/b.jpg", "front/a.jpg"]);
    expect(entrada.contratoPdf).not.toBeNull();
    expect(notas[0]).toContain("contrato.pdf");
  });

  it("sin datos.txt → error claro", async () => {
    carpeta = await mkdtemp(join(tmpdir(), "caso-"));
    await expect(leerCarpetaCaso(carpeta)).rejects.toThrow(/datos\.txt/);
  });
});
