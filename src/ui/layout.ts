/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
import { estadoApp } from "../estado/estadoApp";
import type { EstadoApp } from "../estado/estadoApp";
import { BarraLateral } from "./barraLateral";
import { FranjaCanciones } from "./franjaCanciones";
import { montarVistaSeccion, type HandleVista } from "./vistaSeccion";
import { montarVistaEstructura } from "./vistaEstructura";
import { montarVistaCancion } from "./vistaCancion";
import { crearPaletaIrA } from "./paletaIrA";
import { crearPaletaComandosGlobales } from "./paletaComandosGlobales";
import { crearDialogoDespiezar } from "./dialogoDespiezar";
import { crearDialogoEliminarAlbum, crearDialogoEliminarCancion } from "./dialogoEliminar";
import { crearSelectorCanciones } from "./selectorCanciones";
import { crearSelectorAlbumes } from "./selectorAlbumes";
import { crearDialogoNuevoAlbum } from "./dialogoNuevoAlbum";
import { crearVistaConfiguracion } from "./vistaConfiguracion";
import { crearPanelExportacion } from "./panelExportacion";
import { crearAyudaAtajos } from "./ayudaAtajos";
import { renderizarConfirmacion } from "./confirmacion";
import { pedirEliminarSeccion } from "./eliminarSeccion";
import { copiarCancionActual } from "./portapapeles";
import { mostrarToast } from "./toast";
import { alternarBloqueoCancion, avisarSiBloqueada } from "./bloqueo";
import * as autosave from "../persistencia/autosave";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { actualizarConfigApp } from "../persistencia/configApp";

/** Incluye el estilo de encabezado en la vista Cancion a proposito: un
 * cambio de estilo (Configuracion) tiene que remontar EditorCancion
 * entero (el documento editable se arma con el estilo elegido, ver
 * EditorCancion#construirDocumentoCancion) -- cambiar el descriptor
 * dispara justo ese remontado, reusando el mecanismo que ya existe para
 * cambiar de vista. */
function descriptorVista(estado: EstadoApp): string {
  const { vista } = estado;
  // cargaProyecto: otra cancion, o la misma recargada desde otro
  // dispositivo, se monta de nuevo aunque la vista sea la misma.
  const carga = `@${estado.cargaProyecto}${estado.proyecto.bloqueada ? "🔒" : ""}`;
  if (vista.tipo === "seccion") return `seccion:${vista.seccionId}${carga}`;
  if (vista.tipo === "cancion") return `cancion:${estado.estiloEncabezadoCancion}${carga}`;
  return vista.tipo + carga;
}

/** Punto de ensamblado: sidebar + ventana principal (franja de canciones +
 * vista activa) + capa de overlays + capa de confirmaciones, suscrito al
 * estado central, mas el manejador global de atajos. Mientras `album` es
 * null (instante breve entre montar la app y que termine de resolverse el
 * album a reabrir/crear) no se renderiza nada mas -- ya no hay pantalla de
 * bienvenida: siempre hay un album, real o virtual. */
let barraLateralInstancia: BarraLateral | null = null;

