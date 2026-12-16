import { Bot } from "grammy";
import type { Update } from "grammy/types";
import { afterEach, describe, expect, it } from "vitest";
import type { EntradaCaso, ResultadoFlujo } from "../../src/flujo/procesar.js";
import { crearBot } from "../../src/bot/bot.js";
import type { Evento } from "../../src/bot/registro.js";

/**
 * Bot real de grammY con la API de Telegram interceptada: ninguna llamada sale a la red.
 * Datos ficticios.
 */
const AUTORIZADO = 111;
const OTRO = 222;

interface Llamada { metodo: string; datos: Record<string, unknown> }

function montar(procesar: (e: EntradaCaso) => Promise<ResultadoFlujo> = () => Promise.resolve(resultadoOk)) {
  const bot = new Bot("123:prueba", {
    botInfo: {
      id: 1, is_bot: true, first_name: "Bot", username: "prueba_bot", can_join_groups: false,
      can_read_all_group_messages: false, supports_inline_queries: false, can_connect_to_business: false,
      has_main_web_app: false, has_topics_enabled: false, allows_users_to_create_topics: false,
    } as Bot["botInfo"],
  });
  const llamadas: Llamada[] = [];
  bot.api.config.use((_prev, metodo, datos) => {
    llamadas.push({ metodo, datos: datos as Record<string, unknown> });
    return Promise.resolve({ ok: true, result: { message_id: 1, date: 0, chat: { id: 1, type: "private" } } } as never);
  });
  const eventos: Evento[] = [];
  const entradas: EntradaCaso[] = [];
  const { detener } = crearBot(bot, {
    config: { usuariosAutorizados: [AUTORIZADO], maxFotosPorCaso: 60, minutosCasoAbierto: 60, modeloFotos: "claude-haiku-5-5" },
    procesar: (e) => { entradas.push(e); return procesar(e); },
    descargar: (_bot, fileId) => Promise.resolve(new TextEncoder().encode(fileId)),
    registrar: (e) => eventos.push(e),
    msConfirmacion: 5,
  });
  detenedores.push(detener);
  let id = 0;
  const base = (de: number, tipo: "private" | "group" = "private") => ({
    message_id: ++id, date: 0, chat: tipo === "private" ? { id: de, type: "private" as const, first_name: "X" } : { id: -5, type: "group" as const, title: "G" },
    from: { id: de, is_bot: false, first_name: "X" },
  });
  const enviar = (mensaje: Record<string, unknown>, de = AUTORIZADO, tipo: "private" | "group" = "private") =>
    bot.handleUpdate({ update_id: id, message: { ...base(de, tipo), ...mensaje } } as unknown as Update);
  const texto = (t: string, de = AUTORIZADO, tipo: "private" | "group" = "private") => {
    const comando = /^\/\w+/.exec(t)?.[0];
    return enviar({ text: t, ...(comando ? { entities: [{ type: "bot_command", offset: 0, length: comando.length }] } : {}) }, de, tipo);
  };
  const foto = (fileId: string, caption?: string) =>
    enviar({ photo: [{ file_id: `${fileId}-chica`, file_unique_id: "a", width: 90, height: 90 }, { file_id: fileId, file_unique_id: "b", width: 1280, height: 960, file_size: 200_000 }], ...(caption ? { caption } : {}) });
  const documento = (file_name: string, mime_type: string, file_size = 1000) =>
    enviar({ document: { file_id: file_name, file_unique_id: "c", file_name, mime_type, file_size } });
  const respuestas = () => llamadas.filter((l) => l.metodo === "sendMessage").map((l) => String(l.datos.text));
  return { llamadas, eventos, entradas, texto, foto, documento, respuestas };
}

const resultadoOk: ResultadoFlujo = {
  archivos: [{ nombre: "HOJA DE TRABAJO - ANA PEREZ.pdf", bytes: new Uint8Array([1]) }],
  avisos: [{ nivel: "advertencia", codigo: "VALOR_DUDOSO", mensaje: "TEMPERATURAS, tabla 1 (Bedroom) fila 1" }],
  usos: [{ modelo: "claude-haiku-5-5", tokensEntrada: 1000, tokensSalida: 100, ms: 10 }],
  fotosLeidas: 2,
};

const detenedores: (() => void)[] = [];
afterEach(() => { for (const d of detenedores.splice(0)) d(); });

async function esperar(condicion: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !condicion(); i++) await new Promise((ok) => setTimeout(ok, 5));
  expect(condicion()).toBe(true);
}

