import { claveHistorial } from "../editor/historialGuardado";
import { EditorBloque } from "../editor/EditorBloque";
import { EditorCancion } from "../editor/EditorCancion";
import { estadoApp } from "../estado/estadoApp";
import { obtenerOcurrenciasResueltas } from "../util/exportarCancion";
import { copiarCancionActual } from "./portapapeles";
import { INFO_BOTON_COPIAR_CANCION, INFO_VISTA_CANCION } from "../textosInfo";
import type { HandleVista } from "./vistaSeccion";

const ICONO_COPIAR = "⧉";
const TEXTO_COPIADO = "✓ Copiado";

/** Boton discreto, esquina superior derecha del render (estilo "copiar"
 * de un bloque de codigo): visible solo al hover de la vista (ver CSS),
 * feedback inline breve al copiar. Mismo destino que Ctrl+Shift+C (ver
 * layout.ts), asi que comparten la logica de copiado (./portapapeles). */
function crearBotonCopiar(): HTMLButtonElement {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "boton-copiar-cancion";
  boton.textContent = ICONO_COPIAR;
  boton.title = "Copiar la canción (Ctrl+Shift+C)";
  boton.dataset.info = INFO_BOTON_COPIAR_CANCION;

  let temporizador: ReturnType<typeof setTimeout> | undefined;
  boton.addEventListener("click", () => {
    void copiarCancionActual().then((ok) => {
      if (!ok) return;
      if (temporizador !== undefined) window.clearTimeout(temporizador);
      boton.textContent = TEXTO_COPIADO;
      boton.classList.add("copiado");
      temporizador = window.setTimeout(() => {
        boton.textContent = ICONO_COPIAR;
        boton.classList.remove("copiado");
      }, 1400);
    });
  });

  return boton;
}

/** VISTA CANCION: render EDITABLE de la estructura completa. El texto de
 * cada seccion pertenece a esa seccion (editarlo edita el mismo dato que
 * la VISTA SECCION, sin copias); los encabezados son intocables y la
 * estructura (que secciones hay y cuantas veces aparecen) no se puede
 * tocar desde aca -- ver EditorCancion. Las lineas no resueltas de la
 * estructura se ignoran (no hay seccion que mostrar). */
export function montarVistaCancion(contenedor: HTMLElement): HandleVista {
  const etiqueta = document.createElement("div");
  etiqueta.className = "etiqueta-vista";
  etiqueta.textContent = estadoApp.obtener().proyecto.titulo;

  const zonaEditor = document.createElement("div");
  zonaEditor.className = "zona-editor";
  zonaEditor.dataset.info = INFO_VISTA_CANCION;

  contenedor.append(etiqueta, zonaEditor);

  const ocurrencias = obtenerOcurrenciasResueltas(estadoApp.obtener().proyecto);

  if (ocurrencias.length === 0) {
    const editor = new EditorBloque(zonaEditor, "# La estructura esta vacía", { soloLectura: true });
    return { destruir: () => editor.destruir() };
  }

  contenedor.append(crearBotonCopiar());

  const editor = new EditorCancion(zonaEditor, ocurrencias, {
    onCambioSeccion: (seccionId, texto) => estadoApp.actualizarTextoSeccion(seccionId, texto),
    soloLectura: estadoApp.estaBloqueada(),
    claveHistorial: claveHistorial(estadoApp.obtener().album?.cancionRuta, "cancion"),
    rima: {
      obtenerModo: () => estadoApp.obtener().modoRima,
      obtenerAlcance: () => estadoApp.obtener().alcanceRima,
      obtenerSubmodoInternas: () => estadoApp.obtener().submodoRimasInternas,
      obtenerPaleta: () => estadoApp.obtener().paletaRima,
      obtenerDistinguirPorForma: () => estadoApp.obtener().distinguirGruposPorForma,
    },
    obtenerModoConteo: () => estadoApp.obtener().modoConteo,
    estiloEncabezado: estadoApp.obtener().estiloEncabezadoCancion,
  });

  return {
    destruir: () => editor.destruir(),
    refrescar: () => {
      editor.actualizarEstiloRima();
      editor.actualizarModoConteo();
    },
  };
}
