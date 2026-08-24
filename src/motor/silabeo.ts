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
 * Motor de silabeo y metrica para Verso Editor.
 * Reglas de division silabica, acentuacion y conteo metrico del espanol.
 */

export type TipoAcento = "aguda" | "llana" | "esdrujula" | "sobresdrujula";

interface Letra {
  char: string;
  esVocal: boolean;
}

interface Reparto {
  conAnterior: Letra[];
  conSiguiente: Letra[];
}

interface InfoAcentual {
  categoria: TipoAcento;
  indiceSilabaTonica: number;
}

interface PalabraAnalizada {
  palabra: string;
  silabas: string[];
  acento: InfoAcentual;
}

const VOCALES_FUERTES = new Set(["a", "e", "o", "á", "é", "ó"]);
const VOCALES_DEBILES = new Set(["i", "u", "ü"]);
const VOCALES_DEBILES_TILDE = new Set(["í", "ú"]);
const TODAS_VOCALES = new Set([
  ...VOCALES_FUERTES,
  ...VOCALES_DEBILES,
  ...VOCALES_DEBILES_TILDE,
]);

const VOCALES_CON_TILDE = new Set(["á", "é", "í", "ó", "ú"]);

// Grupos consonanticos inseparables: siempre inician la silaba siguiente.
const CLUSTERS_INSEPARABLES = new Set([
  "pl", "pr", "bl", "br", "cl", "cr", "gl", "gr", "fl", "fr", "tr", "dr", "tl",
]);

// Digrafos que se comportan como una sola consonante y no se separan.
// "qu"/"gu" entran aca tambien: por construccion, esas dos letras solo
// llegan juntas como CONSONANTES (ver esUMudaEnQuGu) cuando la "u" es
// muda -- en ese caso son un solo sonido, igual que "ch"/"ll"/"rr", y
// nunca deben partirse entre silabas ("a-quel", no "aq-uel").
const DIGRAFOS_INSEPARABLES = new Set(["ch", "ll", "rr", "qu", "gu"]);

function esVocalChar(c: string): boolean {
  return TODAS_VOCALES.has(c.toLowerCase());
}

function esVocalFuerte(c: string): boolean {
  return VOCALES_FUERTES.has(c.toLowerCase());
}

function esVocalDebilConTilde(c: string): boolean {
  return VOCALES_DEBILES_TILDE.has(c.toLowerCase());
}

function tieneTilde(c: string): boolean {
  return VOCALES_CON_TILDE.has(c.toLowerCase());
}

function esEoI(c: string): boolean {
  const l = c.toLowerCase();
  return l === "e" || l === "é" || l === "i" || l === "í";
}

/** La "u" de "qu"/"gu" ante e/i es muda -- no es nucleo silabico, es parte
 * del digrafo consonantico junto con la "q"/"g" ("queso" -> "q"+"u"+"eso",
 * no una vocal). La "u" con dieresis (ü, "pingüino") NO entra aca: esa si
 * se pronuncia, es una vocal real. Validado contra silabeador-ts (ver
 * validacion cruzada): sin esto, una tilde en la vocal siguiente (p. ej.
 * "química") fuerza un hiato falso entre la "u" muda y esa vocal. */
function esUMudaEnQuGu(chars: readonly string[], indice: number): boolean {
  if (chars[indice].toLowerCase() !== "u") return false;
  const anterior = chars[indice - 1];
  const siguiente = chars[indice + 1];
  if (anterior === undefined || siguiente === undefined) return false;
  const a = anterior.toLowerCase();
  return (a === "q" || a === "g") && esEoI(siguiente);
}

/** Clasifica cada caracter de la palabra como vocal o consonante. La "y" es
 * vocal solo cuando no va seguida de otra vocal (p. ej. "hoy", "y" sola). */
function clasificar(palabra: string): Letra[] {
  const chars = Array.from(palabra);
  return chars.map((c, i) => {
    let esVocal: boolean;
    if (c.toLowerCase() === "y") {
      const siguiente = chars[i + 1];
      esVocal = !(siguiente !== undefined && esVocalChar(siguiente));
    } else if (esUMudaEnQuGu(chars, i)) {
      esVocal = false;
    } else {
      esVocal = esVocalChar(c);
    }
    return { char: c, esVocal };
  });
}

function esHiato(a: string, b: string): boolean {
  if (esVocalFuerte(a) && esVocalFuerte(b)) return true;
  if (esVocalDebilConTilde(a) || esVocalDebilConTilde(b)) return true;
  return false;
}

