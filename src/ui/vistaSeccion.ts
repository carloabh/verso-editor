import { EditorBloque } from "../editor/EditorBloque";
import { claveHistorial } from "../editor/historialGuardado";
import { estadoApp } from "../estado/estadoApp";
import type { Seccion } from "../estado/modelo";
import { INFO_EDITOR_SECCION } from "../textosInfo";

export interface HandleVista {
  destruir(): void;
  refrescar?(): void;
}

/** VISTA SECCIÓN: una instancia de EditorBloque sobre el texto de la
 * sección elegida, con su nombre como etiqueta sutil para saber donde se
 * esta. */
export function montarVistaSeccion(contenedor: HTMLElement, seccion: Seccion): HandleVista {
  const etiqueta = document.createElement("div");
  etiqueta.className = "etiqueta-vista";
  etiqueta.textContent = seccion.nombre;

  const zonaEditor = document.createElement("div");
  zonaEditor.className = "zona-editor";
  zonaEditor.dataset.info = INFO_EDITOR_SECCION;

  contenedor.append(etiqueta, zonaEditor);

  const editor = new EditorBloque(zonaEditor, seccion.texto, {
    onCambio: (texto) => estadoApp.actualizarTextoSeccion(seccion.id, texto),
    rima: {
      obtenerModo: () => estadoApp.obtener().modoRima,
      obtenerSubmodoInternas: () => estadoApp.obtener().submodoRimasInternas,
      obtenerPaleta: () => estadoApp.obtener().paletaRima,
      obtenerDistinguirPorForma: () => estadoApp.obtener().distinguirGruposPorForma,
    },
    obtenerModoConteo: () => estadoApp.obtener().modoConteo,
    soloLectura: estadoApp.estaBloqueada(),
    claveHistorial: claveHistorial(estadoApp.obtener().album?.cancionRuta, `seccion:${seccion.id}`),
  });

  return {
    destruir: () => editor.destruir(),
    refrescar: () => {
      editor.actualizarEstiloRima();
      editor.actualizarModoConteo();
    },
  };
}
