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

/**
 * Version del FORMATO del archivo .verso, no de la app.
 *
 * Cuando incrementarla: solo si un cambio hace que una version anterior ya
 * NO pueda leer el archivo correctamente -- es decir, si cambia el
 * significado de una clave que ya existe, o si desaparece una que se
 * asumia presente.
 *
 * Cuando NO incrementarla: al AGREGAR una clave nueva. Desde que la
 * lectura conserva lo que no entiende (ver ClavesDesconocidas), una
 * version vieja abre un archivo con claves nuevas, no las toca y las
 * vuelve a escribir intactas. Eso no rompe nada y no amerita un numero
 * nuevo.
 *
 * Quien deberia mirarla: `migrarProyecto` (persistencia/archivos.ts), para
 * decidir como interpretar el contenido, y cualquier herramienta externa
 * que lea .verso por su cuenta. Hoy no hay nada que decidir: solo existe
 * el formato 1.
 *
 * Los archivos anteriores a este campo son formato 1 igual, solo que
 * implicito: no hay una version 0 que convertir, asi que no hay migracion
 * que escribir. Se les asigna al guardar.
 */
export const VERSION_VERSO = 1;

export interface ProyectoVerso {
  /** Ver VERSION_VERSO. Se conserva la del archivo leido: si viene de una
   * version mas nueva, decir que es 1 seria mentir sobre un archivo cuyos
   * datos igual se preservaron enteros. */
  version: number;
  titulo: string;
  secciones: Seccion[];
  /** Lista ordenada de entradas (resueltas o no). Un mismo id puede
   * repetirse: es una referencia a la seccion, no una copia. */
  estructura: EntradaEstructura[];
  /** Cancion bloqueada: no se puede editar, renombrar ni borrar hasta
   * desbloquearla. Va en el archivo, asi que vale en todos los
   * dispositivos. Ausente = desbloqueada. */
  bloqueada?: boolean;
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
  | "eliminarAlbum"
  | "exportar";

/** Proyecto nuevo, vacio, listo para empezar a escribir: usado tanto para
 * la primera cancion de un album nuevo como para "+ nueva cancion". */
export function crearProyectoVacio(titulo: string): ProyectoVerso {
  return { version: VERSION_VERSO, titulo, secciones: [], estructura: [] };
}
