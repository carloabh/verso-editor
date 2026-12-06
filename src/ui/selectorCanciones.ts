import { estadoApp } from "../estado/estadoApp";
import { filtrarPorCoincidencia } from "../util/fuzzy";
import * as flujoAlbum from "../persistencia/flujoAlbum";

type OpcionCancion = { tipo: "cancion"; nombre: string } | { tipo: "nueva" } | { tipo: "eliminar" };

function obtenerOpciones(consulta: string): OpcionCancion[] {
  const { album } = estadoApp.obtener();
  if (!album) return [];
  const nombres = filtrarPorCoincidencia(consulta, album.canciones);
  const opciones: OpcionCancion[] = nombres.map((nombre) => ({ tipo: "cancion", nombre }));
  opciones.push({ tipo: "nueva" });
  // Sin teclado (iPad) el atajo no existe: borrar tiene que poder hacerse
  // desde aca. Sigue siendo deliberado: abre el dialogo con nombre tipeado.
  if (consulta.trim().length === 0) opciones.push({ tipo: "eliminar" });
  return opciones;
}

/** Ctrl+O, o el desplegable de la barra lateral: ir a otra cancion del
 * album (busqueda difusa), crear una nueva o eliminar la actual. Eliminar
 * no se hace de un clic: abre el dialogo que pide escribir el nombre (ver
 * dialogoEliminar.ts), igual que Ctrl+Shift+Supr. */
export function crearSelectorCanciones(raiz: HTMLElement): { destruir(): void } {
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
  input.placeholder = "Ir a canción…";
  input.spellcheck = false;

  const lista = document.createElement("div");
  lista.className = "lista-paleta";

  panel.append(input, lista);
  capa.append(panel);
  raiz.append(capa);

  let seleccionado = 0;

  function render(): void {
    const opciones = obtenerOpciones(input.value);
    seleccionado = Math.min(seleccionado, opciones.length - 1);

    const cancionActual = estadoApp.obtener().album?.cancionNombre;

    lista.innerHTML = "";
    opciones.forEach((opcion, indice) => {
      const fila = document.createElement("div");
      fila.className = "item-paleta";
      fila.classList.toggle("activo", indice === seleccionado);

      if (opcion.tipo === "eliminar") {
        fila.classList.add("item-paleta-peligroso");
        const etiqueta = document.createElement("span");
        etiqueta.textContent = "Eliminar canción actual…";
        fila.append(etiqueta);
        fila.addEventListener("mousedown", (evento) => {
          evento.preventDefault();
          estadoApp.abrirOverlay("eliminarCancion");
        });
      } else if (opcion.tipo === "nueva") {
        const etiqueta = document.createElement("span");
        etiqueta.textContent = "+ Nueva canción";
        fila.append(etiqueta);
        fila.addEventListener("mousedown", (evento) => {
          evento.preventDefault();
          void flujoAlbum.crearCancionNueva();
          estadoApp.cerrarOverlay();
        });
      } else {
        const nombre = document.createElement("span");
        nombre.textContent = opcion.nombre;
        if (opcion.nombre === cancionActual) {
          const marca = document.createElement("span");
          marca.className = "item-paleta-tipo";
          marca.textContent = "actual";
          fila.append(nombre, marca);
        } else {
          fila.append(nombre);
        }

        fila.addEventListener("mousedown", (evento) => {
          evento.preventDefault();
          void flujoAlbum.cambiarCancion(opcion.nombre);
          estadoApp.cerrarOverlay();
        });
      }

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
      seleccionado = Math.min(seleccionado + 1, opciones.length - 1);
      render();
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      seleccionado = Math.max(seleccionado - 1, 0);
      render();
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      const elegido = opciones[seleccionado];
      if (elegido?.tipo === "eliminar") {
        estadoApp.abrirOverlay("eliminarCancion");
      } else if (elegido?.tipo === "nueva") {
        void flujoAlbum.crearCancionNueva();
        estadoApp.cerrarOverlay();
      } else if (elegido) {
        void flujoAlbum.cambiarCancion(elegido.nombre);
        estadoApp.cerrarOverlay();
      }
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
