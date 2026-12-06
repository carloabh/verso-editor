/**
 * Historial de deshacer (Ctrl+Z) que sobrevive a cambiar de vista.
 *
 * Cada vista (una seccion, la estructura, la cancion entera) monta su
 * propio editor de CodeMirror y lo destruye al irse: sin esto, el
 * historial se perdia apenas se miraba otra seccion. Al destruir el
 * editor se guarda su estado (texto, cursor e historial) bajo una clave;
 * al volver se restaura, siempre que el texto siga siendo el mismo. Si
 * cambio por otro lado (otra vista, otro dispositivo), el historial ya no
 * calza con el texto y se empieza de cero.
 *
 * Vive en memoria: no pasa de una sesion a otra.
 */
import { historyField } from "@codemirror/commands";
import { EditorState, type Extension } from "@codemirror/state";

const MAXIMO = 100;
const guardados = new Map<string, { doc: string }>();

export function crearEstadoConHistorial(clave: string | undefined, doc: string, extensions: Extension[]): EditorState {
  const json = clave ? guardados.get(clave) : undefined;
  if (json && json.doc === doc) {
    try {
      return EditorState.fromJSON(json, { extensions }, { history: historyField });
    } catch {
      // Un estado que ya no se puede leer no vale un error: se empieza de cero.
    }
  }
  return EditorState.create({ doc, extensions });
}

export function guardarHistorial(clave: string | undefined, state: EditorState): void {
  if (!clave || state.field(historyField, false) === undefined) return;
  guardados.delete(clave);
  guardados.set(clave, state.toJSON({ history: historyField }) as { doc: string });
  // Se olvidan los mas viejos (Map conserva el orden de insercion).
  while (guardados.size > MAXIMO) guardados.delete(guardados.keys().next().value as string);
}

/** Clave para una vista de la cancion abierta. */
export function claveHistorial(cancionRuta: string | undefined, vista: string): string | undefined {
  return cancionRuta ? `${cancionRuta}\u0000${vista}` : undefined;
}
