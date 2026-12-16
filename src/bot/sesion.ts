import { MAX_BYTES_IMAGEN, type Foto } from "../claude/medidor.js";
import type { EntradaCaso } from "../flujo/procesar.js";
import { claveZona } from "../reglas/texto.js";

/**
 * Estado de los casos abiertos en el bot (ADR-0002, docs/05). Sin Telegram ni E/S: se prueba solo.
 * Todo en memoria (ADR-0004): al generar, cancelar o caducar, el caso se descarta.
 */

/** Límites de docs/05 que no vienen de la configuración. */
export const LIMITES = {
  /** La API de Claude no admite imágenes de más de 5 MB. */
  bytesFoto: MAX_BYTES_IMAGEN,
  /** Límite de descarga de la Bot API. */
  bytesContrato: 20 * 1024 * 1024,
  /** Protege el coste de la extracción (un caso real ronda los 3.000 caracteres). */
  caracteresTexto: 20_000,
  caracteresZona: 40,
} as const;

/** Tipos de imagen que se aceptan como archivo, con la extensión que necesita el medidor. */
export const TIPOS_FOTO: Readonly<Record<string, string>> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export type RechazoFoto = "sin_zona" | "limite_fotos" | "demasiado_grande" | "procesando";
export type RechazoTexto = "demasiado_largo" | "procesando";

export class Caso {
  private readonly textos: string[] = [];
  private readonly fotos: Foto[] = [];
  /** Clave de zona → nombre tal como se escribió la primera vez. */
  private readonly zonas = new Map<string, string>();
  private zonaActual: string | null = null;
  private contrato: { nombre: string; bytes: Uint8Array } | null = null;
  procesando = false;

  constructor(
    readonly creado: number,
    private readonly maxFotos: number,
  ) {}

  agregarTexto(texto: string): { ok: true; caracteres: number } | { ok: false; motivo: RechazoTexto } {
    if (this.procesando) return { ok: false, motivo: "procesando" };
    const limpio = texto.trim();
    if (this.caracteres() + limpio.length > LIMITES.caracteresTexto) return { ok: false, motivo: "demasiado_largo" };
    if (limpio.length > 0) this.textos.push(limpio);
    return { ok: true, caracteres: this.caracteres() };
  }

  /** Fija la zona de las fotos siguientes. Reutiliza la forma escrita la primera vez ("bedroom" → "Bedroom"). */
  fijarZona(nombre: string): { ok: true; zona: string; nueva: boolean } | { ok: false } {
    const limpio = nombre.trim().replace(/\s+/g, " ");
    if (limpio.length === 0 || limpio.length > LIMITES.caracteresZona) return { ok: false };
    const clave = claveZona(limpio);
    const existente = this.zonas.get(clave);
    this.zonaActual = existente ?? limpio;
    if (!existente) this.zonas.set(clave, limpio);
    return { ok: true, zona: this.zonaActual, nueva: !existente };
  }

  /**
   * Añade una foto a la zona actual. `nombreArchivo` solo si llegó como archivo.
   * El id («Bedroom #3») es lo que verá el usuario en los avisos.
   */
  agregarFoto(
    bytes: Uint8Array,
    extension: string,
    nombreArchivo?: string,
  ): { ok: true; id: string; zona: string } | { ok: false; motivo: RechazoFoto } {
    if (this.procesando) return { ok: false, motivo: "procesando" };
    if (this.zonaActual === null) return { ok: false, motivo: "sin_zona" };
    if (this.fotos.length >= this.maxFotos) return { ok: false, motivo: "limite_fotos" };
    if (bytes.byteLength > LIMITES.bytesFoto) return { ok: false, motivo: "demasiado_grande" };
    const zona = this.zonaActual;
    const n = this.fotos.filter((f) => claveZona(f.zona) === claveZona(zona)).length + 1;
    const id = `${zona} #${n}${nombreArchivo ? ` (${nombreArchivo})` : ""}`;
    this.fotos.push({ id, zona, nombre: `foto${extension}`, bytes });
    return { ok: true, id, zona };
  }

  /** Guarda el PDF del contrato firmado. Un segundo PDF sustituye al primero. */
  ponerContrato(nombre: string, bytes: Uint8Array): { reemplazado: string | null } {
    const anterior = this.contrato?.nombre ?? null;
    this.contrato = { nombre, bytes };
    return { reemplazado: anterior };
  }

  caracteres(): number {
    return this.textos.reduce((n, t) => n + t.length, 0);
  }

  numeroDeFotos(): number {
    return this.fotos.length;
  }

  /** Resumen para /estado (sin datos del caso: solo cifras y nombres de zona). */
  estado(): string {
    const porZona = [...this.zonas.values()].map((z) => {
      const n = this.fotos.filter((f) => claveZona(f.zona) === claveZona(z)).length;
      return `${z}: ${n} foto${n === 1 ? "" : "s"}`;
    });
    return [
      `Texto: ${this.caracteres() > 0 ? `${this.caracteres()} caracteres en ${this.textos.length} mensaje(s)` : "todavía no hay"}.`,
      `Fotos: ${this.fotos.length} de ${this.maxFotos} como máximo.${porZona.length > 0 ? `\n${porZona.map((z) => `- ${z}`).join("\n")}` : ""}`,
      `Zona actual: ${this.zonaActual ?? "ninguna (usa /zona <nombre>)"}.`,
      `Contrato firmado: ${this.contrato ? "sí" : "no"}.`,
    ].join("\n");
  }

  entrada(): EntradaCaso {
    return { texto: this.textos.join("\n\n"), fotos: [...this.fotos], contratoPdf: this.contrato?.bytes ?? null };
  }
}

/** Un caso por usuario (docs/05). `ahora` en milisegundos. */
export class Sesiones {
  private readonly casos = new Map<number, Caso>();

  constructor(
    private readonly maxFotos: number,
    private readonly minutosAbierto: number,
  ) {}

  /** `/nuevo`: abre un caso; descarta el anterior si lo había (y no se está procesando). */
  nuevo(usuario: number, ahora: number): { caso: Caso; descartado: boolean } | null {
    const anterior = this.casos.get(usuario);
    if (anterior?.procesando) return null;
    const caso = new Caso(ahora, this.maxFotos);
    this.casos.set(usuario, caso);
    return { caso, descartado: anterior !== undefined };
  }

  de(usuario: number): Caso | undefined {
    return this.casos.get(usuario);
  }

  cerrar(usuario: number): boolean {
    return this.casos.delete(usuario);
  }

  /** Descarta los casos abiertos hace más de MINUTOS_CASO_ABIERTO (no los que se están procesando). */
  caducar(ahora: number): number[] {
    const limite = this.minutosAbierto * 60_000;
    const caducados = [...this.casos].filter(([, c]) => !c.procesando && ahora - c.creado > limite).map(([u]) => u);
    for (const u of caducados) this.casos.delete(u);
    return caducados;
  }

  abiertos(): number {
    return this.casos.size;
  }
}
