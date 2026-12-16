import { describe, expect, it } from "vitest";
import type { CasoExtraido, LecturaFoto } from "../../src/dominio/esquemas.js";
import type { ResultadoCaso } from "../../src/dominio/tipos.js";
import { DUDA_SIN_MOTIVO, type FotoLeida } from "../../src/reglas/lecturas.js";
import { procesarCaso, type EntradaMotor } from "../../src/reglas/motor.js";

/** Datos ficticios. */
const casoBase: CasoExtraido = {
  tipoCaso: "REMEDIACION",
  titulares: ["ANA PEREZ", "LUIS GOMEZ"],
  direccion: "100 MAIN ST, ORLANDO, FL 32801",
  ciudad: "ORLANDO",
  telefonos: ["(407) 555-0100"],
  correos: ["ana@example.com"],
  aseguradora: "EJEMPLO INSURANCE COMPANY",
  poliza: "POL123",
  claimNumber: "998877",
  fechaTrabajo: { fecha: "2026-11-20", anioIndicado: true, evidencia: "Fecha: 11/20/2026" },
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

let n = 0;
const fotos = (zona: string, ...lecturas: [rh: number, tempF: number][]): FotoLeida[] =>
  lecturas.map(([rh, tempF]) => ({
    id: `foto-${++n}`,
    zona,
    lectura: { tieneLectura: true, rh, tempF, confianza: "alta", motivo: null } satisfies LecturaFoto,
  }));

const front6 = fotos("front", [70, 80], [69, 81], [68, 82], [67, 83], [66, 84], [65, 85]);

const entrada = (cambios: Partial<Omit<EntradaMotor, "caso">> & { caso?: Partial<CasoExtraido> } = {}): EntradaMotor => ({
  fotos: [...fotos("bedroom", [60, 70], [58, 71], [56, 72], [54, 73]), ...front6],
  contratoFirmado: null,
  tecnicos: { principal: "TECNICO UNO", ayudante: "TECNICO DOS" },
  hoy: "2026-12-02",
  ...cambios,
  caso: { ...casoBase, ...cambios.caso },
});

const archivos = (r: ResultadoCaso) => r.documentos.map((d) => d.nombreArchivo);
const codigos = (r: ResultadoCaso) => r.avisos.map((a) => a.codigo);
const doc = (r: ResultadoCaso, nombre: string) => r.documentos.find((d) => d.nombreArchivo === nombre)?.campos;

describe("motor · REMEDIACIÓN", () => {
  it("caso completo: 1 hoja + 1 TEMPERATURAS; DIAS = filas", () => {
    const r = procesarCaso(entrada());
    expect(archivos(r)).toEqual([
      "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf",
      "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf",
    ]);
    expect(codigos(r)).toEqual(["C0_SIN_CONTRATO"]);
    const hoja = doc(r, "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(hoja).toMatchObject({ zona: "Bedroom", area: "16x14", altura: "8", "item.afd.dias": "4", "item.drill_holes": "3" });
    const temp = doc(r, "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(temp).toMatchObject({ claim: "998877", zona1: "Bedroom", "t1.f1.fecha": "11/20/2026", "t1.f4.fecha": "11/23/2026" });
    expect(temp?.["t1.f5.fecha"]).toBeUndefined();
  });

  it.each(["MITIGACION", "REMEDIACION"] as const)(
    "F1: sin fecha de trabajo (contrato de %s) se genera todo, con los valores de fecha vacíos", (formulario) => {
    const r = procesarCaso(entrada({ caso: { fechaTrabajo: null }, contratoFirmado: { formulario, anioImpreso: 2026, segundaFirma: [true, true] } }));
    expect(r.documentos.map((d) => d.plantilla)).toEqual(
      ["HOJA_DE_TRABAJO", "TEMPERATURAS", formulario === "MITIGACION" ? "CONTRATO" : "CONTRATO_REMEDIACION"]);
    const temp = r.documentos.find((d) => d.plantilla === "TEMPERATURAS")?.campos ?? {};
    expect(temp["t1.f1.fecha"]).toBe("");
    expect(temp["t1.f1.ext.temp"]).not.toBe("");
    const contrato = r.documentos.find((d) => d.plantilla.startsWith("CONTRATO"))?.campos ?? {};
    expect([contrato.dia, contrato.mes]).toEqual(["", ""]);
    expect(contrato.cliente).not.toBe("");
    expect(r.avisos.filter((a) => a.nivel === "error")).toEqual([]);
    expect(codigos(r)).toEqual(expect.arrayContaining(["F1_SIN_FECHA", "C4_SIN_FECHA"]));
  });

  it("Z2: sin lecturas de front → sin TEMPERATURAS y DIAS vacío", () => {
    const r = procesarCaso(entrada({ fotos: fotos("Bedroom", [60, 70]) }));
    expect(archivos(r)).toEqual(["HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf"]);
    expect(codigos(r)).toContain("Z2_SIN_EXTERIOR");
    expect(r.documentos[0]?.campos["item.afd.dias"]).toBe("");
  });

  it("Z2: sin zonas interiores válidas → solo el contrato, si llegó", () => {
    const r = procesarCaso(entrada({ fotos: front6, contratoFirmado: { formulario: "MITIGACION", anioImpreso: 2026, segundaFirma: [true, true] } }));
    expect(archivos(r)).toEqual(["CONTRATO MITIGACION - ANA PEREZ & LUIS GOMEZ.pdf"]);
    expect(codigos(r)).toEqual(expect.arrayContaining(["Z1_ZONA_SIN_LECTURAS", "Z2_SIN_ZONAS_INTERIORES"]));
  });

  it("C11: contrato de remediación en un caso de REMEDIACIÓN → su mapa y nombre, sin aviso C10", () => {
    const r = procesarCaso(entrada({ fotos: front6, contratoFirmado: { formulario: "REMEDIACION", anioImpreso: 2026, segundaFirma: [true, true] } }));
    expect(r.documentos.map((d) => [d.plantilla, d.nombreArchivo]))
      .toEqual([["CONTRATO_REMEDIACION", "CONTRATO REMEDIACION - ANA PEREZ & LUIS GOMEZ.pdf"]]);
    expect(codigos(r)).not.toContain("C10_CONTRATO_OTRO_TIPO");
  });

  it("Z2: no se puede generar nada → solo avisos", () => {
    const r = procesarCaso(entrada({ fotos: [] }));
    expect(r.documentos).toEqual([]);
    expect(codigos(r)).toEqual(expect.arrayContaining(["Z2_SIN_ZONAS_INTERIORES", "C0_SIN_CONTRATO", "Z2_NADA_GENERADO"]));
  });

  it("Z1: zona del texto sin fotos se ignora; zona solo con fotos se usa", () => {
    const r = procesarCaso(entrada({
      caso: { zonas: [...casoBase.zonas, { nombre: "Kitchen", exterior: false, dimensiones: null, kits: 1, holes: null }] },
      fotos: [...fotos("Living Room", [50, 70]), ...front6],
    }));
    expect(archivos(r)).toEqual([
      "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf",
      "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf",
    ]);
    expect(r.avisos.filter((a) => a.codigo === "Z1_ZONA_SIN_LECTURAS").map((a) => a.zona)).toEqual(["Bedroom", "Kitchen"]);
    expect(r.documentos[0]?.campos.zona).toBe("Living Room");
  });

  it("R7: 3 zonas → 3 hojas con zona abreviada y 2 TEMPERATURAS", () => {
    const r = procesarCaso(entrada({
      caso: {
        zonas: [
          { nombre: "Bedroom", exterior: false, dimensiones: null, kits: 1, holes: null },
          { nombre: "Living room", exterior: false, dimensiones: null, kits: 2, holes: null },
          { nombre: "Garage", exterior: false, dimensiones: null, kits: 1, holes: null },
        ],
        tarps: [{ cantidad: 1, medidas: "40x60" }],
        items: [{ id: "drywall", valor: "4x8", zona: "garage" }, { id: "thermal_imaging", valor: "x", zona: null }],
      },
      fotos: [
        ...fotos("garage", [50, 70], [49, 71]),
        ...fotos("bedroom", [60, 70], [58, 71], [56, 72]),
        ...fotos("LIVING ROOM", [55, 69]),
        ...front6,
      ],
    }));
    expect(archivos(r)).toEqual([
      "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ - BR.pdf",
      "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ - LR.pdf",
      "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ - GAR.pdf",
      "PLANTILLA TEMPERATURAS 1- ANA PEREZ & LUIS GOMEZ.pdf",
      "PLANTILLA TEMPERATURAS 2- ANA PEREZ & LUIS GOMEZ.pdf",
    ]);
    const [br, lr, gar] = r.documentos;
    // DIAS por zona = filas de su tabla; tarp e ítems sin zona solo en la primera hoja.
    expect([br?.campos["item.afd.dias"], lr?.campos["item.afd.dias"], gar?.campos["item.afd.dias"]]).toEqual(["3", "1", "2"]);
    expect(lr?.campos["item.afd.unit"]).toBe("2");
    expect(br?.campos["tarp.1.ft2"]).toBe("2400");
    expect(lr?.campos["tarp.1.ft2"]).toBeUndefined();
    expect(br?.campos["item.thermal_imaging"]).toBe("x");
    expect(gar?.campos["item.drywall"]).toBe("4x8");
    expect(codigos(r)).toContain("HOJA_ITEMS_SIN_ZONA");
  });

  it("R3: menos exteriores que interiores → filas = exteriores, con aviso", () => {
    const r = procesarCaso(entrada({ fotos: [...fotos("bedroom", [60, 70], [58, 71], [56, 72]), ...fotos("front", [70, 80])] }));
    expect(doc(r, "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf")?.["item.afd.dias"]).toBe("1");
    expect(codigos(r)).toContain("R3_FILAS_LIMITADAS_POR_EXTERIOR");
  });

  it("R4: inventa las que se piden y lo indica en el resumen", () => {
    const r = procesarCaso(entrada({
      caso: { lecturasInventadas: [{ textoOriginal: "inventate las 2 que faltan en bedroom", cantidad: 2, zona: "Bedroom", exterior: false, ambigua: false }] },
    }));
    const temp = doc(r, "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf");
    // Reales 70–73 °F: una encima (74 °F / 52 %) y otra en el hueco 70–71 (70.5 °F / 59 %).
    expect([temp?.["t1.f2.int.temp"], temp?.["t1.f2.int.rh"]]).toEqual(["70.50", "59.00"]);
    expect([temp?.["t1.f6.int.temp"], temp?.["t1.f6.int.rh"]]).toEqual(["74.00", "52.00"]);
    expect(doc(r, "HOJA DE TRABAJO - ANA PEREZ & LUIS GOMEZ.pdf")?.["item.afd.dias"]).toBe("6");
    expect(codigos(r)).toEqual(expect.arrayContaining(["R4_INVENTADAS", "R4_FILAS_INVENTADAS"]));
  });

  it("R4: también en el exterior", () => {
    const r = procesarCaso(entrada({
      fotos: [...fotos("bedroom", [60, 70], [58, 71], [56, 72]), ...fotos("front", [70, 80])],
      caso: { lecturasInventadas: [{ textoOriginal: "inventa 2 en front", cantidad: 2, zona: "front", exterior: true, ambigua: false }] },
    }));
    const temp = doc(r, "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf");
    expect([temp?.["t1.f2.ext.temp"], temp?.["t1.f3.ext.temp"], temp?.["t1.f3.ext.rh"]]).toEqual(["83.00", "86.00", "70.00"]);
    expect(codigos(r)).toEqual(expect.arrayContaining(["R4_PASO_POR_DEFECTO", "R4_INVENTADAS"]));
  });

  it("R4 (regla estricta): sin zona escrita no inventa, aunque haya una sola zona interior", () => {
    const r = procesarCaso(entrada({
      caso: { lecturasInventadas: [{ textoOriginal: "inventate las 2 que faltan", cantidad: 2, zona: null, exterior: null, ambigua: false }] },
    }));
    expect(codigos(r)).toContain("R4_AMBIGUA");
    expect(codigos(r)).not.toContain("R4_INVENTADAS");
  });

  it("R4: petición ambigua con 2 zonas → no inventa y avisa", () => {
    const r = procesarCaso(entrada({
      fotos: [...fotos("bedroom", [60, 70]), ...fotos("kitchen", [50, 70]), ...front6],
      caso: { lecturasInventadas: [{ textoOriginal: "inventa 2", cantidad: 2, zona: null, exterior: null, ambigua: false }] },
    }));
    expect(codigos(r)).toContain("R4_AMBIGUA");
    expect(codigos(r)).not.toContain("R4_INVENTADAS");
  });

  it("Z2: inventar sin ninguna lectura real en la zona → no inventa y avisa", () => {
    const r = procesarCaso(entrada({
      caso: {
        zonas: [...casoBase.zonas, { nombre: "Kitchen", exterior: false, dimensiones: null, kits: null, holes: null }],
        lecturasInventadas: [{ textoOriginal: "inventa 3 en kitchen", cantidad: 3, zona: "Kitchen", exterior: false, ambigua: false }],
      },
    }));
    expect(codigos(r)).toContain("R4_SIN_LECTURAS_REALES");
  });

  describe("valores dudosos (confianza media o baja): se escriben y se avisa de cada sitio", () => {
    /** Marca como dudosas (confianza baja) las fotos en las posiciones indicadas. */
    const dudosas = (lista: FotoLeida[], posiciones: number[], motivo: string | null = "el 4 podría ser 9"): FotoLeida[] =>
      lista.map((f, i) => (posiciones.includes(i) ? { ...f, lectura: f.lectura && { ...f.lectura, confianza: "baja", motivo } } : f));
    const avisosDe = (r: ResultadoCaso, codigo: string) => r.avisos.filter((a) => a.codigo === codigo);

    it("interior: aviso con documento, tabla, fila, fecha, columnas, valores, foto y duda", () => {
      const bedroom = dudosas(fotos("bedroom", [60, 70], [58, 71], [56, 72], [54, 73]), [1]);
      const r = procesarCaso(entrada({ fotos: [...bedroom, ...front6] }));
      const temp = doc(r, "PLANTILLA TEMPERATURAS - ANA PEREZ & LUIS GOMEZ.pdf");
      expect(temp?.["t1.f2.int.temp"]).toBe("71.00"); // Se escribe igual.
      const [v] = avisosDe(r, "VALOR_DUDOSO");
      expect(avisosDe(r, "VALOR_DUDOSO")).toHaveLength(1);
      expect(v).toMatchObject({ nivel: "advertencia", zona: "bedroom" });
      expect(v?.mensaje).toBe(
        `TEMPERATURAS, tabla 1 (Bedroom) fila 2 (11/21/2026), Interior: 71.00 °F · 58.00 % · DP ${temp?.["t1.f2.int.dew"] ?? "?"} → ` +
        `foto «${bedroom[1]?.id ?? "?"}» (bedroom): el 4 podría ser 9.`);
    });

    it("exterior: se repite en cada tabla → un solo aviso con todos los sitios", () => {
      const r = procesarCaso(entrada({
        fotos: [...fotos("bedroom", [60, 70]), ...fotos("kitchen", [50, 70]), ...dudosas(front6, [0], null)],
      }));
      const v = avisosDe(r, "VALOR_DUDOSO");
      expect(v).toHaveLength(1);
      expect(v[0]?.mensaje).toContain("tabla 1 (Bedroom) fila 1 (11/20/2026) y tabla 2 (kitchen) fila 1 (11/20/2026), Exterior:");
      expect(v[0]?.mensaje).toContain(DUDA_SIN_MOTIVO);
    });

    it("sin fecha (F1): el aviso indica tabla y fila, sin fecha", () => {
      const bedroom = dudosas(fotos("bedroom", [60, 70], [58, 71]), [1]);
      const r = procesarCaso(entrada({ caso: { fechaTrabajo: null }, fotos: [...bedroom, ...front6] }));
      expect(avisosDe(r, "VALOR_DUDOSO")[0]?.mensaje).toMatch(/^TEMPERATURAS, tabla 1 \(Bedroom\) fila 2, Interior:/);
    });

    it("dudosa que no entra en ninguna fila (R3) → aviso informativo aparte", () => {
      const front = dudosas(front6, [5]); // 85 °F: la más alta, queda fuera de las 4 filas.
      const r = procesarCaso(entrada({ fotos: [...fotos("bedroom", [60, 70], [58, 71], [56, 72], [54, 73]), ...front] }));
      expect(avisosDe(r, "VALOR_DUDOSO")).toEqual([]);
      expect(avisosDe(r, "VALOR_DUDOSO_SIN_USAR")[0]?.mensaje).toContain("no se usó en ningún PDF");
    });

    it("inventadas calculadas con una lectura dudosa → lo dice el aviso de R4", () => {
      const r = procesarCaso(entrada({
        fotos: [...dudosas(fotos("bedroom", [60, 70], [58, 71], [56, 72], [54, 73]), [0]), ...front6],
        caso: { lecturasInventadas: [{ textoOriginal: "inventa 2 en bedroom", cantidad: 2, zona: "Bedroom", exterior: false, ambigua: false }] },
      }));
      expect(avisosDe(r, "R4_INVENTADAS")[0]?.mensaje).toContain("revisa también las inventadas");
    });
  });

  it("contrato firmado: se genera con la fecha inicial y avisa del año impreso (C8)", () => {
    const r = procesarCaso(entrada({ contratoFirmado: { formulario: "MITIGACION", anioImpreso: 2025, segundaFirma: [true, true] } }));
    const c = doc(r, "CONTRATO MITIGACION - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(c).toMatchObject({ dia: "20th", mes: "November", danio: "Water Leak", ciudad: "Orlando" });
    expect(codigos(r)).toEqual(["C8_ANIO_IMPRESO"]);
  });

  it("avisos de extracción: tipo de claim ausente o deducido, claim vacío, ítems no reconocidos y dudas", () => {
    const r = procesarCaso(entrada({
      caso: { tipoClaim: null, claimNumber: null, itemsNoReconocidos: ["ozono"], dudas: ["Dos direcciones distintas"] },
    }));
    expect(codigos(r)).toEqual(expect.arrayContaining([
      "H2_SIN_TIPO_CLAIM", "R9_SIN_CLAIM", "EXTRACCION_ITEM_NO_RECONOCIDO", "EXTRACCION_DUDA",
    ]));
    expect(r.documentos[0]?.campos.tipoClaim).toBe("");
    const deducido = procesarCaso(entrada({ caso: { tipoClaim: { valor: "Water leak", explicito: false, justificacion: "filtración" } } }));
    expect(codigos(deducido)).toContain("H2_TIPO_DEDUCIDO");
  });

  it("H1: sin técnicos configurados → vacíos y aviso", () => {
    const r = procesarCaso(entrada({ tecnicos: { principal: undefined, ayudante: undefined } }));
    expect(codigos(r)).toContain("H1_SIN_TECNICOS");
    expect(r.documentos[0]?.campos.tecnicoPrincipal).toBe("");
  });

  it("es determinista", () => {
    const e = entrada({ caso: { lecturasInventadas: [{ textoOriginal: "inventa 2", cantidad: 2, zona: "Bedroom", exterior: false, ambigua: false }] } });
    expect(procesarCaso(e)).toEqual(procesarCaso(e));
  });
});

describe("motor · MOLD", () => {
  const mold: Partial<CasoExtraido> = {
    tipoCaso: "MOLD",
    fechaTrabajo: null,
    zonas: [],
    items: [
      { id: "dehumidifier", valor: "1", zona: null },
      { id: "afd", valor: "2", zona: null },
      { id: "drywall", valor: "6x3", zona: null },
      { id: "am_walls", valor: "x", zona: null },
    ],
  };

  it("sin fecha y sin contrato: 1 hoja MOLD con DIAS = 6 y sin TEMPERATURAS", () => {
    const r = procesarCaso(entrada({ caso: mold, fotos: [] }));
    expect(archivos(r)).toEqual(["HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ.pdf"]);
    expect(codigos(r)).toEqual(["C0_SIN_CONTRATO"]);
    expect(r.documentos[0]?.campos).toMatchObject({
      zona: "", "item.afd.unit": "2", "item.afd.dias": "6", "item.drywall": "6x3", "item.am_walls": "x",
    });
  });

  it("medidas sin nombre de zona → AREA y ALTURA con ZONA vacía", () => {
    const r = procesarCaso(entrada({
      caso: { ...mold, zonas: [{ nombre: "", exterior: false, dimensiones: "20x8x8", kits: null, holes: null }] }, fotos: [],
    }));
    expect(archivos(r)).toEqual(["HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ.pdf"]);
    expect(r.documentos[0]?.campos).toMatchObject({ zona: "", area: "20x8", altura: "8", "item.afd.unit": "2" });
  });

  it("DIAS indicados en el texto", () => {
    const r = procesarCaso(entrada({ caso: { ...mold, diasIndicados: 4 }, fotos: [] }));
    expect(r.documentos[0]?.campos["item.dehumidifier.dias"]).toBe("4");
  });

  it("con contrato firmado y sin fecha → CONTRATO con fecha vacía y aviso", () => {
    const r = procesarCaso(entrada({ caso: mold, fotos: [], contratoFirmado: { formulario: "MITIGACION", anioImpreso: 2026, segundaFirma: [true, true] } }));
    expect(archivos(r)).toContain("CONTRATO MITIGACION - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(codigos(r)).toContain("C4_SIN_FECHA");
    expect(codigos(r)).toContain("C10_CONTRATO_OTRO_TIPO");
  });

  it("C10: contrato de MOLD → su propio mapa y nombre, sin aviso de otro tipo", () => {
    const r = procesarCaso(entrada({ caso: mold, fotos: [], contratoFirmado: { formulario: "MOLD", anioImpreso: 2026, segundaFirma: [true, true] } }));
    const contrato = r.documentos.find((d) => d.plantilla === "CONTRATO_MOLD");
    expect(contrato?.nombreArchivo).toBe("CONTRATO MOLD - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(codigos(r)).not.toContain("C10_CONTRATO_OTRO_TIPO");
  });

  it("C10: contrato de remediación en un caso MOLD → se rellena con su mapa y se avisa", () => {
    const r = procesarCaso(entrada({ caso: mold, fotos: [], contratoFirmado: { formulario: "REMEDIACION", anioImpreso: 2026, segundaFirma: [true, true] } }));
    expect(r.documentos.find((d) => d.plantilla === "CONTRATO_REMEDIACION")?.nombreArchivo)
      .toBe("CONTRATO REMEDIACION - ANA PEREZ & LUIS GOMEZ.pdf");
    expect(codigos(r)).toContain("C10_CONTRATO_OTRO_TIPO");
  });

  it("zona nombrada → se escribe; fotos → se ignoran con aviso", () => {
    const r = procesarCaso(entrada({
      caso: { ...mold, zonas: [{ nombre: "Bathroom", exterior: false, dimensiones: null, kits: null, holes: null }] },
    }));
    expect(archivos(r)).toEqual(["HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ.pdf"]);
    expect(r.documentos[0]?.campos.zona).toBe("Bathroom");
    expect(codigos(r)).toContain("MOLD_FOTOS_IGNORADAS");
  });

  it("varias zonas → una hoja por zona (supuesto actual de H7)", () => {
    const r = procesarCaso(entrada({
      fotos: [],
      caso: { ...mold, items: [{ id: "drywall", valor: "6x3", zona: "Bathroom" }, { id: "am_walls", valor: "x", zona: "Kitchen" }] },
    }));
    expect(archivos(r)).toEqual([
      "HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ - BA.pdf",
      "HOJA DE TRABAJO MOLD - ANA PEREZ & LUIS GOMEZ - KIT.pdf",
    ]);
  });
});