export function montarApp(raiz: HTMLElement): void {
  raiz.innerHTML = "";

  const contenedorApp = document.createElement("div");
  contenedorApp.className = "app";

  const barraLateral = new BarraLateral();
  barraLateralInstancia = barraLateral;
  const franjaCanciones = new FranjaCanciones();

  const ventanaPrincipal = document.createElement("main");
  ventanaPrincipal.className = "ventana-principal";

  const columna = document.createElement("div");
  columna.className = "columna";
  // Aviso de cancion bloqueada, sobre el editor: sin el, escribir y que no
  // pase nada pareceria un error.
  const avisoBloqueo = document.createElement("div");
  avisoBloqueo.className = "aviso-bloqueo";
  const textoAviso = document.createElement("span");
  textoAviso.textContent = "🔒 Canción bloqueada: solo lectura";
  const botonDesbloquear = document.createElement("button");
  botonDesbloquear.type = "button";
  botonDesbloquear.className = "boton-secundario";
  botonDesbloquear.textContent = "Desbloquear";
  botonDesbloquear.addEventListener("click", () => alternarBloqueoCancion());
  avisoBloqueo.append(textoAviso, botonDesbloquear);

  ventanaPrincipal.append(franjaCanciones.elemento, avisoBloqueo, columna);

  const capaOverlay = document.createElement("div");
  capaOverlay.className = "raiz-overlay";

  const capaConfirmacion = document.createElement("div");
  capaConfirmacion.className = "raiz-overlay";

  contenedorApp.append(barraLateral.elemento, ventanaPrincipal, capaOverlay, capaConfirmacion);
  raiz.append(contenedorApp);

  let handleActual: HandleVista | null = null;
  let descriptorActual = "";
  let overlayMontado: EstadoApp["overlay"] = null;
  let handleOverlayActual: { destruir(): void } | null = null;
  let confirmacionMontada: EstadoApp["confirmacion"] = null;

  function render(estado: EstadoApp): void {
    if (!estado.album) return;

    barraLateral.actualizar(estado);
    franjaCanciones.actualizar(estado);

    ventanaPrincipal.classList.remove("vista-seccion", "vista-estructura", "vista-cancion");
    ventanaPrincipal.classList.add(`vista-${estado.vista.tipo}`);

    const nuevoDescriptor = descriptorVista(estado);
    if (nuevoDescriptor !== descriptorActual) {
      handleActual?.destruir();
      columna.innerHTML = "";

      if (estado.vista.tipo === "seccion") {
        const seccion = estadoApp.obtenerSeccion(estado.vista.seccionId);
        handleActual = seccion ? montarVistaSeccion(columna, seccion) : null;
      } else if (estado.vista.tipo === "estructura") {
        handleActual = montarVistaEstructura(columna);
      } else {
        handleActual = montarVistaCancion(columna);
      }
      descriptorActual = nuevoDescriptor;
    } else {
      handleActual?.refrescar?.();
    }

    avisoBloqueo.classList.toggle("visible", estado.proyecto.bloqueada === true);

    // Despiezar y eliminar cambian la cancion: con candado no se abren.
    if ((estado.overlay === "despiezar" || estado.overlay === "eliminarCancion") && avisarSiBloqueada()) {
      queueMicrotask(() => estadoApp.cerrarOverlay());
      return;
    }

    if (estado.overlay !== overlayMontado) {
      handleOverlayActual?.destruir();
      handleOverlayActual = null;
      overlayMontado = estado.overlay;
      capaOverlay.innerHTML = "";

      if (estado.overlay === "paleta") handleOverlayActual = crearPaletaIrA(capaOverlay);
      else if (estado.overlay === "comandos") handleOverlayActual = crearPaletaComandosGlobales(capaOverlay);
      else if (estado.overlay === "despiezar") handleOverlayActual = crearDialogoDespiezar(capaOverlay);
      else if (estado.overlay === "eliminarCancion") handleOverlayActual = crearDialogoEliminarCancion(capaOverlay);
      else if (estado.overlay === "eliminarAlbum") handleOverlayActual = crearDialogoEliminarAlbum(capaOverlay);
      else if (estado.overlay === "canciones") handleOverlayActual = crearSelectorCanciones(capaOverlay);
      else if (estado.overlay === "albumes") handleOverlayActual = crearSelectorAlbumes(capaOverlay);
      else if (estado.overlay === "nuevoAlbum") handleOverlayActual = crearDialogoNuevoAlbum(capaOverlay);
      else if (estado.overlay === "configuracion") handleOverlayActual = crearVistaConfiguracion(capaOverlay);
      else if (estado.overlay === "exportar") handleOverlayActual = crearPanelExportacion(capaOverlay);
      else if (estado.overlay === "ayuda") handleOverlayActual = crearAyudaAtajos(capaOverlay);
    }

    if (estado.confirmacion !== confirmacionMontada) {
      confirmacionMontada = estado.confirmacion;
      renderizarConfirmacion(capaConfirmacion, estado.confirmacion);
    }
  }

  estadoApp.suscribir(render);
  render(estadoApp.obtener());

  window.addEventListener("keydown", manejarTeclado, { capture: true });
}

function elementoEscribible(elemento: Element | null): boolean {
  if (!(elemento instanceof HTMLElement)) return false;
  return elemento.closest(".cm-content") !== null || elemento.tagName === "INPUT" || elemento.tagName === "TEXTAREA";
}

