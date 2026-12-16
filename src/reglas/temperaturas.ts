import type { Aviso, DocumentoAGenerar, Lectura } from "../dominio/tipos.js";
import { archivoTemperaturas } from "./archivos.js";
import { aviso } from "./avisos.js";
import { formatoUS, sumarDias } from "./fechas.js";
import { ordenarPorTemperatura } from "./lecturas.js";

/** R3: máximo de filas por tabla. */
export const MAX_FILAS = 6;
/** R7: zonas interiores por documento. */
export const ZONAS_POR_DOCUMENTO = 2;

/** R3: `filas = min(6, lecturas interiores de la zona, lecturas exteriores)`. */
export function numeroDeFilas(interiores: number, exteriores: number): number {
  return Math.min(MAX_FILAS, interiores, exteriores);
}

export interface FilaTemperaturas {
  /** ISO. `null` si el caso no tiene fecha inicial (F1): la columna DATE queda vacía. */
  fecha: string | null;
  exterior: Lectura;
  interior: Lectura;
}

/** R1 + R2 + R3: las lecturas de menor temperatura, ordenadas, con fechas consecutivas (sin fecha si no hay, F1). */
export function filasDeTabla(
  interiores: readonly Lectura[],
  exteriores: readonly Lectura[],
  fechaInicial: string | null,
): FilaTemperaturas[] {
  const n = numeroDeFilas(interiores.length, exteriores.length);
  const int = ordenarPorTemperatura(interiores);
  const ext = ordenarPorTemperatura(exteriores);
  const filas: FilaTemperaturas[] = [];
  for (let i = 0; i < n; i++) {
    const interior = int[i];
    const exterior = ext[i];
    if (!interior || !exterior) break;
    filas.push({ fecha: fechaInicial === null ? null : sumarDias(fechaInicial, i), exterior, interior });
  }
  return filas;
}

export interface TablaZona {
  zona: string;
  filas: readonly FilaTemperaturas[];
}

export interface DatosTemperaturas {
  cliente: string;
  claim: string;
  direccion: string;
  tablas: readonly TablaZona[];
}

const temp = (l: Lectura) => l.tempF.toFixed(2);
const rh = (l: Lectura) => l.rh.toFixed(2);
const dew = (l: Lectura) => l.dewPointF.toFixed(1);

/**
 * Campos de un documento. Claves: `cliente`, `claim`, `direccion`, `zona1`, `zona2` y
 * `t<tabla>.f<fila>.{fecha, ext.temp, ext.rh, ext.dew, int.temp, int.rh, int.dew}`.
 */
export function camposTemperaturas(
  cabecera: Omit<DatosTemperaturas, "tablas">,
  tablas: readonly TablaZona[],
): Record<string, string> {
  const campos: Record<string, string> = {
    cliente: cabecera.cliente,
    claim: cabecera.claim,
    direccion: cabecera.direccion,
    zona1: tablas[0]?.zona ?? "",
    zona2: tablas[1]?.zona ?? "",
  };
  tablas.forEach((tabla, t) => {
    tabla.filas.forEach((fila, f) => {
      const p = `t${t + 1}.f${f + 1}`;
      campos[`${p}.fecha`] = fila.fecha === null ? "" : formatoUS(fila.fecha);
      campos[`${p}.ext.temp`] = temp(fila.exterior);
      campos[`${p}.ext.rh`] = rh(fila.exterior);
      campos[`${p}.ext.dew`] = dew(fila.exterior);
      campos[`${p}.int.temp`] = temp(fila.interior);
      campos[`${p}.int.rh`] = rh(fila.interior);
      campos[`${p}.int.dew`] = dew(fila.interior);
    });
  });
  return campos;
}

/** Un sitio de un documento donde se escribió una lectura dudosa. */
export interface SitioDudoso {
  tabla: number;
  zonaTabla: string;
  fila: number;
  /** `""` si el caso no tiene fecha inicial (F1). */
  fecha: string;
}

/**
 * Aviso de un valor dudoso escrito en el PDF (decisiones 2026-12-03): dónde está (todos los
 * sitios, porque el exterior se repite en cada tabla), qué se escribió, de qué foto sale y qué
 * duda hubo. La instrucción de cómo corregirlo va una sola vez en el resumen (flujo/resumen.ts).
 */
export function mensajeValorDudoso(p: {
  documento: string;
  sitios: readonly SitioDudoso[];
  lado: "Exterior" | "Interior";
  lectura: Lectura;
}): string {
  const l = p.lectura;
  const sitios = p.sitios
    .map((s) => `tabla ${s.tabla} (${s.zonaTabla}) fila ${s.fila}${s.fecha === "" ? "" : ` (${s.fecha})`}`)
    .join(" y ");
  return `${p.documento}, ${sitios}, ${p.lado}: ${temp(l)} °F · ${rh(l)} % · DP ${dew(l)} → ` +
    `foto «${l.foto ?? "?"}» (${l.zona}): ${l.duda ?? ""}.`;
}

/** R7: un documento por cada par de zonas. Avisa de qué filas llevan lecturas inventadas (R4.8). */
export function documentosTemperaturas(d: DatosTemperaturas): { documentos: DocumentoAGenerar[]; avisos: Aviso[] } {
  const grupos: TablaZona[][] = [];
  for (let i = 0; i < d.tablas.length; i += ZONAS_POR_DOCUMENTO) {
    grupos.push(d.tablas.slice(i, i + ZONAS_POR_DOCUMENTO));
  }
  const avisos: Aviso[] = [];
  const documentos = grupos.map((tablas, i) => {
    const numero = grupos.length > 1 ? i + 1 : null;
    const nombreArchivo = archivoTemperaturas(d.cliente, numero);
    /** Nombre corto del documento en los avisos: el del archivo sin el cliente. */
    const documento = numero === null ? "TEMPERATURAS" : `TEMPERATURAS ${numero}`;
    const dudosas = new Map<Lectura, { lado: "Exterior" | "Interior"; sitios: SitioDudoso[] }>();
    tablas.forEach((tabla, t) => {
      const inventadas = tabla.filas
        .map((f, n) => (f.exterior.origen === "inventada" || f.interior.origen === "inventada" ? n + 1 : 0))
        .filter((n) => n > 0);
      if (inventadas.length > 0) {
        avisos.push(aviso("info", "R4_FILAS_INVENTADAS",
          `${documento}, tabla ${t + 1} (${tabla.zona}): ` +
          `fila${inventadas.length > 1 ? "s" : ""} ${inventadas.join(", ")} con lecturas inventadas.`,
          { zona: tabla.zona }));
      }
      tabla.filas.forEach((fila, n) => {
        for (const [lado, l] of [["Exterior", fila.exterior], ["Interior", fila.interior]] as const) {
          if (l.duda === undefined) continue;
          const entrada = dudosas.get(l) ?? { lado, sitios: [] };
          entrada.sitios.push({ tabla: t + 1, zonaTabla: tabla.zona, fila: n + 1, fecha: fila.fecha === null ? "" : formatoUS(fila.fecha) });
          dudosas.set(l, entrada);
        }
      });
    });
    for (const [lectura, { lado, sitios }] of dudosas) {
      avisos.push(aviso("advertencia", "VALOR_DUDOSO", mensajeValorDudoso({ documento, sitios, lado, lectura }),
        { zona: lectura.zona }));
    }
    return { plantilla: "TEMPERATURAS" as const, nombreArchivo, campos: camposTemperaturas(d, tablas) };
  });
  return { documentos, avisos };
}
