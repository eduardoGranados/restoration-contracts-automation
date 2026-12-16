import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { EFFORTS, MODELOS } from "../config.js";

/**
 * Llamada a Claude con salida estructurada (ADR-0001, docs/04): sin herramientas ni agente.
 * Claude solo puede devolver datos con la forma del esquema; si no los devuelve, la llamada
 * falla de forma controlada y quien llama decide qué avisar.
 */

export type Modelo = (typeof MODELOS)[number];
export type Effort = (typeof EFFORTS)[number];

/** Solo lo que se usa del cliente del SDK: permite probar sin red. */
export type ClienteClaude = Pick<Anthropic, "beta">;

export interface PeticionEstructurada<E extends z.ZodType> {
  modelo: Modelo;
  effort: Effort;
  system: string;
  contenido: Anthropic.Beta.BetaContentBlockParam[];
  esquema: E;
  maxTokens: number;
}

export interface Uso {
  /** Modelo que respondió (puede ser el de respaldo si el principal rechazó). */
  modelo: string;
  tokensEntrada: number;
  tokensSalida: number;
  ms: number;
}

export type Resultado<T> =
  | { ok: true; datos: T; uso: Uso }
  | { ok: false; motivo: string; uso: Uso | null };

/** Respaldo del servidor ante rechazos (docs/04): Sonnet lo tiene; Haiku no. */
const CON_RESPALDO: ReadonlySet<Modelo> = new Set(["claude-sonnet-5-5"]);

export function parametros<E extends z.ZodType>(p: PeticionEstructurada<E>) {
  return {
    model: p.modelo,
    max_tokens: p.maxTokens,
    system: p.system,
    messages: [{ role: "user" as const, content: p.contenido }],
    thinking: { type: "adaptive" as const },
    output_config: { effort: p.effort, format: betaZodOutputFormat(p.esquema) },
    ...(CON_RESPALDO.has(p.modelo)
      ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
      : {}),
  };
}

export async function llamarEstructurado<E extends z.ZodType>(
  cliente: ClienteClaude,
  peticion: PeticionEstructurada<E>,
): Promise<Resultado<z.infer<E>>> {
  const inicio = Date.now();
  let respuesta;
  try {
    respuesta = await cliente.beta.messages.parse(parametros(peticion));
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      return { ok: false, motivo: `error de la API (${String(error.status ?? "sin estado")}: ${error.message.slice(0, 300)})`, uso: null };
    }
    // El SDK lanza AnthropicError si la salida no cumple el esquema.
    if (error instanceof Anthropic.AnthropicError) {
      return { ok: false, motivo: "salida no válida", uso: null };
    }
    throw error;
  }
  const uso: Uso = {
    modelo: respuesta.model,
    tokensEntrada: respuesta.usage.input_tokens,
    tokensSalida: respuesta.usage.output_tokens,
    ms: Date.now() - inicio,
  };
  if (respuesta.stop_reason === "refusal") {
    const categoria = respuesta.stop_details?.category ?? "sin categoría";
    return { ok: false, motivo: `Claude rechazó la petición (${String(categoria)})`, uso };
  }
  if (respuesta.stop_reason === "max_tokens") {
    return { ok: false, motivo: "respuesta incompleta (límite de tokens)", uso };
  }
  if (respuesta.parsed_output === null || respuesta.parsed_output === undefined) {
    return { ok: false, motivo: "salida no válida", uso };
  }
  return { ok: true, datos: respuesta.parsed_output as z.infer<E>, uso };
}
