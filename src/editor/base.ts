/**
 * Base compartida por los editores CodeMirror de la app (EditorBloque,
 * EditorCancion y EditorEstructura): paleta de colores, fuente, y las
 * extensiones comunes (historial, atajos basicos de edicion, wrap,
 * conteo de silabas al margen). Cada componente agrega encima su propio
 * tema/extensiones especificas.
 *
 * Regla de arquitectura: este archivo (y el resto del frontend) solo
 * importa `analizarVerso` de `src/motor`. Ninguna regla linguistica vive
 * aqui: silabeo, acentuacion y sinalefa son responsabilidad exclusiva del
 * motor.
 */
import { EditorState, StateEffect, StateField, type Extension, type Range, type Text } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, GutterMarker, type KeyBinding, ViewPlugin, gutter, keymap, type ViewUpdate } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { analizarVerso, type AnalisisVerso } from "../motor/silabeo";
import type { ModoConteo } from "../estado/modelo";
import { calcularConteoMostrado, infoDesgloseConteo } from "./formatoConteo";
import { INFO_SILABAS } from "../textosInfo";

export const COLOR_TEXTO = "#d4d4d8";
// Mismos valores que las variables de estilo.css (ver ahi el contraste).
export const COLOR_TEXTO_TENUE = "#9d9da8";
export const COLOR_SELECCION = "#2a2a30";
export const COLOR_SILABAS = "#878792";
export const COLOR_ROJO_TENUE = "#cf7f7f";

const FUENTE_MONOESPACIADA =
  '"JetBrains Mono", "Cascadia Code", ui-monospace, "SF Mono", Consolas, "Courier New", monospace';
const FUENTE_PROPORCIONAL = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", ui-serif, serif';

/** El tema referencia esta variable en vez de una fuente fija, para poder
 * cambiarla en caliente (Configuracion) sin recrear los editores ya
 * montados: alcanza con actualizar la variable en :root. */
export function aplicarFuenteEditor(tipo: "monoespaciada" | "proporcional"): void {
  const pila = tipo === "proporcional" ? FUENTE_PROPORCIONAL : FUENTE_MONOESPACIADA;
  document.documentElement.style.setProperty("--fuente-editor", pila);
}

/** Atajos de edicion basicos (mover/borrar/deshacer). Se exponen como
 * array, sin envolver en keymap.of(), para que un editor que necesite
 * anteponer otro keymap (p. ej. completionKeymap, que debe evaluarse antes
 * que el Enter/Escape/flechas por defecto mientras hay un popup abierto)
 * pueda componer el orden correcto el mismo. */
export function keymapEdicionBasica(): readonly KeyBinding[] {
  return [...defaultKeymap, ...historyKeymap];
}

/** Historial + atajos de edicion basicos + wrap. Comun a los editores que
 * no necesitan anteponer ningun otro keymap. */
export function extensionesBase(): Extension[] {
  return [history(), keymap.of(keymapEdicionBasica()), EditorView.lineWrapping];
}

/** Tema base: fondo transparente a proposito (el matiz de fondo de cada
 * vista lo pinta el contenedor de la ventana principal, no el editor), tipografia
 * y comportamiento de cursor/seleccion compartidos. */
export function temaBase(): Extension {
  return EditorView.theme(
    {
      "&": {
        backgroundColor: "transparent",
        color: COLOR_TEXTO,
        height: "100%",
      },
      ".cm-scroller": {
        fontFamily: "var(--fuente-editor)",
        fontSize: "16px",
        lineHeight: "1.85",
      },
      ".cm-content": {
        padding: "0 0 20vh",
        caretColor: COLOR_TEXTO,
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-cursor": {
        borderLeftColor: COLOR_TEXTO,
      },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
        backgroundColor: `${COLOR_SELECCION} !important`,
      },
      ".cm-gutters": {
        backgroundColor: "transparent",
        border: "none",
      },
      ".cm-linea-encabezado": {
        color: COLOR_TEXTO_TENUE,
        letterSpacing: "0.04em",
      },
    },
    { dark: true }
  );
}

// --- Lineas "#": encabezados sutiles ----------------------------------
//
// Convencion compartida por EditorBloque (donde marcan lineas fuera de
// analisis metrico) y EditorDespiece (donde marcan los cortes de seccion):
// cualquier linea que empiece con "#" se pinta mas tenue.

const marcaEncabezado = Decoration.line({ attributes: { class: "cm-linea-encabezado" } });

function calcularEncabezados(state: EditorState): DecorationSet {
  const rangos: Range<Decoration>[] = [];
  for (let i = 1; i <= state.doc.lines; i++) {
    const linea = state.doc.line(i);
    if (linea.text.trimStart().startsWith("#")) {
      rangos.push(marcaEncabezado.range(linea.from));
    }
  }
  return Decoration.set(rangos);
}

export function campoEncabezados(): Extension {
  return StateField.define<DecorationSet>({
    create: calcularEncabezados,
    update: (valor, tr) => (tr.docChanged ? calcularEncabezados(tr.state) : valor.map(tr.changes)),
    provide: (f) => EditorView.decorations.from(f),
  });
}

