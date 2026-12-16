import type { LecturaFoto } from "../dominio/esquemas.js";
import type { Aviso, Lectura } from "../dominio/tipos.js";
import { aviso } from "./avisos.js";
import { dewPointF } from "./dewpoint.js";
import { limitar, media, redondear } from "./numeros.js";
import { acortar, claveZona } from "./texto.js";

/** Foto ya leída por Claude (llamada 2). `lectura = null` si la llamada falló. */
export interface FotoLeida {
  id: string;
  /** Zona indicada en el chat antes del grupo de fotos (Z1). */
  zona: string;
  lectura: LecturaFoto | null;
}

/** Largo máximo de la duda en el aviso (el prompt pide una frase corta). */
export const MAX_DUDA = 120;

/** Texto de la duda cuando Claude no explica qué dígito duda. */
export const DUDA_SIN_MOTIVO = "algún dígito no se distingue bien";

/**
 * Rangos de seguridad (docs/04). RH = 0 no es físico (y Magnus no lo admite).
 * Temperatura: 32–115 °F, ambiental lógico en Florida, interior y exterior (decisión del usuario,
 * 2026-12-03). Atrapa la confusión típica 7/6 → 1 en el primer dígito (79.57 leído como 19.51).
 */
export const RANGO_RH = { min: 0, max: 100 } as const;
export const RANGO_TEMP_F = { min: 32, max: 115 } as const;

/** R4: límites de RH y pasos por defecto con una sola lectura real. */
export const RH_INVENTADA = { min: 20, max: 100 } as const;
export const PASO_POR_DEFECTO = {
  interior: { tempF: 3, rh: -5 },
  exterior: { tempF: 3, rh: 0 },
} as const;
/** R4: la única lectura inventada por encima de la máxima real sube como mucho esto. */
export const TOPE_SOBRE_MAXIMA = { tempF: 3, rh: 5 } as const;

/**
 * Convierte las fotos leídas en lecturas válidas (docs/04, "Lo que valida el código después"):
 * descarta las fotos sin lectura, fuera de rango o duplicadas, y marca con `duda` las de
 * confianza media o baja (se usan igual; el aviso detallado se da al escribirlas).
 */
export function validarFotos(
  fotos: readonly FotoLeida[],
  esExterior: (zona: string) => boolean,
): { lecturas: Lectura[]; avisos: Aviso[] } {
  const lecturas: Lectura[] = [];
  const avisos: Aviso[] = [];
  const cuentas = new Map<string, { nombre: string; total: number; descartadas: number }>();
  const vistas = new Set<string>();

  for (const foto of fotos) {
    const clave = claveZona(foto.zona);
    let cuenta = cuentas.get(clave);
    if (!cuenta) {
      cuenta = { nombre: foto.zona.trim(), total: 0, descartadas: 0 };
      cuentas.set(clave, cuenta);
    }
    cuenta.total++;
    const zona = cuenta.nombre;
    const l = foto.lectura;

    if (l === null) {
      cuenta.descartadas++;
      avisos.push(aviso("advertencia", "FOTO_ERROR_LECTURA",
        `${zona}: no se pudo leer la foto ${foto.id}; se descartó.`, { zona }));
      continue;
    }
    if (!l.tieneLectura || l.rh === null || l.tempF === null) {
      cuenta.descartadas++;
      continue;
    }
    const rhValida = l.rh > RANGO_RH.min && l.rh <= RANGO_RH.max;
    const tempValida = l.tempF >= RANGO_TEMP_F.min && l.tempF <= RANGO_TEMP_F.max;
    if (!rhValida || !tempValida) {
      cuenta.descartadas++;
      avisos.push(aviso("advertencia", "FOTO_FUERA_DE_RANGO",
        `${zona}: la foto ${foto.id} da ${l.rh} %RH / ${l.tempF} °F, fuera de rango; se descartó.`, { zona }));
      continue;
    }
    const firma = `${clave}|${l.rh}|${l.tempF}`;
    if (vistas.has(firma)) {
      avisos.push(aviso("advertencia", "FOTO_DUPLICADA",
        `${zona}: la foto ${foto.id} repite la lectura ${l.rh} %RH / ${l.tempF} °F; se usó solo una.`, { zona }));
      continue;
    }
    vistas.add(firma);
    // Cualquier duda al leer (media o baja) se usa igual, pero viaja con la lectura: el aviso
    // detallado (documento, tabla, fila) se da donde se escribe (VALOR_DUDOSO, docs/04).
    lecturas.push({
      zona,
      exterior: esExterior(foto.zona),
      rh: l.rh,
      tempF: l.tempF,
      dewPointF: dewPointF(l.tempF, l.rh),
      origen: "foto",
      foto: foto.id,
      ...(l.confianza !== "alta" ? { duda: acortar(l.motivo ?? "", MAX_DUDA) || DUDA_SIN_MOTIVO } : {}),
    });
  }

  for (const c of cuentas.values()) {
    if (c.descartadas > 0) {
      avisos.push(aviso("info", "FOTOS_DESCARTADAS",
        `${c.nombre}: ${c.descartadas} de ${c.total} fotos descartadas (sin lectura válida).`, { zona: c.nombre }));
    }
  }
  return { lecturas, avisos };
}

