/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * Modelo de datos del proyecto. `ProyectoVerso` es exactamente el formato
 * que se persiste como archivo .verso (JSON): nada de estado de UI vive
 * aca. Una cancion es una lista plana de secciones -- sin tipos ni
 * catalogo. El banco (barra lateral) no tiene orden propio: se deriva
 * siempre por inferencia del nombre (ver util/ordenSecciones.ts).
 */

/** Claves de un .verso que ESTA version del editor no conoce: las escribio
 * una version mas nueva, otra herramienta, o el usuario a mano. Se
 * conservan tal cual y se vuelven a escribir sin interpretarlas -- abrir y
 * guardar nunca debe perder datos que no entendemos.
 *
 * Nunca aparece como clave propia en el archivo: se re-expande al
 * serializar (ver `aObjetoDeArchivo` en persistencia/archivos.ts). Sobrevive
 * a las mutaciones de estadoApp porque todas usan spread. */
export type ClavesDesconocidas = Readonly<Record<string, unknown>>;

export interface Seccion {
  id: string;
  nombre: string;
  texto: string;
  desconocido?: ClavesDesconocidas;
}

/** Una linea de la estructura: o bien referencia una seccion existente
 * (por id, para sobrevivir a un renombrado), o bien es texto suelto que
 * todavia no coincide con ninguna seccion ("linea roja" en el editor).
 * Se resuelve sola en cuanto se crea una seccion con ese nombre exacto. */
export type EntradaEstructura = { tipo: "seccion"; id: string } | { tipo: "texto"; texto: string };

export interface ProyectoVerso {
  titulo: string;
  secciones: Seccion[];
  /** Lista ordenada de entradas (resueltas o no). Un mismo id puede
   * repetirse: es una referencia a la seccion, no una copia. */
  estructura: EntradaEstructura[];
  /** Claves de la RAIZ del archivo que este editor no conoce. Ver
   * ClavesDesconocidas. */
  desconocido?: ClavesDesconocidas;
}

export type Vista =
  | { tipo: "seccion"; seccionId: string }
  | { tipo: "estructura" }
  | { tipo: "cancion" };

export type ModoRima = "consonante" | "asonante" | "internas" | "apagado";

export type AlcanceRima = "seccion" | "cancion";

/** Que tipo de coincidencia fonetica usa el modo Internas (experimental)
 * para agrupar palabras dentro de una seccion: solo consonante, solo
 * asonante, o ambas a la vez (consonante en color pleno, asonante en un
 * tono mas tenue para distinguirlas). */
export type SubmodoRimasInternas = "consonante" | "asonante" | "ambas";

export type ModoConteo = "metrico" | "silabico";

/** "Estandar" (la paleta original) o "Accesible" (Okabe-Ito, pensada
 * para daltonismo). Aplica a los 4 modos de rima. */
export type PaletaRima = "estandar" | "accesible";

/** Como se ve (y se copia/exporta) el encabezado de cada seccion en la
 * VISTA CANCION: "numeral" es el formato actual ("# Nombre"); "corchete"
 * es el formato Suno/Genius ("[Nombre]"). Puramente de presentacion: los
 * encabezados siguen intocables e ignorados por los motores en cualquiera
 * de los dos casos -- ver editor/rutasCancion.ts. */
export type EstiloEncabezadoCancion = "numeral" | "corchete";

export type TipoOverlay =
  | "paleta"
  | "comandos"
  | "ayuda"
  | "despiezar"
  | "canciones"
  | "configuracion"
  | "nuevoAlbum"
  | "albumes"
  | "eliminarCancion"
  | "exportar";

/** Proyecto nuevo, vacio, listo para empezar a escribir: usado tanto para
 * la primera cancion de un album nuevo como para "+ nueva cancion". */
export function crearProyectoVacio(titulo: string): ProyectoVerso {
  return { titulo, secciones: [], estructura: [] };
}
