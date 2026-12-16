/** Redondeo decimal estable (evita 1.005 → 1.00). */
export function redondear(valor: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round((valor + Number.EPSILON * Math.sign(valor)) * factor) / factor;
}

export function limitar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

export function media(valores: readonly number[]): number {
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}

/** Entero sin decimales; si no, 2 decimales (p. ej. FT2). */
export function formatoCantidad(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(2);
}
