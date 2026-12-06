import { claveHistorial } from "../editor/historialGuardado";
import { EditorEstructura } from "../editor/EditorEstructura";
import { estadoApp } from "../estado/estadoApp";
import { INFO_VISTA_ESTRUCTURA } from "../textosInfo";
import type { HandleVista } from "./vistaSeccion";

/** VISTA ESTRUCTURA: editor restringido donde cada linea es el nombre de una
 * seccion. El texto inicial se deriva de `estructura`: las entradas
 * resueltas muestran el nombre actual de la seccion (sobrevive a un
 * renombrado), las no resueltas muestran su texto suelto tal cual (se
 * marcan en rojo, persisten entre sesiones). Cada cambio se resuelve de
 * vuelta contra las secciones existentes al guardar. */
export function montarVistaEstructura(contenedor: HTMLElement): HandleVista {
  const etiqueta = document.createElement("div");
  etiqueta.className = "etiqueta-vista";
  etiqueta.textContent = "Estructura";

  const zonaEditor = document.createElement("div");
  zonaEditor.className = "zona-editor";
  zonaEditor.dataset.info = INFO_VISTA_ESTRUCTURA;

  contenedor.append(etiqueta, zonaEditor);

  const { secciones, estructura } = estadoApp.obtener().proyecto;
  const textoInicial = estructura
    .map((entrada) => (entrada.tipo === "seccion" ? secciones.find((s) => s.id === entrada.id)?.nombre : entrada.texto))
    .filter((nombre): nombre is string => nombre !== undefined)
    .join("\n");

  const editor = new EditorEstructura(zonaEditor, textoInicial, {
    obtenerNombresValidos: () => estadoApp.obtener().proyecto.secciones.map((s) => s.nombre),
    onCambio: (lineas) => estadoApp.establecerEstructuraDesdeNombres(lineas),
    soloLectura: estadoApp.estaBloqueada(),
    claveHistorial: claveHistorial(estadoApp.obtener().album?.cancionRuta, "estructura"),
  });

  return {
    destruir: () => editor.destruir(),
    refrescar: () => editor.refrescarValidacion(),
  };
}
