/**
 * Decoraciones de rima compartidas por EditorBloque (VISTA SECCION) y
 * EditorCancion (VISTA CANCION). Dos formas de resaltado, segun el modo:
 *  - consonante/asonante: sombreado pastel sutil sobre la TERMINACION de
 *    cada linea (desde su vocal tonica final, no la linea entera).
 *  - internas (experimental): sombreado sobre cada PALABRA que participa
 *    de una rima interna (ver motor/rimas.ts#rimasInternas) -- dentro y
 *    entre lineas de la misma seccion, nunca cruzando ocurrencias.
 * En cualquier modo, clic sobre un sombreado silencia ese grupo por el
 * resto de la sesion.
 *
 * Separado en StateField "caro" + "barato" a proposito:
 *  - campoTerminacionesRima / campoRimasInternas: el analisis fonetico
 *    (llama al motor). Se recalculan SOLO tras la pausa de escritura,
 *    compartiendo un unico temporizador con el conteo de silabas -- ver
 *    calcularEfectoTerminacionesRima/calcularEfectoRimasInternas y
 *    editor/base.ts#extensionAnalisisDiferido.
 *  - campoDecoracionesRima: agrupar + colorear + filtrar silenciados.
 *    Barato (solo compara strings ya calculados), asi que se recalcula al
 *    INSTANTE cuando cambia el modo, el submodo, el alcance o los grupos
 *    silenciados -- sin esperar ningun debounce, para que Ctrl+R y el
 *    clic de silenciar se sientan inmediatos.
 */
import { EditorState, StateEffect, StateField, type Extension, type Range, type Text } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { rimasInternas, terminacionEnLinea, type GrupoRimaInterna, type OcurrenciaRimaInterna, type TerminacionEnLinea } from "../motor/rimas";
import type { ModoRima, PaletaRima, SubmodoRimasInternas } from "../estado/modelo";
import { INFO_SOMBREADO_RIMA, INFO_SOMBREADO_RIMA_INTERNA } from "../textosInfo";

/** Cada paleta trae tres variantes de los mismos 5 tonos:
 *  - fuerte: el overlay normal (alpha ~0.4) sobre el fondo oscuro.
 *  - tenue: mismos tonos, mucho mas suaves -- solo para modo Internas con
 *    submodo "ambas" (las palabras que asuenan pero NO consuenan).
 *  - solida: opacidad plena, usada SOLO como color del subrayado cuando
 *    "distinguir por forma" esta activo (el fondo con alpha bajo no se ve
 *    bien como color de linea).
 * "estandar" es la paleta original de este proyecto. "accesible" es
 * Okabe & Ito 2008 ("Color Universal Design") -- el estandar de facto
 * para paletas seguras ante daltonismo, verificado aca ademas con una
 * simulacion propia de protanopia/deuteranopia/tritanopia (matrices
 * lineales de aproximacion en sRGB, el mismo enfoque que usan
 * simuladores web tipo Coblis): la distancia euclidea RGB minima entre
 * cualquier par de los 5 tonos, ya simulados, fue de 41 (amarillo vs
 * rosa-purpura bajo tritanopia) -- muy por encima del umbral de ~30 en
 * que dos colores empiezan a confundirse. Los otros dos tipos de
 * daltonismo dieron minimos de 79-84. */
interface VariantesPaleta {
  fuerte: readonly string[];
  tenue: readonly string[];
  solida: readonly string[];
}

const PALETA_ESTANDAR: VariantesPaleta = {
  fuerte: [
    "rgba(56, 189, 248, 0.4)", // celeste
    "rgba(250, 204, 21, 0.4)", // amarillo
    "rgba(74, 222, 128, 0.4)", // verde
    "rgba(232, 121, 249, 0.4)", // magenta
    "rgba(251, 146, 60, 0.4)", // naranja
  ],
  tenue: [
    "rgba(56, 189, 248, 0.16)",
    "rgba(250, 204, 21, 0.16)",
    "rgba(74, 222, 128, 0.16)",
    "rgba(232, 121, 249, 0.16)",
    "rgba(251, 146, 60, 0.16)",
  ],
  solida: ["#38bdf8", "#facc15", "#4ade80", "#e879f9", "#fb923c"],
};

