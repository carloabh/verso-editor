/**
 * EditorEstructura: variante restringida de editor (comparte la base de
 * EditorBloque via ./base) donde cada linea es el nombre de un bloque.
 * No analiza silabas -- no importa nada del motor. Ofrece autocompletado
 * de nombres, marca en rojo tenue las lineas que no coinciden con ningun
 * bloque (sin bloquear el tecleo) y permite reordenar lineas arrastrando
 * su manija en el gutter izquierdo.
 */
import { EditorState, StateEffect, StateField, type Extension, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, GutterMarker, gutter, keymap } from "@codemirror/view";
import { history } from "@codemirror/commands";
import { crearEstadoConHistorial, guardarHistorial } from "./historialGuardado";
import { type CompletionSource, autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { COLOR_ROJO_TENUE, COLOR_TEXTO_TENUE, keymapEdicionBasica, temaBase } from "./base";

// --- Validacion de lineas (resuelto / no resuelto) --------------------------

const marcaNoResuelta = Decoration.line({ attributes: { class: "cm-linea-no-resuelta" } });

function calcularNoResueltas(state: EditorState, nombresValidos: Set<string>): DecorationSet {
  const rangos: Range<Decoration>[] = [];
  for (let i = 1; i <= state.doc.lines; i++) {
    const linea = state.doc.line(i);
    const texto = linea.text.trim();
    if (texto.length > 0 && !nombresValidos.has(texto.toLowerCase())) {
      rangos.push(marcaNoResuelta.range(linea.from));
    }
  }
  return Decoration.set(rangos);
}

const efectoRefrescarValidacion = StateEffect.define<null>();

function crearCampoValidacion(obtenerNombresValidos: () => string[]) {
  const campo = StateField.define<DecorationSet>({
    create: (state) => calcularNoResueltas(state, new Set(obtenerNombresValidos().map((n) => n.toLowerCase()))),
    update: (valor, tr) => {
      if (tr.docChanged || tr.effects.some((e) => e.is(efectoRefrescarValidacion))) {
        return calcularNoResueltas(tr.state, new Set(obtenerNombresValidos().map((n) => n.toLowerCase())));
      }
      return valor.map(tr.changes);
    },
    provide: (f) => EditorView.decorations.from(f),
  });
  return campo;
}

// --- Autocompletado de nombres de bloque ------------------------------------

function crearFuenteAutocompletado(obtenerNombresValidos: () => string[]): CompletionSource {
  return (contexto) => {
    const linea = contexto.state.doc.lineAt(contexto.pos);
    const nombres = obtenerNombresValidos();
    if (nombres.length === 0) return null;
    return {
      from: linea.from,
      to: linea.to,
      options: nombres.map((nombre) => ({ label: nombre, type: "class" })),
      filter: true,
    };
  };
}

// --- Gutter de arrastre para reordenar --------------------------------------

class ManijaArrastre extends GutterMarker {
  constructor(private readonly numeroLinea: number) {
    super();
  }

  eq(otro: ManijaArrastre): boolean {
    return this.numeroLinea === otro.numeroLinea;
  }

  toDOM(): Node {
    const span = document.createElement("span");
    span.className = "cm-manija-arrastre";
    span.textContent = "⠿";
    span.draggable = true;
    span.title = "Arrastrar para reordenar";
    span.addEventListener("dragstart", (evento) => {
      evento.dataTransfer?.setData("text/plain", String(this.numeroLinea));
      if (evento.dataTransfer) evento.dataTransfer.effectAllowed = "move";
    });
    return span;
  }
}

const gutterArrastre = gutter({
  class: "cm-gutter-arrastre",
  lineMarker(view, line) {
    return new ManijaArrastre(view.state.doc.lineAt(line.from).number);
  },
});

function reordenarLinea(view: EditorView, origen: number, destino: number): void {
  const lineas = view.state.doc.toString().split("\n");
  const indiceOrigen = origen - 1;
  let indiceDestino = destino - 1;
  if (indiceOrigen < 0 || indiceOrigen >= lineas.length) return;

  const [texto] = lineas.splice(indiceOrigen, 1);
  if (indiceOrigen < indiceDestino) indiceDestino -= 1;
  lineas.splice(indiceDestino, 0, texto);

  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: lineas.join("\n") } });
}

