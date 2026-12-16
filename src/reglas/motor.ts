import type { CasoExtraido, Item, ZonaTexto } from "../dominio/esquemas.js";
import type { Aviso, DocumentoAGenerar, Lectura, Plantilla, ResultadoCaso } from "../dominio/tipos.js";
import { abreviaturasUnicas, archivoContrato, archivoHoja, archivoHojaMold } from "./archivos.js";
import { aviso } from "./avisos.js";
import { camposContrato, type ContratoFirmado, type FormularioContrato } from "./contrato.js";
import { resolverFechaInicial } from "./fechas.js";
import { camposHoja, type Tecnicos } from "./hoja.js";
import { inventarLecturas, validarFotos, type FotoLeida } from "./lecturas.js";
import { documentosTemperaturas, filasDeTabla, MAX_FILAS, type TablaZona } from "./temperaturas.js";
import { abreviarZona, acortar, claveZona, nombreCliente } from "./texto.js";

/** Todo lo que necesita el motor. Sin Claude ni E/S: mismas entradas → mismo resultado. */
export interface EntradaMotor {
  caso: CasoExtraido;
  /** Fotos ya leídas (llamada 2). Vacío en MOLD. */
  fotos: readonly FotoLeida[];
  /** `null` si la entrada no trae contrato firmado (C0). */
  contratoFirmado: ContratoFirmado | null;
  tecnicos: Tecnicos;
  /** Fecha de hoy, ISO. Da el año en curso (F1, C8). */
  hoy: string;
}

const PLANTILLA_CONTRATO: Readonly<Record<FormularioContrato, Plantilla>> = {
  MITIGACION: "CONTRATO",
  REMEDIACION: "CONTRATO_REMEDIACION",
  MOLD: "CONTRATO_MOLD",
};

const NOMBRE_FORMULARIO: Readonly<Record<FormularioContrato, string>> = {
  MITIGACION: "mitigación",
  REMEDIACION: "remediación",
  MOLD: "MOLD",
};

/** Largo máximo de una duda de la extracción en el aviso (el prompt pide una frase corta). */
const MAX_DUDA_EXTRACCION = 160;

/** Zonas que el código trata como exterior (docs/plantillas/temperaturas.md). */
const ZONAS_EXTERIORES = new Set(["front"]);

interface Contexto {
  caso: CasoExtraido;
  cliente: string;
  tipoClaim: string;
  tecnicos: Tecnicos;
  avisos: Aviso[];
}

