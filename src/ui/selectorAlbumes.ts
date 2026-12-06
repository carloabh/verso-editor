import { estadoApp } from "../estado/estadoApp";
import { filtrarPorCoincidencia } from "../util/fuzzy";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { plataforma } from "../plataforma";
import { mostrarToast } from "./toast";

type OpcionAlbum =
  | { tipo: "album"; nombre: string; canciones: number }
  | { tipo: "nuevo" }
  | { tipo: "otraCarpeta" }
  | { tipo: "eliminar" };

/**
 * Ctrl+Shift+O, o el desplegable junto al nombre del album en la barra
 * lateral: gestion de albumes, con la misma forma que el selector de
 * canciones (Ctrl+O). Abrir uno de la lista (busqueda difusa), crear uno
 * nuevo, abrir uno de "otra carpeta" (solo escritorio) o eliminar el
 * actual (con el dialogo de nombre tipeado, ver dialogoEliminar.ts).
 * Renombrar el album se hace en su nombre, arriba en la barra lateral.
 */
export function crearSelectorAlbumes(raiz: HTMLElement): { destruir(): void } {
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
  input.placeholder = "Ir a álbum…";
  input.spellcheck = false;

  const lista = document.createElement("div");
  lista.className = "lista-paleta";

  panel.append(input, lista);
  capa.append(panel);
  raiz.append(capa);

  let albumes: Array<{ nombre: string; canciones: number }> = [];
  let seleccionado = 0;

  /** Cualquier fallo (permisos, carpeta movida/borrada entre que se listo y
   * se eligio, etc.) se avisa con un toast en vez de fallar en silencio --
   * antes de esto, un error aca no se veia en ningun lado: la paleta ya se
   * habia cerrado y el usuario no tenia forma de saber que no paso nada. */
  async function elegir(accion: () => Promise<void>): Promise<void> {
    try {
      await accion();
    } catch (error) {
      console.error("No se pudo abrir el álbum:", error);
      mostrarToast("✗ No se pudo abrir el álbum");
    }
  }

  function obtenerOpciones(consulta: string): OpcionAlbum[] {
    const porNombre = new Map(albumes.map((a) => [a.nombre, a.canciones]));
    const actual = estadoApp.obtener().album;
    // Un album recien creado todavia no existe en disco (se materializa al
    // primer guardado): igual se muestra, porque es el que esta abierto.
    if (actual && !porNombre.has(actual.nombre)) porNombre.set(actual.nombre, actual.canciones.length);

    const nombres = filtrarPorCoincidencia(consulta, [...porNombre.keys()].sort((a, b) => a.localeCompare(b)));
    const opciones: OpcionAlbum[] = nombres.map((nombre) => ({ tipo: "album", nombre, canciones: porNombre.get(nombre) ?? 0 }));
    opciones.push({ tipo: "nuevo" });
    // En la web no hay carpetas fuera de las sincronizadas.
    if (plataforma.tipo === "escritorio") opciones.push({ tipo: "otraCarpeta" });
    if (consulta.trim().length === 0) opciones.push({ tipo: "eliminar" });
    return opciones;
  }

  function ejecutar(opcion: OpcionAlbum): void {
    if (opcion.tipo === "nuevo") estadoApp.abrirOverlay("nuevoAlbum");
    else if (opcion.tipo === "eliminar") estadoApp.abrirOverlay("eliminarAlbum");
    else {
      estadoApp.cerrarOverlay();
      if (opcion.tipo === "otraCarpeta") void elegir(() => flujoAlbum.abrirAlbumEnOtraCarpeta());
      else void elegir(() => flujoAlbum.abrirAlbumPorNombre(opcion.nombre));
    }
  }

  function render(): void {
    const opciones = obtenerOpciones(input.value);
    seleccionado = Math.min(seleccionado, opciones.length - 1);
    const albumActual = estadoApp.obtener().album?.nombre;

    lista.innerHTML = "";
    opciones.forEach((opcion, indice) => {
      const fila = document.createElement("div");
      fila.className = "item-paleta";
      fila.classList.toggle("activo", indice === seleccionado);

      const nombre = document.createElement("span");
      if (opcion.tipo === "album") {
        nombre.textContent = opcion.nombre;
        const detalle = document.createElement("span");
        detalle.className = "item-paleta-tipo";
        const cuenta = opcion.canciones === 1 ? "1 canción" : `${opcion.canciones} canciones`;
        detalle.textContent = opcion.nombre === albumActual ? `${cuenta} · actual` : cuenta;
        fila.append(nombre, detalle);
      } else {
        nombre.textContent =
          opcion.tipo === "nuevo" ? "+ Nuevo álbum" : opcion.tipo === "otraCarpeta" ? "Otra carpeta…" : "Eliminar álbum actual…";
        if (opcion.tipo === "eliminar") fila.classList.add("item-paleta-peligroso");
        fila.append(nombre);
      }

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
      seleccionado = Math.min(seleccionado + 1, opciones.length - 1);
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

  void (async () => {
    albumes = await flujoAlbum.listarAlbumesConCanciones();
    render();
  })();

  return { destruir: () => {} };
}
