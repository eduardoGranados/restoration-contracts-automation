/**
 * Evaluación de las llamadas a Claude (docs/06, Fase 4).
 *
 *   npm run evaluar -- --llamada extraccion|fotos --modelo claude-haiku-5-5 [--effort low]
 *                      [--repeticiones 3] [--solo S01,case-02] [--confirmar]
 *
 * Sin --confirmar NO llama a la API: muestra cuántas llamadas haría y su coste estimado.
 * Con --confirmar (solo con la aprobación del usuario, docs/06) llama a la API y deja el informe
 * en data/private/eval/informes/ (puede contener datos reales: fuera de git).
 * Por pantalla solo salen identificadores, campos y cifras: nunca valores de los casos.
 */
import Anthropic from "@anthropic-ai/sdk";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { cargarArchivoEnv, cargarConfig, EFFORTS, MODELOS } from "../config.js";
import { extraerCaso } from "../claude/extractor.js";
import type { Effort, Modelo, Uso } from "../claude/llamada.js";
import { conLimite, leerFoto } from "../claude/medidor.js";
import { coste, TOKENS_ESTIMADOS as ESTIMACION, usd } from "../claude/precios.js";
import { activaEscalada, compararCaso, compararFoto, type Fallo, type ResultadoFoto } from "../evaluacion/comparar.js";
import { cargarFotos, cargarReales, cargarSinteticos } from "../evaluacion/conjuntos.js";

const salida = (texto: string) => process.stdout.write(`${texto}\n`);

const { values: args } = parseArgs({
  options: {
    llamada: { type: "string" },
    modelo: { type: "string" },
    effort: { type: "string" },
    repeticiones: { type: "string", default: "3" },
    solo: { type: "string" },
    confirmar: { type: "boolean", default: false },
  },
});

function fallar(mensaje: string): never {
  process.stderr.write(`${mensaje}\n`);
  process.exit(1);
}

cargarArchivoEnv();
const config = cargarConfig();
const llamada = args.llamada;
if (llamada !== "extraccion" && llamada !== "fotos") fallar("--llamada debe ser extraccion o fotos");
const modelo = (args.modelo ?? (llamada === "extraccion" ? config.modeloExtraccion : config.modeloFotos)) as Modelo;
if (!MODELOS.includes(modelo)) fallar(`--modelo debe ser uno de: ${MODELOS.join(", ")}`);
const effort = (args.effort ?? (llamada === "extraccion" ? config.effortExtraccion : config.effortFotos)) as Effort;
if (!EFFORTS.includes(effort)) fallar(`--effort debe ser uno de: ${EFFORTS.join(", ")}`);
const repeticiones = Number(args.repeticiones);
if (!Number.isInteger(repeticiones) || repeticiones < 1) fallar("--repeticiones debe ser un entero positivo");
const solo = args.solo?.split(",").map((s) => s.trim()).filter(Boolean);
const elegido = (id: string) => !solo || solo.some((s) => id === s || id.startsWith(`${s}/`));