/** Okabe-Ito: azul, naranja, verde azulado, amarillo, rosa-purpura. */
const PALETA_ACCESIBLE: VariantesPaleta = {
  fuerte: [
    "rgba(86, 180, 233, 0.4)", // azul #56B4E9
    "rgba(230, 159, 0, 0.4)", // naranja #E69F00
    "rgba(0, 158, 115, 0.4)", // verde azulado #009E73
    "rgba(240, 228, 66, 0.4)", // amarillo #F0E442
    "rgba(204, 121, 167, 0.4)", // rosa-purpura #CC79A7
  ],
  tenue: [
    "rgba(86, 180, 233, 0.16)",
    "rgba(230, 159, 0, 0.16)",
    "rgba(0, 158, 115, 0.16)",
    "rgba(240, 228, 66, 0.16)",
    "rgba(204, 121, 167, 0.16)",
  ],
  solida: ["#56b4e9", "#e69f00", "#009e73", "#f0e442", "#cc79a7"],
};

function paletaActiva(paleta: PaletaRima): VariantesPaleta {
  return paleta === "accesible" ? PALETA_ACCESIBLE : PALETA_ESTANDAR;
}

/** "Distinguir grupos tambien por forma": ademas del color, un subrayado
 * con estilo propio por grupo -- rota junto con el color (mismo indice),
 * asi que sigue siendo reconocible sin depender del color en absoluto. */
const ESTILOS_FORMA = ["solid", "dotted", "dashed", "double", "wavy"] as const;

function estiloInline(variantes: VariantesPaleta, indiceColor: number, tenue: boolean, distinguirPorForma: boolean): string {
  const color = (tenue ? variantes.tenue : variantes.fuerte)[indiceColor % variantes.fuerte.length];
  let estilo = `background-color:${color}`;
  if (distinguirPorForma) {
    const forma = ESTILOS_FORMA[indiceColor % ESTILOS_FORMA.length];
    const colorForma = variantes.solida[indiceColor % variantes.solida.length];
    estilo += `;text-decoration-line:underline;text-decoration-style:${forma};text-decoration-thickness:2px;text-underline-offset:3px;text-decoration-color:${colorForma}`;
  }
  return estilo;
}

// --- Consonante / asonante: terminacion de fin de linea ---------------------

export function calcularTerminacionesPorLinea(doc: Text): Map<number, TerminacionEnLinea | null> {
  const mapa = new Map<number, TerminacionEnLinea | null>();
  for (let i = 1; i <= doc.lines; i++) {
    mapa.set(i, terminacionEnLinea(doc.line(i).text));
  }
  return mapa;
}

const efectoTerminacionesRima = StateEffect.define<Map<number, TerminacionEnLinea | null>>();

/** Efectos a despachar tras la pausa de escritura -- ver
 * editor/base.ts#extensionAnalisisDiferido, que los combina con los de
 * calcularEfectoSilabas en un solo temporizador compartido. */
export function calcularEfectoTerminacionesRima(state: EditorState): StateEffect<unknown>[] {
  return [efectoTerminacionesRima.of(calcularTerminacionesPorLinea(state.doc))];
}

export const campoTerminacionesRima = StateField.define<Map<number, TerminacionEnLinea | null>>({
  create: (state) => calcularTerminacionesPorLinea(state.doc),
  update: (valor, tr) => {
    for (const efecto of tr.effects) {
      if (efecto.is(efectoTerminacionesRima)) return efecto.value;
    }
    return valor;
  },
});

/** Agrupa un conjunto de lineas (ya con su terminacion precalculada) segun
 * coincidan en el modo dado. Descarta grupos sin pareja (una sola linea).
 * Reutilizable tanto para "todo el documento" (EditorBloque) como para un
 * subconjunto de lineas (una ocurrencia de EditorCancion). */
export function agruparTerminacionesPlano(
  terminaciones: ReadonlyMap<number, TerminacionEnLinea | null>,
  numerosLinea: readonly number[],
  modo: "consonante" | "asonante"
): Map<string, number[]> {
  const porTerminacion = new Map<string, number[]>();
  for (const numeroLinea of numerosLinea) {
    const info = terminaciones.get(numeroLinea);
    if (!info) continue;
    const clave = modo === "asonante" ? info.asonante : info.consonante;
    if (clave.length === 0) continue;
    const lista = porTerminacion.get(clave) ?? [];
    lista.push(numeroLinea);
    porTerminacion.set(clave, lista);
  }
  for (const [clave, lineas] of porTerminacion) {
    if (lineas.length < 2) porTerminacion.delete(clave);
  }
  return porTerminacion;
}