/** Divide una racha continua de letras vocalicas en sus nucleos silabicos,
 * separando en hiatos (dos vocales fuertes, o vocal debil con tilde). */
function dividirPorHiato(run: Letra[]): Letra[][] {
  const resultado: Letra[][] = [];
  let actual: Letra[] = [run[0]];
  for (let i = 1; i < run.length; i++) {
    if (esHiato(run[i - 1].char, run[i].char)) {
      resultado.push(actual);
      actual = [run[i]];
    } else {
      actual.push(run[i]);
    }
  }
  resultado.push(actual);
  return resultado;
}

/** Reparte un grupo consonantico entre la silaba anterior y la siguiente,
 * maximizando el ataque valido (grupos inseparables) de la silaba siguiente. */
function repartirGrupoConsonantico(letras: Letra[]): Reparto {
  if (letras.length === 0) return { conAnterior: [], conSiguiente: [] };
  if (letras.length === 1) return { conAnterior: [], conSiguiente: letras };

  const texto = letras.map((l) => l.char.toLowerCase()).join("");

  if (letras.length === 2) {
    if (DIGRAFOS_INSEPARABLES.has(texto) || CLUSTERS_INSEPARABLES.has(texto)) {
      return { conAnterior: [], conSiguiente: letras };
    }
    return { conAnterior: [letras[0]], conSiguiente: [letras[1]] };
  }

  // Un digrafo inseparable ("ch", "ll", "rr") al final del cluster tambien
  // se queda entero con la silaba siguiente, igual que un grupo de la lista
  // de arriba -- sin esto, un cluster de 3+ consonantes que termina en "ch"
  // (p. ej. "colchón") partia el digrafo por la mitad. Validado contra
  // silabeador-ts (ver validacion cruzada).
  const ultimasDos = texto.slice(-2);
  if (CLUSTERS_INSEPARABLES.has(ultimasDos) || DIGRAFOS_INSEPARABLES.has(ultimasDos)) {
    return { conAnterior: letras.slice(0, -2), conSiguiente: letras.slice(-2) };
  }
  return { conAnterior: letras.slice(0, -1), conSiguiente: letras.slice(-1) };
}

/**
 * Separa una palabra en sus silabas, respetando diptongos, triptongos e
 * hiatos (incluyendo hiatos por tilde como "dia" o "pais").
 */
export function dividirEnSilabas(palabra: string): string[] {
  if (palabra.length === 0) return [];

  const letras = clasificar(palabra);

  const segmentos: { tipo: "V" | "C"; letras: Letra[] }[] = [];
  for (const l of letras) {
    const tipo = l.esVocal ? "V" : "C";
    const ultimo = segmentos[segmentos.length - 1];
    if (ultimo && ultimo.tipo === tipo) {
      ultimo.letras.push(l);
    } else {
      segmentos.push({ tipo, letras: [l] });
    }
  }

  const nucleos: Letra[][] = [];
  const gapsEntre: Letra[][] = [];
  let leading: Letra[] = [];
  let trailing: Letra[] = [];
  let pendiente: Letra[] | null = null;
  let vistoNucleo = false;

  for (const seg of segmentos) {
    if (seg.tipo === "C") {
      if (!vistoNucleo) {
        leading = leading.concat(seg.letras);
      } else {
        pendiente = seg.letras;
      }
    } else {
      const subs = dividirPorHiato(seg.letras);
      for (let i = 0; i < subs.length; i++) {
        if (vistoNucleo) {
          gapsEntre.push(i === 0 ? pendiente ?? [] : []);
        }
        nucleos.push(subs[i]);
        vistoNucleo = true;
        pendiente = null;
      }
    }
  }
  if (pendiente) trailing = trailing.concat(pendiente);

  if (nucleos.length === 0) return [palabra];

  const repartos = gapsEntre.map(repartirGrupoConsonantico);

  const silabasLetras: Letra[][] = [];
  for (let i = 0; i < nucleos.length; i++) {
    const inicio = i === 0 ? leading : repartos[i - 1].conSiguiente;
    const silaba = [...inicio, ...nucleos[i]];
    if (i < nucleos.length - 1) {
      silaba.push(...repartos[i].conAnterior);
    } else {
      silaba.push(...trailing);
    }
    silabasLetras.push(silaba);
  }

  return silabasLetras.map((letras) => letras.map((l) => l.char).join(""));
}