// --- Conteo de silabas al margen --------------------------------------------
//
// Compartido por EditorBloque y EditorCancion (VISTA BLOQUE y VISTA
// CANCION editable): un numero por linea, en un gutter a la derecha.
// Estrategia "incremental": memoizamos por CONTENIDO de linea, no por
// posicion. analizarVerso() es una funcion pura, asi que el analisis de una
// linea depende solo de su texto; una linea que no cambio (aunque se haya
// desplazado por edicion en otra parte del documento) nunca vuelve a pasar
// por el motor. Esto evita el problema clasico de cachear por numero de
// linea (que se invalida con cada insercion/borrado de linea) sin necesitar
// tracking de rangos modificados. El Map se comparte entre instancias
// porque el resultado no depende de cual editor lo pidio.
//
// Separado en dos StateField, mismo patron que editor/rimaDecoraciones.ts:
//  - campoAnalisisLineas: el AnalisisVerso completo (caro) de cada linea --
//    se recalcula SOLO tras la pausa de escritura (calcularEfectoSilabas,
//    parte del mismo extensionAnalisisDiferido que las rimas).
//  - campoConteoGutter: lo que se MUESTRA (el numero + el texto del hover),
//    derivado del anterior segun el modo de conteo activo (metrico/silabico).
//    Barato -- solo una resta y un formato de texto ya calculados en
//    AnalisisVerso -- asi que se recalcula al instante cuando el modo
//    cambia, sin esperar el debounce (ver actualizarModoConteo en los
//    editores).
const DEBOUNCE_SILABAS_MS = 150;

const cacheAnalisis = new Map<string, AnalisisVerso>();

function analizarLinea(texto: string): AnalisisVerso | null {
  const limpio = texto.trim();
  if (limpio.length === 0 || limpio.startsWith("#")) return null;

  const cacheado = cacheAnalisis.get(texto);
  if (cacheado !== undefined) return cacheado;

  const analisis = analizarVerso(texto);
  cacheAnalisis.set(texto, analisis);
  return analisis;
}

function calcularAnalisisPorLinea(doc: Text): Map<number, AnalisisVerso | null> {
  const mapa = new Map<number, AnalisisVerso | null>();
  for (let i = 1; i <= doc.lines; i++) {
    mapa.set(i, analizarLinea(doc.line(i).text));
  }
  return mapa;
}

const efectoAnalisisLineas = StateEffect.define<Map<number, AnalisisVerso | null>>();

const campoAnalisisLineas = StateField.define<Map<number, AnalisisVerso | null>>({
  create: (state) => calcularAnalisisPorLinea(state.doc),
  update: (valorActual, tr) => {
    for (const efecto of tr.effects) {
      if (efecto.is(efectoAnalisisLineas)) return efecto.value;
    }
    return valorActual;
  },
});

/** Los efectos que produce recalcular el analisis tras la pausa de
 * escritura -- ver extensionAnalisisDiferido, mas abajo. */
export function calcularEfectoSilabas(state: EditorState): StateEffect<unknown>[] {
  return [efectoAnalisisLineas.of(calcularAnalisisPorLinea(state.doc))];
}

interface EntradaConteoGutter {
  conteo: number;
  infoTexto: string;
}

const efectoRecalcularConteo = StateEffect.define<null>();

/** Fuerza un recalculo inmediato de campoConteoGutter (el modo de conteo
 * cambio externamente) sin esperar al debounce del analisis. */
export function efectoRecalcularConteoDe(): StateEffect<null> {
  return efectoRecalcularConteo.of(null);
}

function calcularConteoGutter(state: EditorState, obtenerModoConteo: () => ModoConteo): Map<number, EntradaConteoGutter | null> {
  const analisisPorLinea = state.field(campoAnalisisLineas);
  const modo = obtenerModoConteo();
  const mapa = new Map<number, EntradaConteoGutter | null>();
  for (const [numeroLinea, analisis] of analisisPorLinea) {
    mapa.set(
      numeroLinea,
      analisis ? { conteo: calcularConteoMostrado(analisis, modo), infoTexto: infoDesgloseConteo(analisis, modo) } : null
    );
  }
  return mapa;
}

function crearCampoConteoGutter(obtenerModoConteo: () => ModoConteo): StateField<Map<number, EntradaConteoGutter | null>> {
  return StateField.define<Map<number, EntradaConteoGutter | null>>({
    create: (state) => calcularConteoGutter(state, obtenerModoConteo),
    update: (valor, tr) => {
      const debeRecalcular = tr.effects.some((e) => e.is(efectoAnalisisLineas) || e.is(efectoRecalcularConteo));
      return debeRecalcular ? calcularConteoGutter(tr.state, obtenerModoConteo) : valor;
    },
  });
}

class MarcadorSilabas extends GutterMarker {
  constructor(
    private readonly conteo: number,
    private readonly infoTexto: string
  ) {
    super();
  }

