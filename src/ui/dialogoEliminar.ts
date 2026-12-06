import { estadoApp } from "../estado/estadoApp";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { plataforma } from "../plataforma";

/**
 * Eliminar una cancion o un album entero: siempre un acto deliberado. Solo
 * se habilita "Eliminar" cuando se escribe el nombre exacto, y el mensaje
 * dice que pasa con lo borrado en ESTA plataforma: en escritorio va a la
 * papelera del sistema (se puede recuperar), en la web se borra de todos
 * los dispositivos (no).
 *
 * Las secciones no pasan por aca: son parte de la cancion y se confirman
 * con un dialogo simple (ver eliminarSeccion.ts).
 */
interface OpcionesDialogoEliminar {
  titulo: string;
  nombre: string;
  mensaje: string;
  alConfirmar: () => void;
}

function crearDialogoEliminar(raiz: HTMLElement, o: OpcionesDialogoEliminar): { destruir(): void } {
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
  titulo.textContent = o.titulo;

  const mensaje = document.createElement("div");
  mensaje.className = "mensaje-confirmacion";
  mensaje.textContent = o.mensaje;

  const instruccion = document.createElement("div");
  instruccion.className = "mensaje-confirmacion";
  instruccion.textContent = "Para confirmar, escribe su nombre exacto:";

  const input = document.createElement("input");
  input.className = "input-dialogo";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.placeholder = o.nombre;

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
    if (input.value !== o.nombre) return;
    estadoApp.cerrarOverlay();
    o.alConfirmar();
  }

  input.addEventListener("input", () => {
    botonEliminar.disabled = input.value !== o.nombre;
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
  panel.append(titulo, mensaje, instruccion, input, acciones);
  capa.append(panel);
  raiz.append(capa);

  requestAnimationFrame(() => input.focus());

  return { destruir: () => {} };
}

const enEscritorio = () => plataforma.tipo === "escritorio";

/** Ctrl+Shift+Supr, el comando de Ctrl+Shift+P o el final del selector de
 * canciones (Ctrl+O). */
export function crearDialogoEliminarCancion(raiz: HTMLElement): { destruir(): void } {
  const album = estadoApp.obtener().album;
  const nombre = album?.cancionNombre ?? "";
  const unica = (album?.canciones.length ?? 0) <= 1;
  const destino = enEscritorio()
    ? `Se moverá «${nombre}» a la papelera del sistema.`
    : `Se eliminará «${nombre}» de todos tus dispositivos. No se puede deshacer.`;
  // Borrar la unica cancion no deja el album vacio: se crea otra en blanco.
  // Si lo que se quiere es quitar el album, hay que decirlo.
  const nota = unica ? " Es la única canción del álbum: quedará una en blanco. Para quitar el álbum entero, usa Eliminar álbum." : "";
  return crearDialogoEliminar(raiz, {
    titulo: "Eliminar canción",
    nombre,
    mensaje: destino + nota,
    alConfirmar: () => void flujoAlbum.eliminarCancion(nombre),
  });
}

/** El comando de Ctrl+Shift+P o el final del selector de albumes
 * (Ctrl+Shift+O). */
export function crearDialogoEliminarAlbum(raiz: HTMLElement): { destruir(): void } {
  const album = estadoApp.obtener().album;
  const nombre = album?.nombre ?? "";
  const n = album?.canciones.length ?? 0;
  const canciones = n === 1 ? "su única canción" : `sus ${n} canciones`;
  const mensaje = enEscritorio()
    ? `Se moverá la carpeta del álbum «${nombre}», con ${canciones}, a la papelera del sistema.`
    : `Se eliminará el álbum «${nombre}», con ${canciones}, de todos tus dispositivos. No se puede deshacer.`;
  return crearDialogoEliminar(raiz, {
    titulo: "Eliminar álbum",
    nombre,
    mensaje,
    alConfirmar: () => void flujoAlbum.eliminarAlbumActual(),
  });
}
