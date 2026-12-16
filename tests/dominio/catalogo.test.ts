import { describe, expect, it } from "vitest";
import { EQUIPOS_POR_KIT, ITEM_IDS, seccionDe } from "../../src/dominio/catalogo.js";

describe("catálogo de ítems", () => {
  it("no tiene identificadores repetidos", () => {
    expect(new Set(ITEM_IDS).size).toBe(ITEM_IDS.length);
  });

  it("cubre todas las casillas de la hoja de trabajo (docs/04)", () => {
    expect(ITEM_IDS).toHaveLength(59);
  });

  it("sabe a qué sección pertenece cada ítem", () => {
    expect(seccionDe("dehumidifier")).toBe("equipos");
    expect(seccionDe("drywall")).toBe("materialesRemovidos");
    expect(seccionDe("am_floor")).toBe("antiMicrobial");
    expect(seccionDe("quimico_oxyprep")).toBe("miscellaneous");
  });

  it("1 kit = air mover + injector + dehumidifier + AFD (H3)", () => {
    expect(EQUIPOS_POR_KIT).toEqual(["air_mover", "injector", "dehumidifier", "afd"]);
  });
});