function manejarTeclado(evento: KeyboardEvent): void {
  const estado = estadoApp.obtener();
  const ctrl = evento.ctrlKey || evento.metaKey;
  const shift = evento.shiftKey;

  // Con un overlay o una confirmacion abiertos, son ellos los que manejan
  // sus propias teclas (Escape, flechas, Enter) via sus propios listeners.
  if (estado.overlay || estado.confirmacion) return;
  if (!estado.album) return;

  if (ctrl && shift && evento.key.toLowerCase() === "l") {
    evento.preventDefault();
    alternarBloqueoCancion();
    return;
  }
  if (ctrl && shift && evento.key.toLowerCase() === "n") {
    evento.preventDefault();
    estadoApp.abrirOverlay("nuevoAlbum");
    return;
  }
  if (ctrl && shift && evento.key.toLowerCase() === "o") {
    evento.preventDefault();
    estadoApp.abrirOverlay("albumes");
    return;
  }
  if (ctrl && shift && evento.key.toLowerCase() === "c") {
    evento.preventDefault();
    void copiarCancionActual().then((ok) => {
      if (ok) mostrarToast("✓ Canción copiada");
    });
    return;
  }
  if (ctrl && shift && evento.key.toLowerCase() === "e") {
    evento.preventDefault();
    estadoApp.abrirOverlay("exportar");
    return;
  }
  if (ctrl && shift && evento.key.toLowerCase() === "p") {
    evento.preventDefault();
    estadoApp.abrirOverlay("comandos");
    return;
  }
  if (ctrl && shift && evento.key === "Delete") {
    evento.preventDefault();
    estadoApp.abrirOverlay("eliminarCancion");
    return;
  }
  if (ctrl && !shift && evento.key === "ArrowRight") {
    evento.preventDefault();
    estadoApp.alternarVistaCancion();
    return;
  }
  if (ctrl && !shift && evento.key === "ArrowUp") {
    evento.preventDefault();
    estadoApp.irAItemAdyacente(-1);
    return;
  }
  if (ctrl && !shift && evento.key === "ArrowDown") {
    evento.preventDefault();
    estadoApp.irAItemAdyacente(1);
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "p") {
    evento.preventDefault();
    estadoApp.abrirOverlay("paleta");
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "n") {
    evento.preventDefault();
    barraLateralInstancia?.crearNueva();
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "d") {
    evento.preventDefault();
    if (estado.vista.tipo === "seccion") barraLateralInstancia?.duplicarSeccion(estado.vista.seccionId);
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "i") {
    evento.preventDefault();
    estadoApp.abrirOverlay("despiezar");
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "o") {
    evento.preventDefault();
    estadoApp.abrirOverlay("canciones");
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "e") {
    evento.preventDefault();
    estadoApp.irAEstructura();
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "b") {
    evento.preventDefault();
    estadoApp.alternarSidebar();
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "s") {
    evento.preventDefault();
    void autosave.guardarInmediato();
    return;
  }
  if (ctrl && !shift && evento.key === ",") {
    evento.preventDefault();
    estadoApp.abrirOverlay("configuracion");
    return;
  }
  if (ctrl && !shift && (evento.key.toLowerCase() === "h" || evento.key === "/")) {
    evento.preventDefault();
    estadoApp.abrirOverlay("ayuda");
    return;
  }
  if (ctrl && !shift && evento.key.toLowerCase() === "r") {
    evento.preventDefault();
    estadoApp.ciclarModoRima();
    void actualizarConfigApp({ modoRima: estadoApp.obtener().modoRima });
    return;
  }
  if (ctrl && !shift && /^[1-9]$/.test(evento.key)) {
    evento.preventDefault();
    const nombre = estado.album.canciones[Number(evento.key) - 1];
    if (nombre) void flujoAlbum.cambiarCancion(nombre);
    return;
  }
  // Supr sobre la seccion seleccionada -- solo si el foco no esta en una
  // zona de escritura (si no, tiene que poder borrar texto normalmente).
  if (evento.key === "Delete" && !ctrl && estado.vista.tipo === "seccion" && !elementoEscribible(document.activeElement)) {
    evento.preventDefault();
    pedirEliminarSeccion(estado.vista.seccionId);
    return;
  }
  // "?" sin Ctrl es un caracter valido dentro de un editor o un input: solo
  // abre la ayuda cuando el foco no esta en una zona de escritura.
  if (evento.key === "?" && !ctrl && !elementoEscribible(document.activeElement)) {
    evento.preventDefault();
    estadoApp.abrirOverlay("ayuda");
  }
}