/** Aplica todas las reglas (docs/02 y docs/plantillas) y devuelve los documentos y los avisos. */
export function procesarCaso(e: EntradaMotor): ResultadoCaso {
  const { caso } = e;
  const avisos: Aviso[] = avisosDeExtraccion(caso);
  const anioActual = Number(e.hoy.slice(0, 4));

  // F1
  const { fecha, avisos: avisosFecha } = resolverFechaInicial(caso.fechaTrabajo, anioActual);
  avisos.push(...avisosFecha);
  // F1: sin fecha se genera todo igual, con los valores de fecha vacíos (TEMPERATURAS aquí; CONTRATO en C4).
  if (caso.tipoCaso === "REMEDIACION" && fecha === null) {
    avisos.push(aviso("advertencia", "F1_SIN_FECHA",
      "No hay una fecha de trabajo válida (p. ej. «Fecha: 11/20/2026»): la columna DATE de TEMPERATURAS quedó vacía.",
      { campo: "fecha" }));
  }

  const ctx: Contexto = {
    caso,
    cliente: nombreCliente(caso.titulares),
    tipoClaim: caso.tipoClaim?.valor.trim() ?? "",
    tecnicos: e.tecnicos,
    avisos,
  };

  const documentos: DocumentoAGenerar[] = [];
  if (caso.tipoCaso === "MOLD") {
    if (e.fotos.length > 0) {
      avisos.push(aviso("info", "MOLD_FOTOS_IGNORADAS",
        `Caso MOLD: se ignoraron ${e.fotos.length} fotos (MOLD no lleva TEMPERATURAS).`));
    }
    documentos.push(...hojasMold(ctx));
  } else {
    documentos.push(...remediacion(ctx, e.fotos, fecha));
  }

  if (documentos.some((d) => d.plantilla === "HOJA_DE_TRABAJO") &&
      (e.tecnicos.principal === undefined || e.tecnicos.ayudante === undefined)) {
    avisos.push(aviso("advertencia", "H1_SIN_TECNICOS",
      "Faltan TECNICO_PRINCIPAL o TECNICO_AYUDANTE en la configuración: quedaron vacíos.",
      { campo: "tecnicoPrincipal" }));
  }

  // C0: solo sobre el contrato firmado de este cliente.
  if (e.contratoFirmado === null) {
    avisos.push(aviso("info", "C0_SIN_CONTRATO", "No llegó contrato firmado: no se generó CONTRATO."));
  } else {
    const c = camposContrato({
      caso, cliente: ctx.cliente, tipoClaim: ctx.tipoClaim, fechaInicial: fecha,
      contrato: e.contratoFirmado, anioActual,
    });
    avisos.push(...c.avisos);
    // C10: se rellena con el mapa del formulario recibido; si no es del tipo de caso, se avisa.
    const { formulario } = e.contratoFirmado;
    if ((formulario === "MOLD") !== (caso.tipoCaso === "MOLD")) {
      avisos.push(aviso("advertencia", "C10_CONTRATO_OTRO_TIPO",
        `El caso es ${caso.tipoCaso === "MOLD" ? "MOLD" : "de REMEDIACIÓN"} pero el contrato recibido es el de ` +
        `${NOMBRE_FORMULARIO[formulario]}: se rellenó igual; revisa que sea el contrato correcto.`));
    }
    documentos.push({
      plantilla: PLANTILLA_CONTRATO[formulario],
      nombreArchivo: archivoContrato(ctx.cliente, formulario),
      campos: c.campos,
    });
  }

  if (documentos.length === 0) {
    avisos.push(aviso("error", "Z2_NADA_GENERADO", "No se pudo generar ningún documento."));
  }
  return { documentos, avisos };
}

function avisosDeExtraccion(caso: CasoExtraido): Aviso[] {
  const avisos: Aviso[] = [];
  if (nombreCliente(caso.titulares) === "") {
    avisos.push(aviso("advertencia", "CLIENTE_SIN_NOMBRE", "No se encontró el nombre del cliente.",
      { campo: "cliente" }));
  }
  if (caso.tipoClaim === null) {
    avisos.push(aviso("advertencia", "H2_SIN_TIPO_CLAIM",
      "El texto no da ninguna pista del tipo de claim: TIPO DE CLAIM y Damage caused by quedaron vacíos.",
      { campo: "tipoClaim" }));
  } else if (!caso.tipoClaim.explicito) {
    avisos.push(aviso("info", "H2_TIPO_DEDUCIDO",
      `Tipo de claim deducido: «${caso.tipoClaim.valor}» (${caso.tipoClaim.justificacion}).`,
      { campo: "tipoClaim" }));
  }
  if (caso.claimNumber === null) {
    avisos.push(aviso("info", "R9_SIN_CLAIM", "No se encontró un Claim # válido: quedó vacío.",
      { campo: "claim" }));
  }
  for (const t of caso.itemsNoReconocidos) {
    avisos.push(aviso("advertencia", "EXTRACCION_ITEM_NO_RECONOCIDO",
      `«${t}» no corresponde a ninguna casilla de la hoja: no se escribió.`));
  }
  for (const d of caso.dudas) avisos.push(aviso("advertencia", "EXTRACCION_DUDA", acortar(d, MAX_DUDA_EXTRACCION)));
  return avisos;
}

// ---------------------------------------------------------------- REMEDIACIÓN

interface ZonaValida {
  nombre: string;
  texto: ZonaTexto | undefined;
  lecturas: Lectura[];
}

