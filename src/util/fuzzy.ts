/**
 * Coincidencia difusa minima para la paleta de comandos (Ctrl+P). Utilidad
 * de UI pura sobre strings; no tiene relacion con el motor linguistico.
 */

/** Minusculas y sin marcas diacriticas. En una app en espanol, escribir
 * "cancion", "album" o "configuracion" tiene que encontrar "Canción",
 * "álbum" y "Configuración": nadie pone la tilde para buscar.
 *
 * Se pliega TODO, incluidas "ñ" -> "n" y "ü" -> "u". Que "anos" tambien
 * encuentre "años" es el precio, y en una BUSQUEDA es barato: aparece un
 * resultado de mas, no desaparece el que se buscaba. Lo contrario -- que
 * escribir "nino" no encuentre "niño" -- si seria un problema. */
function plegar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/** Devuelve un puntaje (mayor = mejor) si `texto` contiene, en orden, todos
 * los caracteres de `consulta`; null si no hay coincidencia. Las corridas
 * contiguas puntuan mas para priorizar coincidencias "solidas". Las tildes
 * se ignoran en los dos lados (ver plegar). */
export function coincidenciaDifusa(consulta: string, texto: string): number | null {
  const q = plegar(consulta.trim());
  const t = plegar(texto);
  if (q.length === 0) return 0;

  let indiceConsulta = 0;
  let puntaje = 0;
  let posicionAnterior = -1;

  for (let i = 0; i < t.length && indiceConsulta < q.length; i++) {
    if (t[i] === q[indiceConsulta]) {
      puntaje += posicionAnterior === i - 1 ? 3 : 1;
      posicionAnterior = i;
      indiceConsulta++;
    }
  }

  return indiceConsulta === q.length ? puntaje : null;
}

/** Filtra y ordena `opciones` por coincidencia difusa contra `consulta`.
 * Con consulta vacia devuelve todas las opciones en su orden original. */
export function filtrarPorCoincidencia(consulta: string, opciones: readonly string[]): string[] {
  if (consulta.trim().length === 0) return [...opciones];
  return opciones
    .map((opcion) => ({ opcion, puntaje: coincidenciaDifusa(consulta, opcion) }))
    .filter((x): x is { opcion: string; puntaje: number } => x.puntaje !== null)
    .sort((a, b) => b.puntaje - a.puntaje)
    .map((x) => x.opcion);
}