/**
 * Determina la acentuacion de una palabra SIN tilde escrita, aplicando la
 * regla por defecto del espanol: termina en vocal, "n" o "s" -> llana;
 * en cualquier otra consonante -> aguda.
 */
export function detectarAcentuacion(palabra: string): "aguda" | "llana" | "esdrujula" {
  const limpio = palabra.trim();
  if (limpio.length === 0) return "llana";
  // Un monosilabo tonico es aguda por definicion: su unica silaba es, a la
  // vez, la ultima. La regla de abajo (vocal/n/s -> llana) esta pensada
  // para palabras de 2+ silabas -- aplicada tal cual a un monosilabo daria
  // "pan" o "bien" como llanas, lo cual es incorrecto y le resta 1 silaba
  // metrica real a cualquier verso que termine en una de ellas (ley del
  // acento final). Validado contra silabeador-ts (ver validacion cruzada).
  if (dividirEnSilabas(limpio).length <= 1) return "aguda";
  const ultima = limpio[limpio.length - 1].toLowerCase();
  if (esVocalChar(ultima) || ultima === "n" || ultima === "s") {
    return "llana";
  }
  return "aguda";
}

/** Analisis acentual completo: revisa tilde escrita primero y, si no hay,
 * cae en la regla por defecto de detectarAcentuacion. */
function analizarAcentuacion(palabra: string, silabas: string[]): InfoAcentual {
  for (let i = 0; i < silabas.length; i++) {
    for (const ch of silabas[i]) {
      if (tieneTilde(ch)) {
        const desdeElFinal = silabas.length - 1 - i;
        const categoria: TipoAcento =
          desdeElFinal === 0
            ? "aguda"
            : desdeElFinal === 1
              ? "llana"
              : desdeElFinal === 2
                ? "esdrujula"
                : "sobresdrujula";
        return { categoria, indiceSilabaTonica: i };
      }
    }
  }
  const categoria = detectarAcentuacion(palabra);
  const indice = categoria === "aguda" ? silabas.length - 1 : silabas.length - 2;
  return { categoria, indiceSilabaTonica: Math.max(0, indice) };
}

export interface AcentoLocalizado extends InfoAcentual {
  silabas: string[];
}

/** Localiza la silaba tonica de una palabra (por tilde escrita si la
 * hay, o por la regla por defecto si no) junto con su division
 * silabica. Reutilizado por rimas.ts para anclar la terminacion fonetica
 * exactamente en la vocal tonica, sin reimplementar esta deteccion. */
export function localizarAcento(palabra: string): AcentoLocalizado {
  const silabas = dividirEnSilabas(palabra);
  return { ...analizarAcentuacion(palabra, silabas), silabas };
}

/** Indice (dentro de la silaba) de su vocal tonica: la vocal con tilde
 * si la hay; si no, la vocal fuerte de un eventual diptongo (o la
 * segunda, si el diptongo es de dos vocales debiles: "iu"/"ui"). -1 si
 * la silaba no tiene ninguna vocal (no deberia pasar en la practica). */
export function indiceVocalTonicaEnSilaba(silaba: string): number {
  const letras = Array.from(silaba);
  const conTilde = letras.findIndex((c) => tieneTilde(c));
  if (conTilde !== -1) return conTilde;
  const indicesVocales = letras.reduce<number[]>((acc, c, i) => {
    if (esVocalChar(c)) acc.push(i);
    return acc;
  }, []);
  if (indicesVocales.length === 0) return -1;
  const fuerte = indicesVocales.find((i) => esVocalFuerte(letras[i]));
  return fuerte ?? indicesVocales[indicesVocales.length - 1];
}

function terminaEnVocal(palabra: string): boolean {
  const letras = clasificar(palabra);
  if (letras.length === 0) return false;
  return letras[letras.length - 1].esVocal;
}

function empiezaConVocal(palabra: string): boolean {
  const letras = clasificar(palabra);
  if (letras.length === 0) return false;
  if (letras[0].esVocal) return true;
  // "h" muda seguida de vocal cuenta como inicio vocalico para la sinalefa.
  if (letras[0].char.toLowerCase() === "h" && letras.length > 1 && letras[1].esVocal) {
    return true;
  }
  return false;
}

