import { Bot, InputFile, type Context } from "grammy";
import type { Config } from "../config.js";
import { costeDeUsos } from "../claude/precios.js";
import type { EntradaCaso, ResultadoFlujo } from "../flujo/procesar.js";
import { resumenAvisos } from "../flujo/resumen.js";
import { AYUDA, noAutorizado, partirMensaje, rechazoFoto, rechazoTexto, SIN_CASO } from "./mensajes.js";
import { tipoDeError, type Registrar } from "./registro.js";
import { LIMITES, Sesiones, TIPOS_FOTO, type Caso, type RechazoFoto } from "./sesion.js";

/**
 * Adaptador de Telegram (ADR-0002): recibe el caso, lo guarda en memoria y llama al flujo.
 * No contiene reglas de negocio. Todo lo que hace con el exterior se inyecta, para probarlo sin red.
 */
export interface DependenciasBot {
  config: Pick<Config, "usuariosAutorizados" | "maxFotosPorCaso" | "minutosCasoAbierto" | "modeloFotos">;
  /** Procesa un caso completo (src/flujo/procesar.ts con sus dependencias ya puestas). */
  procesar: (entrada: EntradaCaso) => Promise<ResultadoFlujo>;
  /** Descarga un archivo de Telegram a memoria. */
  descargar: (bot: Bot, fileId: string) => Promise<Uint8Array>;
  registrar: Registrar;
  /** Espera antes de confirmar un grupo de fotos (los álbumes llegan foto a foto). */
  msConfirmacion?: number;
  ahora?: () => number;
}

/** Descarga real: getFile + fetch. La URL lleva el token: nunca se registra. */
export async function descargarDeTelegram(bot: Bot, fileId: string): Promise<Uint8Array> {
  const archivo = await bot.api.getFile(fileId);
  if (!archivo.file_path) throw new Error("Telegram no devolvió la ruta del archivo");
  const respuesta = await fetch(`https://api.telegram.org/file/bot${bot.token}/${archivo.file_path}`);
  if (!respuesta.ok) throw new Error(`Descarga fallida (${respuesta.status})`);
  return new Uint8Array(await respuesta.arrayBuffer());
}

/** Confirmaciones agrupadas por chat: un álbum de 10 fotos da 1 mensaje, no 10. */
class Confirmaciones {
  private readonly pendientes = new Map<number, { fotos: Map<string, number>; rechazos: Set<string>; temporizador: NodeJS.Timeout }>();

  constructor(private readonly ms: number, private readonly enviar: (chat: number, texto: string) => Promise<void>) {}

  foto(chat: number, zona: string, totalCaso: () => number): void {
    const p = this.pendiente(chat, totalCaso);
    p.fotos.set(zona, (p.fotos.get(zona) ?? 0) + 1);
  }

  rechazo(chat: number, texto: string, totalCaso: () => number): void {
    this.pendiente(chat, totalCaso).rechazos.add(texto);
  }

  private pendiente(chat: number, totalCaso: () => number) {
    const existente = this.pendientes.get(chat);
    if (existente) {
      existente.temporizador.refresh();
      return existente;
    }
    const nuevo = {
      fotos: new Map<string, number>(),
      rechazos: new Set<string>(),
      temporizador: setTimeout(() => {
        this.pendientes.delete(chat);
        const lineas = [
          ...[...nuevo.fotos].map(([zona, n]) => `📷 ${zona}: ${n} foto${n === 1 ? "" : "s"} añadida${n === 1 ? "" : "s"}.`),
          ...nuevo.rechazos,
        ];
        if (nuevo.fotos.size > 0) lineas.push(`Total del caso: ${totalCaso()} fotos.`);
        void this.enviar(chat, lineas.join("\n"));
      }, this.ms),
    };
    this.pendientes.set(chat, nuevo);
    return nuevo;
  }

  detener(): void {
    for (const p of this.pendientes.values()) clearTimeout(p.temporizador);
    this.pendientes.clear();
  }
}

