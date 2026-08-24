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
 * Generador del .cali: una foto del album en un instante, para que la
 * consuma un programa externo que NO ejecuta este motor.
 *
 * Es un archivo DERIVADO y DESECHABLE. El .verso sigue siendo el archivo
 * del autor y no cambia: tres campos, sin analisis horneado. El .cali se
 * regenera de un comando y va al .gitignore.
 *
 * Decisiones de forma:
 *  - Uno por album, no por cancion.
 *  - Lista plana: nada que haya que seguir por referencia. La estructura
 *    llega EXPANDIDA -- si el coro va cuatro veces, van cuatro entradas
 *    completas con su texto y su analisis repetidos. La redundancia es
 *    deliberada: el consumidor no deberia tener que resolver nada.
 *  - Cada aparicion lleva de donde salio (`seccion`) y cual es
 *    (`aparicion`), para poder distinguir la primera del coro de la
 *    tercera.
 *  - Huella del texto por seccion, para que el consumidor detecte que la
 *    foto ya no corresponde al .verso actual.
 *
 * Del analisis se emiten EXACTAMENTE cuatro campos mas el texto. Lo que
 * queda afuera queda afuera a proposito: el conteo total, las silabas por
 * palabra, el modo de conteo y el acento final son DECISIONES del lector,
 * no estructura; los offsets de palabra, el tipo de rima y el grafo de
 * rimas son derivables del texto y de estos offsets.
 */
import {
  analizarVerso,
  dividirEnSilabas,
  esPalabraTonica,
  localizarAcento,
  tokenizarPalabras,
} from "../motor/silabeo";
import { posicionTerminacion } from "../motor/rimas";
import type { OcurrenciaSeccion } from "../editor/rutasCancion";

export const VERSION_CALI = 1;

export interface VersoCali {
  texto: string;
  /**
   * Offsets [inicio, fin) de cada silaba ortografica dentro de `texto`.
   *
   * Dos cosas que conviene saber del lado del consumidor:
   *
   *  - Los tramos NO cubren la linea entera. Los huecos son separadores
   *    (espacios, puntuacion) y tambien lo que el motor descarta a
   *    proposito: las siglas con puntos ("S.O.S.") y los ordinales ("1º")
   *    no aportan silabas, igual que los numeros en cifras. Reconstruir el
   *    verso es `texto`, no la concatenacion de los tramos.
   *  - El apostrofo de elision puede caer DENTRO de un tramo o entre dos,
   *    segun donde parta la silaba: en "pa'l" la unica silaba abarca
   *    [0,4) y lo incluye; en "to'a" las silabas son "to" y "a", y queda
   *    en el hueco. Lo que se garantiza es que los tramos cubren las
   *    letras de cada palabra, en orden, sin solaparse.
   */
  silabas: Array<[number, number]>;
  /** Offset dentro de `texto` donde empieza cada silaba tonica -- siempre
   * coincide con el `inicio` de alguna entrada de `silabas`. Todo el
   * archivo usa el mismo sistema de coordenadas: offsets de caracter
   * contra `texto`, nunca indices dentro de otro arreglo.
   *
   * Solo las palabras con acento prosodico propio aportan una: "de", "la"
   * o "que" no aparecen (ver esPalabraTonica en motor/silabeo.ts). */
  tonicas: number[];
  /** Sinalefa tras la silaba que empieza en el offset `o`: [o, opcional].
   * Como en `tonicas`, `o` coincide siempre con el `inicio` de alguna
   * entrada de `silabas` -- un offset identifica a la silaba que arranca
   * ahi, y el archivo entero se lee en coordenadas de caracter.
   *
   * `opcional` es 1 cuando la vocal siguiente es tonica: ahi la sinalefa se
   * detecta pero aplicarla o no es decision de quien lee, no del motor. */
  enlaces: Array<[number, 0 | 1]>;
  /** Offset dentro de `texto` donde empieza la terminacion de cada palabra
   * (la vocal tonica exacta). Uno por palabra, en orden. */
  terminaciones: number[];
}

export interface AparicionCali {
  /** id de la seccion de origen en el .verso. */
  seccion: string;
  /** Cual aparicion de esa seccion es esta, empezando en 1. */
  aparicion: number;
  nombre: string;
  versos: VersoCali[];
}

