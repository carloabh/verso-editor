import { estadoApp } from "../estado/estadoApp";
import type { EstadoConfirmacion } from "../estado/estadoApp";

/** Capa de confirmacion generica, independiente del sistema de overlays
 * (TipoOverlay): puede aparecer encima de cualquier otra cosa, incluido
 * otro overlay ya abierto (p. ej. borrar una cancion desde el propio
 * selector de canciones). `datos` null la deja vacia/oculta. */
export function renderizarConfirmacion(raiz: HTMLElement, datos: EstadoConfirmacion | null): void {
  raiz.innerHTML = "";
  if (!datos) return;

  const capa = document.createElement("div");
  capa.className = "capa-overlay capa-confirmacion";
  capa.tabIndex = -1;
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarConfirmacion();
  });
  capa.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      evento.preventDefault();
      estadoApp.cerrarConfirmacion();
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      // En las peligrosas, Enter hace lo del boton enfocado (de entrada,
      // Cancelar): asi Supr + Enter no borra nada por reflejo.
      const confirma = datos.peligroso ? document.activeElement === botonConfirmar : true;
      estadoApp.cerrarConfirmacion();
      if (confirma) datos.onConfirmar();
    } else if (evento.key === "ArrowLeft" || evento.key === "ArrowRight") {
      evento.preventDefault();
      (document.activeElement === botonConfirmar ? botonCancelar : botonConfirmar).focus();
    }
    evento.stopPropagation();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-confirmacion";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = datos.titulo;

  const mensaje = document.createElement("div");
  mensaje.className = "mensaje-confirmacion";
  mensaje.textContent = datos.mensaje;

  const acciones = document.createElement("div");
  acciones.className = "acciones-despiezar";

  const botonCancelar = document.createElement("button");
  botonCancelar.type = "button";
  botonCancelar.className = "boton-secundario";
  botonCancelar.textContent = "Cancelar";
  botonCancelar.addEventListener("click", () => estadoApp.cerrarConfirmacion());

  const botonConfirmar = document.createElement("button");
  botonConfirmar.type = "button";
  botonConfirmar.className = datos.peligroso ? "boton-peligroso" : "boton-primario";
  botonConfirmar.textContent = datos.textoConfirmar;
  botonConfirmar.addEventListener("click", () => {
    estadoApp.cerrarConfirmacion();
    datos.onConfirmar();
  });

  acciones.append(botonCancelar, botonConfirmar);
  panel.append(titulo, mensaje, acciones);
  capa.append(panel);
  raiz.append(capa);

  requestAnimationFrame(() => (datos.peligroso ? botonCancelar : capa).focus());
}
