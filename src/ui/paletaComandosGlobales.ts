import { estadoApp } from "../estado/estadoApp";
import { coincidenciaDifusa } from "../util/fuzzy";
import { mostrarToast } from "./toast";

interface Comando {
  id: string;
  nombre: string;
  etiqueta: string;
  accion: () => void;
}

const COMANDOS: Comando[] = [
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
  {
    id: "cmd-reactivar-rimas",
    nombre: "Reactivar todos los grupos de rima",
    etiqueta: "",
    accion: () => estadoApp.reactivarGruposRima(),
  },
  { id: "cmd-exportar", nombre: "Exportar canción", etiqueta: "Ctrl+Shift+E", accion: () => estadoApp.abrirOverlay("exportar") },
  {
    id: "cmd-exportar-cali",
    nombre: "Generar análisis del álbum (.cali)",
    etiqueta: "",
    // Import diferido: arrastra el motor entero y solo hace falta si se
    // ejecuta este comando. Cualquier fallo termina en un toast, no en una
    // promesa rechazada sin dueño (mismo criterio que el panel de export).
    accion: () => {
      void (async () => {
        try {
          const { exportarCali } = await import("../persistencia/exportarCali");
          const { guardado, noResueltas } = await exportarCali();
          if (!guardado) return;
          // El numero solo aparece si hubo algo que omitir: en el caso
          // normal el aviso no dice nada de mas.
          if (noResueltas === 0) mostrarToast("✓ Análisis generado");
          else if (noResueltas === 1) mostrarToast("✓ Análisis generado · se omitió 1 línea sin resolver");
          else mostrarToast(`✓ Análisis generado · se omitieron ${noResueltas} líneas sin resolver`);
        } catch (error) {
          console.error("No se pudo generar el .cali:", error);
          mostrarToast("✗ No se pudo generar el análisis");
        }
      })();
    },
  },
];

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
