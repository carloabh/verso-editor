/**
 * EditorCancion: render editable de la VISTA CANCION -- todas las
 * secciones de la estructura concatenadas en un solo documento CodeMirror,
 * con los encabezados "# Nombre" protegidos (intocables: no se pueden
 * escribir, borrar ni partir) y propagacion en vivo entre apariciones
 * repetidas de una misma seccion. La logica de mapeo posicion -> seccion
 * es pura y vive en ./rutasCancion (testeada ahi sin CodeMirror); este
 * archivo solo conecta esa logica con transacciones/decoraciones reales.
 *
 * Como funciona la proteccion de encabezados: un StateField guarda la
 * posicion de cada encabezado y la mapea a traves de cada transaccion
 * (RangeSet.map, via ChangeDesc.mapPos) -- nunca se recalculan por texto,
 * asi que un "#" tipeado dentro del cuerpo de una seccion nunca se
 * confunde con un encabezado real. Un EditorState.changeFilter rechaza
 * cualquier transaccion cuyo rango toque un encabezado (ver
 * rutasCancion.tocaEncabezado para la unica excepcion: Enter justo al
 * final crea una linea nueva en la seccion).
 *
 * Como funciona la propagacion: tras cada transaccion que sí pasa el
 * filtro, se determina a que aparicion pertenece (via los encabezados ya
 * mapeados), se avisa al estado central con el texto nuevo, y se
 * despachan transacciones adicionales (marcadas para no volver a
 * propagarse) que replican ese mismo texto en el cuerpo de las demas
 * apariciones de la misma seccion -- CodeMirror mapea la seleccion del
 * usuario automaticamente a traves de esos cambios, asi que el cursor no
 * salta.
 */
import { Annotation, EditorState, StateField, type Extension, type Range, type Text } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, type ViewUpdate } from "@codemirror/view";
import { crearEstadoConHistorial, guardarHistorial } from "./historialGuardado";
import { calcularEfectoSilabas, efectoRecalcularConteoDe, extensionAnalisisDiferido, extensionSilabas, extensionesBase, temaBase } from "./base";
import {
  agruparTerminacionesPlano,
  calcularEfectoTerminacionesRima,
  campoDecoracionesRima,
  campoTerminacionesRima,
  crearCalculadorEfectoRimasInternas,
  crearCampoRimasInternas,
  efectoRecalcularEstiloRimaDe,
  lineasEnRango,
  temaRima,
  type BloqueRimasInternas,
} from "./rimaDecoraciones";
import type { TerminacionEnLinea } from "../motor/rimas";
import type { AlcanceRima, EstiloEncabezadoCancion, ModoConteo, ModoRima, PaletaRima, SubmodoRimasInternas } from "../estado/modelo";
import {
  calcularRangos,
  construirDocumentoCancion,
  encontrarOcurrenciaPorPosicion,
  tocaEncabezado,
  type EncabezadoInfo,
  type OcurrenciaSeccion,
  type RangoOcurrencia,
} from "./rutasCancion";

/** Marca las transacciones sinteticas que replican una edicion en otra
 * aparicion de la misma seccion: no deben volver a disparar propagacion
 * (la aparicion editada por el usuario ya se encargo de sincronizar a
 * todas las demas de una sola vez). */
const anotacionSincronizacion = Annotation.define<boolean>();

// --- Encabezados protegidos: posicion + filtro de cambios -------------------

function crearCampoEncabezados(inicial: readonly EncabezadoInfo[]) {
  return StateField.define<readonly EncabezadoInfo[]>({
    create: () => inicial,
    update: (valor, tr) =>
      tr.docChanged
        ? valor.map((e) => ({ ...e, from: tr.changes.mapPos(e.from, 1), to: tr.changes.mapPos(e.to, -1) }))
        : valor,
  });
}

function crearFiltroEncabezados(campo: StateField<readonly EncabezadoInfo[]>): Extension {
  return EditorState.changeFilter.of((tr) => {
    if (!tr.docChanged) return true;
    const encabezados = tr.startState.field(campo);
    let permitido = true;
    tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
      if (!permitido) return;
      const textoInsertado = inserted.toString();
      if (encabezados.some((e) => tocaEncabezado(fromA, toA, textoInsertado, e))) permitido = false;
    });
    return permitido;
  });
}

