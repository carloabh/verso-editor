import type { EstadoApp } from "../estado/estadoApp";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { INFO_FRANJA_CANCIONES, INFO_NUEVA_CANCION } from "../textosInfo";

/** Franja delgada, siempre visible en la ventana principal (cualquiera sea
 * la vista activa): una pestaña por cancion del album (numero + nombre,
 * la actual resaltada), clic para cambiar, "+" al final para una nueva.
 * Complementa -- no reemplaza -- el selector Ctrl+O (busqueda difusa,
 * crear, eliminar). */
export class FranjaCanciones {
  readonly elemento: HTMLElement;

  constructor() {
    this.elemento = document.createElement("div");
    this.elemento.className = "franja-canciones";
    this.elemento.dataset.info = INFO_FRANJA_CANCIONES;
  }

  actualizar(estado: EstadoApp): void {
    this.elemento.innerHTML = "";
    if (!estado.album) return;

    const { canciones, cancionNombre } = estado.album;

    canciones.forEach((nombre, indice) => {
      const pestana = document.createElement("button");
      pestana.type = "button";
      pestana.className = "pestana-cancion";
      pestana.classList.toggle("activa", nombre === cancionNombre);
      pestana.title = indice < 9 ? `${nombre} (Ctrl+${indice + 1})` : nombre;

      const numero = document.createElement("span");
      numero.className = "numero-pestana";
      numero.textContent = String(indice + 1);

      const etiqueta = document.createElement("span");
      etiqueta.className = "nombre-pestana";
      etiqueta.textContent = nombre;

      pestana.append(numero, etiqueta);
      pestana.addEventListener("click", () => void flujoAlbum.cambiarCancion(nombre));
      this.elemento.append(pestana);
    });

    const botonNueva = document.createElement("button");
    botonNueva.type = "button";
    botonNueva.className = "boton-nueva-pestana";
    botonNueva.textContent = "+";
    botonNueva.title = "Nueva canción";
    botonNueva.dataset.info = INFO_NUEVA_CANCION;
    botonNueva.addEventListener("click", () => void flujoAlbum.crearCancionNueva());
    this.elemento.append(botonNueva);
  }
}
