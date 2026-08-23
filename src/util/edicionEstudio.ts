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
 * Fase de exportación 2c: "Edición de estudio" -- el documento de trabajo
 * del álbum (se imprime, se anota a mano, se usa en el atril). Todo lo de
 * este módulo es puro (sin DOM/CodeMirror): reutiliza el motor de rimas y
 * silabeo tal cual (motor/rimas.ts, motor/silabeo.ts) -- ningún cálculo
 * fonético/métrico se reimplementa acá, solo se decide qué mostrar y cómo
 * marcarlo para impresión.
 *
 * Tres piezas, en orden de uso:
 *  1. fichaTecnica: el resumen en español natural bajo cada título.
 *  2. calcularGruposRimaImpresa: qué grupos de rima final marcar y con qué
 *     estilo (color + forma de subrayado -- pensado para leerse igual de
 *     bien en blanco y negro).
 *  3. marcarLinea: aplica esos grupos (y, si está activo, las rimas
 *     internas) a una línea cruda, devolviendo el HTML final con los
 *     <span> de marcado.
 */
import { analizarVerso } from "../motor/silabeo";
import { agruparRimas, rimasInternas, terminacionEnLinea, type GrupoRima } from "../motor/rimas";
import { calcularConteoMostrado } from "../editor/formatoConteo";
import type { ModoConteo } from "../estado/modelo";
import { escaparHtml } from "./generarLibro";

// --- Ficha técnica -----------------------------------------------------

const NOMBRES_METRICA: Record<number, string> = {
  1: "monosílabos",
  2: "bisílabos",
  3: "trisílabos",
  4: "tetrasílabos",
  5: "pentasílabos",
  6: "hexasílabos",
  7: "heptasílabos",
  8: "octosílabos",
  9: "eneasílabos",
  10: "decasílabos",
  11: "endecasílabos",
  12: "dodecasílabos",
};

function nombreMetrica(silabas: number): string {
  return NOMBRES_METRICA[silabas] ?? `de ${silabas} sílabas`;
}

/** Convención de la métrica española: la asonancia se nombra por sus
 * vocales con la tónica acentuada, separadas por guión ("é-o"). La
 * terminación cruda del motor ya trae la tónica primero y sin tildes
 * ("eo") -- acá solo se le repone el acento a esa primera vocal y se
 * intercalan los guiones para mostrarla. */
function formatearAsonante(terminacion: string): string {
  const ACENTOS: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
  const letras = terminacion.split("");
  if (letras.length === 0) return terminacion;
  letras[0] = ACENTOS[letras[0]] ?? letras[0];
  return letras.join("-");
}

/** Grupos de rima final de la canción completa (todas las líneas, en el
 * orden en que se cantan -- repeticiones incluidas, igual que el alcance
 * "canción completa" del resaltado en vivo): consonante tal cual, y
 * asonante SOLO para las líneas que no quedaron ya cubiertas por un grupo
 * consonante (si no, todo grupo consonante aparecería duplicado como
 * asonante, que es una implicación trivial -- ver motor/rimas.ts). Es la
 * base compartida de fichaTecnica y calcularGruposRimaImpresa: lo que el
 * texto describe es exactamente lo que el marcado visual subraya. */
export interface GruposRimaFinal {
  consonante: GrupoRima[];
  asonante: GrupoRima[];
}

export function calcularGruposRimaFinal(lineas: readonly string[]): GruposRimaFinal {
  const consonante = agruparRimas(lineas, "consonante");
  const lineasCubiertas = new Set(consonante.flatMap((g) => g.lineas));

  const asonante = agruparRimas(lineas, "asonante")
    .map((g) => ({ ...g, lineas: g.lineas.filter((l) => !lineasCubiertas.has(l)) }))
    .filter((g) => g.lineas.length >= 2);

  return { consonante, asonante };
}

export interface OpcionesFichaTecnica {
  modoConteo: ModoConteo;
}

/** Texto en español natural para la ficha técnica bajo el título: total
 * de versos, métrica dominante con porcentaje y rango, y rimas finales
 * detectadas con tipo y alcance. `gruposRimaFinal` viene YA CALCULADO por
 * quien llama (ver calcularGruposRimaFinal) -- nunca se recalcula acá dos
 * veces -- para que la ficha describa EXACTAMENTE lo mismo que el marcado
 * visual subraya, con el alcance (sección/canción completa) que
 * corresponda: quien arma `gruposRimaFinal` es quien decide si vienen de
 * una sola llamada sobre toda la canción o de varias, una por sección. */