/** Numeros de linea CM (1-indexed) cuyo contenido cae (aunque sea
 * parcialmente) dentro de [desde, hasta). Usado por EditorCancion para
 * convertir el rango de caracteres de una ocurrencia en lineas a agrupar. */
export function lineasEnRango(doc: Text, desde: number, hasta: number): number[] {
  if (hasta < desde) return [];
  const primera = doc.lineAt(desde).number;
  const ultima = doc.lineAt(Math.max(desde, hasta - 1)).number;
  const numeros: number[] = [];
  for (let i = primera; i <= ultima; i++) numeros.push(i);
  return numeros;
}

// --- Internas (experimental): todas las palabras, siempre por seccion -------

export interface AnalisisRimasInternas {
  consonante: GrupoRimaInterna[];
  asonante: GrupoRimaInterna[];
}

/** Un "bloque" a analizar de forma AISLADA: sus propias lineas (texto
 * crudo) mas la lista paralela de numeros de linea ABSOLUTOS (para
 * ubicar las ocurrencias en el documento real) y un prefijo de clave
 * (namespacing) para que dos bloques nunca mezclen sus grupos entre si
 * aunque coincida la terminacion -- asi es como EditorCancion garantiza
 * "siempre por seccion" (una ocurrencia nunca rima internamente con otra). */
export interface BloqueRimasInternas {
  lineas: readonly string[];
  numerosAbsolutos: readonly number[];
  prefijoClave: string;
}

function convertirGrupoInterno(grupo: GrupoRimaInterna, bloque: BloqueRimasInternas): GrupoRimaInterna {
  return {
    terminacion: `${bloque.prefijoClave}${grupo.terminacion}`,
    repeticion: grupo.repeticion,
    ocurrencias: grupo.ocurrencias.map((o) => ({ ...o, linea: bloque.numerosAbsolutos[o.linea] })),
  };
}

/** Computa rimasInternas (ambos modos: consonante Y asonante, siempre los
 * dos -- el submodo activo se resuelve despues, barato, al construir las
 * decoraciones) sobre uno o mas bloques ya en coordenadas absolutas. Un
 * bloque por seccion (EditorBloque) u ocurrencia (EditorCancion). */
export function calcularAnalisisRimasInternas(bloques: readonly BloqueRimasInternas[]): AnalisisRimasInternas {
  const consonante: GrupoRimaInterna[] = [];
  const asonante: GrupoRimaInterna[] = [];
  for (const bloque of bloques) {
    for (const grupo of rimasInternas(bloque.lineas, { modo: "consonante" })) {
      consonante.push(convertirGrupoInterno(grupo, bloque));
    }
    for (const grupo of rimasInternas(bloque.lineas, { modo: "asonante" })) {
      asonante.push(convertirGrupoInterno(grupo, bloque));
    }
  }
  return { consonante, asonante };
}

const efectoRimasInternas = StateEffect.define<AnalisisRimasInternas>();

/** Efectos a despachar tras la pausa de escritura -- mismo temporizador
 * compartido que calcularEfectoSilabas/calcularEfectoTerminacionesRima. */
export function crearCalculadorEfectoRimasInternas(
  calcularBloques: (state: EditorState) => readonly BloqueRimasInternas[]
): (state: EditorState) => StateEffect<unknown>[] {
  return (state) => [efectoRimasInternas.of(calcularAnalisisRimasInternas(calcularBloques(state)))];
}

/** El campo de estado del analisis de rimas internas: eager al montar
 * (mismo criterio que campoTerminacionesRima, no espera al primer
 * debounce), luego solo se actualiza via efectoRimasInternas. */
export function crearCampoRimasInternas(calcularBloques: (state: EditorState) => readonly BloqueRimasInternas[]): StateField<AnalisisRimasInternas> {
  return StateField.define<AnalisisRimasInternas>({
    create: (state) => calcularAnalisisRimasInternas(calcularBloques(state)),
    update: (valor, tr) => {
      for (const efecto of tr.effects) {
        if (efecto.is(efectoRimasInternas)) return efecto.value;
      }
      return valor;
    },
  });
}

// --- Decoraciones: agrupar + colorear + filtrar silenciados -----------------

const efectoRecalcularEstiloRima = StateEffect.define<null>();

