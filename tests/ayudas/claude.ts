import type { ClienteClaude } from "../../src/claude/llamada.js";

/** Utilidades para probar las llamadas a Claude sin llamar nunca a la API. */

/** Respuesta de `messages.parse` con la salida estructurada `parsed`. */
export const respuestaClaude = (parsed: unknown, extra: Record<string, unknown> = {}) => ({
  model: "claude-haiku-5-5",
  stop_reason: "end_turn",
  stop_details: null,
  usage: { input_tokens: 100, output_tokens: 20 },
  parsed_output: parsed,
  ...extra,
});

/** Cliente falso: guarda las peticiones y responde con lo que devuelva `responder`. */
export function clienteFalso(responder: (params: Record<string, unknown>) => unknown) {
  const peticiones: Record<string, unknown>[] = [];
  const cliente = {
    beta: {
      messages: {
        parse: (params: Record<string, unknown>) => {
          peticiones.push(params);
          return Promise.resolve().then(() => responder(params));
        },
      },
    },
  } as unknown as ClienteClaude;
  return { cliente, peticiones };
}
