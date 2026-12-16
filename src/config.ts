import { existsSync } from "node:fs";
import { z } from "zod";

/** Modelos candidatos (docs/05 y docs/06). Se elige uno por llamada tras la evaluación. */
export const MODELOS = ["claude-sonnet-5-5", "claude-haiku-5-5"] as const;
export const EFFORTS = ["low", "medium", "high"] as const;

const listaDeIds = z
  .string()
  .transform((s) => s.split(",").map((p) => p.trim()).filter((p) => p.length > 0))
  .pipe(z.array(z.string().regex(/^\d+$/, "Cada ID de Telegram debe ser numérico").transform(Number)));

const textoOpcional = z
  .string()
  .optional()
  .transform((s) => (s === undefined || s.trim() === "" ? undefined : s.trim()));

const enteroPositivo = (porDefecto: number) => z.coerce.number().int().positive().default(porDefecto);

const EsquemaEnv = z.object({
  ANTHROPIC_API_KEY: textoOpcional,
  TELEGRAM_BOT_TOKEN: textoOpcional,
  // Técnicos fijos de la HOJA DE TRABAJO (H1). Datos personales: solo en .env.
  TECNICO_PRINCIPAL: textoOpcional,
  TECNICO_AYUDANTE: textoOpcional,
  // Nombre de la empresa del contrato de MOLD, tal como va impreso en su pág. 1 (C10). Fuera del código: no se versiona.
  EMPRESA_CONTRATO_MOLD: textoOpcional,
  AUTHORIZED_USER_IDS: listaDeIds.default([]),
  // Valores provisionales hasta la evaluación (docs/06).
  MODELO_EXTRACCION: z.enum(MODELOS).default("claude-haiku-5-5"),
  MODELO_FOTOS: z.enum(MODELOS).default("claude-haiku-5-5"),
  EFFORT_EXTRACCION: z.enum(EFFORTS).default("medium"),
  EFFORT_FOTOS: z.enum(EFFORTS).default("high"),
  // Límites de entrada (docs/05, confirmados por el usuario).
  MAX_FOTOS_POR_CASO: enteroPositivo(60),
  MINUTOS_CASO_ABIERTO: enteroPositivo(60),
});

export interface Config {
  anthropicApiKey: string | undefined;
  telegramBotToken: string | undefined;
  tecnicoPrincipal: string | undefined;
  tecnicoAyudante: string | undefined;
  /** C10: nombre impreso en la pág. 1 del contrato de MOLD. */
  empresaContratoMold: string | undefined;
  usuariosAutorizados: readonly number[];
  modeloExtraccion: (typeof MODELOS)[number];
  modeloFotos: (typeof MODELOS)[number];
  effortExtraccion: (typeof EFFORTS)[number];
  effortFotos: (typeof EFFORTS)[number];
  maxFotosPorCaso: number;
  minutosCasoAbierto: number;
}

export class ErrorDeConfiguracion extends Error {
  override name = "ErrorDeConfiguracion";
}

/**
 * Lee y valida la configuración desde las variables de entorno.
 * Los secretos son opcionales aquí: cada componente exige los suyos con `requerir`.
 */
export function cargarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = EsquemaEnv.safeParse(env);
  if (!r.success) {
    const detalles = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ErrorDeConfiguracion(`Configuración inválida en .env → ${detalles}`);
  }
  const e = r.data;
  return {
    anthropicApiKey: e.ANTHROPIC_API_KEY,
    telegramBotToken: e.TELEGRAM_BOT_TOKEN,
    tecnicoPrincipal: e.TECNICO_PRINCIPAL,
    tecnicoAyudante: e.TECNICO_AYUDANTE,
    empresaContratoMold: e.EMPRESA_CONTRATO_MOLD,
    usuariosAutorizados: e.AUTHORIZED_USER_IDS,
    modeloExtraccion: e.MODELO_EXTRACCION,
    modeloFotos: e.MODELO_FOTOS,
    effortExtraccion: e.EFFORT_EXTRACCION,
    effortFotos: e.EFFORT_FOTOS,
    maxFotosPorCaso: e.MAX_FOTOS_POR_CASO,
    minutosCasoAbierto: e.MINUTOS_CASO_ABIERTO,
  };
}

/** Devuelve un valor obligatorio de la configuración o lanza un error que nombra la variable. */
const VARIABLES = {
  anthropicApiKey: "ANTHROPIC_API_KEY",
  telegramBotToken: "TELEGRAM_BOT_TOKEN",
  empresaContratoMold: "EMPRESA_CONTRATO_MOLD",
} as const;

export function requerir(config: Config, clave: keyof typeof VARIABLES): string {
  const valor = config[clave];
  if (valor === undefined) throw new ErrorDeConfiguracion(`Falta ${VARIABLES[clave]} en .env`);
  return valor;
}

/** Carga `.env` (si existe) en `process.env` con el soporte nativo de Node. */
export function cargarArchivoEnv(ruta = ".env"): void {
  if (existsSync(ruta)) process.loadEnvFile(ruta);
}