export function fichaTecnica(lineas: readonly string[], gruposRimaFinal: GruposRimaFinal, opciones: OpcionesFichaTecnica): string {
  const versos = lineas.map((l) => l.trim()).filter((l) => l.length > 0);
  if (versos.length === 0) return "Sin versos.";

  const conteos = versos.map((linea) => calcularConteoMostrado(analizarVerso(linea), opciones.modoConteo));

  const frecuencias = new Map<number, number>();
  for (const c of conteos) frecuencias.set(c, (frecuencias.get(c) ?? 0) + 1);
  let conteoDominante = conteos[0];
  let frecuenciaMaxima = 0;
  for (const [conteo, frecuencia] of frecuencias) {
    if (frecuencia > frecuenciaMaxima) {
      frecuenciaMaxima = frecuencia;
      conteoDominante = conteo;
    }
  }
  const porcentaje = Math.round((100 * frecuenciaMaxima) / versos.length);
  const minimo = Math.min(...conteos);
  const maximo = Math.max(...conteos);
  const rango = minimo === maximo ? `rango ${minimo}` : `rango ${minimo}-${maximo}`;
  const metricaTexto = `mayoría ${nombreMetrica(conteoDominante)} (${porcentaje}%), ${rango}`;

  const { consonante, asonante } = gruposRimaFinal;
  const partesRimas = [
    ...consonante.map((g) => `consonante -${g.terminacion}: ${g.lineas.length} versos`),
    ...asonante.map((g) => `asonante ${formatearAsonante(g.terminacion)}: ${g.lineas.length} versos`),
  ];
  const rimasTexto = partesRimas.length > 0 ? partesRimas.join(" · ") : "sin rimas finales detectadas";

  const totalTexto = `${versos.length} ${versos.length === 1 ? "verso" : "versos"}`;
  return `${totalTexto} · ${metricaTexto} · ${rimasTexto}`;
}

// --- Marcado visual de rimas finales -------------------------------------

/** Los mismos 5 tonos Okabe-Ito (accesibles ante daltonismo) y las mismas
 * 5 formas de subrayado que "distinguir grupos por forma" usa en la vista
 * Canción en vivo (ver editor/rimaDecoraciones.ts) -- duplicados acá (no
 * importados) a propósito: ese módulo es CodeMirror-specific y esto tiene
 * que ser puro/Node-callable. Mismo orden, mismos valores. */
const COLORES_RIMA_IMPRESA = ["#56b4e9", "#e69f00", "#009e73", "#f0e442", "#cc79a7"];
const ESTILOS_RIMA_IMPRESA = ["solid", "dotted", "dashed", "double", "wavy"] as const;

export interface GrupoRimaImpresa {
  modo: "consonante" | "asonante";
  terminacion: string;
  lineas: number[];
  /** Orden de aparición entre TODOS los grupos de la canción (0-based) --
   * de acá salen color, forma y grosor, ver estiloVisualRima. */
  indiceEstilo: number;
}

/** Los mismos grupos de fichaTecnica (ya calculados por quien llama, ver
 * calcularGruposRimaFinal), ordenados por su primera aparición y con un
 * índice de estilo asignado -- continuando desde `indiceInicial` (default
 * 0) para que, cuando se llama una vez por sección (alcance "sección"),
 * los grupos de secciones distintas no reciclen el mismo color/forma por
 * casualidad y sugieran una relación que no existe. */
export function asignarEstilosRima(gruposRimaFinal: GruposRimaFinal, indiceInicial = 0): GrupoRimaImpresa[] {
  const { consonante, asonante } = gruposRimaFinal;
  return [...consonante, ...asonante]
    .sort((a, b) => a.lineas[0] - b.lineas[0])
    .map((g, indice) => ({ modo: g.modo, terminacion: g.terminacion, lineas: g.lineas, indiceEstilo: indiceInicial + indice }));
}

/** Atajo para el caso más simple (alcance "canción completa" sobre un
 * único array de líneas): calcula los grupos y les asigna estilo en un
 * solo paso. */
export function calcularGruposRimaImpresa(lineas: readonly string[], indiceInicial = 0): GrupoRimaImpresa[] {
  return asignarEstilosRima(calcularGruposRimaFinal(lineas), indiceInicial);
}

/** Color + forma de subrayado + grosor para un grupo, dado su
 * indiceEstilo. Color y forma rotan cada 5 grupos (mismo ciclo que en
 * vivo); PASADA la primera vuelta (grupo 6, 7...), el grosor crece medio
 * punto por vuelta para que un grupo "repetido" siga siendo distinguible
 * del original -- la extensión más simple y legible para más de 5 grupos
 * sin inventar una sexta forma de subrayado (que dejaría de leerse bien
 * en blanco y negro a este tamaño). */
export function estiloVisualRima(indiceEstilo: number): { color: string; estiloLinea: string; grosorPx: number } {
  const color = COLORES_RIMA_IMPRESA[indiceEstilo % COLORES_RIMA_IMPRESA.length];
  const estiloLinea = ESTILOS_RIMA_IMPRESA[indiceEstilo % ESTILOS_RIMA_IMPRESA.length];
  const grosorPx = 1.5 + 0.5 * Math.floor(indiceEstilo / COLORES_RIMA_IMPRESA.length);
  return { color, estiloLinea, grosorPx };
}

export interface RangoMarcado {
  inicio: number;
  fin: number;
  indiceEstilo: number;
}

