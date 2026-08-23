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
 * Motor de rimas para Verso Editor.
 *
 * Decisiones de extraccion de la terminacion replicadas de Rantanplan
 * (github.com/linhd-postdata/rantanplan, src/rantanplan/rhymes.py --
 * leido completo antes de escribir esto):
 *
 *  - La terminacion arranca en la vocal TONICA especifica (no al inicio
 *    de su silaba): en un diptongo ascendente ("ió" de "canción"),
 *    arranca en la vocal fuerte, descartando la debil que la precede.
 *    Rantanplan (get_stressed_endings) extrae la SILABA tonica completa
 *    y despues, para consonante, le recorta el ataque consonantico con
 *    INITIAL_CONSONANTS_RE; aca directamente nunca se lo incluye,
 *    arrancando en la vocal exacta (indiceVocalTonicaEnSilaba, de
 *    ./silabeo) -- mismo resultado, un paso menos.
 *  - Asonante: solo vocales; cada diptongo aporta solo su vocal fuerte
 *    (equivalente a WEAK_VOWELS_RE de Rantanplan). A diferencia de su
 *    codigo -- que lo aplica solo bajo su flag "relaxation" -- aca es
 *    siempre asi para asonante, tal como lo describe la posicion
 *    metrica tradicional (asonancia = solo vocales desde la tonica). Se
 *    aplica SILABA POR SILABA (nunca sobre el string entero ya unido)
 *    para no fusionar jamas un hiato real entre dos silabas con un
 *    diptongo dentro de una sola.
 *  - "y" final tras vocal (no seguida de otra vocal: "hoy", "rey", "muy")
 *    se trata como "i" (equivalente a DIPHTHONG_Y_RE) -- siempre, no es
 *    un ajuste dialectal: es la misma vocal, dos grafias.
 *  - "h" muda se ignora en cualquier posicion. Mas amplio que Rantanplan
 *    (DIPHTHONG_H_RE solo quita la intervocalica): la escrita en
 *    cualquier otro lugar es igual de muda en espanol, no hay razon
 *    fonetica para tratarla distinto.
 *  - "qu"/"gu" ante e,i: la "u" muda se descarta, quedando "k"/"g"
 *    (equivalente a GROUP_GQ_RE). La "u" con dieresis (güe/güi) SI se
 *    pronuncia y se conserva (solo se le quita la dieresis).
 *  - Homofonos v=b, ll=y (yeismo): de la lista HOMOPHONES de Rantanplan.
 *    j=g ante e,i: tambien de esa lista (sus entradas ge/je, gi/ji).
 *
 *  - Seseo (c/z hacia "s"): Rantanplan NO lo trae en su lista HOMOPHONES
 *    (su corpus de referencia no lo necesita). Se agrega aca porque el
 *    espanol latinoamericano es el dialecto por defecto pedido. Es la
 *    unica normalizacion de esta lista que no viene de Rantanplan.
 *
 * Regla de arquitectura: reutiliza dividirEnSilabas/localizarAcento/
 * indiceVocalTonicaEnSilaba de ./silabeo -- ninguna regla de silabeo ni
 * de deteccion de acentuacion se reimplementa aca.
 */
import { indiceVocalTonicaEnSilaba, localizarAcento, MONOSILABOS_ATONOS, tokenizarPalabras } from "./silabeo";

export interface OpcionesRima {
  /** c/z -> s (espanol latinoamericano). Default: true. */
  seseo?: boolean;
  /** ll -> y. Default: true. */
  yeismo?: boolean;
}

export interface TerminacionFonetica {
  asonante: string;
  consonante: string;
}

const VOCALES = "aeiouáéíóúü";
const VOCALES_FUERTES = "aeoáéó";

function esVocalLetra(c: string): boolean {
  return VOCALES.includes(c.toLowerCase());
}

function esVocalFuerteLetra(c: string): boolean {
  return VOCALES_FUERTES.includes(c.toLowerCase());
}

/** "y" tras vocal, no seguida de otra vocal (semivocal final: "hoy",
 * "rey", "muy") vale como "i". No depende de seseo/yeismo: es la misma
 * vocal con otra grafia, no un rasgo dialectal. */
function normalizarYFinal(texto: string): string {
  return texto.replace(/([aeiouáéíóú])h?y(?![aeiouáéíóú])/gi, "$1i");
}

/** La vocal "principal" de una silaba (o del resto de la tonica, desde
 * su vocal tonica en adelante): la fuerte si hay diptongo; si son dos
 * debiles ("iu"/"ui"), la segunda por convencion. Opera silaba por
 * silaba -- nunca sobre el string ya unido -- para no fusionar un hiato
 * real entre dos silabas con un diptongo dentro de una sola. */