describe("bot de Telegram (API interceptada)", () => {
  it("flujo completo: texto, zonas por /zona y por pie de foto, contrato y /generar", async () => {
    const b = montar();
    await b.texto("/nuevo");
    await b.texto("Cliente: ANA PEREZ");
    await b.texto("Fecha: 11/20/2026");
    await b.texto("/zona Bedroom");
    await b.foto("f1");
    await b.foto("f2", "front"); // El pie fija la zona.
    await b.documento("contrato.pdf", "application/pdf");
    await esperar(() => b.respuestas().some((r) => r.includes("Total del caso: 2 fotos")));
    await b.texto("/generar");
    await esperar(() => b.respuestas().some((r) => r.includes("Archivos generados")));

    const entrada = b.entradas[0];
    expect(entrada?.texto).toBe("Cliente: ANA PEREZ\n\nFecha: 11/20/2026");
    expect(entrada?.fotos.map((f) => [f.id, f.zona])).toEqual([["Bedroom #1", "Bedroom"], ["front #1", "front"]]);
    expect(new TextDecoder().decode(entrada?.fotos[0]?.bytes)).toBe("f1"); // Se descarga el tamaño mayor.
    expect(entrada?.contratoPdf).not.toBeNull();
    expect(b.llamadas.filter((l) => l.metodo === "sendDocument")).toHaveLength(1);
    expect(b.respuestas().join("\n")).toContain("Valores dudosos (1)");

    // Tras responder, el caso ya no existe (ADR-0004).
    await b.texto("/estado");
    expect(b.respuestas().at(-1)).toContain("No hay ningún caso abierto");
    expect(b.eventos.find((e) => e.evento === "caso_generado")).toMatchObject({ usuario: AUTORIZADO, documentos: 1, fotosLeidas: 2, tokensEntrada: 1000 });
  });

  it("el registro técnico no contiene datos del caso", async () => {
    const b = montar();
    await b.texto("/nuevo");
    await b.texto("Cliente: ANA PEREZ, tel (407) 555-0100");
    await b.texto("/generar");
    await esperar(() => b.eventos.some((e) => e.evento === "caso_generado"));
    const registro = JSON.stringify(b.eventos);
    expect(registro).not.toMatch(/ANA|PEREZ|555|HOJA/);
  });

  it("usuario no autorizado: responde una vez con su ID y no procesa nada", async () => {
    const b = montar();
    await b.texto("/nuevo", OTRO);
    await b.texto("hola", OTRO);
    expect(b.respuestas()).toEqual([expect.stringContaining(`Tu ID de Telegram es ${OTRO}`)]);
    expect(b.eventos).toEqual([{ evento: "no_autorizado", usuario: OTRO }]);
  });

  it("en un grupo no responde y sale del grupo", async () => {
    const b = montar();
    await b.texto("/nuevo", AUTORIZADO, "group");
    expect(b.llamadas.map((l) => l.metodo)).toEqual(["leaveChat"]);
  });

  it("fotos sin zona se rechazan con una sola explicación por grupo", async () => {
    const b = montar();
    await b.texto("/nuevo");
    await b.foto("f1");
    await b.foto("f2");
    await esperar(() => b.respuestas().some((r) => r.includes("Indica primero la zona")));
    expect(b.respuestas().filter((r) => r.includes("Indica primero la zona"))).toHaveLength(1);
  });

  it("sin caso, sin texto, archivos no admitidos y comandos desconocidos", async () => {
    const b = montar();
    await b.texto("hola");
    expect(b.respuestas().at(-1)).toContain("Envía /nuevo");
    await b.texto("/nuevo");
    await b.texto("/generar");
    expect(b.respuestas().at(-1)).toContain("Falta el texto del caso");
    await b.documento("hoja.xlsx", "application/vnd.ms-excel");
    expect(b.respuestas().at(-1)).toContain("se ignoró");
    await b.texto("/inventado");
    expect(b.respuestas().at(-1)).toContain("Comando desconocido");
    expect(b.entradas).toHaveLength(0);
  });

  it("un error al procesar se avisa, se registra solo su tipo y el caso se descarta", async () => {
    const b = montar(() => Promise.reject(new TypeError("Cliente: ANA PEREZ")));
    await b.texto("/nuevo");
    await b.texto("Cliente: ANA PEREZ");
    await b.texto("/generar");
    await esperar(() => b.respuestas().some((r) => r.includes("error interno")));
    expect(b.eventos.at(-1)).toMatchObject({ evento: "error", tipoError: "TypeError" });
    expect(JSON.stringify(b.eventos)).not.toContain("ANA");
    await b.texto("/estado");
    expect(b.respuestas().at(-1)).toContain("No hay ningún caso abierto");
  });

  it("mientras se procesa no se admite otro /generar ni más fotos", async () => {
    let terminar: (r: ResultadoFlujo) => void = () => undefined;
    const b = montar(() => new Promise((ok) => { terminar = ok; }));
    await b.texto("/nuevo");
    await b.texto("Cliente: ANA PEREZ");
    await b.texto("/generar");
    await b.texto("/generar");
    expect(b.respuestas().at(-1)).toContain("se está procesando");
    await b.texto("/nuevo");
    expect(b.respuestas().at(-1)).toContain("se está procesando");
    terminar(resultadoOk);
    await esperar(() => b.respuestas().some((r) => r.includes("Archivos generados")));
    expect(b.entradas).toHaveLength(1);
  });
});
