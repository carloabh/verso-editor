import { estadoApp } from "../estado/estadoApp";
import * as flujoAlbum from "../persistencia/flujoAlbum";

/** Ctrl+Shift+N: pide solo el nombre. La carpeta se crea sola en el
 * primer guardado (album virtual) -- cero dialogos de carpeta aca. */
export function crearDialogoNuevoAlbum(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay";
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-dialogo-simple";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Nuevo álbum";

  const input = document.createElement("input");
  input.className = "input-dialogo";
  input.placeholder = "Nombre del álbum";
  input.spellcheck = false;

  function confirmar(): void {
    const nombre = input.value.trim();
    if (nombre.length === 0) {
      input.focus();
      return;
    }
    estadoApp.cerrarOverlay();
    void flujoAlbum.crearAlbumNuevo(nombre);
  }

  input.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") {
      evento.preventDefault();
      confirmar();
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      estadoApp.cerrarOverlay();
    }
    evento.stopPropagation();
  });

  panel.append(titulo, input);
  capa.append(panel);
  raiz.append(capa);

  requestAnimationFrame(() => input.focus());

  return { destruir: () => {} };
}