function vocalPrincipal(silabaTexto: string): string {
  const vocales = Array.from(normalizarYFinal(silabaTexto.toLowerCase())).filter(esVocalLetra);
  if (vocales.length === 0) return "";
  return vocales.find(esVocalFuerteLetra) ?? vocales[vocales.length - 1];
}

function normalizarConsonante(textoCrudo: string, opciones: Required<OpcionesRima>): string {
  let texto = normalizarYFinal(textoCrudo.toLowerCase());
  // "g" suave ante e,i = j. Tiene que ir ANTES de resolver "gu" (u muda):
  // si no, "gue"/"gui" (g DURA) quedarian como "ge"/"gi" y esta misma
  // regla los confundiria despues con la g suave.
  texto = texto.replace(/g([eiéí])/g, "j$1");
  // "gu"/"qu" ante e,i: la u es muda.
  texto = texto.replace(/gu([eiéí])/g, "g$1");
  texto = texto.replace(/qu([eiéí])/g, "k$1");
  // "ü" (güe/güi): la u SI se pronuncia, solo se le quita la dieresis.
  texto = texto.replace(/ü/g, "u");
  if (opciones.seseo) {
    texto = texto.replace(/z/g, "s");
    texto = texto.replace(/c([eiéí])/g, "s$1");
  }
  if (opciones.yeismo) {
    texto = texto.replace(/ll/g, "y");
  }
  texto = texto.replace(/v/g, "b");
  texto = texto.replace(/h/g, "");
  return quitarTildes(texto);
}

/** La posicion (siempre el primer caracter de la terminacion) ya deja
 * claro donde esta el acento -- a diferencia de Rantanplan, que necesita
 * marcarlo en mayusculas porque compara silabas completas. Sin la tilde
 * en si, "corazón" y (un hipotetico) "amor" con el mismo timbre vocalico
 * comparan igual sin importar si la palabra llevaba tilde escrita. */
function quitarTildes(texto: string): string {
  return texto
    .replace(/á/g, "a")
    .replace(/é/g, "e")
    .replace(/í/g, "i")
    .replace(/ó/g, "o")
    .replace(/ú/g, "u");
}

/**
 * Terminacion fonetica de una palabra, para comparar rimas: consonante
 * (todos los sonidos, ya normalizados foneticamente) y asonante (solo
 * las vocales, diptongos reducidos a su vocal fuerte) -- ambas desde la
 * ultima vocal TONICA, inclusive, hasta el final de la palabra.
 */
export function terminacionFonetica(palabra: string, opciones: OpcionesRima = {}): TerminacionFonetica {
  const { seseo = true, yeismo = true } = opciones;
  const { silabas, indiceSilabaTonica } = localizarAcento(palabra);
  const silabaTonica = silabas[indiceSilabaTonica] ?? "";
  const posicionVocal = indiceVocalTonicaEnSilaba(silabaTonica);
  const restoSilabaTonica = posicionVocal === -1 ? silabaTonica : silabaTonica.slice(posicionVocal);
  const silabasRestantes = silabas.slice(indiceSilabaTonica + 1);

  const consonante = normalizarConsonante([restoSilabaTonica, ...silabasRestantes].join(""), { seseo, yeismo });
  const asonante = quitarTildes([restoSilabaTonica, ...silabasRestantes].map(vocalPrincipal).join(""));

  return { asonante, consonante };
}

export interface GrupoRima {
  modo: "consonante" | "asonante";
  /** Indices de linea (0-based, referidos al array `lineas` recibido),
   * en el orden en que aparecen. */
  lineas: number[];
  terminacion: string;
}

export interface UltimaPalabra {
  palabra: string;
  /** Offset (en caracteres) donde empieza esta palabra dentro de la
   * linea CRUDA recibida (sin recortar) -- pensado para poder ubicarla
   * despues en un documento real (p. ej. CodeMirror). */
  inicio: number;
}

/** La ultima palabra de una linea, con su posicion dentro de esa linea tal
 * cual fue recibida. null si no hay ninguna. Opera sobre el texto CRUDO (no
 * recortado): el offset devuelto es valido directamente contra la linea
 * original.
 *
 * `palabra` viene ya normalizada por el tokenizador (apostrofo de elision
 * eliminado, sigla deletreada) -- ver tokenizarPalabras en ./silabeo. Para
 * mapear una posicion DENTRO de esa palabra a la linea hace falta
 * `offsets`, que solo expone PalabraTokenizada: por eso terminacionEnLinea
 * usa tokenizarPalabras directamente y no esta funcion. */
