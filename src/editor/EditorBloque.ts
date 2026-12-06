/**
 * EditorBloque: componente de edicion de texto reutilizable basado en
 * CodeMirror 6. Se instancia sobre un contenedor DOM arbitrario; no asume
 * nada sobre el resto de la pagina. Se usa para editar una seccion (VISTA
 * SECCION). El conteo de silabas al margen y las lineas "#" son
 * extensiones compartidas (ver ./base) -- este archivo no importa nada
 * del motor directamente.
 */
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { crearEstadoConHistorial, guardarHistorial } from "./historialGuardado";
import { calcularEfectoSilabas, campoEncabezados, efectoRecalcularConteoDe, extensionAnalisisDiferido, extensionSilabas, extensionesBase, temaBase } from "./base";
import {
  agruparTerminacionesPlano,
  calcularEfectoTerminacionesRima,
  campoDecoracionesRima,
  campoTerminacionesRima,
  crearCalculadorEfectoRimasInternas,
  crearCampoRimasInternas,
  efectoRecalcularEstiloRimaDe,
  temaRima,
} from "./rimaDecoraciones";
import type { ModoConteo, ModoRima, PaletaRima, SubmodoRimasInternas } from "../estado/modelo";

export interface OpcionesRimaEditor {
  obtenerModo: () => ModoRima;
  obtenerSubmodoInternas: () => SubmodoRimasInternas;
  obtenerPaleta: () => PaletaRima;
  obtenerDistinguirPorForma: () => boolean;
}

export interface OpcionesEditorBloque {
  onCambio?: (texto: string) => void;
  /** Modo lectura: el texto se puede seleccionar/copiar pero no editar.
   * Usado por dialogos de solo-lectura. */
  soloLectura?: boolean;
  /** Sin esto, el editor no calcula ni pinta el sombreado de rimas (p. ej.
   * el placeholder de solo-lectura de "estructura vacia" no lo necesita). */
  rima?: OpcionesRimaEditor;
  /** Metrico por defecto si no se pasa (p. ej. el placeholder de solo
   * lectura de "estructura vacia", que no muestra ningun numero de todos
   * modos: su unica linea es un encabezado). */
  obtenerModoConteo?: () => ModoConteo;
  /** Con clave, el historial de deshacer se conserva al desmontar y
   * volver (ver historialGuardado.ts). */
  claveHistorial?: string;
}

export class EditorBloque {
  private readonly view: EditorView;
  private readonly claveHistorial: string | undefined;

  constructor(contenedor: HTMLElement, textoInicial: string, opciones: OpcionesEditorBloque = {}) {
    const soloLectura = !!opciones.soloLectura;

    const escuchaCambios = EditorView.updateListener.of((update) => {
      if (update.docChanged && opciones.onCambio) {
        // Diferido a un microtask: onCambio dispara el estado central, que
        // puede terminar despachando una nueva transaccion sobre esta misma
        // vista (p. ej. via un futuro refrescar()); CodeMirror no permite
        // despachar mientras la transaccion actual todavia se procesa.
        const texto = update.state.doc.toString();
        queueMicrotask(() => opciones.onCambio?.(texto));
      }
    });

    const obtenerModoConteo = opciones.obtenerModoConteo ?? (() => "metrico" as const);

    const extensiones: Extension[] = [
      ...extensionesBase(),
      ...extensionSilabas({ obtenerModoConteo }),
      campoEncabezados(),
      temaBase(),
      escuchaCambios,
      EditorState.readOnly.of(soloLectura),
      EditorView.editable.of(!soloLectura),
    ];

    const rima = opciones.rima;
    if (rima) {
      // Internas siempre analiza TODO el documento como un unico bloque
      // (la seccion entera): sin prefijo de clave, no hace falta -- no hay
      // otra ocurrencia con la que pudiera mezclarse.
      const calcularBloquesInternas = (state: EditorState) => [
        {
          lineas: Array.from({ length: state.doc.lines }, (_, i) => state.doc.line(i + 1).text),
          numerosAbsolutos: Array.from({ length: state.doc.lines }, (_, i) => i + 1),
          prefijoClave: "",
        },
      ];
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
            agruparTerminacionesPlano(
              terminaciones,
              Array.from({ length: state.doc.lines }, (_, i) => i + 1),
              modo
            ),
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
    const estadoInicial = crearEstadoConHistorial(this.claveHistorial, textoInicial, extensiones);

    this.view = new EditorView({ state: estadoInicial, parent: contenedor });
  }

  /** Fuerza un recalculo inmediato del sombreado de rima (modo
   * cambiaron externamente) sin esperar al debounce del analisis fonetico. */
  actualizarEstiloRima(): void {
    this.view.dispatch({ effects: efectoRecalcularEstiloRimaDe() });
  }

  /** Fuerza un recalculo inmediato del conteo mostrado en el margen (el
   * modo metrico/silabico cambio externamente) sin esperar al debounce. */
  actualizarModoConteo(): void {
    this.view.dispatch({ effects: efectoRecalcularConteoDe() });
  }

  getTexto(): string {
    return this.view.state.doc.toString();
  }

  setTexto(texto: string): void {
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: texto },
    });
  }

  /** Libera los recursos de CodeMirror (listeners, timers). Llamar antes de
   * descartar la instancia, p. ej. al desmontar o reemplazar un bloque. */
  destruir(): void {
    guardarHistorial(this.claveHistorial, this.view.state);
    this.view.destroy();
  }
}
