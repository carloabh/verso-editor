/**
 * EditorDespiece: variante restringida de editor (comparte la base de
 * EditorBloque via ./base) para pegar una cancion completa y marcarla con
 * un encabezado por seccion ("# Nombre", "[Nombre]" o "Nombre:" -- ver
 * util/despiezar.ts#extraerNombreEncabezado, la unica fuente de verdad
 * sobre que cuenta como encabezado). No importa nada del motor -- es
 * texto libre. El autocompletado se activa justo despues de un "#" o un
 * "[" al inicio de linea (no despues de "Nombre:": ahi no hay un
 * caracter disparador claro antes de escribir el nombre), sugiriendo
 * tipos del catalogo y nombres de bloques existentes.
 */
import { EditorState, StateField, type Extension, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap } from "@codemirror/view";
import { history } from "@codemirror/commands";
import { type CompletionSource, autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { keymapEdicionBasica, temaBase } from "./base";
import { extraerNombreEncabezado } from "../util/despiezar";

function crearFuenteAutocompletado(obtenerSugerencias: () => string[]): CompletionSource {
  return (contexto) => {
    const linea = contexto.state.doc.lineAt(contexto.pos);
    const textoAntes = linea.text.slice(0, contexto.pos - linea.from);
    const coincidencia = /^(\s*[#[]\s*)(.*)$/.exec(textoAntes);
    if (!coincidencia) return null;

    const [, prefijo] = coincidencia;
    const sugerencias = obtenerSugerencias();
    if (sugerencias.length === 0) return null;

    return {
      from: linea.from + prefijo.length,
      to: contexto.pos,
      options: sugerencias.map((nombre) => ({ label: nombre, type: "class" })),
      filter: true,
    };
  };
}

// --- Lineas de encabezado (los tres formatos): mismo pintado tenue que
// campoEncabezados de ./base, pero con su propia deteccion -- NO
// reutiliza ese campo compartido porque ahi "encabezado" significa
// especificamente "#" (EditorBloque/vista cancion dependen de esa
// definicion exacta para decidir que lineas excluir del conteo de
// silabas); ampliarla ahi cambiaria ese significado sin querer.

const marcaEncabezadoDespiece = Decoration.line({ attributes: { class: "cm-linea-encabezado" } });

function calcularEncabezadosDespiece(state: EditorState): DecorationSet {
  const rangos: Range<Decoration>[] = [];
  for (let i = 1; i <= state.doc.lines; i++) {
    const linea = state.doc.line(i);
    if (extraerNombreEncabezado(linea.text) !== null) {
      rangos.push(marcaEncabezadoDespiece.range(linea.from));
    }
  }
  return Decoration.set(rangos);
}

function campoEncabezadosDespiece(): Extension {
  return StateField.define<DecorationSet>({
    create: calcularEncabezadosDespiece,
    update: (valor, tr) => (tr.docChanged ? calcularEncabezadosDespiece(tr.state) : valor.map(tr.changes)),
    provide: (f) => EditorView.decorations.from(f),
  });
}

const temaDespiece = EditorView.theme(
  {
    ".cm-content": {
      padding: "0 0 40vh",
    },
  },
  { dark: true }
);

export interface OpcionesEditorDespiece {
  /** Catalogo de tipos + nombres de bloques existentes, para sugerir tras "#". */
  obtenerSugerencias: () => string[];
  onConfirmar: (texto: string) => void;
  onCancelar: () => void;
  /** Cada cambio del documento, para el resumen en vivo del dialogo. */
  onCambiar?: (texto: string) => void;
}

export class EditorDespiece {
  private readonly view: EditorView;

  constructor(contenedor: HTMLElement, textoInicial: string, opciones: OpcionesEditorDespiece) {
    // onConfirmar/onCancelar suelen terminar destruyendo esta misma vista
    // (el dialogo la reemplaza por la pantalla de conflictos, o cierra el
    // overlay). Diferido a un microtask para no destruirla mientras
    // CodeMirror todavia esta procesando la tecla que disparo el comando.
    const keymapPropio = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          const texto = this.getTexto();
          queueMicrotask(() => opciones.onConfirmar(texto));
          return true;
        },
      },
      {
        key: "Escape",
        run: () => {
          queueMicrotask(() => opciones.onCancelar());
          return true;
        },
      },
    ]);

    const extensiones: Extension[] = [
      history(),
      EditorView.lineWrapping,
      // completionKeymap primero: con el popup de sugerencias abierto,
      // Enter/Escape deben aceptarlo/cerrarlo antes que confirmar/cancelar
      // todo el despiece.
      keymap.of(completionKeymap),
      keymapPropio,
      keymap.of(keymapEdicionBasica()),
      autocompletion({ override: [crearFuenteAutocompletado(opciones.obtenerSugerencias)] }),
      campoEncabezadosDespiece(),
      temaBase(),
      temaDespiece,
    ];

    if (opciones.onCambiar) {
      const avisar = opciones.onCambiar;
      extensiones.push(
        EditorView.updateListener.of((actualizacion) => {
          if (actualizacion.docChanged) avisar(actualizacion.state.doc.toString());
        })
      );
    }

    const estadoInicial = EditorState.create({ doc: textoInicial, extensions: extensiones });
    this.view = new EditorView({ state: estadoInicial, parent: contenedor });
  }

  getTexto(): string {
    return this.view.state.doc.toString();
  }

  enfocar(): void {
    this.view.focus();
  }

  destruir(): void {
    this.view.destroy();
  }
}