function remediacion(ctx: Contexto, fotos: readonly FotoLeida[], fecha: string | null): DocumentoAGenerar[] {
  const { caso, avisos } = ctx;
  const exterioresTexto = new Set(caso.zonas.filter((z) => z.exterior).map((z) => claveZona(z.nombre)));
  const esExterior = (zona: string) => ZONAS_EXTERIORES.has(claveZona(zona)) || exterioresTexto.has(claveZona(zona));

  const validacion = validarFotos(fotos, esExterior);
  avisos.push(...validacion.avisos);
  let exteriores = validacion.lecturas.filter((l) => l.exterior);

  // Z1: zonas interiores válidas (≥1 lectura), primero en el orden del texto y luego el de las fotos.
  const porClave = new Map<string, Lectura[]>();
  for (const l of validacion.lecturas.filter((x) => !x.exterior)) {
    const clave = claveZona(l.zona);
    porClave.set(clave, [...(porClave.get(clave) ?? []), l]);
  }
  const zonas = new Map<string, ZonaValida>();
  for (const z of caso.zonas.filter((x) => !x.exterior)) {
    const clave = claveZona(z.nombre);
    const lecturas = porClave.get(clave);
    if (zonas.has(clave)) continue;
    if (lecturas) {
      zonas.set(clave, { nombre: z.nombre.trim(), texto: z, lecturas });
    } else {
      avisos.push(aviso("advertencia", "Z1_ZONA_SIN_LECTURAS",
        `${z.nombre}: no tiene fotos con lectura válida; se ignoró.`, { zona: z.nombre }));
    }
  }
  for (const [clave, lecturas] of porClave) {
    if (!zonas.has(clave)) {
      zonas.set(clave, { nombre: lecturas[0]?.zona ?? clave, texto: undefined, lecturas });
    }
  }

  // R4
  for (const p of caso.lecturasInventadas) {
    const destino = destinoPeticion(p, zonas, esExterior, caso.zonas);
    if ("error" in destino) {
      avisos.push(destino.error);
      continue;
    }
    const reales = destino.exterior ? exteriores : destino.zona.lecturas;
    const nombre = destino.exterior ? "el exterior" : destino.zona.nombre;
    const r = inventarLecturas(reales.filter((l) => l.origen === "foto"), destino.cantidad);
    if (!r) {
      avisos.push(aviso("advertencia", "R4_SIN_LECTURAS_REALES",
        `No se inventaron lecturas en ${nombre}: no hay lecturas reales de referencia.`));
      continue;
    }
    if (r.pasoPorDefecto) {
      avisos.push(aviso("advertencia", "R4_PASO_POR_DEFECTO",
        `${nombre}: solo hay 1 lectura real; las inventadas usan el paso por defecto.`));
    }
    const dudosas = reales.filter((l) => l.duda !== undefined).map((l) => `«${l.foto ?? "?"}»`);
    avisos.push(aviso("info", "R4_INVENTADAS",
      `Se inventaron ${destino.cantidad} lecturas ${destino.exterior ? "exteriores" : `interiores en ${nombre}`} ` +
      `(«${p.textoOriginal}»).` +
      (dudosas.length > 0
        ? ` Usan lecturas dudosas (${dudosas.join(", ")}): si las corriges, revisa también las inventadas.`
        : "")));
    if (destino.exterior) exteriores = [...exteriores, ...r.nuevas];
    else destino.zona.lecturas.push(...r.nuevas);
  }

  // Z2
  const lista = [...zonas.values()];
  if (lista.length === 0) {
    avisos.push(aviso("error", "Z2_SIN_ZONAS_INTERIORES",
      "Sin zonas interiores con lecturas: no se generaron TEMPERATURAS ni HOJA DE TRABAJO."));
    return [];
  }
  const documentos: DocumentoAGenerar[] = [];
  const tablas: TablaZona[] = [];
  if (exteriores.length === 0) {
    avisos.push(aviso("error", "Z2_SIN_EXTERIOR",
      "Sin lecturas exteriores: no se generó TEMPERATURAS y DIAS quedó vacío."));
  } else {
    for (const z of lista) {
      tablas.push({ zona: z.nombre, filas: filasDeTabla(z.lecturas, exteriores, fecha) });
      if (exteriores.length < Math.min(MAX_FILAS, z.lecturas.length)) {
        avisos.push(aviso("info", "R3_FILAS_LIMITADAS_POR_EXTERIOR",
          `${z.nombre}: ${z.lecturas.length} lecturas interiores pero solo ${exteriores.length} exteriores; ` +
          `TEMPERATURAS tiene ${exteriores.length} filas.`, { zona: z.nombre }));
      }
    }
  }

  // HOJA DE TRABAJO: una por zona interior válida.
  const items = repartirItems(caso.items, lista, avisos);
  const abreviaturas = abreviaturasUnicas(lista.map((z) => z.nombre), abreviarZona);
  lista.forEach((z, i) => {
    const filas = tablas[i]?.filas.length;
    const h = camposHoja({
      cliente: ctx.cliente,
      tipoClaim: ctx.tipoClaim,
      tecnicos: ctx.tecnicos,
      zona: z.nombre,
      dimensiones: z.texto?.dimensiones ?? null,
      kits: z.texto?.kits ?? null,
      holes: z.texto?.holes ?? null,
      items: items[i] ?? [],
      tarps: i === 0 ? caso.tarps : [], // H4: el tarp va en una sola hoja.
      dias: filas ?? null,
    });
    avisos.push(...h.avisos);
    documentos.push({
      plantilla: "HOJA_DE_TRABAJO",
      nombreArchivo: archivoHoja(ctx.cliente, lista.length > 1 ? abreviaturas[i] : undefined),
      campos: h.campos,
    });
  });

  if (tablas.length > 0) {
    const t = documentosTemperaturas({
      cliente: ctx.cliente, claim: caso.claimNumber ?? "", direccion: caso.direccion ?? "", tablas,
    });
    avisos.push(...t.avisos);
    documentos.push(...t.documentos);
  }

  // Lecturas dudosas que no se escribieron en ningún PDF (R3 las dejó fuera, o no hubo TEMPERATURAS).
  const usadas = new Set(tablas.flatMap((t) => t.filas.flatMap((f) => [f.exterior, f.interior])));
  for (const l of validacion.lecturas) {
    if (l.duda === undefined || usadas.has(l)) continue;
    avisos.push(aviso("info", "VALOR_DUDOSO_SIN_USAR",
      `${l.zona}: foto «${l.foto ?? "?"}» leída con duda (${l.tempF.toFixed(2)} °F · ${l.rh.toFixed(2)} %); ` +
      "no se usó en ningún PDF.", { zona: l.zona }));
  }
  return documentos;
}

