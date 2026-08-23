import { estadoApp } from "../estado/estadoApp";
import * as flujoAlbum from "../persistencia/flujoAlbum";

/** Ctrl+Shift+Supr (o el comando homónimo en Ctrl+Shift+P): eliminar debe
 * ser siempre un acto deliberado -- sin clic ni menú contextual. Solo se
 * habilita "Eliminar" cuando se escribe el nombre exacto de la canción
 * actual. El archivo se mueve a la papelera del sistema (ver
 * flujoAlbum.eliminarCancion), nunca se borra directo. */
export function crearDialogoEliminarCancion(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const nombreCancion = estadoApp.obtener().album?.cancionNombre ?? "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay";
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-dialogo-simple";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Eliminar canción";

  const mensaje = document.createElement("div");
  mensaje.className = "mensaje-confirmacion";
  mensaje.textContent = `Se moverá "${nombreCancion}" a la papelera del sistema. Para confirmar, escribí su nombre exacto:`;

  const input = document.createElement("input");
  input.className = "input-dialogo";
  input.spellcheck = false;
  input.placeholder = nombreCancion;

  const acciones = document.createElement("div");
  acciones.className = "acciones-despiezar";

  const botonCancelar = document.createElement("button");
  botonCancelar.type = "button";
  botonCancelar.className = "boton-secundario";
  botonCancelar.textContent = "Cancelar";
  botonCancelar.addEventListener("click", () => estadoApp.cerrarOverlay());

  const botonEliminar = document.createElement("button");
  botonEliminar.type = "button";
  botonEliminar.className = "boton-peligroso";
  botonEliminar.textContent = "Eliminar";
  botonEliminar.disabled = true;

  function confirmar(): void {
    if (input.value !== nombreCancion) return;
    estadoApp.cerrarOverlay();
    void flujoAlbum.eliminarCancion(nombreCancion);
  }

  input.addEventListener("input", () => {
    botonEliminar.disabled = input.value !== nombreCancion;
  });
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
  botonEliminar.addEventListener("click", confirmar);

  acciones.append(botonCancelar, botonEliminar);
  panel.append(titulo, mensaje, input, acciones);
  capa.append(panel);
  raiz.append(capa);

  requestAnimationFrame(() => input.focus());

  return { destruir: () => {} };
}
