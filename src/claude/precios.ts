import type { Modelo, Uso } from "./llamada.js";

/** USD por millón de tokens (entrada, salida), precios publicados a 2026-11 (docs/05). */
export const PRECIOS: Readonly<Record<Modelo, { entrada: number; salida: number }>> = {
  "claude-haiku-5-5": { entrada: 0.1, salida: 0.5 },
  "claude-sonnet-5-5": { entrada: 2, salida: 10 },
};

/** Tokens medidos por llamada en la evaluación (docs/07, Fase 4), para estimar antes de llamar. */
export const TOKENS_ESTIMADOS = {
  extraccion: { entrada: 6500, salida: 1500 },
  fotos: { entrada: 2500, salida: 700 },
} as const;

export function coste(modelo: Modelo, entrada: number, salida: number): number {
  return (entrada * PRECIOS[modelo].entrada + salida * PRECIOS[modelo].salida) / 1_000_000;
}

/** Coste real de una lista de llamadas; usa el precio del modelo que respondió si se conoce. */
export function costeDeUsos(usos: readonly Uso[], porDefecto: Modelo): number {
  return usos.reduce((total, u) => {
    const modelo = (u.modelo in PRECIOS ? u.modelo : porDefecto) as Modelo;
    return total + coste(modelo, u.tokensEntrada, u.tokensSalida);
  }, 0);
}

export const usd = (n: number) => `${n.toFixed(4)} USD`;