// --- Encabezados: pintado tenue -------------------------------------------
//
// A diferencia de EditorBloque (donde "#" al inicio de linea SIEMPRE
// significa encabezado -- ver base.ts#campoEncabezados, texto-pattern),
// aca el encabezado puede ser "# Nombre" O "[Nombre]" segun el estilo
// configurado (ver EstiloEncabezadoCancion) -- asi que el pintado se
// deriva de las POSICIONES ya conocidas (campoEncabezadosProtegidos), no
// de reconocer el texto. Funciona igual sea cual sea el formato elegido.

const marcaEncabezadoCancion = Decoration.line({ attributes: { class: "cm-linea-encabezado" } });

function calcularDecoracionEncabezados(state: EditorState, campo: StateField<readonly EncabezadoInfo[]>): DecorationSet {
  const encabezados = state.field(campo);
  const rangos = encabezados.map((e) => marcaEncabezadoCancion.range(state.doc.lineAt(e.from).from));
  return Decoration.set(rangos, true);
}

function crearCampoEncabezadosVisual(campo: StateField<readonly EncabezadoInfo[]>): Extension {
  return StateField.define<DecorationSet>({
    create: (state) => calcularDecoracionEncabezados(state, campo),
    update: (deco, tr) => (tr.docChanged ? calcularDecoracionEncabezados(tr.state, campo) : deco.map(tr.changes)),
    provide: (f) => EditorView.decorations.from(f),
  });
}

// --- Resaltado de apariciones hermanas --------------------------------------

const marcaHermana = Decoration.line({ attributes: { class: "cm-linea-hermana" } });

function decorarOcurrencia(rango: RangoOcurrencia, doc: Text): Range<Decoration>[] {
  const marcas: Range<Decoration>[] = [];
  let pos = rango.headerFrom;
  while (pos <= rango.bodyTo) {
    const linea = doc.lineAt(pos);
    marcas.push(marcaHermana.range(linea.from));
    if (linea.to >= doc.length) break;
    pos = linea.to + 1;
  }
  return marcas;
}

function calcularDecoracionHermanas(state: EditorState, campo: StateField<readonly EncabezadoInfo[]>): DecorationSet {
  const rangos = calcularRangos(state.field(campo), state.doc.length);
  const actual = encontrarOcurrenciaPorPosicion(rangos, state.selection.main.head);
  if (!actual) return Decoration.none;

  const hermanas = rangos.filter((r) => r.seccionId === actual.seccionId && r.ocurrencia !== actual.ocurrencia);
  if (hermanas.length === 0) return Decoration.none;

  const marcas = hermanas.flatMap((r) => decorarOcurrencia(r, state.doc));
  return Decoration.set(marcas, true);
}

function crearCampoHermanas(campo: StateField<readonly EncabezadoInfo[]>): Extension {
  return StateField.define<DecorationSet>({
    create: (state) => calcularDecoracionHermanas(state, campo),
    update: (deco, tr) => (tr.docChanged || tr.selection ? calcularDecoracionHermanas(tr.state, campo) : deco),
    provide: (f) => EditorView.decorations.from(f),
  });
}

const temaCancion = EditorView.theme(
  {
    ".cm-linea-hermana": {
      backgroundColor: "rgba(122, 156, 212, 0.07)",
      borderLeft: "2px solid rgba(122, 156, 212, 0.4)",
    },
  },
  { dark: true }
);

// --- Rimas: agrupador consciente de ocurrencias/alcance ---------------------

/** Agrupa las lineas de la cancion segun el alcance activo: "cancion"
 * compara TODAS las lineas de cuerpo del documento entre si (cruzando
 * fronteras de seccion); "seccion" (por defecto) agrupa cada ocurrencia
 * por separado -- con clave compuesta "ocurrencia:terminacion" para que
 * dos apariciones distintas nunca se mezclen entre si aunque coincida el
 * sonido. */
