import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { EsquemaLecturaFoto, type LecturaFoto } from "../../src/dominio/esquemas.js";
import { llamarEstructurado, parametros } from "../../src/claude/llamada.js";
import { clienteFalso, respuestaClaude as respuesta } from "../ayudas/claude.js";

const lecturaOk: LecturaFoto = { tieneLectura: true, rh: 55.86, tempF: 66.95, confianza: "alta", motivo: null };
const opciones = { modelo: "claude-haiku-5-5", effort: "low" } as const;
const peticion = {
  ...opciones, system: "s", contenido: [{ type: "text" as const, text: "t" }], esquema: EsquemaLecturaFoto, maxTokens: 100,
};

describe("parametros", () => {
  it("thinking adaptativo, effort explícito, salida estructurada y sin muestreo", () => {
    const p = parametros(peticion);
    expect(p.thinking).toEqual({ type: "adaptive" });
    expect(p.output_config.effort).toBe("low");
    expect(p.output_config.format).toBeDefined();
    expect(p).not.toHaveProperty("temperature");
    expect(p).not.toHaveProperty("tools");
  });

  it("Sonnet lleva el respaldo del servidor; Haiku no (no lo tiene)", () => {
    const sonnet = parametros({ ...peticion, modelo: "claude-sonnet-5-5" });
    expect(sonnet).toMatchObject({ betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    expect(parametros(peticion)).not.toHaveProperty("fallbacks");
  });
});

describe("llamarEstructurado", () => {
  it("devuelve los datos y el uso", async () => {
    const { cliente } = clienteFalso(() => respuesta(lecturaOk));
    const r = await llamarEstructurado(cliente, peticion);
    expect(r).toMatchObject({ ok: true, datos: lecturaOk, uso: { modelo: "claude-haiku-5-5", tokensEntrada: 100, tokensSalida: 20 } });
  });

  it.each([
    ["rechazo", { stop_reason: "refusal", stop_details: { category: "cyber" } }, /rechazó.*cyber/],
    ["límite de tokens", { stop_reason: "max_tokens" }, /incompleta/],
    ["salida nula", { parsed_output: null }, /no válida/],
  ])("falla de forma controlada: %s", async (_n, extra, motivo) => {
    const { cliente } = clienteFalso(() => respuesta(lecturaOk, extra));
    const r = await llamarEstructurado(cliente, peticion);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(motivo);
  });

  it("los errores de la API no se propagan; los demás sí", async () => {
    const api = clienteFalso(() => { throw new Anthropic.APIError(529, undefined, "overloaded", new Headers()); });
    expect(await llamarEstructurado(api.cliente, peticion)).toMatchObject({ ok: false, motivo: expect.stringMatching(/529/) });
    const bug = clienteFalso(() => { throw new TypeError("fallo de programación"); });
    await expect(llamarEstructurado(bug.cliente, peticion)).rejects.toThrow(TypeError);
  });
});