// Monosilabos gramaticalmente atonos (articulos, preposiciones, conjunciones,
// pronombres y posesivos clíticos) SIN su tilde diacritica. Cualquier otro
// monosilabo de contenido ("sol", "fue", "rey"...) se considera tonico por
// defecto, igual que cualquier monosilabo que SI lleve tilde ("él", "tú").
// Exportado para que motor/rimas.ts la reutilice (y extienda, sin
// modificarla) como base de su propio filtro de palabras atonas -- no
// tocar esta lista sin revisar el impacto en la deteccion de sinalefa,
// que es su unico uso aca.
export const MONOSILABOS_ATONOS = new Set([
  "mi", "tu", "su", "mis", "tus", "sus",
  "el", "los", "las", "un",
  "de", "en", "y", "o", "u", "e", "ni", "que", "si", "mas",
  "me", "te", "se", "lo", "la", "le", "nos", "os", "les",
]);

function esMonosilaboTonico(palabra: string): boolean {
  const limpio = palabra.toLowerCase();
  if (Array.from(limpio).some((c) => tieneTilde(c))) return true;
  if (MONOSILABOS_ATONOS.has(limpio)) return false;
  return true;
}

/**
 * Si la palabra lleva acento prosodico propio. Es la misma nocion de
 * tonicidad que ya usa la deteccion de sinalefa aca abajo, expuesta para
 * que un consumidor externo (ver util/generarCali.ts) no tenga que
 * reimplementarla: sin esto, localizarAcento devuelve una silaba tonica
 * incluso para "de" o "la", que no la tienen.
 *
 * Limite conocido: solo los MONOSILABOS pueden salir atonos. Las
 * polisilabas atonas del espanol ("para", "sobre", "porque") salen como
 * tonicas. Ampliarlo exigiria una lista mas larga -- motor/rimas.ts tiene
 * una (PALABRAS_ATONAS_EXTRA), pero es una lista cerrada anti-ruido para
 * rimas internas, no una afirmacion general sobre prosodia, y compartirla
 * cambiaria el comportamiento de la sinalefa. Se deja como esta: es lo que
 * el motor sabe hoy, sin inventar.
 */
export function esPalabraTonica(palabra: string): boolean {
  if (dividirEnSilabas(palabra).length > 1) return true;
  return esMonosilaboTonico(palabra);
}

/** Indica si la vocal inicial de la palabra es su silaba tonica: para
 * monosilabos se resuelve por tilde/lexico de atonas; para polisilabas, si
 * su silaba tonica (calculada por tilde o regla por defecto) es la primera. */
function esVocalInicialTonica(d: PalabraAnalizada): boolean {
  if (d.silabas.length === 1) {
    return esMonosilaboTonico(d.palabra);
  }
  return d.acento.indiceSilabaTonica === 0;
}

/** Existe adyacencia vocalica (candidata a sinalefa) entre el final de
 * `actual` y el inicio de `siguiente` (incluida "h" muda). */
function hayAdyacenciaVocalica(actual: PalabraAnalizada, siguiente: PalabraAnalizada): boolean {
  return terminaEnVocal(actual.palabra) && empiezaConVocal(siguiente.palabra);
}

// --- Tokenizacion de palabras -----------------------------------------------
//
// UN solo tokenizador para todo el motor: metrica (analizarVerso, aca abajo)
// y rimas (motor/rimas.ts, que lo importa). Antes habia dos, con reglas
// distintas para la puntuacion INTERNA, y la divergencia cambiaba el conteo
// de silabas del verso ("d'amor y de olvido" daba 6 o 7 segun quien contara).
//
// Reglas, decididas caso por caso sobre un corpus de letra real -- ver
// motor/tokenizacion.test.ts, que las fija todas:
//
//  1. Palabra = racha de letras, MAS los apostrofos internos entre letras.
//     El apostrofo de elision liga: "pa'l" (para el) es UNA palabra, /pal/,
//     una silaba. Partirla en "pa"+"l" inventa un token sin vocal.
//  2. El apostrofo se ELIMINA antes de silabear: no es un sonido, es la
//     marca de que algo se elidio. Se conserva el offset de cada caracter
//     contra la linea original (`offsets`) para poder subrayar sobre el
//     texto tal como esta escrito.
//  3. Guion, raya, semirraya y el resto de la puntuacion SEPARAN.
//     "la-alegria eterna" son dos palabras con sinalefa entre ellas (6
//     silabas); tratarlas como una sola daria hiato interno (7).
//  4. Un token sin nucleo vocalico NO es palabra y no aporta silabas.
//     Sin esto, "l" o "d" sueltos contaban 1 silaba cada uno (ver
//     dividirEnSilabas, que devuelve [palabra] cuando no encuentra nucleo).
//     De paso descarta los ordinales ("º", "ª"), que Unicode clasifica como
//     letra (\p{L}) aunque no tengan vocal.
//  5. Siglas y abreviaturas con puntos internos ("S.O.S.", "EE.UU.",
//     "a.C.") NO aportan silabas, igual que los numeros en cifras. Ni
//     "S.O.S." ni "44" tienen una sola lectura en voz alta, y el motor no
//     adivina: mide lo que esta escrito. Como se canta una sigla o un
//     numero lo decide quien escribe, escribiendolo en palabras. Es el
//     mismo criterio por el que el editor no corrige ortografia (ver
//     INFO_SILABAS en textosInfo.ts, que se lo explica al usuario).
//     Los digitos, ademas, no son letra: nunca fueron palabra.