export interface OpcionesDecoracionesRima {
  obtenerModo: () => ModoRima;
  obtenerSubmodoInternas: () => SubmodoRimasInternas;
  obtenerSilenciados: () => ReadonlySet<string>;
  obtenerPaleta: () => PaletaRima;
  obtenerDistinguirPorForma: () => boolean;
  /** Agrupa las lineas segun su terminacion ya calculada, en el modo dado
   * -- distinto por editor: EditorBloque agrupa todo el documento junto;
   * EditorCancion agrupa por ocurrencia o cancion completa segun el
   * alcance configurado (ver EditorCancion.ts). Solo se usa en modo
   * consonante/asonante -- internas tiene su propio campo (ver abajo). */
  agrupar: (state: EditorState, terminaciones: ReadonlyMap<number, TerminacionEnLinea | null>, modo: "consonante" | "asonante") => Map<string, number[]>;
  campoRimasInternas: StateField<AnalisisRimasInternas>;
}

function construirDecoracionesLineaFinal(
  state: EditorState,
  modo: "consonante" | "asonante",
  opciones: OpcionesDecoracionesRima
): Range<Decoration>[] {
  const terminaciones = state.field(campoTerminacionesRima);
  const grupos = opciones.agrupar(state, terminaciones, modo);
  const silenciados = opciones.obtenerSilenciados();
  const variantes = paletaActiva(opciones.obtenerPaleta());
  const distinguirPorForma = opciones.obtenerDistinguirPorForma();

  const rangos: Range<Decoration>[] = [];
  let indiceColor = 0;
  for (const [clave, numerosLinea] of grupos) {
    if (silenciados.has(clave)) continue;
    const estilo = estiloInline(variantes, indiceColor, false, distinguirPorForma);
    const marca = Decoration.mark({
      class: "cm-rima",
      attributes: { style: estilo, "data-grupo-rima": clave, "data-info": INFO_SOMBREADO_RIMA },
    });
    for (const numeroLinea of numerosLinea) {
      const info = terminaciones.get(numeroLinea);
      if (!info) continue;
      const linea = state.doc.line(numeroLinea);
      const desde = linea.from + info.inicio;
      const hasta = linea.to;
      if (desde >= hasta) continue;
      rangos.push(marca.range(desde, hasta));
    }
    indiceColor++;
  }
  return rangos;
}

interface MarcaInterna {
  tipo: "consonante" | "asonante";
  clave: string;
  ocurrencia: OcurrenciaRimaInterna;
}

/** Modo Internas: consonante tiene prioridad sobre asonante en cada
 * palabra (una palabra nunca se marca dos veces); si, tras quitarle a un
 * grupo asonante las palabras ya reclamadas por consonante, quedan menos
 * de 2 ocurrencias, ese grupo asonante ya no se muestra (dejaria de ser
 * un "grupo"). En submodo "ambas", asonante se pinta con la variante
 * tenue de la paleta activa para distinguirla visualmente de la
 * consonante (ver paletaActiva/VariantesPaleta). */
