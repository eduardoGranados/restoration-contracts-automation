import type { ClienteClaude, Uso } from "../claude/llamada.js";
import { extraerCaso, type OpcionesLlamada } from "../claude/extractor.js";
import { leerFotos, type Foto } from "../claude/medidor.js";
import type { CasoExtraido } from "../dominio/esquemas.js";
import type { Aviso } from "../dominio/tipos.js";
import { leerContratoFirmado } from "../pdf/contrato-firmado.js";
import { generarPdfs, type ArchivoGenerado, type Plantillas } from "../pdf/generador.js";
import { aviso } from "../reglas/avisos.js";
import type { FotoLeida } from "../reglas/lecturas.js";
import { procesarCaso } from "../reglas/motor.js";
import type { Tecnicos } from "../reglas/hoja.js";
import { claveZona } from "../reglas/texto.js";

/**
 * Flujo completo de un caso (docs/03): extracción → lectura de fotos → motor → PDF.
 * No depende del canal: lo usan la línea de comandos (Fase 5) y el bot (Fase 6).
 * Todo en memoria: no escribe en disco ni registra datos del caso (ADR-0004).
 */

export interface EntradaCaso {
  /** Texto libre del caso. */
  texto: string;
  /** Fotos del medidor, cada una con la zona indicada en el chat (Z1). */
  fotos: readonly Foto[];
  /** PDF del contrato firmado de este cliente, si llegó (C0). Nunca se envía a Claude. */
  contratoPdf: Uint8Array | null;
}

export interface DependenciasFlujo {
  cliente: ClienteClaude;
  extraccion: OpcionesLlamada;
  fotos: OpcionesLlamada;
  plantillas: Plantillas;
  tecnicos: Tecnicos;
  /** C10: nombre impreso en la pág. 1 del contrato de MOLD (`EMPRESA_CONTRATO_MOLD`). */
  empresaContratoMold: string;
  /** Fecha de hoy, ISO. */
  hoy: string;
}

export interface ResultadoFlujo {
  archivos: ArchivoGenerado[];
  avisos: Aviso[];
  /** Uso de cada llamada a Claude con respuesta (para el coste). */
  usos: Uso[];
  /** Cuántas fotos se enviaron a Claude (0 si no hacía falta leerlas). */
  fotosLeidas: number;
}

/** Zonas en el orden en que llegaron las fotos, sin repetir (se envían a la extracción). */
export function zonasDeFotos(fotos: readonly Pick<Foto, "zona">[]): string[] {
  const vistas = new Map<string, string>();
  for (const f of fotos) {
    const clave = claveZona(f.zona);
    if (!vistas.has(clave)) vistas.set(clave, f.zona.trim());
  }
  return [...vistas.values()];
}

/**
 * Las fotos solo se leen si el motor las va a usar: en REMEDIACIÓN, con o sin fecha de trabajo (F1).
 * En MOLD se ahorran las llamadas; el motor avisa igual.
 */
export function hayQueLeerFotos(caso: CasoExtraido): boolean {
  return caso.tipoCaso === "REMEDIACION";
}

export async function procesarEntrada(e: EntradaCaso, d: DependenciasFlujo): Promise<ResultadoFlujo> {
  const usos: Uso[] = [];
  const avisos: Aviso[] = [];

  // 1. Extracción. Si falla no se genera nada (docs/04).
  const extraido = await extraerCaso(d.cliente, d.extraccion, e.texto, zonasDeFotos(e.fotos));
  if (extraido.uso) usos.push(extraido.uso);
  if (!extraido.ok) {
    avisos.push(aviso("error", "EXTRACCION_FALLIDA",
      `No se pudieron extraer los datos del texto (${extraido.motivo}): no se generó ningún archivo. ` +
      "Revisa el texto y vuelve a enviarlo."));
    return { archivos: [], avisos, usos, fotosLeidas: 0 };
  }
  const caso = extraido.datos;

  // 2. Fotos: una llamada por foto, solo si se van a usar.
  let fotos: FotoLeida[];
  let fotosLeidas = 0;
  if (hayQueLeerFotos(caso) && e.fotos.length > 0) {
    const leidas = await leerFotos(d.cliente, d.fotos, e.fotos);
    for (const r of leidas.resultados) if (r.uso) usos.push(r.uso);
    fotos = leidas.fotos;
    fotosLeidas = e.fotos.length;
  } else {
    fotos = e.fotos.map((f) => ({ id: f.id, zona: f.zona, lectura: null }));
  }

  // 3. Contrato firmado: se lee en local (C0).
  let contrato = null;
  if (e.contratoPdf !== null) {
    const r = await leerContratoFirmado(e.contratoPdf, d.empresaContratoMold);
    avisos.push(...r.avisos);
    contrato = r.contrato;
  }

  // 4. Motor de reglas.
  const resultado = procesarCaso({ caso, fotos, contratoFirmado: contrato, tecnicos: d.tecnicos, hoy: d.hoy });
  avisos.push(...resultado.avisos);

  // 5. PDF.
  const pdfs = await generarPdfs(resultado.documentos, d.plantillas, contrato ? e.contratoPdf : null);
  avisos.push(...pdfs.avisos);
  return { archivos: pdfs.archivos, avisos, usos, fotosLeidas };
}