/** Apostrofos que LIGAN (elision). Se incluye el tipografico (U+2019)
 * porque es el que insertan los procesadores de texto al pegar una letra. */
const LIGADORES = new Set(["'", "’"]);

/** Sigla o abreviatura con puntos INTERNOS: dos o mas grupos de letras,
 * cada uno seguido de punto, sin espacios entre ellos ("S.O.S.", "EE.UU.",
 * "a.C.", "a.m."). No aporta silabas (regla 5).
 *
 * Exige DOS grupos a proposito: con uno solo entrarian las abreviaturas de
 * una sola pieza ("etc.", "Sr.", "J.") y las palabras a final de oracion
 * ("fin."), que son palabras normales seguidas de un punto. Y como el
 * patron no admite espacios, "no. no. no." son tres palabras, no una sigla. */
const RE_SIGLA = /\p{L}+\.(?:\p{L}+\.)+/gu;

/** Sigla (se descarta entera) o palabra con apostrofos internos ("pa'l",
 * "d'amor"). La sigla va primero: si no, la palabra se comeria sus letras
 * sueltas y cada una aportaria sus vocales. */
const RE_TOKEN = new RegExp(`${RE_SIGLA.source}|\\p{L}+(?:['’]\\p{L}+)*`, "gu");

export interface PalabraTokenizada {
  /** Texto listo para analizar: sin ligadores. Es lo que reciben
   * dividirEnSilabas y terminacionFonetica. */
  palabra: string;
  /** Offset (en caracteres) donde empieza el fragmento ORIGINAL dentro de
   * la linea cruda. */
  inicio: number;
  /** El fragmento tal cual aparece en la linea, con sus ligadores. */
  original: string;
  /** offsets[i] = posicion en la LINEA del caracter i de `palabra`. Permite
   * subrayar sobre el texto original aunque `palabra` no coincida con el
   * (apostrofo eliminado). Nunca vacio. */
  offsets: number[];
}

function tieneNucleoVocalico(texto: string): boolean {
  return clasificar(texto).some((l) => l.esVocal);
}

/**
 * Todas las palabras de una linea, en orden, cada una con su posicion
 * original. Fuente unica de verdad de "que es una palabra" para todo el
 * motor -- ver las reglas documentadas arriba.
 */
export function tokenizarPalabras(linea: string): PalabraTokenizada[] {
  const resultado: PalabraTokenizada[] = [];

  for (const coincidencia of linea.matchAll(RE_TOKEN)) {
    if (coincidencia.index === undefined) continue;
    const original = coincidencia[0];
    const inicio = coincidencia.index;

    // Sigla o abreviatura: se descarta entera. Se la matchea igual (y no
    // se la deja al patron de palabra) justamente para que sus letras no
    // se cuelen como palabras sueltas: "EE.UU." aportaria 3 silabas.
    if (original.includes(".")) continue;

    let palabra = "";
    const offsets: number[] = [];
    for (let i = 0; i < original.length; i++) {
      const c = original[i];
      if (LIGADORES.has(c)) continue;
      palabra += c;
      offsets.push(inicio + i);
    }

    if (!tieneNucleoVocalico(palabra)) continue;
    resultado.push({ palabra, inicio, original, offsets });
  }

  return resultado;
}

export interface SinalefaDetectada {
  /** Indice de la palabra ANTERIOR al limite; la sinalefa ocurre entre las
   * palabras en las posiciones `posicion` y `posicion + 1`. */
  posicion: number;
  palabraAnterior: string;
  palabraSiguiente: string;
  /** true si la vocal inicial de `palabraSiguiente` es tonica: la sinalefa
   * se detecta igual, pero no se aplica por defecto. */
  opcional: boolean;
  /** Resultado final (tras regla por defecto, ajustes del usuario y
   * restricciones estructurales de monosilabos ya consumidos). */
  aplicada: boolean;
}