/** Rango [inicio,fin) de cada línea de la canción que hay que subrayar
 * como rima final -- desde la vocal tónica de la última palabra (igual
 * que en vivo, ver motor/rimas.ts#terminacionEnLinea) hasta el final de
 * la línea -- junto con el índice de estilo de su grupo. */
export function mapaMarcasFinales(lineas: readonly string[], grupos: readonly GrupoRimaImpresa[]): Map<number, RangoMarcado> {
  const mapa = new Map<number, RangoMarcado>();
  for (const grupo of grupos) {
    for (const indiceLinea of grupo.lineas) {
      const info = terminacionEnLinea(lineas[indiceLinea]);
      if (info) mapa.set(indiceLinea, { inicio: info.inicio, fin: lineas[indiceLinea].length, indiceEstilo: grupo.indiceEstilo });
    }
  }
  return mapa;
}

// --- Rimas internas (opción "incluir rimas internas", off por defecto) --

/** Palabra completa (no solo su terminación -- igual que el sombreado en
 * vivo, ver rimaDecoraciones.ts) de cada ocurrencia que participa de una
 * rima interna DENTRO de este bloque de líneas -- pensado para llamarse
 * una vez POR OCURRENCIA de sección (nunca canción completa: cruzar
 * repeticiones sería puro ruido, mismo criterio que el modo Internas en
 * vivo). Consonante tiene prioridad sobre asonante -- mismo dedupe que
 * construirDecoracionesInternas. */
export function mapaPalabrasInternas(lineas: readonly string[]): Map<number, RangoMarcado[]> {
  const resultado = new Map<number, RangoMarcado[]>();
  const agregar = (linea: number, inicio: number, fin: number): void => {
    const arr = resultado.get(linea) ?? [];
    arr.push({ inicio, fin, indiceEstilo: -1 });
    resultado.set(linea, arr);
  };

  const claves = new Set<string>();
  for (const grupo of rimasInternas(lineas, { modo: "consonante" })) {
    for (const oc of grupo.ocurrencias) {
      claves.add(`${oc.linea}:${oc.inicio}`);
      agregar(oc.linea, oc.inicio, oc.inicio + oc.palabra.length);
    }
  }
  for (const grupo of rimasInternas(lineas, { modo: "asonante" })) {
    const restantes = grupo.ocurrencias.filter((oc) => !claves.has(`${oc.linea}:${oc.inicio}`));
    if (restantes.length < 2) continue;
    for (const oc of restantes) agregar(oc.linea, oc.inicio, oc.inicio + oc.palabra.length);
  }
  return resultado;
}

// --- Ensamblado final: una línea cruda -> su HTML marcado ----------------

const ESTILO_INTERNA = "text-decoration-line:underline;text-decoration-style:solid;text-decoration-color:#999;text-decoration-thickness:1px;text-underline-offset:2px";

function estiloFinalCss(indiceEstilo: number): string {
  const { color, estiloLinea, grosorPx } = estiloVisualRima(indiceEstilo);
  return `background-color:${color}1f;text-decoration-line:underline;text-decoration-style:${estiloLinea};text-decoration-color:${color};text-decoration-thickness:${grosorPx}px;text-underline-offset:3px`;
}

/**
 * El HTML final de una línea de verso: aplica la marca de rima final (si
 * esta línea tiene una) y las marcas de rimas internas (si se pasaron),
 * escapando el texto. Si un mismo tramo de texto cae bajo las dos marcas
 * (pasa en la última palabra de una línea que también es rima interna),
 * la rima FINAL gana -- es la marca primaria, la interna es un refuerzo
 * secundario y no debe opacarla.
 */
export function marcarLinea(lineaCruda: string, marcaFinal: RangoMarcado | undefined, marcasInternas: readonly RangoMarcado[] = []): string {
  const n = lineaCruda.length;
  const gana: Array<null | { tipo: "final" | "interna"; indiceEstilo: number }> = new Array(n).fill(null);

  for (const m of marcasInternas) {
    for (let i = m.inicio; i < m.fin && i < n; i++) gana[i] = { tipo: "interna", indiceEstilo: -1 };
  }
  if (marcaFinal) {
    for (let i = marcaFinal.inicio; i < marcaFinal.fin && i < n; i++) gana[i] = { tipo: "final", indiceEstilo: marcaFinal.indiceEstilo };
  }

  let html = "";
  let i = 0;
  while (i < n) {
    const actual = gana[i];
    let j = i + 1;
    while (j < n && gana[j]?.tipo === actual?.tipo && gana[j]?.indiceEstilo === actual?.indiceEstilo) j++;

    const texto = escaparHtml(lineaCruda.slice(i, j));
    if (!actual) html += texto;
    else if (actual.tipo === "final") html += `<span style="${estiloFinalCss(actual.indiceEstilo)}">${texto}</span>`;
    else html += `<span style="${ESTILO_INTERNA}">${texto}</span>`;
    i = j;
  }
  return html;
}
