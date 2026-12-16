/**
 * Registro técnico del bot (docs/05, ADR-0004): una línea JSON por evento en la salida estándar.
 * Solo cifras e identificadores técnicos: el tipo `Evento` no admite texto libre del caso, así
 * que nunca se registran nombres, direcciones, teléfonos, correos, pólizas, claims ni imágenes.
 */
export interface Evento {
  evento:
    | "arranque"
    | "no_autorizado"
    | "grupo_abandonado"
    | "caso_nuevo"
    | "caso_cancelado"
    | "caso_caducado"
    | "caso_generado"
    | "error";
  /** ID de Telegram del usuario (permitido por docs/05). */
  usuario?: number;
  fotos?: number;
  fotosLeidas?: number;
  documentos?: number;
  avisos?: number;
  ms?: number;
  tokensEntrada?: number;
  tokensSalida?: number;
  costeUsd?: number;
  /** Solo el tipo de error (nombre de la clase o código), nunca su mensaje. */
  tipoError?: string;
  usuariosAutorizados?: number;
}

export type Registrar = (e: Evento) => void;

export const registrarEnConsola: Registrar = (e) => {
  process.stdout.write(`${JSON.stringify({ fecha: new Date().toISOString(), ...e })}\n`);
};

/** Tipo de un error sin su mensaje (que podría contener datos). */
export function tipoDeError(error: unknown): string {
  if (error instanceof Error) {
    const estado = (error as { status?: unknown; error_code?: unknown }).status ?? (error as { error_code?: unknown }).error_code;
    return typeof estado === "number" ? `${error.name}:${estado}` : error.name;
  }
  return typeof error;
}
