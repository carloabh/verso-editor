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
 * Utilidades puras para "despiezar" (importar) una cancion pegada como
 * texto plano con encabezados "# Nombre". Nada de esto toca el motor: es
 * puro recorte de texto y comparacion de strings. Sin tipos: cada
 * encabezado es simplemente el nombre de una seccion.
 *
 * Un encabezado repetido dentro del mismo texto pegado se interpreta asi:
 * - Repetido sin texto debajo, o con texto identico al de su primera
 *   aparicion -> no crea una seccion nueva, solo suma otra aparicion en
 *   la estructura (deduplicado).
 * - Repetido con texto DISTINTO -> conflicto interno: hay que decidir si
 *   renombrar esta aparicion a "Nombre 2" (seccion nueva) o reemplazar el
 *   texto de la primera aparicion.
 */

export interface MencionDespiece {
  nombre: string;
  /** Texto entre este encabezado y el siguiente, respetado linea por
   * linea (incluidas lineas en blanco). */
  texto: string;
}

const RE_NUMERAL = /^\s*#\s*(.+?)\s*$/;
// La linea COMPLETA tiene que ser el corchete (formato Suno/Genius): nada
// de texto despues del cierre, o es una anotacion normal ("[casual drawl]
// dice algo") y queda como texto, no como encabezado.
const RE_CORCHETE = /^\s*\[\s*(.+?)\s*\]\s*$/;
// La linea COMPLETA tiene que ser "Nombre:" (formato cancionero): nada
// despues de los dos puntos. Sin tope de longitud en el regex -- se filtra
// en codigo, para no confundir "mas de 30 caracteres" con "no matchea".
const RE_DOS_PUNTOS = /^\s*([^:\n]+?)\s*:\s*$/;
const LARGO_MAXIMO_DOS_PUNTOS = 30;

/**
 * El nombre de seccion si la linea es un encabezado en cualquiera de los
 * tres formatos soportados, o null si no lo es:
 *  - "# Nombre" (numeral): el resto de la linea despues del "#", sin mas
 *    restricciones -- formato original, sin cambios.
 *  - "[Nombre]" (corchete, Suno/Genius): la linea entera tiene que ser
 *    solo el corchete (con espacios alrededor permitidos).
 *  - "Nombre:" (dos puntos, cancionero): la linea entera tiene que ser
 *    solo "Nombre:" (nada despues de los dos puntos), y Nombre de 30
 *    caracteres o menos -- conservador a proposito: ante la duda, es
 *    texto, no encabezado. (Nota: esto acepta un falso positivo raro y
 *    documentado -- una linea suelta como "Recuerda:" en medio de una
 *    letra calificaria como encabezado. Aceptado: no hay forma de
 *    distinguirlo de un encabezado real de cancionero sin mas contexto,
 *    y el caso es infrecuente.)
 * Se prueban en ese orden; en la practica no se superponen (una linea no
 * puede empezar con "#" Y ser al mismo tiempo un corchete o un "Nombre:"
 * completo).
 */
/** El capturado, recortado, o null si queda vacio. Necesario ademas del
 * `\s*` de los regex de arriba: con "." (que matchea cualquier caracter,
 * incluido espacio) un grupo "+?" no garantiza que haya al menos un
 * caracter NO blanco -- backtracking le puede dar un espacio suelto para
 * satisfacerlo (p. ej. "[   ]" capturaria " " en vez de fallar). */
function sinVacio(capturado: string): string | null {
  const nombre = capturado.trim();
  return nombre.length > 0 ? nombre : null;
}

export function extraerNombreEncabezado(linea: string): string | null {
  const numeral = RE_NUMERAL.exec(linea);
  if (numeral) return sinVacio(numeral[1]);

  const corchete = RE_CORCHETE.exec(linea);
  if (corchete) return sinVacio(corchete[1]);

  const dosPuntos = RE_DOS_PUNTOS.exec(linea);
  if (dosPuntos) {
    const nombre = sinVacio(dosPuntos[1]);
    if (nombre && nombre.length <= LARGO_MAXIMO_DOS_PUNTOS) return nombre;
  }

  return null;
}

/** Corta un texto pegado por lineas de encabezado (ver
 * extraerNombreEncabezado: "# Nombre", "[Nombre]" o "Nombre:") en
 * menciones crudas, tal como aparecen (sin deduplicar todavia). El
 * contenido antes del primer encabezado se descarta (no hay seccion a la
 * que pertenezca). */
export function partirPorEncabezados(textoCompleto: string): MencionDespiece[] {
  const menciones: MencionDespiece[] = [];
  let actual: MencionDespiece | null = null;

  for (const linea of textoCompleto.split("\n")) {
    const nombre = extraerNombreEncabezado(linea);
    if (nombre !== null) {
      actual = { nombre, texto: "" };
      menciones.push(actual);
    } else if (actual) {
      actual.texto = actual.texto.length > 0 ? `${actual.texto}\n${linea}` : linea;
    }
  }

  // La(s) linea(s) en blanco justo antes del siguiente encabezado son solo
  // separador visual entre secciones (la convencion mas comun al pegar una
  // cancion) -- no parte del contenido. Se recortan para que dos
  // apariciones con el mismo texto real se reconozcan como identicas sin
  // importar si el pegado dejo una linea vacia de por medio.
  for (const mencion of menciones) {
    mencion.texto = mencion.texto.replace(/\n+$/, "");
  }

  return menciones;
}

