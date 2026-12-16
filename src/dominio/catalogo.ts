import { z } from "zod";

/**
 * Catálogo cerrado de casillas de la HOJA DE TRABAJO (docs/04, "Catálogo de ítems").
 * Claude asigna cada ítem mencionado en el texto a uno de estos identificadores.
 */
export const SECCIONES = {
  equipos: ["air_mover", "injector", "dehumidifier", "afd", "hidroxyl", "prv"],
  instalacion: ["boomlif", "sacos_de_arena", "madera"],
  materialesRemovidos: [
    "carpet", "padding", "glued_carpet", "vinyl", "hardwood", "laminate", "tile", "tack_strip",
    "drywall", "baseboard", "insolation", "vanity", "door_casing", "kitchen_cabinet", "content_top",
  ],
  contents: [
    "forniture_sm", "forniture_lg", "refrigerator", "dishwasher", "washer", "dryer",
    "stove_gas", "stove_electric",
  ],
  dors: ["door_single", "door_double", "door_single_bifold", "door_double_bifold"],
  antiMicrobial: ["am_floor", "am_walls", "am_ceiling", "am_thermal_fog"],
  cleaningServices: ["deodorize", "carbon_filter", "epa_filter", "general_clean_up"],
  miscellaneous: [
    "drill_holes", "thermal_imaging", "parales", "zipper", "filtro", "coveralls", "containment",
    "mil_bags_6", "dumpster", "hepa_vacuum", "microfibras", "quimico_oxyprep", "quimico_oxypar",
    "quimico_tape_azul", "quimico_tape_blanco",
  ],
} as const;

export type Seccion = keyof typeof SECCIONES;

export const ITEM_IDS = Object.values(SECCIONES).flat() as [ItemId, ...ItemId[]];
export type ItemId = (typeof SECCIONES)[Seccion][number];

export const EsquemaItemId = z.enum(ITEM_IDS);

/** Sección de la hoja a la que pertenece un ítem. */
export function seccionDe(id: ItemId): Seccion {
  for (const [seccion, ids] of Object.entries(SECCIONES) as [Seccion, readonly ItemId[]][]) {
    if (ids.includes(id)) return seccion;
  }
  throw new Error(`Ítem fuera del catálogo: ${id}`);
}

/** Equipos que incluye 1 kit (H3). */
export const EQUIPOS_POR_KIT: readonly ItemId[] = ["air_mover", "injector", "dehumidifier", "afd"];

/** Nombre impreso de cada casilla en la HOJA DE TRABAJO (docs/plantillas/hoja-de-trabajo.md). */
export const ETIQUETAS: Readonly<Record<ItemId, string>> = {
  air_mover: "Air Mover", injector: "Injector", dehumidifier: "Dehumidifier", afd: "AFD",
  hidroxyl: "Hidroxyl", prv: "PRV",
  boomlif: "Boomlif", sacos_de_arena: "Sacos de arena", madera: "Madera",
  carpet: "Carpet", padding: "Padding", glued_carpet: "Glued Carpet", vinyl: "Vinyl",
  hardwood: "Hardwood", laminate: "Laminate", tile: "Tile", tack_strip: "Tack Strip",
  drywall: "Drywall", baseboard: "Baseboard", insolation: "Insolation", vanity: "Vanity",
  door_casing: "Door Casing", kitchen_cabinet: "Kitchen Cabinet", content_top: "Content Top",
  forniture_sm: "Forniture SM", forniture_lg: "Forniture LG", refrigerator: "Refrigerator",
  dishwasher: "Dishwasher", washer: "Washer", dryer: "Dryer", stove_gas: "Stove Gas",
  stove_electric: "Stove Electric",
  door_single: "Door Single", door_double: "Door Double", door_single_bifold: "Door Single Bifold",
  door_double_bifold: "Door Double Bifold",
  am_floor: "Anti-microbial Floor", am_walls: "Anti-microbial Walls", am_ceiling: "Anti-microbial Ceiling",
  am_thermal_fog: "Anti-microbial Thermal Fog",
  deodorize: "Deodorize", carbon_filter: "Carbon Filter", epa_filter: "EPA Filter",
  general_clean_up: "General Clean Up",
  drill_holes: "Drill Holes", thermal_imaging: "Thermal Imaging", parales: "Parales", zipper: "Zipper",
  filtro: "Filtro", coveralls: "Coveralls (FT2)", containment: "Containment (FT2)", mil_bags_6: "6 Mil Bags",
  dumpster: "Dumpster", hepa_vacuum: "HEPA Vacuum", microfibras: "Microfibras",
  quimico_oxyprep: "Químico Oxyprep", quimico_oxypar: "Químico Oxypar",
  quimico_tape_azul: "Químico Tape azul", quimico_tape_blanco: "Químico Tape blanco",
};