function construirDecoracionesInternas(state: EditorState, opciones: OpcionesDecoracionesRima): Range<Decoration>[] {
  const analisis = state.field(opciones.campoRimasInternas);
  const submodo = opciones.obtenerSubmodoInternas();
  const silenciados = opciones.obtenerSilenciados();
  const variantes = paletaActiva(opciones.obtenerPaleta());
  const distinguirPorForma = opciones.obtenerDistinguirPorForma();

  const incluirConsonante = submodo === "consonante" || submodo === "ambas";
  const incluirAsonante = submodo === "asonante" || submodo === "ambas";

  const marcadoPorPosicion = new Map<string, MarcaInterna>();

  if (incluirConsonante) {
    for (const grupo of analisis.consonante) {
      for (const ocurrencia of grupo.ocurrencias) {
        marcadoPorPosicion.set(`${ocurrencia.linea}:${ocurrencia.inicio}`, {
          tipo: "consonante",
          clave: `consonante:${grupo.terminacion}`,
          ocurrencia,
        });
      }
    }
  }
  if (incluirAsonante) {
    for (const grupo of analisis.asonante) {
      const restantes = grupo.ocurrencias.filter((o) => !marcadoPorPosicion.has(`${o.linea}:${o.inicio}`));
      if (restantes.length < 2) continue;
      for (const ocurrencia of restantes) {
        marcadoPorPosicion.set(`${ocurrencia.linea}:${ocurrencia.inicio}`, {
          tipo: "asonante",
          clave: `asonante:${grupo.terminacion}`,
          ocurrencia,
        });
      }
    }
  }

  const colorPorClave = new Map<string, number>();
  const rangos: Range<Decoration>[] = [];
  for (const { tipo, clave, ocurrencia } of marcadoPorPosicion.values()) {
    if (silenciados.has(clave)) continue;
    let indiceColor = colorPorClave.get(clave);
    if (indiceColor === undefined) {
      indiceColor = colorPorClave.size % variantes.fuerte.length;
      colorPorClave.set(clave, indiceColor);
    }
    const tenue = submodo === "ambas" && tipo === "asonante";
    const estilo = estiloInline(variantes, indiceColor, tenue, distinguirPorForma);

    if (ocurrencia.linea > state.doc.lines) continue; // analisis momentaneamente desfasado (entre debounces)
    const linea = state.doc.line(ocurrencia.linea);
    const desde = linea.from + ocurrencia.inicio;
    const hasta = desde + ocurrencia.palabra.length;
    if (desde >= hasta || hasta > linea.to) continue;

    const marca = Decoration.mark({
      class: "cm-rima",
      attributes: { style: estilo, "data-grupo-rima": clave, "data-info": INFO_SOMBREADO_RIMA_INTERNA },
    });
    rangos.push(marca.range(desde, hasta));
  }
  return rangos;
}

function construirDecoraciones(state: EditorState, opciones: OpcionesDecoracionesRima): DecorationSet {
  const modo = opciones.obtenerModo();
  if (modo === "apagado") return Decoration.none;

  const rangos =
    modo === "internas" ? construirDecoracionesInternas(state, opciones) : construirDecoracionesLineaFinal(state, modo, opciones);
  rangos.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(rangos, true);
}

/** DecorationSet con el sombreado de rima activo. Recalcula al instante
 * (sin debounce) cuando cambia el modo/submodo/alcance/silenciados
 * (efectoRecalcularEstiloRima, ver EditorBloque/EditorCancion#actualizarEstiloRima)
 * o cuando el analisis fonetico subyacente se actualiza tras la pausa de
 * escritura (efectoTerminacionesRima / efectoRimasInternas). */
export function campoDecoracionesRima(opciones: OpcionesDecoracionesRima): StateField<DecorationSet> {
  return StateField.define<DecorationSet>({
    create: (state) => construirDecoraciones(state, opciones),
    update: (valor, tr) => {
      const debeRecalcular = tr.effects.some(
        (e) => e.is(efectoTerminacionesRima) || e.is(efectoRimasInternas) || e.is(efectoRecalcularEstiloRima)
      );
      if (debeRecalcular) return construirDecoraciones(tr.state, opciones);
      return tr.docChanged ? valor.map(tr.changes) : valor;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
}

/** Fuerza un recalculo inmediato de campoDecoracionesRima (sin tocar el
 * documento): usado cuando modo/submodo/alcance/silenciados cambian
 * externamente. */
export function efectoRecalcularEstiloRimaDe(): StateEffect<null> {
  return efectoRecalcularEstiloRima.of(null);
}

/** Clic sobre un sombreado de rima silencia ese grupo (no coloca el cursor
 * ahi -- ver comentario en el spec: clic ahi ES la accion de silenciar). */
export function manejadorClicRima(onSilenciarGrupo: (clave: string) => void): Extension {
  return EditorView.domEventHandlers({
    mousedown(evento) {
      const objetivo = evento.target instanceof HTMLElement ? evento.target.closest<HTMLElement>("[data-grupo-rima]") : null;
      const clave = objetivo?.dataset.grupoRima;
      if (!clave) return false;
      evento.preventDefault();
      onSilenciarGrupo(clave);
      return true;
    },
  });
}

export const temaRima = EditorView.theme({
  ".cm-rima": {
    borderRadius: "3px",
    cursor: "pointer",
    // Fondos saturados (ver PALETA_ESTANDAR/PALETA_ACCESIBLE): texto casi
    // blanco + una sombra sutil para mantener el contraste incluso sobre
    // los tonos mas claros de cada paleta.
    color: "#fbfbfd",
    textShadow: "0 1px 2px rgba(0, 0, 0, 0.55)",
  },
});
