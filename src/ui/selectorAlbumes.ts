import { estadoApp } from "../estado/estadoApp";
import { filtrarPorCoincidencia } from "../util/fuzzy";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { plataforma } from "../plataforma";
import { mostrarToast } from "./toast";

type OpcionAlbum = { tipo: "album"; nombre: string } | { tipo: "otraCarpeta" };

/** Ctrl+Shift+O: lista los albumes de la carpeta raiz configurada (busqueda
 * difusa) + "Otra carpeta..." para abrir uno fuera de la raiz con el
 * dialogo nativo. */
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
  input.placeholder = "Abrir álbum…";
  input.spellcheck = false;

  const lista = document.createElement("div");
  lista.className = "lista-paleta";

  panel.append(input, lista);
  capa.append(panel);
  raiz.append(capa);

  let albumesConocidos: string[] = [];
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
    const nombres = filtrarPorCoincidencia(consulta, albumesConocidos);
    const opciones: OpcionAlbum[] = nombres.map((nombre) => ({ tipo: "album", nombre }));
    // En la web no hay carpetas fuera del album: solo los sincronizados.
    if (plataforma.tipo === "escritorio") opciones.push({ tipo: "otraCarpeta" });
    return opciones;
  }

  function render(): void {
    const opciones = obtenerOpciones(input.value);
    seleccionado = Math.min(seleccionado, opciones.length - 1);

    lista.innerHTML = "";
    opciones.forEach((opcion, indice) => {
      const fila = document.createElement("div");
      fila.className = "item-paleta";
      fila.classList.toggle("activo", indice === seleccionado);

      const nombre = document.createElement("span");
      nombre.textContent = opcion.tipo === "otraCarpeta" ? "Otra carpeta…" : opcion.nombre;
      fila.append(nombre);

      fila.addEventListener("mousedown", (evento) => {
        evento.preventDefault();
        estadoApp.cerrarOverlay();
        if (opcion.tipo === "otraCarpeta") void elegir(() => flujoAlbum.abrirAlbumEnOtraCarpeta());
        else void elegir(() => flujoAlbum.abrirAlbumPorNombre(opcion.nombre));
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
      if (elegido) {
        estadoApp.cerrarOverlay();
        if (elegido.tipo === "otraCarpeta") void elegir(() => flujoAlbum.abrirAlbumEnOtraCarpeta());
        else void elegir(() => flujoAlbum.abrirAlbumPorNombre(elegido.nombre));
      }
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      estadoApp.cerrarOverlay();
    }
    evento.stopPropagation();
  });

  render();
  requestAnimationFrame(() => input.focus());

  void (async () => {
    albumesConocidos = await flujoAlbum.listarAlbumesConocidos();
    render();
  })();

  return { destruir: () => {} };
}