/** R1: de menor a mayor temperatura; cada lectura conserva su RH y Dew Point. Orden estable. */
export function ordenarPorTemperatura(lecturas: readonly Lectura[]): Lectura[] {
  return [...lecturas].sort((a, b) => a.tempF - b.tempF);
}

/**
 * R4 (revisada 2026-12-02): genera `cantidad` lecturas **dentro del rango** de las reales de una zona.
 * - Una sola lectura va por encima de la máxima real, con un paso pequeño: el paso medio real,
 *   limitado a +3 °F y ±5 %RH (`TOPE_SOBRE_MAXIMA`).
 * - Las demás van al punto medio del mayor hueco de temperatura entre lecturas consecutivas
 *   (temperatura y RH interpoladas). Ante huecos iguales, el de menor temperatura.
 * - Con 1 sola lectura real no hay huecos: se sube con el paso por defecto (+3 °F; interior −5 %RH).
 * Determinista: mismas lecturas de entrada → mismas lecturas inventadas.
 * Devuelve `null` si no hay lecturas reales (Z2: no se inventa nada).
 */
export function inventarLecturas(
  reales: readonly Lectura[],
  cantidad: number,
): { nuevas: Lectura[]; pasoPorDefecto: boolean } | null {
  const orden = ordenarPorTemperatura(reales);
  const ultima = orden.at(-1);
  if (!ultima) return null;

  const crear = (tempF: number, rh: number): Lectura => {
    const t = redondear(limitar(tempF, RANGO_TEMP_F.min, RANGO_TEMP_F.max), 2);
    const h = redondear(limitar(rh, RH_INVENTADA.min, RH_INVENTADA.max), 2);
    return { zona: ultima.zona, exterior: ultima.exterior, rh: h, tempF: t, dewPointF: dewPointF(t, h), origen: "inventada" };
  };

  const pasoPorDefecto = orden.length === 1;
  if (pasoPorDefecto) {
    const def = ultima.exterior ? PASO_POR_DEFECTO.exterior : PASO_POR_DEFECTO.interior;
    const nuevas = Array.from({ length: cantidad }, (_, i) =>
      crear(ultima.tempF + def.tempF * (i + 1), ultima.rh + def.rh * (i + 1)));
    return { nuevas, pasoPorDefecto };
  }

  const anteriores = orden.slice(0, -1);
  const saltosT = orden.slice(1).map((l, i) => l.tempF - (anteriores[i]?.tempF ?? l.tempF));
  const saltosRH = orden.slice(1).map((l, i) => l.rh - (anteriores[i]?.rh ?? l.rh));
  const pasoT = Math.min(media(saltosT), TOPE_SOBRE_MAXIMA.tempF);
  const pasoRH = limitar(media(saltosRH), -TOPE_SOBRE_MAXIMA.rh, TOPE_SOBRE_MAXIMA.rh);

  const nuevas: Lectura[] = [];
  if (cantidad >= 1) nuevas.push(crear(ultima.tempF + pasoT, ultima.rh + pasoRH));

  // El resto, en los huecos (las inventadas en huecos también cuentan para los siguientes huecos).
  const puntos = [...orden];
  for (let n = 1; n < cantidad; n++) {
    let mejor = 0;
    for (let i = 1; i < puntos.length - 1; i++) {
      const hueco = (p: number) => (puntos[p + 1]?.tempF ?? 0) - (puntos[p]?.tempF ?? 0);
      if (hueco(i) > hueco(mejor)) mejor = i;
    }
    const a = puntos[mejor];
    const b = puntos[mejor + 1];
    if (!a || !b) break;
    const medio = crear((a.tempF + b.tempF) / 2, (a.rh + b.rh) / 2);
    puntos.splice(mejor + 1, 0, medio);
    nuevas.push(medio);
  }
  return { nuevas, pasoPorDefecto };
}
