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
 * Exportacion del .cali: la foto del album para un consumidor externo.
 * Ver util/generarCali.ts, donde vive todo lo que decide QUE se emite --
 * aca solo se junta el album y se escribe.
 *
 * No abre su propio camino de IO: reusa exportarArchivo, que ya resuelve
 * el dialogo nativo, el fallback de modo e2e y la memoria de la ultima
 * carpeta usada.
 *
 * El .cali es derivado y desechable: se regenera cuando haga falta y esta
 * en el .gitignore. El .verso no se toca ni se lee distinto por esto.
 */
import { estadoApp } from "../estado/estadoApp";
import { sanearNombreArchivo } from "./archivos";
import { exportarArchivo } from "./exportarArchivo";
import { obtenerAlbumParaCali } from "./flujoAlbum";
import { construirCali } from "../util/generarCali";

export interface ResultadoCali {
  /** false si el usuario cancelo el dialogo de guardado. */
  guardado: boolean;
  /** Entradas de estructura que quedaron fuera de la foto: lineas que la
   * estructura todavia no resolvio. Se informa al terminar porque, sin el
   * numero, no habria forma de notar que el .cali tiene menos entradas que
   * la cancion. */
  noResueltas: number;
}

export async function exportarCali(): Promise<ResultadoCali> {
  const estado = estadoApp.obtener();
  const album = estado.album?.nombre ?? "Álbum";

  // obtenerAlbumParaCali hace flush del autosave antes de leer: la foto
  // sale del texto guardado, no de uno a medio escribir. Y devuelve las
  // obras en el orden del album (alfabetico por localeCompare, ver
  // archivos.listarCanciones), que es el que muestra la UI.
  const { canciones, noResueltas } = await obtenerAlbumParaCali();
  const cali = await construirCali(album, canciones);

  const guardado = await exportarArchivo({
    contenido: JSON.stringify(cali, null, 2),
    nombreSugerido: `${sanearNombreArchivo(album)}.cali`,
    extension: "cali",
    nombreFiltro: "Datos del álbum (.cali)",
  });

  return { guardado, noResueltas };
}
