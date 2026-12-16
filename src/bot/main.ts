/**
 * Arranque del bot de Telegram (Fase 6, ADR-0002): `npm start` (compilado) o `npm run bot` (desarrollo).
 * Long polling: funciona igual en este ordenador y en un VPS, sin dominio ni HTTPS.
 * Llama a la API de Claude con cada /generar (con coste): solo lo usan los IDs autorizados.
 */
import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Bot, GrammyError } from "grammy";
import { cargarArchivoEnv, cargarConfig, ErrorDeConfiguracion, requerir } from "../config.js";
import { procesarEntrada } from "../flujo/procesar.js";
import { ARCHIVOS_PLANTILLA, cargarPlantillas } from "../pdf/generador.js";
import { crearBot, descargarDeTelegram } from "./bot.js";
import { registrarEnConsola } from "./registro.js";

const CARPETA_PLANTILLAS = "data/private/plantillas";

cargarArchivoEnv();
const config = cargarConfig();
if (config.usuariosAutorizados.length === 0) {
  throw new ErrorDeConfiguracion("AUTHORIZED_USER_IDS está vacío en .env: nadie podría usar el bot.");
}
for (const archivo of Object.values(ARCHIVOS_PLANTILLA)) {
  if (!existsSync(join(CARPETA_PLANTILLAS, archivo))) {
    throw new ErrorDeConfiguracion(`Falta la plantilla ${join(CARPETA_PLANTILLAS, archivo)}.`);
  }
}
const cliente = new Anthropic({ apiKey: requerir(config, "anthropicApiKey") });
const plantillas = await cargarPlantillas(CARPETA_PLANTILLAS);
const bot = new Bot(requerir(config, "telegramBotToken"));
// C10: sin el nombre de la empresa B, un contrato de MOLD se tomaría por uno de mitigación.
const empresaContratoMold = requerir(config, "empresaContratoMold");

const { detener } = crearBot(bot, {
  config,
  procesar: (entrada) => procesarEntrada(entrada, {
    cliente,
    extraccion: { modelo: config.modeloExtraccion, effort: config.effortExtraccion },
    fotos: { modelo: config.modeloFotos, effort: config.effortFotos },
    plantillas,
    tecnicos: { principal: config.tecnicoPrincipal, ayudante: config.tecnicoAyudante },
    empresaContratoMold,
    hoy: new Date().toLocaleDateString("sv-SE"),
  }),
  descargar: descargarDeTelegram,
  registrar: registrarEnConsola,
});

/** Errores de arranque con una explicación para el usuario (README, «Problemas frecuentes»). */
function explicar(error: unknown): never {
  if (error instanceof GrammyError && error.error_code === 401) {
    throw new ErrorDeConfiguracion("Telegram rechazó TELEGRAM_BOT_TOKEN: revisa el token en .env (o genera otro en @BotFather).");
  }
  if (error instanceof GrammyError && error.error_code === 409) {
    throw new ErrorDeConfiguracion("Ya hay otro proceso del bot funcionando con este token (en otra terminal u otro equipo): páralo antes.");
  }
  throw error;
}

await bot.api.setMyCommands([
  { command: "nuevo", description: "Empezar un caso" },
  { command: "zona", description: "Zona de las fotos siguientes: /zona Bedroom" },
  { command: "estado", description: "Qué lleva el caso" },
  { command: "generar", description: "Generar los PDF" },
  { command: "cancelar", description: "Descartar el caso" },
  { command: "ayuda", description: "Cómo enviar un caso" },
]).catch(explicar);

const parar = () => {
  detener();
  void bot.stop();
};
process.once("SIGINT", parar);
process.once("SIGTERM", parar);

registrarEnConsola({ evento: "arranque", usuariosAutorizados: config.usuariosAutorizados.length });
await bot.start({ allowed_updates: ["message", "my_chat_member"] }).catch(explicar);