const opciones = { modelo, effort };
const marca = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${llamada}-${modelo}-${effort}`;
const carpetaInformes = "data/private/eval/informes";

interface Totales { entrada: number; salida: number; ms: number; llamadas: number; modelos: Set<string> }
const totales: Totales = { entrada: 0, salida: 0, ms: 0, llamadas: 0, modelos: new Set() };
const sumar = (uso: Uso | null) => {
  if (!uso) return;
  totales.entrada += uso.tokensEntrada;
  totales.salida += uso.tokensSalida;
  totales.ms += uso.ms;
  totales.llamadas++;
  totales.modelos.add(uso.modelo);
};

function previsualizar(n: number): void {
  const e = ESTIMACION[llamada as "extraccion" | "fotos"];
  salida(`Evaluación «${llamada}» con ${modelo} (effort ${effort}), ${repeticiones} repeticiones.`);
  salida(`Haría ${n} llamadas a la API. Coste estimado: ~${usd(coste(modelo, n * e.entrada, n * e.salida))}.`);
  salida("No se ha llamado a la API. Para ejecutarla (con aprobación del usuario), añade --confirmar.");
}

function cliente(): Anthropic {
  return config.anthropicApiKey ? new Anthropic({ apiKey: config.anthropicApiKey }) : new Anthropic();
}

function resumenUso(): string[] {
  return [
    `Llamadas con respuesta: ${totales.llamadas}. Modelos que respondieron: ${[...totales.modelos].join(", ") || "-"}.`,
    `Tokens: ${totales.entrada} de entrada, ${totales.salida} de salida. Coste real: ${usd(coste(modelo, totales.entrada, totales.salida))}` +
      (totales.llamadas > 0 ? ` (${usd(coste(modelo, totales.entrada, totales.salida) / totales.llamadas)} por llamada).` : "."),
    `Tiempo medio por llamada: ${totales.llamadas > 0 ? Math.round(totales.ms / totales.llamadas) : 0} ms.`,
  ];
}

async function evaluarExtraccion(): Promise<void> {
  const casos = [...(await cargarSinteticos()), ...(await cargarReales())].filter((c) => elegido(c.id));
  const tareas = casos.flatMap((c) => Array.from({ length: repeticiones }, (_, rep) => ({ c, rep: rep + 1 })));
  if (!args.confirmar) return previsualizar(tareas.length);

  const api = cliente();
  const resultados = await conLimite(tareas, 3, async ({ c, rep }) => {
    const r = await extraerCaso(api, opciones, c.texto, c.zonasIndicadas);
    sumar(r.uso);
    const fallos: Fallo[] = r.ok ? compararCaso(c.esperado, r.datos) : [{ campo: "(llamada)", esperado: "ok", obtenido: r.motivo }];
    return { id: c.id, real: c.real, rep, fallos, escalada: r.ok ? activaEscalada(r.datos) : true, obtenido: r.ok ? r.datos : null };
  });

  const porCaso = casos.map((c) => {
    const rs = resultados.filter((r) => r.id === c.id);
    return { id: c.id, correcto: rs.every((r) => r.fallos.length === 0), rs };
  });
  const porCampo = new Map<string, number>();
  for (const r of resultados) for (const f of r.fallos) porCampo.set(f.campo, (porCampo.get(f.campo) ?? 0) + 1);
  const fallidas = resultados.filter((r) => r.fallos.length > 0);
  const sinEscalada = fallidas.filter((r) => !r.escalada);

  const resumen = [
    `# Evaluación extracción · ${modelo} · effort ${effort} · ${repeticiones} repeticiones`,
    "",
    `Casos correctos en todas las repeticiones: ${porCaso.filter((c) => c.correcto).length} de ${porCaso.length}.`,
    `Casos con fallos: ${porCaso.filter((c) => !c.correcto).map((c) => c.id).join(", ") || "ninguno"}.`,
    `Fallos por campo: ${[...porCampo].map(([k, v]) => `${k} ×${v}`).join(", ") || "ninguno"}.`,
    `Escalada (docs/06): ${fallidas.length} ejecuciones fallidas; ${sinEscalada.length} no habrían activado la repetición con Sonnet` +
      (sinEscalada.length > 0 ? ` (${sinEscalada.map((r) => `${r.id}#${r.rep}`).join(", ")}).` : "."),
    ...resumenUso(),
  ];
  const detalle = porCaso.flatMap((c) => c.rs.filter((r) => r.fallos.length > 0).map((r) =>
    [`## ${r.id} · repetición ${r.rep}${r.escalada ? " (activaría escalada)" : ""}`,
      ...r.fallos.map((f) => `- ${f.campo}: esperado ${JSON.stringify(f.esperado)} · obtenido ${JSON.stringify(f.obtenido)}`)].join("\n")));
  await guardar(resumen, detalle, resultados);
}

async function evaluarFotos(): Promise<void> {
  const fotos = (await cargarFotos()).filter((f) => elegido(f.id));
  const tareas = fotos.flatMap((f) => Array.from({ length: repeticiones }, (_, rep) => ({ f, rep: rep + 1 })));
  if (!args.confirmar) return previsualizar(tareas.length);

  const api = cliente();
  const resultados = await conLimite(tareas, 4, async ({ f, rep }) => {
    const r = await leerFoto(api, opciones, f);
    sumar(r.uso);
    const obtenido = r.ok ? r.datos : null;
    const resultado: ResultadoFoto = compararFoto(f.esperado, obtenido);
    return { id: f.id, rep, resultado, esperado: f.esperado, obtenido, motivo: r.ok ? null : r.motivo };
  });

  const cuenta = (t: ResultadoFoto) => resultados.filter((r) => r.resultado === t).length;
  const correctas = fotos.filter((f) => resultados.filter((r) => r.id === f.id).every((r) => r.resultado === "acierto"));
  const resumen = [
    `# Evaluación fotos · ${modelo} · effort ${effort} · ${repeticiones} repeticiones`,
    "",
    `Fotos correctas en todas las repeticiones: ${correctas.length} de ${fotos.length}.`,
    `Lecturas: ${cuenta("acierto")} aciertos, ${cuenta("fallo")} con dígitos distintos SIN aviso, ` +
      `${cuenta("avisada")} con dígitos distintos pero avisadas (confianza baja), ` +
      `${cuenta("falso_positivo")} falsos positivos, ${cuenta("falso_negativo")} falsos negativos (de ${resultados.length}).`,
    ...resumenUso(),
  ];
  const detalle = resultados.filter((r) => r.resultado !== "acierto").map((r) =>
    `- ${r.id} #${r.rep}: ${r.resultado} · esperado ${JSON.stringify([r.esperado.rh, r.esperado.tempF])} · ` +
    `obtenido ${r.obtenido ? JSON.stringify([r.obtenido.rh, r.obtenido.tempF, r.obtenido.confianza]) : `error (${r.motivo ?? "?"})`}`);
  await guardar(resumen, detalle, resultados);
}

async function guardar(resumen: string[], detalle: string[], crudo: unknown): Promise<void> {
  await mkdir(carpetaInformes, { recursive: true });
  const md = join(carpetaInformes, `${marca}.md`);
  await writeFile(md, `${resumen.join("\n")}\n\n# Detalle de fallos\n\n${detalle.join("\n\n") || "Ninguno."}\n`);
  await writeFile(join(carpetaInformes, `${marca}.json`), JSON.stringify(crudo, null, 2));
  salida(resumen.join("\n"));
  salida(`\nInforme: ${md}`);
}

await (llamada === "extraccion" ? evaluarExtraccion() : evaluarFotos());