function crearManejadoresDragDrop(): Extension {
  let lineaResaltada: HTMLElement | null = null;

  function limpiarResaltado(): void {
    lineaResaltada?.classList.remove("cm-linea-drop-destino");
    lineaResaltada = null;
  }

  return EditorView.domEventHandlers({
    dragover(evento, view) {
      evento.preventDefault();
      const pos = view.posAtCoords({ x: evento.clientX, y: evento.clientY });
      if (pos === null) return;
      const bloqueLinea = view.lineBlockAt(pos);
      const dom = view.domAtPos(bloqueLinea.from).node;
      const elemento = (dom instanceof HTMLElement ? dom : dom.parentElement)?.closest<HTMLElement>(".cm-line");
      if (elemento && elemento !== lineaResaltada) {
        limpiarResaltado();
        elemento.classList.add("cm-linea-drop-destino");
        lineaResaltada = elemento;
      }
    },
    dragleave() {
      limpiarResaltado();
    },
    drop(evento, view) {
      evento.preventDefault();
      limpiarResaltado();
      const origenTexto = evento.dataTransfer?.getData("text/plain");
      if (!origenTexto) return;
      const origen = Number(origenTexto);
      if (!Number.isFinite(origen)) return;
      const pos = view.posAtCoords({ x: evento.clientX, y: evento.clientY }) ?? view.state.doc.length;
      const destino = view.state.doc.lineAt(pos).number;
      if (destino === origen) return;
      reordenarLinea(view, origen, destino);
    },
  });
}

// --- Tema especifico de EditorEstructura -------------------------------------

const temaEstructura = EditorView.theme(
  {
    ".cm-gutters": {
      order: 0,
    },
    ".cm-gutter-arrastre": {
      minWidth: "1.8em",
    },
    ".cm-manija-arrastre": {
      display: "inline-block",
      width: "100%",
      textAlign: "center",
      fontSize: "12px",
      color: COLOR_TEXTO_TENUE,
      cursor: "grab",
      userSelect: "none",
    },
    ".cm-linea-no-resuelta": {
      color: COLOR_ROJO_TENUE,
    },
    ".cm-linea-drop-destino": {
      borderTop: `2px solid ${COLOR_TEXTO_TENUE}`,
    },
  },
  { dark: true }
);

// --- Componente publico -------------------------------------------------

export interface OpcionesEditorEstructura {
  onCambio?: (lineas: string[]) => void;
  /** Devuelve, en cada llamada, los nombres de bloque validos actuales. Se
   * usa tanto para el autocompletado como para marcar lineas no resueltas. */
  obtenerNombresValidos: () => string[];
  /** Ver historialGuardado.ts. */
  claveHistorial?: string;
  /** Cancion bloqueada: se ve pero no se edita. */
  soloLectura?: boolean;
}

export class EditorEstructura {
  private readonly view: EditorView;
  private readonly claveHistorial: string | undefined;

  constructor(contenedor: HTMLElement, textoInicial: string, opciones: OpcionesEditorEstructura) {
    this.claveHistorial = opciones.claveHistorial;
    const campoValidacion = crearCampoValidacion(opciones.obtenerNombresValidos);

    const escuchaCambios = EditorView.updateListener.of((update) => {
      if (update.docChanged && opciones.onCambio) {
        const lineas = update.state.doc
          .toString()
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        // Diferido a un microtask: onCambio puede terminar disparando
        // refrescarValidacion() sobre esta misma vista (via el estado
        // central), y CodeMirror no permite despachar una nueva
        // transaccion mientras la actual todavia se esta procesando.
        queueMicrotask(() => opciones.onCambio?.(lineas));
      }
    });

    const estadoInicial = crearEstadoConHistorial(this.claveHistorial, textoInicial, [
        history(),
        EditorView.lineWrapping,
        // completionKeymap va primero: mientras el popup de autocompletado
        // esta abierto, Enter/Escape/flechas deben aceptarlo o navegarlo en
        // vez de caer en el comportamiento por defecto (nueva linea, etc).
        keymap.of([...completionKeymap, ...keymapEdicionBasica()]),
        autocompletion({ override: [crearFuenteAutocompletado(opciones.obtenerNombresValidos)], activateOnTyping: true }),
        campoValidacion,
        gutterArrastre,
        crearManejadoresDragDrop(),
        temaBase(),
        temaEstructura,
        escuchaCambios,
        EditorState.readOnly.of(!!opciones.soloLectura),
        EditorView.editable.of(!opciones.soloLectura),
    ]);

    this.view = new EditorView({ state: estadoInicial, parent: contenedor });
  }

  getTexto(): string {
    return this.view.state.doc.toString();
  }

  setTexto(texto: string): void {
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: texto } });
  }

  /** Fuerza un recalculo de que lineas estan resueltas: llamar cuando el
   * banco de bloques cambio por fuera de este editor (p. ej. se creo un
   * bloque nuevo desde Ctrl+N mientras esta vista estaba montada). */
  refrescarValidacion(): void {
    this.view.dispatch({ effects: efectoRefrescarValidacion.of(null) });
  }

  destruir(): void {
    guardarHistorial(this.claveHistorial, this.view.state);
    this.view.destroy();
  }
}
