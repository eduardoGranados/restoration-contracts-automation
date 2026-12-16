import { EQUIPOS_POR_KIT, seccionDe, type ItemId } from "../dominio/catalogo.js";
import type { CasoExtraido, Item } from "../dominio/esquemas.js";
import type { Aviso } from "../dominio/tipos.js";
import { aviso } from "./avisos.js";
import { formatoCantidad } from "./numeros.js";
import { ft2DeMedidas, parseDimensiones } from "./texto.js";

/** H1: valores fijos de configuración (`TECNICO_PRINCIPAL`, `TECNICO_AYUDANTE`). */
export interface Tecnicos {
  principal: string | undefined;
  ayudante: string | undefined;
}

export type Tarp = CasoExtraido["tarps"][number];

/** H4: filas de la sección INFORMACION DE TARP. */
export const MAX_FILAS_TARP = 2;
export const COLOR_TARP = "Blue";

const esEntero = (valor: string) => /^\d+$/.test(valor);

export interface DatosHoja {
  cliente: string;
  tipoClaim: string;
  tecnicos: Tecnicos;
  zona: string;
  dimensiones: string | null;
  kits: number | null;
  holes: number | null;
  items: readonly Item[];
  tarps: readonly Tarp[];
  /** DIAS de los equipos: filas de TEMPERATURAS (H3) o 6/indicados en MOLD (H7). `null` → vacío. */
  dias: number | null;
}

/**
 * Campos de una HOJA DE TRABAJO. Claves: `cliente`, `tipoClaim`, `tecnicoPrincipal`,
 * `tecnicoAyudante`, `zona`, `area`, `altura`, `item.<id>` (equipos: `item.<id>.unit` y
 * `item.<id>.dias`) y `tarp.<n>.{cantidad, color, medidas, ft2, total}`.
 * La página 2, la cuadrícula y CÁLCULOS quedan vacíos.
 */
export function camposHoja(d: DatosHoja): { campos: Record<string, string>; avisos: Aviso[] } {
  const avisos: Aviso[] = [];
  const donde = d.zona ? ` (${d.zona})` : "";
  const extra = d.zona ? { zona: d.zona } : {};
  const campos: Record<string, string> = {
    cliente: d.cliente,
    tipoClaim: d.tipoClaim,
    tecnicoPrincipal: d.tecnicos.principal ?? "",
    tecnicoAyudante: d.tecnicos.ayudante ?? "",
    zona: d.zona,
    area: "",
    altura: "",
  };

  // H6
  if (d.dimensiones !== null && d.dimensiones.trim() !== "") {
    const dim = parseDimensiones(d.dimensiones);
    if (dim) {
      campos.area = dim.area;
      campos.altura = dim.altura;
    } else {
      avisos.push(aviso("advertencia", "H6_DIMENSIONES_NO_VALIDAS",
        `Dimensiones «${d.dimensiones}»${donde} sin formato AxBxC: AREA y ALTURA quedaron vacías.`,
        { ...extra, campo: "area" }));
    }
  }

  // Ítems: kits (H3), holes (H5) y el resto. Si una casilla recibe dos valores:
  // en EQUIPOS se suman las unidades y se avisa (H3); en las demás manda el primero y se avisa.
  const valores = new Map<ItemId, { valor: string; origen: string }>();
  const poner = (id: ItemId, valor: string, origen: string) => {
    const previo = valores.get(id);
    if (!previo) {
      valores.set(id, { valor, origen });
    } else if (seccionDe(id) === "equipos" && esEntero(previo.valor) && esEntero(valor)) {
      const suma = String(Number(previo.valor) + Number(valor));
      avisos.push(aviso("info", "H3_EQUIPOS_SUMADOS",
        `«${id}»${donde}: se sumaron ${previo.origen} (${previo.valor}) y ${origen} (${valor}) = ${suma}.`,
        { ...extra, campo: `item.${id}.unit` }));
      valores.set(id, { valor: suma, origen: `${previo.origen} + ${origen}` });
    } else if (previo.valor !== valor) {
      avisos.push(aviso("advertencia", "HOJA_ITEM_CONFLICTO",
        `«${id}»${donde}: ${previo.origen} da ${previo.valor} y ${origen} da ${valor}; se usó ${previo.valor}.`,
        { ...extra, campo: `item.${id}` }));
    }
  };
  if (d.kits !== null && d.kits > 0) {
    for (const id of EQUIPOS_POR_KIT) poner(id, String(d.kits), `${d.kits} kit${d.kits > 1 ? "s" : ""}`);
  }
  if (d.holes !== null && d.holes > 0) poner("drill_holes", String(d.holes), `${d.holes} holes`);
  for (const item of d.items) poner(item.id, item.valor.trim(), "el texto");

  for (const [id, { valor }] of valores) {
    if (seccionDe(id) === "equipos") {
      campos[`item.${id}.unit`] = valor;
      campos[`item.${id}.dias`] = d.dias === null ? "" : String(d.dias);
    } else {
      campos[`item.${id}`] = valor;
    }
  }

  // H4
  if (d.tarps.length > MAX_FILAS_TARP) {
    avisos.push(aviso("advertencia", "H4_DEMASIADOS_TARPS",
      `Hay ${d.tarps.length} tarps y la hoja solo admite ${MAX_FILAS_TARP}: se escribieron los primeros.`,
      { campo: "tarp" }));
  }
  d.tarps.slice(0, MAX_FILAS_TARP).forEach((tarp, i) => {
    const p = `tarp.${i + 1}`;
    const medidas = tarp.medidas.trim();
    const ft2 = ft2DeMedidas(medidas);
    if (ft2 === null) {
      avisos.push(aviso("advertencia", "H4_MEDIDAS_NO_VALIDAS",
        `Medidas del tarp «${medidas}» sin formato AxB: FT2 quedó vacío.`, { campo: `${p}.ft2` }));
    }
    campos[`${p}.cantidad`] = String(tarp.cantidad);
    campos[`${p}.color`] = COLOR_TARP;
    campos[`${p}.medidas`] = medidas;
    campos[`${p}.ft2`] = ft2 === null ? "" : formatoCantidad(ft2);
    campos[`${p}.total`] = campos[`${p}.ft2`] ?? "";
  });

  return { campos, avisos };
}