type Destino =
  | { exterior: true; cantidad: number }
  | { exterior: false; cantidad: number; zona: ZonaValida }
  | { error: Aviso };

/** R4: a qué zona va cada petición. Ante la duda no se inventa nada y se avisa. */
function destinoPeticion(
  p: CasoExtraido["lecturasInventadas"][number],
  zonas: ReadonlyMap<string, ZonaValida>,
  esExterior: (zona: string) => boolean,
  zonasTexto: readonly ZonaTexto[],
): Destino {
  const ambigua = (motivo: string): Destino => ({
    error: aviso("advertencia", "R4_AMBIGUA",
      `No se inventaron lecturas: la petición «${p.textoOriginal}» es ambigua (${motivo}). ` +
      'Indícalo así: "inventar N lecturas en <zona>".'),
  });
  if (p.ambigua) return ambigua(p.zona === null && p.exterior === null ? "no dice en qué zona" : "no queda claro qué pide");
  if (p.cantidad === null || p.cantidad < 1) {
    return { error: aviso("advertencia", "R4_CANTIDAD_NO_VALIDA",
      `No se inventaron lecturas: la petición «${p.textoOriginal}» no indica cuántas.`) };
  }
  const cantidad = p.cantidad;
  if (p.exterior === true || (p.zona !== null && esExterior(p.zona))) return { exterior: true, cantidad };
  if (p.zona !== null) {
    const zona = zonas.get(claveZona(p.zona));
    if (zona) return { exterior: false, cantidad, zona };
    const enTexto = zonasTexto.some((z) => claveZona(z.nombre) === claveZona(p.zona ?? ""));
    return {
      error: enTexto
        ? aviso("advertencia", "R4_SIN_LECTURAS_REALES",
          `No se inventaron lecturas en ${p.zona}: no hay lecturas reales de referencia.`, { zona: p.zona })
        : aviso("advertencia", "R4_ZONA_DESCONOCIDA",
          `No se inventaron lecturas: la zona «${p.zona}» no está entre las zonas del caso.`, { zona: p.zona }),
    };
  }
  // Regla estricta (R4): sin zona escrita no se inventa nada, aunque haya una sola zona.
  return ambigua("no dice en qué zona");
}