  eq(otro: MarcadorSilabas): boolean {
    return this.conteo === otro.conteo && this.infoTexto === otro.infoTexto;
  }

  toDOM(): Node {
    const span = document.createElement("span");
    span.className = "cm-numero-silabas";
    span.textContent = String(this.conteo);
    span.dataset.info = this.infoTexto;
    return span;
  }
}

function crearGutterSilabas(campoConteoGutter: StateField<Map<number, EntradaConteoGutter | null>>): Extension {
  return gutter({
    class: "cm-gutter-silabas",
    lineMarker(view, line) {
      const numeroLinea = view.state.doc.lineAt(line.from).number;
      const entrada = view.state.field(campoConteoGutter).get(numeroLinea);
      return entrada ? new MarcadorSilabas(entrada.conteo, entrada.infoTexto) : null;
    },
    // Sin esto, el gutter no se redibuja cuando el debounce (o un cambio de
    // modo de conteo) despacha el recalculo: por defecto solo redibuja en
    // cambios de documento/viewport, y esos despachos son puro efecto de
    // estado (sin cambios de documento).
    lineMarkerChange: (update) => update.startState.field(campoConteoGutter) !== update.state.field(campoConteoGutter),
  });
}

// El panel de informacion (ver ui/panelInfo.ts) lee data-info por
// mouseover buscando el ancestro mas cercano: el numero de cada linea trae
// el suyo propio (el desglose, ver MarcadorSilabas); el contenedor del
// gutter trae este generico, para cuando el cursor esta sobre el margen
// pero no sobre ningun numero puntual. Nodo DOM estable (no se recrea
// entre renders), asi que alcanza con marcarlo una vez al montar.
const pluginInfoGutterSilabas = ViewPlugin.fromClass(
  class {
    constructor(view: EditorView) {
      view.dom.querySelector(".cm-gutter-silabas")?.setAttribute("data-info", INFO_SILABAS);
    }
  }
);

const temaSilabas = EditorView.theme(
  {
    ".cm-gutters": {
      color: COLOR_SILABAS,
      order: 2,
    },
    ".cm-gutter-silabas": {
      minWidth: "2.5em",
    },
    ".cm-numero-silabas": {
      display: "inline-block",
      width: "100%",
      paddingLeft: "1em",
      fontSize: "12px",
      color: COLOR_SILABAS,
      userSelect: "none",
    },
  },
  { dark: true }
);

export interface OpcionesConteo {
  /** Metrico (con ley del acento final) o silabico (sin ese ajuste). Leido
   * en cada recalculo -- ver actualizarModoConteo en los editores para la
   * aplicacion en vivo. */
  obtenerModoConteo: () => ModoConteo;
}

/** Conteo de silabas por linea, en un gutter a la derecha: el campo de
 * estado, el gutter en si y su tema. Se salta las lineas vacias y las que
 * empiezan con "#" (encabezados / texto fuera de analisis metrico). NO
 * incluye el debounce de recalculo: quien monta el editor lo combina con
 * calcularEfectoSilabas (y, si corresponde, con el analisis de rimas) en
 * un solo extensionAnalisisDiferido -- ver ese comentario. */
export function extensionSilabas(opciones: OpcionesConteo): Extension[] {
  const campoConteoGutter = crearCampoConteoGutter(opciones.obtenerModoConteo);
  return [campoAnalisisLineas, campoConteoGutter, crearGutterSilabas(campoConteoGutter), pluginInfoGutterSilabas, temaSilabas];
}

// --- Analisis diferido compartido (silabas, rimas...) -----------------------
//
// Recalcula tras una pausa de escritura (debounce), no en cada tecla: junto
// con la memoizacion por contenido (ver cacheSilabas arriba), esto es lo que
// hace el procesamiento "incremental". Un solo temporizador por editor,
// compartido por TODO lo que necesite reanalizar el texto tras una pausa
// (silabas, y el analisis fonetico de rimas: ver editor/rimaDecoraciones.ts)
// -- no un ciclo de debounce aparte por cada cosa.
const DEBOUNCE_ANALISIS_MS = DEBOUNCE_SILABAS_MS;

export function extensionAnalisisDiferido(
  calculadores: ReadonlyArray<(state: EditorState) => readonly StateEffect<unknown>[]>
): Extension {
  return ViewPlugin.fromClass(
    class {
      private temporizador: ReturnType<typeof setTimeout> | undefined;

      update(update: ViewUpdate): void {
        if (!update.docChanged) return;
        const vista = update.view;
        if (this.temporizador !== undefined) {
          window.clearTimeout(this.temporizador);
        }
        this.temporizador = window.setTimeout(() => {
          this.temporizador = undefined;
          const efectos = calculadores.flatMap((calcular) => calcular(vista.state));
          if (efectos.length > 0) vista.dispatch({ effects: efectos as StateEffect<unknown>[] });
        }, DEBOUNCE_ANALISIS_MS);
      }

      destroy(): void {
        if (this.temporizador !== undefined) {
          window.clearTimeout(this.temporizador);
        }
      }
    }
  );
}
