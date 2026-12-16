import type { Aviso } from "../dominio/tipos.js";

/**
 * Resumen de avisos para el usuario (docs/02, punto 5): agrupado por gravedad, en el orden en
 * que se produjeron. Los valores dudosos van en su propia sección, con la instrucción una sola vez.
 * Texto plano: lo usan la línea de comandos y el bot.
 */

interface Seccion {
  titulo: string;
  /** Instrucción común a todos los avisos de la sección (se escribe una vez). */
  nota?: string;
  incluye: (a: Aviso) => boolean;
}

const SECCIONES: readonly Seccion[] = [
  { titulo: "Errores (no se generó algo)", incluye: (a) => a.nivel === "error" },
  {
    titulo: "Valores dudosos",
    nota: "Compruébalos en la foto. Si corriges °F o %, recalcula el Dew Point (DP) y revisa el orden de las filas (de menor a mayor °F).",
    incluye: (a) => a.codigo === "VALOR_DUDOSO",
  },
  { titulo: "Revisar antes de enviar", incluye: (a) => a.nivel === "advertencia" && a.codigo !== "VALOR_DUDOSO" },
  { titulo: "Para tu información", incluye: (a) => a.nivel === "info" },
];

export function resumenAvisos(archivos: readonly string[], avisos: readonly Aviso[]): string {
  const bloques: string[] = [];
  bloques.push(archivos.length > 0
    ? `Archivos generados (${archivos.length}):\n${archivos.map((a) => `- ${a}`).join("\n")}`
    : "No se generó ningún archivo.");
  for (const s of SECCIONES) {
    const lista = avisos.filter(s.incluye);
    if (lista.length === 0) continue;
    bloques.push([
      `${s.titulo} (${lista.length}):`,
      ...(s.nota ? [s.nota] : []),
      ...lista.map((a) => `- ${a.mensaje}`),
    ].join("\n"));
  }
  if (avisos.length === 0) bloques.push("Sin avisos.");
  return bloques.join("\n\n");
}