/**
 * Ítems de la hoja por zona. Los que no indican zona van a la primera hoja (como el tarp, H4);
 * los de una zona que no es válida se omiten. En ambos casos se avisa si hay ambigüedad.
 */
function repartirItems(items: readonly Item[], zonas: readonly { nombre: string }[], avisos: Aviso[]): Item[][] {
  const reparto: Item[][] = zonas.map(() => []);
  const claves = zonas.map((z) => claveZona(z.nombre));
  let sinZona = 0;
  for (const item of items) {
    if (item.zona === null || item.zona.trim() === "") {
      reparto[0]?.push(item);
      sinZona++;
      continue;
    }
    const i = claves.indexOf(claveZona(item.zona));
    if (i >= 0) {
      reparto[i]?.push(item);
    } else {
      avisos.push(aviso("advertencia", "HOJA_ITEM_ZONA_DESCONOCIDA",
        `«${item.id}» es de la zona «${item.zona}», que no tiene hoja: no se escribió.`, { zona: item.zona }));
    }
  }
  if (sinZona > 0 && zonas.length > 1) {
    avisos.push(aviso("info", "HOJA_ITEMS_SIN_ZONA",
      `${sinZona} ítem(s) sin zona se escribieron en la hoja de ${zonas[0]?.nombre ?? "la primera zona"}.`));
  }
  return reparto;
}

// ---------------------------------------------------------------- MOLD

/** H7: una hoja (por zona si se nombran), DIAS = 6 salvo indicación. Fácil de ampliar. */
function hojasMold(ctx: Contexto): DocumentoAGenerar[] {
  const { caso, avisos } = ctx;
  const zonas: { nombre: string; texto: ZonaTexto | undefined }[] = [];
  const vistas = new Set<string>();
  // Una zona del texto sin nombre (p. ej. solo "20x8x8") aporta sus datos con ZONA vacía.
  const anadir = (nombre: string, texto?: ZonaTexto) => {
    const clave = claveZona(nombre);
    if ((clave === "" && !texto) || vistas.has(clave)) return;
    vistas.add(clave);
    zonas.push({ nombre: nombre.trim(), texto });
  };
  for (const z of caso.zonas.filter((x) => !x.exterior)) anadir(z.nombre, z);
  for (const item of caso.items) if (item.zona !== null) anadir(item.zona);
  if (zonas.length === 0) zonas.push({ nombre: "", texto: undefined });

  const dias = caso.diasIndicados ?? 6;
  const items = repartirItems(caso.items, zonas, avisos);
  const abreviaturas = abreviaturasUnicas(zonas.map((z) => z.nombre), abreviarZona);
  return zonas.map((z, i) => {
    const h = camposHoja({
      cliente: ctx.cliente,
      tipoClaim: ctx.tipoClaim,
      tecnicos: ctx.tecnicos,
      zona: z.nombre,
      dimensiones: z.texto?.dimensiones ?? null,
      kits: z.texto?.kits ?? null,
      holes: z.texto?.holes ?? null,
      items: items[i] ?? [],
      tarps: i === 0 ? caso.tarps : [],
      dias,
    });
    avisos.push(...h.avisos);
    return {
      plantilla: "HOJA_DE_TRABAJO" as const,
      nombreArchivo: archivoHojaMold(ctx.cliente, zonas.length > 1 ? abreviaturas[i] : undefined),
      campos: h.campos,
    };
  });
}