export function crearBot(bot: Bot, d: DependenciasBot): { detener: () => void } {
  const ahora = d.ahora ?? Date.now;
  const sesiones = new Sesiones(d.config.maxFotosPorCaso, d.config.minutosCasoAbierto);
  const autorizados = new Set(d.config.usuariosAutorizados);
  const yaAvisados = new Set<number>();
  const enviar = async (chat: number, texto: string) => {
    for (const parte of partirMensaje(texto)) await bot.api.sendMessage(chat, parte);
  };
  const confirmaciones = new Confirmaciones(d.msConfirmacion ?? 1500, enviar);

  // Solo chats privados de usuarios autorizados (docs/05).
  bot.use(async (ctx, next) => {
    const chat = ctx.chat;
    if (chat && chat.type !== "private") {
      if (ctx.myChatMember?.new_chat_member.status !== "left") {
        d.registrar({ evento: "grupo_abandonado" });
        await ctx.api.leaveChat(chat.id).catch(() => undefined);
      }
      return;
    }
    const usuario = ctx.from?.id;
    if (usuario === undefined) return;
    if (!autorizados.has(usuario)) {
      if (!yaAvisados.has(usuario) && ctx.message) {
        yaAvisados.add(usuario);
        d.registrar({ evento: "no_autorizado", usuario });
        await ctx.reply(noAutorizado(usuario));
      }
      return;
    }
    await next();
  });

  const conCaso = (ctx: Context): Caso | undefined => (ctx.from ? sesiones.de(ctx.from.id) : undefined);

  bot.command(["start", "ayuda", "help"], (ctx) => ctx.reply(AYUDA));

  bot.command("nuevo", async (ctx) => {
    const usuario = ctx.from?.id ?? 0;
    const r = sesiones.nuevo(usuario, ahora());
    if (!r) return void (await ctx.reply(rechazoTexto.procesando));
    d.registrar({ evento: "caso_nuevo", usuario });
    await ctx.reply(`${r.descartado ? "Se descartó el caso anterior. " : ""}Caso nuevo. Envía el texto del caso; luego /zona <nombre> y sus fotos. /ayuda para más detalles.`);
  });

  bot.command("cancelar", async (ctx) => {
    const usuario = ctx.from?.id ?? 0;
    if (sesiones.de(usuario)?.procesando) return void (await ctx.reply(rechazoTexto.procesando));
    const habia = sesiones.cerrar(usuario);
    if (habia) d.registrar({ evento: "caso_cancelado", usuario });
    await ctx.reply(habia ? "Caso descartado." : SIN_CASO);
  });

  bot.command("estado", async (ctx) => {
    const caso = conCaso(ctx);
    await ctx.reply(caso ? caso.estado() : SIN_CASO);
  });

  bot.command("zona", async (ctx) => {
    const caso = conCaso(ctx);
    if (!caso) return void (await ctx.reply(SIN_CASO));
    const r = caso.fijarZona(ctx.match);
    await ctx.reply(r.ok
      ? `📍 Zona: ${r.zona}${r.nueva ? "" : " (ya existía: las fotos se añaden a ella)"}. Envía sus fotos.`
      : `Escribe el nombre de la zona después del comando (máximo ${LIMITES.caracteresZona} caracteres), p. ej. /zona Bedroom.`);
  });

  bot.command("generar", async (ctx) => {
    const usuario = ctx.from?.id ?? 0;
    const chat = ctx.chat.id;
    const caso = sesiones.de(usuario);
    if (!caso) return void (await ctx.reply(SIN_CASO));
    if (caso.procesando) return void (await ctx.reply(rechazoTexto.procesando));
    if (caso.caracteres() === 0) return void (await ctx.reply("Falta el texto del caso: envíalo antes de /generar."));
    caso.procesando = true;
    const fotos = caso.numeroDeFotos();
    await ctx.reply(`⏳ Procesando el caso${fotos > 0 ? ` con ${fotos} fotos` : ""}. Tarda alrededor de ${fotos > 0 ? "30–60" : "10"} segundos.`);
    // En segundo plano: el bot sigue atendiendo a los demás usuarios mientras tanto.
    void generar(usuario, chat, caso);
  });

  async function generar(usuario: number, chat: number, caso: Caso): Promise<void> {
    const inicio = ahora();
    const escribiendo = setInterval(() => void bot.api.sendChatAction(chat, "upload_document").catch(() => undefined), 4500);
    try {
      const r = await d.procesar(caso.entrada());
      for (const a of r.archivos) await bot.api.sendDocument(chat, new InputFile(a.bytes, a.nombre));
      await enviar(chat, resumenAvisos(r.archivos.map((a) => a.nombre), r.avisos));
      d.registrar({
        evento: "caso_generado", usuario, fotos: caso.numeroDeFotos(), fotosLeidas: r.fotosLeidas,
        documentos: r.archivos.length, avisos: r.avisos.length, ms: ahora() - inicio,
        tokensEntrada: r.usos.reduce((n, u) => n + u.tokensEntrada, 0),
        tokensSalida: r.usos.reduce((n, u) => n + u.tokensSalida, 0),
        costeUsd: Number(costeDeUsos(r.usos, d.config.modeloFotos).toFixed(4)),
      });
    } catch (error) {
      d.registrar({ evento: "error", usuario, tipoError: tipoDeError(error), ms: ahora() - inicio });
      await enviar(chat, "❌ No se pudo procesar el caso por un error interno. El caso se descartó: vuelve a enviarlo con /nuevo.")
        .catch(() => undefined);
    } finally {
      clearInterval(escribiendo);
      sesiones.cerrar(usuario); // ADR-0004: nada queda en memoria tras responder.
    }
  }

  bot.on("message:text", async (ctx) => {
    if (ctx.message.text.startsWith("/")) return void (await ctx.reply(`Comando desconocido.\n\n${AYUDA}`));
    const caso = conCaso(ctx);
    if (!caso) return void (await ctx.reply(SIN_CASO));
    const r = caso.agregarTexto(ctx.message.text);
    await ctx.reply(r.ok ? `📝 Texto añadido (${r.caracteres} caracteres en total).` : rechazoTexto[r.motivo]);
  });

  /** Foto comprimida o imagen enviada como archivo. El pie, si lo hay, fija la zona antes. */
  async function recibirFoto(ctx: Context, fileId: string, tamano: number | undefined, extension: string, nombre?: string) {
    const caso = conCaso(ctx);
    const chat = ctx.chat?.id;
    if (chat === undefined) return;
    if (!caso) return void (await ctx.reply(SIN_CASO));
    const total = () => caso.numeroDeFotos();
    const pie = ctx.message?.caption?.trim();
    if (pie) {
      const z = caso.fijarZona(pie);
      if (!z.ok) return void confirmaciones.rechazo(chat, `El pie «${pie.slice(0, 50)}» no vale como zona (máximo ${LIMITES.caracteresZona} caracteres).`, total);
    }
    const rechazar = (m: RechazoFoto) => confirmaciones.rechazo(chat, rechazoFoto(m, d.config.maxFotosPorCaso), total);
    if (tamano !== undefined && tamano > LIMITES.bytesFoto) return void rechazar("demasiado_grande");
    const bytes = await d.descargar(bot, fileId);
    const r = caso.agregarFoto(bytes, extension, nombre);
    if (r.ok) confirmaciones.foto(chat, r.zona, total);
    else rechazar(r.motivo);
  }

  bot.on("message:photo", async (ctx) => {
    const mayor = ctx.message.photo.at(-1); // Telegram ordena los tamaños de menor a mayor.
    if (mayor) await recibirFoto(ctx, mayor.file_id, mayor.file_size, ".jpg");
  });

  bot.on("message:document", async (ctx) => {
    const doc = ctx.message.document;
    const tipo = doc.mime_type ?? "";
    const nombre = doc.file_name ?? "archivo";
    const extensionFoto = TIPOS_FOTO[tipo];
    if (extensionFoto) return void (await recibirFoto(ctx, doc.file_id, doc.file_size, extensionFoto, nombre));
    if (tipo !== "application/pdf") return void (await ctx.reply(`«${nombre}» no es una foto (JPEG, PNG o WebP) ni un PDF: se ignoró.`));
    const caso = conCaso(ctx);
    if (!caso) return void (await ctx.reply(SIN_CASO));
    if (caso.procesando) return void (await ctx.reply(rechazoTexto.procesando));
    if ((doc.file_size ?? 0) > LIMITES.bytesContrato) return void (await ctx.reply("El PDF pasa de 20 MB: se ignoró."));
    const r = caso.ponerContrato(nombre, await d.descargar(bot, doc.file_id));
    await ctx.reply(`📄 Contrato firmado recibido: «${nombre}»${r.reemplazado ? ` (sustituye a «${r.reemplazado}»)` : ""}. No se envía a Claude.`);
  });

  bot.on("message", (ctx) => ctx.reply("Este tipo de mensaje no se usa. Envía texto, fotos o el PDF del contrato."));

  bot.catch((e) => {
    d.registrar({ evento: "error", ...(e.ctx.from ? { usuario: e.ctx.from.id } : {}), tipoError: tipoDeError(e.error) });
    void e.ctx.reply("❌ Error interno al procesar ese mensaje. Inténtalo otra vez.").catch(() => undefined);
  });

  // Casos abiertos sin /generar durante más de MINUTOS_CASO_ABIERTO (docs/05).
  const reloj = setInterval(() => {
    for (const usuario of sesiones.caducar(ahora())) {
      d.registrar({ evento: "caso_caducado", usuario });
      void bot.api.sendMessage(usuario, `El caso se descartó porque llevaba más de ${d.config.minutosCasoAbierto} minutos abierto sin /generar.`)
        .catch(() => undefined);
    }
  }, 60_000);

  return {
    detener: () => {
      clearInterval(reloj);
      confirmaciones.detener();
    },
  };
}
