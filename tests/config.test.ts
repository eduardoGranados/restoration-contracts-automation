import { describe, expect, it } from "vitest";
import { cargarConfig, ErrorDeConfiguracion, requerir } from "../src/config.js";

describe("cargarConfig", () => {
  it("aplica los valores por defecto documentados", () => {
    const c = cargarConfig({});
    expect(c.usuariosAutorizados).toEqual([]);
    expect(c.modeloExtraccion).toBe("claude-haiku-5-5");
    expect(c.modeloFotos).toBe("claude-haiku-5-5");
    expect(c.effortExtraccion).toBe("medium");
    expect(c.effortFotos).toBe("high");
    expect(c.maxFotosPorCaso).toBe(60);
    expect(c.minutosCasoAbierto).toBe(60);
    expect(c.anthropicApiKey).toBeUndefined();
  });

  it("interpreta la lista de usuarios autorizados", () => {
    const c = cargarConfig({ AUTHORIZED_USER_IDS: " 123, 456 ,," });
    expect(c.usuariosAutorizados).toEqual([123, 456]);
  });

  it("lee los técnicos fijos (H1) y trata los vacíos como ausentes", () => {
    const c = cargarConfig({ TECNICO_PRINCIPAL: " TECNICO UNO ", TECNICO_AYUDANTE: "" });
    expect(c.tecnicoPrincipal).toBe("TECNICO UNO");
    expect(c.tecnicoAyudante).toBeUndefined();
  });

  it("rechaza IDs de Telegram no numéricos", () => {
    expect(() => cargarConfig({ AUTHORIZED_USER_IDS: "123,abc" })).toThrow(ErrorDeConfiguracion);
  });

  it("rechaza modelos fuera de los candidatos", () => {
    expect(() => cargarConfig({ MODELO_FOTOS: "claude-opus-5-5" })).toThrow(ErrorDeConfiguracion);
  });

  it("trata un secreto vacío como ausente", () => {
    expect(cargarConfig({ TELEGRAM_BOT_TOKEN: "  " }).telegramBotToken).toBeUndefined();
  });
});

describe("requerir", () => {
  it("devuelve el valor si existe", () => {
    const c = cargarConfig({ ANTHROPIC_API_KEY: "clave" });
    expect(requerir(c, "anthropicApiKey")).toBe("clave");
  });

  it("nombra la variable que falta", () => {
    expect(() => requerir(cargarConfig({}), "telegramBotToken")).toThrow(/TELEGRAM_BOT_TOKEN/);
  });

  it("C10: el nombre de la empresa del contrato de MOLD viene de .env y es obligatorio donde se lee un contrato", () => {
    expect(requerir(cargarConfig({ EMPRESA_CONTRATO_MOLD: " EMPRESA B MOLD LLC " }), "empresaContratoMold")).toBe("EMPRESA B MOLD LLC");
    expect(() => requerir(cargarConfig({ EMPRESA_CONTRATO_MOLD: "" }), "empresaContratoMold")).toThrow(/EMPRESA_CONTRATO_MOLD/);
  });
});
