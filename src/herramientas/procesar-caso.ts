/**
 * Procesa una carpeta de caso de principio a fin, sin Telegram (Fase 5, docs/07).
 *
 *   npm run procesar -- <carpeta de caso> [--salida <carpeta>] [--confirmar]
 *
 * Sin --confirmar NO llama a la API: muestra qué se enviaría y el coste estimado.
 * Con --confirmar llama a Claude (extracción + una llamada por foto), genera los PDF y deja en la
 * carpeta de salida los PDF y avisos.txt. Por defecto: <caso>/salida/ (dentro de data/private,
 * fuera de git). El contrato firmado nunca se envía a Claude.
 */
import Anthropic from "@anthropic-ai/sdk";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { cargarArchivoEnv, cargarConfig, requerir } from "../config.js";
import { coste, costeDeUsos, TOKENS_ESTIMADOS, usd } from "../claude/precios.js";
import { leerCarpetaCaso } from "../flujo/carpeta.js";
import { procesarEntrada, zonasDeFotos } from "../flujo/procesar.js";
import { resumenAvisos } from "../flujo/resumen.js";
import { cargarPlantillas } from "../pdf/generador.js";

const CARPETA_PLANTILLAS = "data/private/plantillas";
const salida = (texto: string) => process.stdout.write(`${texto}\n`);

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    salida: { type: "string" },
    confirmar: { type: "boolean", default: false },
  },
});

const carpeta = positionals[0];
if (carpeta === undefined || positionals.length > 1) {
  process.stderr.write("Uso: npm run procesar -- <carpeta de caso> [--salida <carpeta>] [--confirmar]\n");
  process.exit(1);
}

cargarArchivoEnv();
const config = cargarConfig();
const { entrada, base, notas } = await leerCarpetaCaso(carpeta);
const carpetaSalida = args.salida ?? (basename(resolve(base)) === "entrada" ? join(dirname(base), "salida") : join(base, "salida"));

if (entrada.fotos.length > config.maxFotosPorCaso) {
  process.stderr.write(`El caso tiene ${entrada.fotos.length} fotos; el límite es ${config.maxFotosPorCaso} (MAX_FOTOS_POR_CASO).\n`);
  process.exit(1);
}

const zonas = zonasDeFotos(entrada.fotos);
salida(`Caso: ${base}`);
salida(`Fotos: ${entrada.fotos.length} en ${zonas.length} zonas (${zonas.join(", ") || "ninguna"}). ` +
  `Contrato firmado: ${entrada.contratoPdf ? "sí (no se envía a Claude)" : "no"}.`);
salida(`Modelos: extracción ${config.modeloExtraccion} (${config.effortExtraccion}), fotos ${config.modeloFotos} (${config.effortFotos}).`);
for (const n of notas) salida(n);

if (!args.confirmar) {
  const e = TOKENS_ESTIMADOS;
  const estimado = coste(config.modeloExtraccion, e.extraccion.entrada, e.extraccion.salida) +
    coste(config.modeloFotos, entrada.fotos.length * e.fotos.entrada, entrada.fotos.length * e.fotos.salida);
  salida(`Haría como mucho ${1 + entrada.fotos.length} llamadas a la API. Coste estimado: ~${usd(estimado)}.`);
  salida("No se ha llamado a la API. Para procesarlo, añade --confirmar.");
  process.exit(0);
}

const inicio = Date.now();
const resultado = await procesarEntrada(entrada, {
  cliente: new Anthropic({ apiKey: requerir(config, "anthropicApiKey") }),
  extraccion: { modelo: config.modeloExtraccion, effort: config.effortExtraccion },
  fotos: { modelo: config.modeloFotos, effort: config.effortFotos },
  plantillas: await cargarPlantillas(CARPETA_PLANTILLAS),
  tecnicos: { principal: config.tecnicoPrincipal, ayudante: config.tecnicoAyudante },
  empresaContratoMold: requerir(config, "empresaContratoMold"),
  hoy: new Date().toLocaleDateString("sv-SE"),
});

await rm(carpetaSalida, { recursive: true, force: true });
await mkdir(carpetaSalida, { recursive: true });
for (const a of resultado.archivos) await writeFile(join(carpetaSalida, a.nombre), a.bytes);
const resumen = resumenAvisos(resultado.archivos.map((a) => a.nombre), resultado.avisos);
await writeFile(join(carpetaSalida, "avisos.txt"), `${resumen}\n`);

const tokens = resultado.usos.reduce((t, u) => ({ e: t.e + u.tokensEntrada, s: t.s + u.tokensSalida }), { e: 0, s: 0 });
salida(`\n${resumen}\n`);
salida(`Llamadas a Claude: ${resultado.usos.length} (fotos enviadas: ${resultado.fotosLeidas}). ` +
  `Tokens: ${tokens.e} de entrada, ${tokens.s} de salida. Coste: ${usd(costeDeUsos(resultado.usos, config.modeloFotos))}. ` +
  `Tiempo: ${Math.round((Date.now() - inicio) / 1000)} s.`);
salida(`Salida: ${carpetaSalida}`);