export interface ResumenDespiece {
  /** Nombres de seccion distintos: cuantas secciones se crearian. */
  secciones: number;
  /** Encabezados reconocidos en total, repetidos incluidos: cuantas
   * apariciones tendria la estructura. */
  apariciones: number;
  /** Lineas CON TEXTO antes del primer encabezado. partirPorEncabezados
   * las descarta -- no hay seccion a la que pertenezcan -- y hasta ahora
   * lo hacia sin decir nada. Las lineas en blanco no se cuentan: no se
   * pierde nada al descartarlas. */
  lineasDescartadas: number;
}

/**
 * Lo que se puede saber del texto pegado SIN resolver nada: para mostrarlo
 * en vivo mientras se escribe. Es una vista previa, no el resultado --
 * resolverMenciones todavia puede sumar una seccion si un encabezado
 * repetido con texto distinto termina renombrado a "Nombre 2".
 */
export function resumirDespiece(textoCompleto: string): ResumenDespiece {
  const nombres = new Set<string>();
  let apariciones = 0;
  let lineasDescartadas = 0;
  let huboEncabezado = false;

  for (const linea of textoCompleto.split("\n")) {
    const nombre = extraerNombreEncabezado(linea);
    if (nombre !== null) {
      huboEncabezado = true;
      apariciones++;
      nombres.add(nombre.toLowerCase());
    } else if (!huboEncabezado && linea.trim().length > 0) {
      lineasDescartadas++;
    }
  }

  return { secciones: nombres.size, apariciones, lineasDescartadas };
}

export interface ConflictoInterno {
  /** Indice de la mencion en conflicto dentro de la lista que devuelve
   * partirPorEncabezados -- para poder aplicar la decision del usuario. */
  indiceMencion: number;
  nombre: string;
  textoPrimero: string;
  textoNuevo: string;
}

/** Detecta los encabezados repetidos con texto distinto del de su primera
 * aparicion (y no vacio): el unico caso que necesita que el usuario
 * decida algo antes de importar. */
export function detectarConflictosInternos(menciones: readonly MencionDespiece[]): ConflictoInterno[] {
  const textoPorNombre = new Map<string, string>();
  const conflictos: ConflictoInterno[] = [];

  menciones.forEach((mencion, indiceMencion) => {
    const clave = mencion.nombre.toLowerCase();
    const textoPrimero = textoPorNombre.get(clave);
    if (textoPrimero === undefined) {
      textoPorNombre.set(clave, mencion.texto);
      return;
    }
    const vacio = mencion.texto.trim().length === 0;
    if (!vacio && mencion.texto !== textoPrimero) {
      conflictos.push({ indiceMencion, nombre: mencion.nombre, textoPrimero, textoNuevo: mencion.texto });
    }
  });

  return conflictos;
}

export type DecisionConflictoInterno = "renombrar" | "reemplazar";

/**
 * Resuelve las menciones crudas (con los conflictos internos ya
 * decididos) en las secciones UNICAS a crear/actualizar y el orden
 * completo de apariciones -- con repetidos -- para la estructura.
 * `decisiones` solo hace falta para los indices que trajo
 * detectarConflictosInternos; el resto (sin texto, o texto identico) se
 * deduplica solo.
 */
export function resolverMenciones(
  menciones: readonly MencionDespiece[],
  decisiones: ReadonlyMap<number, DecisionConflictoInterno>
): { secciones: MencionDespiece[]; ordenEstructura: string[] } {
  const indicePorNombre = new Map<string, number>();
  const secciones: MencionDespiece[] = [];
  const ordenEstructura: string[] = [];

  menciones.forEach((mencion, indiceMencion) => {
    const clave = mencion.nombre.toLowerCase();
    const indiceExistente = indicePorNombre.get(clave);

    if (indiceExistente === undefined) {
      indicePorNombre.set(clave, secciones.length);
      secciones.push({ nombre: mencion.nombre, texto: mencion.texto });
      ordenEstructura.push(mencion.nombre);
      return;
    }

    const original = secciones[indiceExistente];
    const vacio = mencion.texto.trim().length === 0;
    const igual = mencion.texto === original.texto;

    if (vacio || igual) {
      ordenEstructura.push(original.nombre);
      return;
    }

    const decision = decisiones.get(indiceMencion) ?? "renombrar";
    if (decision === "reemplazar") {
      secciones[indiceExistente] = { ...original, texto: mencion.texto };
      ordenEstructura.push(original.nombre);
    } else {
      let n = 2;
      let nuevoNombre = `${mencion.nombre} ${n}`;
      while (indicePorNombre.has(nuevoNombre.toLowerCase())) {
        n++;
        nuevoNombre = `${mencion.nombre} ${n}`;
      }
      indicePorNombre.set(nuevoNombre.toLowerCase(), secciones.length);
      secciones.push({ nombre: nuevoNombre, texto: mencion.texto });
      ordenEstructura.push(nuevoNombre);
    }
  });

  return { secciones, ordenEstructura };
}

/** Para cada seccion (ya resuelta y unica) cuyo nombre coincide
 * (case-insensitive) con una seccion que ya existe en la cancion, el id
 * de esa seccion existente. Clave: nombre en minusculas. */
export function detectarConflictos(
  secciones: readonly MencionDespiece[],
  seccionesExistentes: ReadonlyArray<{ id: string; nombre: string }>
): Map<string, string> {
  const porNombre = new Map(seccionesExistentes.map((s) => [s.nombre.toLowerCase(), s.id] as const));
  const conflictos = new Map<string, string>();
  for (const seccion of secciones) {
    const id = porNombre.get(seccion.nombre.toLowerCase());
    if (id) conflictos.set(seccion.nombre.toLowerCase(), id);
  }
  return conflictos;
}