export function ultimaPalabraDeLinea(linea: string): UltimaPalabra | null {
  const palabras = tokenizarPalabras(linea);
  const ultima = palabras[palabras.length - 1];
  return ultima ? { palabra: ultima.palabra, inicio: ultima.inicio } : null;
}

/** Offset (en caracteres, dentro de la PALABRA) donde empieza su
 * terminacion: la vocal tonica exacta -- mismo criterio que usa
 * terminacionFonetica para arrancar la extraccion. */
export function posicionTerminacion(palabra: string): number {
  const { silabas, indiceSilabaTonica } = localizarAcento(palabra);
  const silabaTonica = silabas[indiceSilabaTonica] ?? "";
  const posicionVocal = indiceVocalTonicaEnSilaba(silabaTonica);
  const inicioSilabaTonica = silabas.slice(0, indiceSilabaTonica).join("").length;
  return inicioSilabaTonica + Math.max(posicionVocal, 0);
}

export interface TerminacionEnLinea extends TerminacionFonetica {
  /** Offset (en caracteres, dentro de la LINEA) donde empieza la
   * terminacion -- el resto de la linea desde ahi es lo que se sombrea
   * en el editor. */
  inicio: number;
}

/** Localiza la terminacion fonetica de la ultima palabra de una linea,
 * junto con la posicion (en caracteres, dentro de la linea) donde
 * empieza. null si la linea esta vacia, es un encabezado ("# Nombre") o
 * no tiene ninguna palabra -- mismo criterio que agruparRimas usa para
 * ignorarlas. */
export function terminacionEnLinea(linea: string, opciones: OpcionesRima = {}): TerminacionEnLinea | null {
  const limpia = linea.trim();
  if (limpia.length === 0 || limpia.startsWith("#")) return null;
  const palabras = tokenizarPalabras(linea);
  const ultima = palabras[palabras.length - 1];
  if (!ultima) return null;
  const { asonante, consonante } = terminacionFonetica(ultima.palabra, opciones);
  // La terminacion se ubica sobre `palabra` (ya normalizada), pero el
  // subrayado va sobre la linea ORIGINAL: `offsets` traduce una por otra.
  // Sin esto, un apostrofo eliminado ("pa'l") correria el subrayado.
  const enPalabra = posicionTerminacion(ultima.palabra);
  const inicio = ultima.offsets[enPalabra] ?? ultima.offsets[ultima.offsets.length - 1];
  return { inicio, asonante, consonante };
}

/**
 * Agrupa lineas que riman entre si, comparando la terminacion fonetica
 * de la ultima palabra de cada una. Ignora lineas vacias y encabezados
 * ("# Nombre"). Una linea sin ninguna pareja no forma grupo -- no
 * aparece en el resultado.
 */
export function agruparRimas(
  lineas: readonly string[],
  modo: "consonante" | "asonante",
  opciones: OpcionesRima = {}
): GrupoRima[] {
  const indicesPorTerminacion = new Map<string, number[]>();

  lineas.forEach((linea, indice) => {
    const resultado = terminacionEnLinea(linea, opciones);
    if (!resultado) return;

    const clave = modo === "asonante" ? resultado.asonante : resultado.consonante;
    if (clave.length === 0) return;

    const indices = indicesPorTerminacion.get(clave) ?? [];
    indices.push(indice);
    indicesPorTerminacion.set(clave, indices);
  });

  const grupos: GrupoRima[] = [];
  for (const [terminacion, indices] of indicesPorTerminacion) {
    if (indices.length < 2) continue; // sin pareja: no forma grupo
    grupos.push({ modo, lineas: indices, terminacion });
  }
  grupos.sort((a, b) => a.lineas[0] - b.lineas[0]);
  return grupos;
}

// --- Rimas internas (experimental) ------------------------------------------
//
// A diferencia de agruparRimas (solo la ultima palabra de cada linea),
// rimasInternas analiza TODAS las palabras de la seccion, buscando
// coincidencias foneticas DENTRO y ENTRE lineas. Sin filtro, esto es
// puro ruido (articulos, preposiciones, plurales triviales, palabras muy
// cortas generan falsos positivos constantes) -- de ahi los filtros (a)-(d)
// documentados en rimasInternas.

// Palabras (no monosilabicas) gramaticalmente atonas de uso frecuente:
// articulos, preposiciones y conjunciones comunes. Extiende
// MONOSILABOS_ATONOS (silabeo.ts) SIN modificarla -- esa lista es
// compartida con la deteccion de sinalefa y no debe cambiar de
// comportamiento por una necesidad de este filtro. Lista cerrada a
// proposito (ver especificacion): mejor un falso negativo raro (una
// atona real que se cuela) que reimplementar deteccion de atonicidad.
const PALABRAS_ATONAS_EXTRA = new Set([
  "una", "unos", "unas",
  "del", "al", // contracciones "de"+"el", "a"+"el": tan atonas como sus partes
  "para", "sobre", "entre", "según", "hacia", "desde", "contra", "durante", "mediante",
  "aunque", "porque", "pero", "sino",
]);