function agruparRimasCancion(
  state: EditorState,
  terminaciones: ReadonlyMap<number, TerminacionEnLinea | null>,
  modo: "consonante" | "asonante",
  campoEncabezadosProtegidos: StateField<readonly EncabezadoInfo[]>,
  obtenerAlcance: () => AlcanceRima
): Map<string, number[]> {
  const rangos = calcularRangos(state.field(campoEncabezadosProtegidos), state.doc.length);

  if (obtenerAlcance() === "cancion") {
    const todasLasLineas = rangos.flatMap((r) => lineasEnRango(state.doc, r.bodyFrom, r.bodyTo));
    return agruparTerminacionesPlano(terminaciones, todasLasLineas, modo);
  }

  const resultado = new Map<string, number[]>();
  for (const rango of rangos) {
    const lineas = lineasEnRango(state.doc, rango.bodyFrom, rango.bodyTo);
    const grupos = agruparTerminacionesPlano(terminaciones, lineas, modo);
    for (const [clave, numerosLinea] of grupos) {
      resultado.set(`${rango.ocurrencia}:${clave}`, numerosLinea);
    }
  }
  return resultado;
}

/** Internas SIEMPRE por ocurrencia -- nunca "cancion completa" (ver
 * spec): un bloque aislado por cada aparicion, con prefijo de clave
 * "ocurrencia:" para que dos apariciones nunca mezclen sus grupos entre
 * si aunque compartan terminacion. */
function calcularBloquesInternasCancion(
  state: EditorState,
  campoEncabezadosProtegidos: StateField<readonly EncabezadoInfo[]>
): BloqueRimasInternas[] {
  const rangos = calcularRangos(state.field(campoEncabezadosProtegidos), state.doc.length);
  return rangos.map((rango) => {
    const numerosAbsolutos = lineasEnRango(state.doc, rango.bodyFrom, rango.bodyTo);
    return {
      lineas: numerosAbsolutos.map((n) => state.doc.line(n).text),
      numerosAbsolutos,
      prefijoClave: `${rango.ocurrencia}:`,
    };
  });
}

// --- Componente publico -------------------------------------------------

export interface OpcionesRimaEditorCancion {
  obtenerModo: () => ModoRima;
  obtenerAlcance: () => AlcanceRima;
  obtenerSubmodoInternas: () => SubmodoRimasInternas;
  obtenerPaleta: () => PaletaRima;
  obtenerDistinguirPorForma: () => boolean;
}

export interface OpcionesEditorCancion {
  /** Ver historialGuardado.ts. */
  claveHistorial?: string;
  /** Cancion bloqueada: se ve pero no se edita. */
  soloLectura?: boolean;
  /** Se llama con el texto nuevo de una seccion cada vez que se edita
   * cualquiera de sus apariciones (ya deduplicado: una sola llamada por
   * edicion del usuario, sin importar cuantas apariciones tenga). */
  onCambioSeccion: (seccionId: string, texto: string) => void;
  rima?: OpcionesRimaEditorCancion;
  obtenerModoConteo?: () => ModoConteo;
  /** "numeral" ("# Nombre") por defecto. Fijo en la construccion -- un
   * cambio de estilo remonta la vista entera (ver ui/layout.ts, que
   * incluye el estilo en el descriptor de la vista Cancion). */
  estiloEncabezado?: EstiloEncabezadoCancion;
}

export class EditorCancion {
  private readonly view: EditorView;
  private readonly claveHistorial: string | undefined;

