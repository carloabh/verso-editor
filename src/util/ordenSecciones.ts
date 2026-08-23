/**
 * Orden automatico del banco de secciones, puramente por inferencia del
 * nombre -- sin arrastre manual. Nunca renombra ni reescribe nada: solo
 * calcula una clave de orden a partir del nombre tal cual esta escrito.
 *
 * Orden: (a) prefijo musical reconocido (Intro, Verso, Precoro, Coro,
 * Postcoro, Puente, Interludio, Solo, Instrumental, Hablado, Outro, Coda
 * -- y sus equivalentes en ingles), (b) dentro del mismo prefijo, por el
 * numero final del nombre ("Verso 1" antes que "Verso 2" antes que
 * "Verso 10": numerico, no alfabetico), (c) las secciones sin prefijo
 * reconocido van despues, en orden alfabetico.
 */

interface Prefijo {
  clave: number;
  /** Formas reconocidas, ya compactadas (sin espacios/guiones/acentos,
   * en minuscula): espanol e ingles. */
  alias: readonly string[];
}

const PREFIJOS: readonly Prefijo[] = [
  { clave: 0, alias: ["intro"] },
  { clave: 1, alias: ["verso", "verse"] },
  { clave: 2, alias: ["precoro", "prechorus"] },
  { clave: 3, alias: ["coro", "chorus"] },
  { clave: 4, alias: ["postcoro", "postchorus"] },
  { clave: 5, alias: ["puente", "bridge"] },
  { clave: 6, alias: ["interludio", "interlude"] },
  { clave: 7, alias: ["solo"] },
  { clave: 8, alias: ["instrumental"] },
  { clave: 9, alias: ["hablado", "spoken"] },
  { clave: 10, alias: ["outro"] },
  { clave: 11, alias: ["coda"] },
];

/** Sentinela: mayor que cualquier clave reconocida, para que las
 * secciones sin prefijo queden siempre despues. */
const SIN_PREFIJO = PREFIJOS.length;

export interface ClaveOrdenSeccion {
  prefijo: number;
  numero: number;
  nombre: string;
}

function quitarAcentos(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/** Solo letras y digitos, en minuscula: ignora espacios, guiones y
 * cualquier otra puntuacion para que "Pre-Chorus", "Pre Chorus" y
 * "Prechorus" se reconozcan como el mismo prefijo. */
function compactar(texto: string): string {
  return quitarAcentos(texto).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** El prefijo reconocido mas especifico (alias mas largo) que sea inicio
 * de `compacto`; SIN_PREFIJO si ninguno coincide. */
function detectarPrefijo(compacto: string): number {
  let clave = SIN_PREFIJO;
  let mejorLongitud = 0;
  for (const prefijo of PREFIJOS) {
    for (const alias of prefijo.alias) {
      if (compacto.startsWith(alias) && alias.length > mejorLongitud) {
        clave = prefijo.clave;
        mejorLongitud = alias.length;
      }
    }
  }
  return clave;
}

/** Deriva la clave de orden de un nombre de seccion: prefijo musical
 * reconocido, numero final (0 si no tiene) y el nombre completo (para el
 * desempate alfabetico). Pura -- nunca modifica el nombre. */
export function claveDeOrden(nombre: string): ClaveOrdenSeccion {
  const compacto = compactar(nombre.trim());
  const coincidenciaNumero = /^(.*?)(\d+)$/.exec(compacto);
  const compactoSinNumero = coincidenciaNumero ? coincidenciaNumero[1] : compacto;
  const numero = coincidenciaNumero ? Number(coincidenciaNumero[2]) : 0;

  return { prefijo: detectarPrefijo(compactoSinNumero), numero, nombre };
}

/** Compara dos nombres de seccion segun el orden automatico del banco. */
export function compararNombres(a: string, b: string): number {
  const ca = claveDeOrden(a);
  const cb = claveDeOrden(b);
  if (ca.prefijo !== cb.prefijo) return ca.prefijo - cb.prefijo;
  if (ca.numero !== cb.numero) return ca.numero - cb.numero;
  return ca.nombre.localeCompare(cb.nombre, "es");
}

/** Ordena (sin mutar) cualquier lista de items con `.nombre` -- usado
 * tanto para el banco de secciones como en los tests. */
export function ordenarPorNombre<T extends { nombre: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => compararNombres(a.nombre, b.nombre));
}
