import { alternarBloqueoCancion } from "./bloqueo";
import { estadoApp } from "../estado/estadoApp";
import { coincidenciaDifusa } from "../util/fuzzy";
import { ejecutarExportarCali } from "./accionCali";

export interface Comando {
  id: string;
  nombre: string;
  etiqueta: string;
  accion: () => void;
}

const COMANDOS: Comando[] = [
  { id: "cmd-bloquear", nombre: "Bloquear / desbloquear canción", etiqueta: "Ctrl+Shift+L", accion: () => alternarBloqueoCancion() },
  { id: "cmd-despiezar", nombre: "Despiezar canción", etiqueta: "Ctrl+I", accion: () => estadoApp.abrirOverlay("despiezar") },
  { id: "cmd-config", nombre: "Configuración", etiqueta: "Ctrl+,", accion: () => estadoApp.abrirOverlay("configuracion") },
  { id: "cmd-nuevo-album", nombre: "Nuevo álbum", etiqueta: "Ctrl+Shift+N", accion: () => estadoApp.abrirOverlay("nuevoAlbum") },
  { id: "cmd-abrir-album", nombre: "Abrir álbum", etiqueta: "Ctrl+Shift+O", accion: () => estadoApp.abrirOverlay("albumes") },
  {
    id: "cmd-eliminar-cancion",
    nombre: "Eliminar canción actual",
    etiqueta: "Ctrl+Shift+Supr",
    accion: () => estadoApp.abrirOverlay("eliminarCancion"),
  },
  { id: "cmd-eliminar-album", nombre: "Eliminar álbum actual", etiqueta: "", accion: () => estadoApp.abrirOverlay("eliminarAlbum") },
  { id: "cmd-exportar", nombre: "Exportar canción o álbum", etiqueta: "Ctrl+Shift+E", accion: () => estadoApp.abrirOverlay("exportar") },
  {
    id: "cmd-exportar-cali",
    // "Exportar datos ... para otro programa", no "Generar análisis del
    // álbum": lo segundo competia de nombre con la Edición de estudio, que
    // ES el análisis del álbum para leer y anotar a mano. Quien buscaba eso
    // caia aca y se encontraba con un JSON. Y el nombre nuevo dice para
    // quien es, que era lo otro que faltaba.
    nombre: "Exportar datos del álbum para otro programa (.cali)",
    etiqueta: "",
    accion: () => void ejecutarExportarCali(),
  },
];

/** Comandos que solo existen en una plataforma (p. ej. "Cerrar sesión" en
 * la web): se suman al arrancar, sin tocar la lista de arriba. */
export function registrarComando(comando: Comando): void {
  if (!COMANDOS.some((c) => c.id === comando.id)) COMANDOS.push(comando);
}

function obtenerOpciones(consulta: string): Array<Comando & { puntaje: number }> {
  return COMANDOS.map((comando) => ({ ...comando, puntaje: coincidenciaDifusa(consulta, comando.nombre) }))
    .filter((x): x is Comando & { puntaje: number } => x.puntaje !== null)
    .sort((a, b) => b.puntaje - a.puntaje);
}

/** Ctrl+Shift+P (convención VS Code): comandos de la app -- nada de ir a
 * secciones o canciones, eso es Ctrl+P (ver paletaIrA.ts). */
export function crearPaletaComandosGlobales(raiz: HTMLElement): { destruir(): void } {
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
  input.placeholder = "Ejecutar un comando…";
  input.spellcheck = false;

  const lista = document.createElement("div");
  lista.className = "lista-paleta";

  panel.append(input, lista);
  capa.append(panel);
  raiz.append(capa);

  let seleccionado = 0;

  function ejecutar(comando: Comando): void {
    estadoApp.cerrarOverlay();
    comando.accion();
  }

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
