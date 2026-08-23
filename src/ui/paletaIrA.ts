import { estadoApp } from "../estado/estadoApp";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { coincidenciaDifusa } from "../util/fuzzy";

type OpcionPaleta =
  | { tipo: "seccion"; id: string; nombre: string; etiqueta: string; puntaje: number }
  | { tipo: "cancion"; nombre: string; etiqueta: string; puntaje: number };

function obtenerOpciones(consulta: string): OpcionPaleta[] {
  const estado = estadoApp.obtener();
  const { secciones } = estado.proyecto;

  const opcionesSeccion: OpcionPaleta[] = secciones
    .map((seccion) => ({ seccion, puntaje: coincidenciaDifusa(consulta, seccion.nombre) }))
    .filter((x): x is { seccion: (typeof secciones)[number]; puntaje: number } => x.puntaje !== null)
    .map(({ seccion, puntaje }) => ({
      tipo: "seccion" as const,
      id: seccion.id,
      nombre: seccion.nombre,
      etiqueta: "Sección",
      puntaje,
    }));

  const canciones = estado.album?.canciones ?? [];
  const opcionesCancion: OpcionPaleta[] = canciones
    .filter((nombre) => nombre !== estado.album?.cancionNombre)
    .map((nombre) => ({ nombre, puntaje: coincidenciaDifusa(consulta, nombre) }))
    .filter((x): x is { nombre: string; puntaje: number } => x.puntaje !== null)
    .map(({ nombre, puntaje }) => ({ tipo: "cancion" as const, nombre, etiqueta: "Canción", puntaje }));

  return [...opcionesSeccion, ...opcionesCancion].sort((a, b) => b.puntaje - a.puntaje);
}

function ejecutar(opcion: OpcionPaleta): void {
  if (opcion.tipo === "seccion") estadoApp.irASeccion(opcion.id);
  else void flujoAlbum.cambiarCancion(opcion.nombre);
  estadoApp.cerrarOverlay();
}

/** Ctrl+P: paleta rapida para ir a una sección de la canción actual o a
 * otra canción del álbum (busqueda difusa). Los comandos viven aparte, en
 * Ctrl+Shift+P (ver paletaComandosGlobales.ts). */
export function crearPaletaIrA(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay";
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-paleta";

  const input = document.createElement("input");
  input.className = "input-paleta";
  input.placeholder = "Ir a sección o canción…";
  input.spellcheck = false;

  const lista = document.createElement("div");
  lista.className = "lista-paleta";

  panel.append(input, lista);
  capa.append(panel);
  raiz.append(capa);

  let seleccionado = 0;

  function render(): void {
    const opciones = obtenerOpciones(input.value);
    seleccionado = opciones.length === 0 ? 0 : Math.min(seleccionado, opciones.length - 1);

    lista.innerHTML = "";
    if (opciones.length === 0) {
      const vacio = document.createElement("div");
      vacio.className = "item-paleta-vacio";
      vacio.textContent = "Sin coincidencias";
      lista.append(vacio);
      return;
    }

    opciones.forEach((opcion, indice) => {
      const fila = document.createElement("div");
      fila.className = "item-paleta";
      fila.classList.toggle("activo", indice === seleccionado);

      const nombre = document.createElement("span");
      nombre.textContent = opcion.nombre;
      const etiqueta = document.createElement("span");
      etiqueta.className = "item-paleta-tipo";
      etiqueta.textContent = opcion.etiqueta;

      fila.append(nombre, etiqueta);
      fila.addEventListener("mousedown", (evento) => {
        evento.preventDefault();
        ejecutar(opcion);
      });
      lista.append(fila);
    });
  }

  input.addEventListener("input", () => {
    seleccionado = 0;
    render();
  });

  input.addEventListener("keydown", (evento) => {
    const opciones = obtenerOpciones(input.value);
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      seleccionado = Math.min(seleccionado + 1, Math.max(opciones.length - 1, 0));
      render();
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      seleccionado = Math.max(seleccionado - 1, 0);
      render();
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      const elegido = opciones[seleccionado];
      if (elegido) ejecutar(elegido);
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      estadoApp.cerrarOverlay();
    }
    evento.stopPropagation();
  });

  render();
  requestAnimationFrame(() => input.focus());

  return { destruir: () => {} };
}