const PALABRAS_ATONAS = new Set<string>([...MONOSILABOS_ATONOS, ...PALABRAS_ATONAS_EXTRA]);

export interface OcurrenciaRimaInterna {
  /** Indice de linea (0-based, referido al array `lineas` recibido). */
  linea: number;
  /** Offset (en caracteres) dentro de la linea CRUDA. */
  inicio: number;
  palabra: string;
}

export interface GrupoRimaInterna {
  terminacion: string;
  /** En el orden en que aparecen (linea, luego posicion). */
  ocurrencias: OcurrenciaRimaInterna[];
  /** true si TODAS las ocurrencias son literalmente la misma palabra:
   * repeticion (recurso poetico legitimo), no una rima entre palabras
   * distintas. Se agrupa igual -- solo queda marcado para que quien
   * consuma el resultado pueda distinguirlo si le interesa. */
  repeticion: boolean;
}

export interface OpcionesRimasInternas extends OpcionesRima {
  modo: "consonante" | "asonante";
  /** Minimo de vocales desde la tonica para que una palabra participe en
   * modo asonante -- una aguda de una sola vocal ("amor" -> asonante "o")
   * no tiene sustancia real ahi, aunque si la tiene en consonante. Sin
   * efecto en modo consonante. Default: 2. */
  minVocales?: number;
  /** Longitud minima (en letras) de la palabra para participar, en
   * cualquier modo. Default: 3. */
  minLetras?: number;
}

/**
 * Rimas internas (experimental): agrupa, DENTRO de una seccion (siempre
 * "por seccion" -- a traves de una cancion entera serian puro ruido, sin
 * alcance "cancion completa"), las palabras que comparten terminacion
 * fonetica -- no solo la ultima de cada linea, todas las candidatas.
 *
 * Filtros anti-ruido, en orden de aplicacion:
 *  a) Solo palabras TONICAS: excluye PALABRAS_ATONAS (lista cerrada:
 *     articulos, preposiciones, conjunciones, pronombres cliticos y
 *     posesivos atonos).
 *  b) Sustancia minima en asonante (`minVocales`, default 2): filtra
 *     agudas de una sola vocal tonica, que en asonante no aportan nada
 *     (aunque si consuenan en modo consonante). Sin efecto en consonante,
 *     donde la terminacion completa ya es sustancia suficiente.
 *  c) Longitud minima de palabra (`minLetras`, default 3).
 *  d) Un grupo requiere 2+ ocurrencias. La repeticion de una misma
 *     palabra SI forma grupo (es un recurso poetico legitimo, no ruido) --
 *     queda marcada via `repeticion`, no excluida.
 */
export function rimasInternas(lineas: readonly string[], opciones: OpcionesRimasInternas): GrupoRimaInterna[] {
  const { modo, minVocales = 2, minLetras = 3, ...opcionesFoneticas } = opciones;

  const ocurrenciasPorTerminacion = new Map<string, OcurrenciaRimaInterna[]>();

  lineas.forEach((linea, indiceLinea) => {
    const limpia = linea.trim();
    if (limpia.length === 0 || limpia.startsWith("#")) return;

    for (const { palabra, inicio } of tokenizarPalabras(linea)) {
      if (palabra.length < minLetras) continue;
      if (PALABRAS_ATONAS.has(palabra.toLowerCase())) continue;

      const { asonante, consonante } = terminacionFonetica(palabra, opcionesFoneticas);
      if (modo === "asonante" && asonante.length < minVocales) continue;

      const clave = modo === "asonante" ? asonante : consonante;
      if (clave.length === 0) continue;

      const ocurrencias = ocurrenciasPorTerminacion.get(clave) ?? [];
      ocurrencias.push({ linea: indiceLinea, inicio, palabra });
      ocurrenciasPorTerminacion.set(clave, ocurrencias);
    }
  });

  const grupos: GrupoRimaInterna[] = [];
  for (const [terminacion, ocurrencias] of ocurrenciasPorTerminacion) {
    if (ocurrencias.length < 2) continue;
    const primera = ocurrencias[0].palabra.toLowerCase();
    const repeticion = ocurrencias.every((o) => o.palabra.toLowerCase() === primera);
    grupos.push({ terminacion, ocurrencias, repeticion });
  }
  grupos.sort((a, b) => a.ocurrencias[0].linea - b.ocurrencias[0].linea || a.ocurrencias[0].inicio - b.ocurrencias[0].inicio);
  return grupos;
}