export interface ObraCali {
  titulo: string;
  /** Huella del texto de cada seccion, por id. Si no coincide con el
   * .verso actual, esta foto quedo vieja. */
  huellas: Record<string, string>;
  apariciones: AparicionCali[];
}

export interface Cali {
  version: number;
  album: string;
  generado: string;
  obras: ObraCali[];
}

export interface CancionParaCali {
  titulo: string;
  ocurrencias: OcurrenciaSeccion[];
}

/**
 * Analisis de un verso. Todos los offsets son contra `texto` tal cual se
 * recibe, sin recortar.
 *
 * El puente entre el motor y estos offsets es `PalabraTokenizada.offsets`:
 * el motor silabea la palabra NORMALIZADA (sin el apostrofo de elision),
 * asi que un indice dentro de la palabra no sirve como offset de linea.
 * `offsets[i]` traduce uno en otro -- sin eso, "pa'l" correria todo un
 * caracter.
 */
export function analizarVersoCali(texto: string): VersoCali {
  const silabas: Array<[number, number]> = [];
  const tonicas: number[] = [];
  const terminaciones: number[] = [];
  /** Indice de la ULTIMA silaba de cada palabra: convierte el indice de
   * palabra que reporta la sinalefa en indice de silaba. */
  const ultimaSilabaDePalabra: number[] = [];

  for (const palabra of tokenizarPalabras(texto)) {
    const trozos = dividirEnSilabas(palabra.palabra);
    const primeraDeEstaPalabra = silabas.length;

    let cursor = 0;
    for (const trozo of trozos) {
      const inicio = palabra.offsets[cursor];
      const fin = palabra.offsets[cursor + trozo.length - 1] + 1;
      silabas.push([inicio, fin]);
      cursor += trozo.length;
    }

    if (esPalabraTonica(palabra.palabra)) {
      const indice = primeraDeEstaPalabra + localizarAcento(palabra.palabra).indiceSilabaTonica;
      tonicas.push(silabas[indice][0]);
    }
    terminaciones.push(palabra.offsets[posicionTerminacion(palabra.palabra)]);
    ultimaSilabaDePalabra.push(silabas.length - 1);
  }

  const enlaces = analizarVerso(texto).sinalefas.map(
    (s): [number, 0 | 1] => [silabas[ultimaSilabaDePalabra[s.posicion]][0], s.opcional ? 1 : 0]
  );

  return { texto, silabas, tonicas, enlaces, terminaciones };
}

/** Huella del texto de una seccion. SHA-256 por ser verificable con
 * cualquier libreria del lado del consumidor. */
export async function huellaDeTexto(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto);
  const resumen = await crypto.subtle.digest("SHA-256", datos);
  const hex = Array.from(new Uint8Array(resumen))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `sha256:${hex}`;
}

/**
 * Arma el .cali de un album. `canciones` ya viene con la estructura
 * resuelta y en el orden del album (ver flujoAlbum.obtenerCancionesParaLibro,
 * que ademas hace flush del autosave antes de leer: la foto sale del texto
 * guardado, no de uno a medias).
 *
 * Las lineas en blanco se emiten como verso con arreglos vacios, no se
 * saltean: separan estrofas, y saltearlas romperia la correspondencia
 * entre el indice de verso y el texto de la seccion.
 */
export async function construirCali(album: string, canciones: readonly CancionParaCali[]): Promise<Cali> {
  const obras: ObraCali[] = [];

  for (const cancion of canciones) {
    const vistas = new Map<string, number>();
    const apariciones: AparicionCali[] = [];
    const huellas: Record<string, string> = {};

    for (const ocurrencia of cancion.ocurrencias) {
      const n = (vistas.get(ocurrencia.seccionId) ?? 0) + 1;
      vistas.set(ocurrencia.seccionId, n);

      if (huellas[ocurrencia.seccionId] === undefined) {
        huellas[ocurrencia.seccionId] = await huellaDeTexto(ocurrencia.texto);
      }

      apariciones.push({
        seccion: ocurrencia.seccionId,
        aparicion: n,
        nombre: ocurrencia.nombreSeccion,
        versos: ocurrencia.texto.split("\n").map(analizarVersoCali),
      });
    }

    obras.push({ titulo: cancion.titulo, huellas, apariciones });
  }

  return { version: VERSION_CALI, album, generado: new Date().toISOString(), obras };
}