  constructor(contenedor: HTMLElement, ocurrencias: readonly OcurrenciaSeccion[], opciones: OpcionesEditorCancion) {
    const { texto, encabezados } = construirDocumentoCancion(ocurrencias, opciones.estiloEncabezado ?? "numeral");
    const campoEncabezadosProtegidos = crearCampoEncabezados(encabezados);

    const propagar = (update: ViewUpdate): void => {
      const estado = update.state;
      const rangos = calcularRangos(estado.field(campoEncabezadosProtegidos), estado.doc.length);

      const posiciones: number[] = [];
      update.changes.iterChangedRanges((_fA, _tA, fB, tB) => posiciones.push(fB, tB));
      if (posiciones.length === 0) return;

      const rangoEditado = rangos.find((r) => posiciones.every((p) => p >= r.bodyFrom && p <= r.bodyTo));
      if (!rangoEditado) return;

      const nuevoTexto = estado.sliceDoc(rangoEditado.bodyFrom, rangoEditado.bodyTo);
      opciones.onCambioSeccion(rangoEditado.seccionId, nuevoTexto);

      const hermanas = rangos
        .filter((r) => r.seccionId === rangoEditado.seccionId && r.ocurrencia !== rangoEditado.ocurrencia)
        .map((r) => r.ocurrencia);

      for (const ocurrencia of hermanas) {
        // Recalculado en cada vuelta: cada dispatch de esta misma vuelta
        // puede haber corrido las posiciones de las apariciones siguientes.
        const rangosActuales = calcularRangos(this.view.state.field(campoEncabezadosProtegidos), this.view.state.doc.length);
        const hermana = rangosActuales.find((r) => r.ocurrencia === ocurrencia);
        if (!hermana) continue;
        const textoActual = this.view.state.sliceDoc(hermana.bodyFrom, hermana.bodyTo);
        if (textoActual === nuevoTexto) continue;
        this.view.dispatch({
          changes: { from: hermana.bodyFrom, to: hermana.bodyTo, insert: nuevoTexto },
          annotations: anotacionSincronizacion.of(true),
        });
      }
    };

    const escuchaCambios = EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(anotacionSincronizacion))) return;
      // Diferido a un microtask: propagar despacha nuevas transacciones
      // sobre esta misma vista, y CodeMirror no permite hacerlo mientras
      // la transaccion actual todavia se esta procesando (misma
      // convencion que EditorBloque/EditorEstructura/EditorDespiece).
      queueMicrotask(() => propagar(update));
    });

    const obtenerModoConteo = opciones.obtenerModoConteo ?? (() => "metrico" as const);

    const extensiones: Extension[] = [
      ...extensionesBase(),
      ...extensionSilabas({ obtenerModoConteo }),
      crearCampoEncabezadosVisual(campoEncabezadosProtegidos),
      campoEncabezadosProtegidos,
      crearFiltroEncabezados(campoEncabezadosProtegidos),
      crearCampoHermanas(campoEncabezadosProtegidos),
      temaBase(),
      temaCancion,
      escuchaCambios,
    ];

    const rima = opciones.rima;
    if (rima) {
      const calcularBloquesInternas = (state: EditorState) => calcularBloquesInternasCancion(state, campoEncabezadosProtegidos);
      const campoRimasInternas = crearCampoRimasInternas(calcularBloquesInternas);

      extensiones.push(
        campoTerminacionesRima,
        campoRimasInternas,
        campoDecoracionesRima({
          obtenerModo: rima.obtenerModo,
          obtenerSubmodoInternas: rima.obtenerSubmodoInternas,
          obtenerPaleta: rima.obtenerPaleta,
          obtenerDistinguirPorForma: rima.obtenerDistinguirPorForma,
          agrupar: (state, terminaciones, modo) =>
            agruparRimasCancion(state, terminaciones, modo, campoEncabezadosProtegidos, rima.obtenerAlcance),
          campoRimasInternas,
        }),
        temaRima,
        extensionAnalisisDiferido([
          calcularEfectoSilabas,
          calcularEfectoTerminacionesRima,
          crearCalculadorEfectoRimasInternas(calcularBloquesInternas),
        ])
      );
    } else {
      extensiones.push(extensionAnalisisDiferido([calcularEfectoSilabas]));
    }

    this.claveHistorial = opciones.claveHistorial;
    if (opciones.soloLectura) extensiones.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
    const estadoInicial = crearEstadoConHistorial(this.claveHistorial, texto, extensiones);
    this.view = new EditorView({ state: estadoInicial, parent: contenedor });
  }

  /** Fuerza un recalculo inmediato del sombreado de rima (modo, alcance o
   * cambiaron externamente) sin esperar al debounce del
   * analisis fonetico. */
  actualizarEstiloRima(): void {
    this.view.dispatch({ effects: efectoRecalcularEstiloRimaDe() });
  }

  /** Fuerza un recalculo inmediato del conteo mostrado en el margen (el
   * modo metrico/silabico cambio externamente) sin esperar al debounce. */
  actualizarModoConteo(): void {
    this.view.dispatch({ effects: efectoRecalcularConteoDe() });
  }

  destruir(): void {
    guardarHistorial(this.claveHistorial, this.view.state);
    this.view.destroy();
  }
}
