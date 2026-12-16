import { describe, expect, it } from "vitest";
import { partirMensaje } from "../../src/bot/mensajes.js";
import { tipoDeError } from "../../src/bot/registro.js";
import { Caso, LIMITES, Sesiones } from "../../src/bot/sesion.js";

const bytes = (n = 3) => new Uint8Array(n);

describe("Caso", () => {
  it("todo el texto normal es texto del caso, aunque llegue en varios mensajes", () => {
    const c = new Caso(0, 60);
    c.agregarTexto("Cliente: ANA PEREZ");
    c.agregarTexto("Bedroom"); // Un mensaje corto NO es una zona (ADR-0002 revisado).
    expect(c.entrada().texto).toBe("Cliente: ANA PEREZ\n\nBedroom");
    expect(c.entrada().fotos).toEqual([]);
  });

  it("fotos sin zona se rechazan; con zona se numeran por zona", () => {
    const c = new Caso(0, 60);
    expect(c.agregarFoto(bytes(), ".jpg")).toEqual({ ok: false, motivo: "sin_zona" });
    c.fijarZona("Bedroom");
    c.agregarFoto(bytes(), ".jpg");
    c.fijarZona("front");
    c.agregarFoto(bytes(), ".jpg");
    expect(c.fijarZona(" bedroom ")).toEqual({ ok: true, zona: "Bedroom", nueva: false });
    expect(c.agregarFoto(bytes(), ".png", "IMG_1.png")).toMatchObject({ ok: true, id: "Bedroom #2 (IMG_1.png)", zona: "Bedroom" });
    expect(c.entrada().fotos.map((f) => [f.id, f.zona, f.nombre])).toEqual([
      ["Bedroom #1", "Bedroom", "foto.jpg"], ["front #1", "front", "foto.jpg"], ["Bedroom #2 (IMG_1.png)", "Bedroom", "foto.png"],
    ]);
  });

  it("límites: zona vacía o larga, fotos por caso, tamaño de foto y texto", () => {
    const c = new Caso(0, 2);
    expect(c.fijarZona("  ").ok).toBe(false);
    expect(c.fijarZona("x".repeat(LIMITES.caracteresZona + 1)).ok).toBe(false);
    c.fijarZona("Bedroom");
    expect(c.agregarFoto(bytes(LIMITES.bytesFoto + 1), ".jpg")).toEqual({ ok: false, motivo: "demasiado_grande" });
    c.agregarFoto(bytes(), ".jpg");
    c.agregarFoto(bytes(), ".jpg");
    expect(c.agregarFoto(bytes(), ".jpg")).toEqual({ ok: false, motivo: "limite_fotos" });
    expect(c.agregarTexto("x".repeat(LIMITES.caracteresTexto + 1))).toEqual({ ok: false, motivo: "demasiado_largo" });
  });

  it("mientras se procesa no admite nada", () => {
    const c = new Caso(0, 60);
    c.fijarZona("Bedroom");
    c.procesando = true;
    expect(c.agregarTexto("x")).toEqual({ ok: false, motivo: "procesando" });
    expect(c.agregarFoto(bytes(), ".jpg")).toEqual({ ok: false, motivo: "procesando" });
  });

  it("un segundo contrato sustituye al primero; el estado no muestra datos del caso", () => {
    const c = new Caso(0, 60);
    c.agregarTexto("Cliente: ANA PEREZ");
    expect(c.ponerContrato("a.pdf", bytes()).reemplazado).toBeNull();
    expect(c.ponerContrato("b.pdf", bytes()).reemplazado).toBe("a.pdf");
    expect(c.estado()).toContain("Contrato firmado: sí");
    expect(c.estado()).not.toContain("ANA");
  });
});

describe("Sesiones", () => {
  it("un caso por usuario; /nuevo descarta el anterior salvo si se está procesando", () => {
    const s = new Sesiones(60, 60);
    expect(s.nuevo(1, 0)?.descartado).toBe(false);
    expect(s.nuevo(1, 0)?.descartado).toBe(true);
    s.nuevo(2, 0);
    expect(s.abiertos()).toBe(2);
    const caso = s.de(1);
    if (caso) caso.procesando = true;
    expect(s.nuevo(1, 0)).toBeNull();
  });

  it("caduca los casos de más de N minutos, pero no los que se están procesando", () => {
    const s = new Sesiones(60, 60);
    s.nuevo(1, 0);
    s.nuevo(2, 0);
    s.nuevo(3, 30 * 60_000);
    const procesando = s.de(2);
    if (procesando) procesando.procesando = true;
    expect(s.caducar(61 * 60_000)).toEqual([1]);
    expect(s.abiertos()).toBe(2);
  });
});

describe("utilidades", () => {
  it("parte los mensajes largos por líneas sin pasar del máximo", () => {
    const partes = partirMensaje(["a".repeat(6), "b".repeat(6), "c".repeat(25)].join("\n"), 10);
    expect(partes).toEqual(["aaaaaa", "bbbbbb", "cccccccccc", "cccccccccc", "ccccc"]);
    expect(partirMensaje("hola")).toEqual(["hola"]);
  });

  it("el tipo de error no incluye su mensaje", () => {
    expect(tipoDeError(new TypeError("Cliente: ANA PEREZ"))).toBe("TypeError");
    expect(tipoDeError(Object.assign(new Error("x"), { name: "APIError", status: 529 }))).toBe("APIError:529");
  });
});
