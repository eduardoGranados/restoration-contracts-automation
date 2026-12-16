import { redondear } from "./numeros.js";

/** Constantes de Magnus (R5). */
const A = 17.62;
const B = 243.12;

/**
 * Dew Point en °F con la fórmula de Magnus (R5), redondeado a 1 decimal.
 * Los valores de los PDF de referencia son incorrectos: la referencia es esta fórmula.
 */
export function dewPointF(tempF: number, rh: number): number {
  if (!(rh > 0 && rh <= 100)) throw new RangeError(`RH fuera de rango: ${rh}`);
  const t = ((tempF - 32) * 5) / 9;
  const gamma = Math.log(rh / 100) + (A * t) / (B + t);
  const td = (B * gamma) / (A - gamma);
  return redondear((td * 9) / 5 + 32, 1);
}