export interface AjustesVerso {
  /** Fuerza el valor de `aplicada` de la sinalefa en esa posicion,
   * sobrescribiendo el comportamiento por defecto (util para activar una
   * sinalefa opcional o desactivar una que se aplicaria por defecto). */
  sinalefas?: Record<number, boolean>;
}

export interface DesgloseConteo {
  /** Suma de silabas de cada palabra por separado, sin sinalefas. */
  sumaSilabasPorPalabra: number;
  /** Cuantas sinalefas detectadas terminaron aplicandose. */
  sinalefasAplicadas: number;
  /** Ajuste por la ley del acento final: +1 aguda, 0 llana, -1 esdrujula, -2 sobresdrujula. */
  ajusteAcentoFinal: number;
  total: number;
}

export interface AnalisisVerso {
  linea: string;
  silabasTotales: number;
  sinalefas: SinalefaDetectada[];
  acentuacionFinal: TipoAcento;
  desglose: DesgloseConteo;
}

/**
 * Analiza un verso completo: detecta sinalefas (marcando cuales son
 * opcionales por caer en vocal tonica), aplica la ley del acento final y
 * devuelve el desglose completo del conteo metrico.
 *
 * `ajustes.sinalefas` permite forzar manualmente si una sinalefa detectada
 * en una posicion concreta se aplica o no, sobrescribiendo el valor por
 * defecto (atona -> se aplica; tonica -> opcional, no se aplica).
 */
export function analizarVerso(linea: string, ajustes?: AjustesVerso): AnalisisVerso {
  const palabras = tokenizarPalabras(linea).map((t) => t.palabra);

  if (palabras.length === 0) {
    return {
      linea,
      silabasTotales: 0,
      sinalefas: [],
      acentuacionFinal: "llana",
      desglose: { sumaSilabasPorPalabra: 0, sinalefasAplicadas: 0, ajusteAcentoFinal: 0, total: 0 },
    };
  }

  const datos: PalabraAnalizada[] = palabras.map((palabra) => {
    const silabas = dividirEnSilabas(palabra);
    const acento = analizarAcentuacion(palabra, silabas);
    return { palabra, silabas, acento };
  });

  const sumaSilabasPorPalabra = datos.reduce((suma, d) => suma + d.silabas.length, 0);

  const overrides = ajustes?.sinalefas ?? {};
  const sinalefas: SinalefaDetectada[] = [];
  const consumidoComoTodo = new Array(datos.length).fill(false);

  for (let i = 0; i < datos.length - 1; i++) {
    if (!hayAdyacenciaVocalica(datos[i], datos[i + 1])) continue;

    const opcional = esVocalInicialTonica(datos[i + 1]);
    let aplicada = overrides[i] ?? !opcional;

    // Un monosilabo ya fusionado con la palabra anterior no puede volver a
    // fusionarse hacia adelante: su unica silaba ya fue consumida.
    if (aplicada && datos[i].silabas.length === 1 && consumidoComoTodo[i]) {
      aplicada = false;
    }

    if (aplicada && datos[i + 1].silabas.length === 1) {
      consumidoComoTodo[i + 1] = true;
    }

    sinalefas.push({
      posicion: i,
      palabraAnterior: datos[i].palabra,
      palabraSiguiente: datos[i + 1].palabra,
      opcional,
      aplicada,
    });
  }

  const sinalefasAplicadas = sinalefas.filter((s) => s.aplicada).length;

  const acentuacionFinal = datos[datos.length - 1].acento.categoria;
  const ajusteAcentoFinal =
    acentuacionFinal === "aguda" ? 1 : acentuacionFinal === "esdrujula" ? -1 : acentuacionFinal === "sobresdrujula" ? -2 : 0;

  const total = sumaSilabasPorPalabra - sinalefasAplicadas + ajusteAcentoFinal;

  return {
    linea,
    silabasTotales: total,
    sinalefas,
    acentuacionFinal,
    desglose: { sumaSilabasPorPalabra, sinalefasAplicadas, ajusteAcentoFinal, total },
  };
}

/**
 * Cuenta las silabas metricas de un verso completo, aplicando sinalefa por
 * defecto (fusion de vocal final atona + vocal inicial, incluida "h" muda)
 * y la ley del acento final (aguda +1, llana +0, esdrujula -1).
 */
export function contarSilabasMetricas(linea: string): number {
  return analizarVerso(linea).silabasTotales;
}
