import type { EstadoApp } from "../estado/estadoApp";
import { estadoApp } from "../estado/estadoApp";
import type { ModoRima, Seccion, Vista } from "../estado/modelo";
import * as flujoAlbum from "../persistencia/flujoAlbum";
import { actualizarConfigApp } from "../persistencia/configApp";
import {
  INFO_IDENTIDAD_CANCION,
  INFO_ITEM_ESTRUCTURA,
  INFO_LINEA_ATAJOS,
  INFO_NOMBRE_ALBUM,
  INFO_NUEVA_SECCION,
  INFO_SECCION_BANCO,
  INFO_SWITCH_RIMA,
} from "../textosInfo";
import { mostrarMenuContextual } from "./menuContextual";
import { pedirEliminarSeccion } from "./eliminarSeccion";
import { copiarTextoSeccion } from "./portapapeles";
import { mostrarToast } from "./toast";
import { alternarBloqueoCancion, avisarSiBloqueada } from "./bloqueo";
import { PanelInfo } from "./panelInfo";

// Pistas del pie: TRES atajos utiles de la vista actual, y despues las dos
// salidas fijas -- Configuración y la lista completa de atajos.
//
// Las dos fijas van en todas las vistas a proposito. Antes "Ctrl+H Ayuda"
// solo aparecia en la vista Cancion y "Ctrl+," en ninguna, asi que la
// unica forma de descubrirlos era ya conocerlos: vivian dentro de la
// ayuda y de la paleta, justo los dos lugares a los que no llega quien no
// sabe que existen.
//
// Los contextuales se limitan a tres para que la linea no siga creciendo.
// Lo que no entra no se pierde: para eso esta Ctrl+H, que ahora se ve
// siempre.
const AYUDA_POR_VISTA: Record<Vista["tipo"], string> = {
  seccion: "Ctrl+1-9 Canciones · Ctrl+↑↓ Secciones · Ctrl+P Buscar",
  estructura: "Ctrl+O Canciones · Ctrl+→ Canción · Ctrl+I Despiezar",
  cancion: "Ctrl+→ Volver · Ctrl+1-9 Canciones · Ctrl+B Ocultar",
};

/** Siempre visibles, en cualquier vista: como salir hacia los ajustes y
 * como ver todo lo demas. */
const AYUDA_FIJA = "Ctrl+, Configuración · Ctrl+H Todos los atajos";

const ETIQUETA_MODO_RIMA: Record<ModoRima, string> = {
  consonante: "Consonante",
  asonante: "Asonante",
  internas: "Internas",
  apagado: "Apagado",
};

/** Barra lateral: tres elementos fijos arriba -- (1) nombre del álbum,
 * editable inline; (2) identidad de la canción actual (♪ + su nombre),
 * editable inline (renombra el .verso); (3) item fijo "Estructura",
 * misma tipografía que las secciones, primer elemento de esa lista, sin
 * ningun renombrado posible -- y debajo, el banco de secciones -- lista
 * plana, ordenada sola por inferencia del nombre (ver util/ordenSecciones)
 * -- con una linea de ayuda al pie que cambia segun la vista activa. Un
 * solo "+" al pie crea una seccion con nombre correlativo ("Sección N"),
 * lista para renombrar inline de inmediato: crear es un solo gesto (clic,
 * escribir, Enter). */
export class BarraLateral {
  readonly elemento: HTMLElement;
  private readonly inputAlbum: HTMLInputElement;
  private readonly itemCancion: HTMLElement;
  private readonly inputCancion: HTMLInputElement;
  private readonly puntoSinGuardar: HTMLElement;
  private readonly botonCanciones: HTMLButtonElement;
  private readonly botonBloqueo: HTMLButtonElement;
  private readonly contenedorBanco: HTMLElement;
  private readonly indicadorRima: HTMLButtonElement;
  private readonly panelInfo: PanelInfo;
  private readonly pie: HTMLElement;

  private ultimoEstado: EstadoApp | null = null;
  /** ID de la seccion cuyo nombre se esta editando inline (recien creada,
   * recien duplicada, o ninguna). */
  private editandoId: string | null = null;

  constructor() {
    this.elemento = document.createElement("aside");
    this.elemento.className = "barra-lateral";

    // (1) Nombre del album.
    this.inputAlbum = document.createElement("input");
    this.inputAlbum.className = "input-album";
    this.inputAlbum.spellcheck = false;
    this.inputAlbum.title = "Nombre del álbum";
    this.inputAlbum.dataset.info = INFO_NOMBRE_ALBUM;
    this.inputAlbum.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") {
        this.inputAlbum.blur();
      } else if (evento.key === "Escape") {
        evento.preventDefault();
        if (this.ultimoEstado?.album) this.inputAlbum.value = this.ultimoEstado.album.nombre;
        this.inputAlbum.blur();
      }
      evento.stopPropagation();
    });
    this.inputAlbum.addEventListener("change", () => {
      const nuevoNombre = this.inputAlbum.value;
      void flujoAlbum.renombrarAlbumActual(nuevoNombre).then((ok) => {
        if (ok) return;
        if (this.ultimoEstado?.album) this.inputAlbum.value = this.ultimoEstado.album.nombre;
        estadoApp.pedirConfirmacion({
          titulo: "No se pudo renombrar",
          mensaje: `Ya existe una carpeta llamada "${nuevoNombre}" junto al álbum. Elige otro nombre.`,
          textoConfirmar: "Entendido",
          peligroso: false,
          onConfirmar: () => {},
        });
      });
    });

    // Desplegable de albumes junto al nombre: abre el gestor (Ctrl+Shift+O),
    // tambien alcanzable con el dedo en el iPad.
    const botonAlbumes = document.createElement("button");
    botonAlbumes.type = "button";
    botonAlbumes.className = "boton-canciones boton-albumes";
    botonAlbumes.textContent = "▾";
    botonAlbumes.title = "Álbumes (Ctrl+Shift+O)";
    botonAlbumes.addEventListener("click", () => estadoApp.abrirOverlay("albumes"));
    const filaAlbum = document.createElement("div");
    filaAlbum.className = "fila-album";
    filaAlbum.append(this.inputAlbum, botonAlbumes);

    // (2) Identidad de la cancion actual: icono + su nombre, editable.
    this.itemCancion = document.createElement("div");
    this.itemCancion.className = "item-titulo";
    this.itemCancion.title = "Renombrar la canción actual";
    this.itemCancion.dataset.info = INFO_IDENTIDAD_CANCION;

    const icono = document.createElement("span");
    icono.className = "icono-estructura";
    icono.textContent = "♪";
    icono.setAttribute("aria-hidden", "true");

    this.inputCancion = document.createElement("input");
    this.inputCancion.className = "input-identidad-cancion";
    this.inputCancion.spellcheck = false;

    this.puntoSinGuardar = document.createElement("span");
    this.puntoSinGuardar.className = "punto-sin-guardar";
    this.puntoSinGuardar.title = "Cambios sin guardar";

    this.botonCanciones = document.createElement("button");
    this.botonCanciones.type = "button";
    this.botonCanciones.className = "boton-canciones";
    this.botonCanciones.textContent = "▾";
    this.botonCanciones.title = "Canciones del álbum (Ctrl+O)";

    // Candado: bloquea la cancion entera contra cambios (Ctrl+Shift+L).
    this.botonBloqueo = document.createElement("button");
    this.botonBloqueo.type = "button";
    this.botonBloqueo.className = "boton-canciones boton-bloqueo";
    this.botonBloqueo.addEventListener("click", (evento) => {
      evento.stopPropagation();
      alternarBloqueoCancion();
    });

    this.itemCancion.append(icono, this.inputCancion, this.puntoSinGuardar, this.botonBloqueo, this.botonCanciones);
    // Clic en cualquier parte de la fila (icono incluido) enfoca el campo:
    // toda la identidad de la cancion es zona de renombrado.
    this.itemCancion.addEventListener("click", () => this.inputCancion.focus());
    this.inputCancion.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") {
        this.inputCancion.blur();
      } else if (evento.key === "Escape") {
        evento.preventDefault();
        if (this.ultimoEstado) this.inputCancion.value = this.ultimoEstado.proyecto.titulo;
        this.inputCancion.blur();
      }
      evento.stopPropagation();
    });
    this.inputCancion.addEventListener("change", () => {
      void flujoAlbum.renombrarCancionActual(this.inputCancion.value);
    });
    this.botonCanciones.addEventListener("click", (evento) => {
      evento.stopPropagation();
      estadoApp.abrirOverlay("canciones");
    });

    this.contenedorBanco = document.createElement("div");
    this.contenedorBanco.className = "banco-secciones";

    // Switch de modo de rima: estado visible y discreto, clic para
    // ciclar Consonante -> Asonante -> Apagado (mismo ciclo que Ctrl+R).
    this.indicadorRima = document.createElement("button");
    this.indicadorRima.type = "button";
    this.indicadorRima.className = "indicador-rima";
    this.indicadorRima.dataset.info = INFO_SWITCH_RIMA;
    this.indicadorRima.addEventListener("click", () => {
      estadoApp.ciclarModoRima();
      void actualizarConfigApp({ modoRima: estadoApp.obtener().modoRima });
    });

    this.panelInfo = new PanelInfo();

    this.pie = document.createElement("div");
    this.pie.className = "pie-ayuda";
    this.pie.dataset.info = INFO_LINEA_ATAJOS;

    this.elemento.append(
      filaAlbum,
      this.itemCancion,
      this.contenedorBanco,
      this.indicadorRima,
      this.panelInfo.elemento,
      this.pie
    );
  }

  actualizar(estado: EstadoApp): void {
    this.ultimoEstado = estado;
    // Mientras se esta editando un nombre inline, no se reconstruye el
    // banco: perderia el foco/texto en cada notificacion de estado ajena
    // a esto (p. ej. una tecla en el editor).
    if (this.editandoId !== null) return;
    this.render(estado);
  }

  private render(estado: EstadoApp): void {
    this.elemento.classList.toggle("oculta", !estado.sidebarVisible);

    if (document.activeElement !== this.inputAlbum) {
      this.inputAlbum.value = estado.album?.nombre ?? "";
    }
    if (document.activeElement !== this.inputCancion) {
      this.inputCancion.value = estado.proyecto.titulo;
    }
    this.puntoSinGuardar.classList.toggle("visible", estado.album?.sinGuardar ?? false);
    const bloqueada = estado.proyecto.bloqueada === true;
    this.inputCancion.readOnly = bloqueada;
    this.botonBloqueo.textContent = bloqueada ? "🔒" : "🔓";
    this.botonBloqueo.classList.toggle("activo", bloqueada);
    this.botonBloqueo.title = bloqueada ? "Canción bloqueada: clic para desbloquear (Ctrl+Shift+L)" : "Bloquear la canción (Ctrl+Shift+L)";
    this.elemento.classList.toggle("cancion-bloqueada", bloqueada);

    this.contenedorBanco.innerHTML = "";
    this.contenedorBanco.append(this.crearItemEstructura(estado));
    for (const seccion of estadoApp.obtenerSeccionesEnOrdenBanco()) {
      this.contenedorBanco.append(this.crearItem(seccion, estado));
    }
    if (!bloqueada) this.contenedorBanco.append(this.crearBotonPie());

    this.indicadorRima.textContent = `Rima: ${ETIQUETA_MODO_RIMA[estado.modoRima]}`;
    this.indicadorRima.classList.toggle("activo", estado.modoRima !== "apagado");

    this.pie.textContent = `${AYUDA_POR_VISTA[estado.vista.tipo]} · ${AYUDA_FIJA}`;
  }

  /** (3) Item fijo "Estructura": misma tipografia que las secciones,
   * primer elemento de la lista. Sin renombrado, sin menu contextual. */
  private crearItemEstructura(estado: EstadoApp): HTMLElement {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "item-seccion";
    item.textContent = "Estructura";
    item.dataset.info = INFO_ITEM_ESTRUCTURA;
    item.classList.toggle("activo", estado.vista.tipo === "estructura");
    item.addEventListener("click", () => estadoApp.irAEstructura());
    return item;
  }

  private crearItem(seccion: Seccion, estado: EstadoApp): HTMLElement {
    if (this.editandoId === seccion.id) return this.crearInputRenombrar(seccion);

    const item = document.createElement("button");
    item.type = "button";
    item.className = "item-seccion";
    item.textContent = seccion.nombre;
    item.dataset.info = INFO_SECCION_BANCO;
    item.classList.toggle("activo", estado.vista.tipo === "seccion" && estado.vista.seccionId === seccion.id);

    // En pantallas tactiles no hay clic derecho: mantener apretado abre el
    // mismo menu.
    let tocandoDesde: { x: number; y: number } | null = null;
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    let omitirClic = false;
    const soltar = (): void => {
      if (temporizador) clearTimeout(temporizador);
      temporizador = null;
      tocandoDesde = null;
    };
    item.addEventListener("pointerdown", (evento) => {
      if (evento.pointerType !== "touch") return;
      omitirClic = false;
      tocandoDesde = { x: evento.clientX, y: evento.clientY };
      temporizador = setTimeout(() => {
        if (!tocandoDesde) return;
        omitirClic = true;
        abrirMenu(tocandoDesde.x, tocandoDesde.y);
        soltar();
      }, 500);
    });
    item.addEventListener("pointermove", (evento) => {
      if (tocandoDesde && Math.hypot(evento.clientX - tocandoDesde.x, evento.clientY - tocandoDesde.y) > 10) soltar();
    });
    item.addEventListener("pointerup", soltar);
    item.addEventListener("pointercancel", soltar);

    item.addEventListener("click", () => {
      if (omitirClic) {
        omitirClic = false;
        return;
      }
      estadoApp.irASeccion(seccion.id);
    });
    item.addEventListener("contextmenu", (evento) => {
      evento.preventDefault();
      // El toque largo ya lo abrio (algunos navegadores tactiles tambien
      // disparan contextmenu).
      if (evento instanceof PointerEvent && evento.pointerType === "touch") return;
      if (omitirClic) return;
      abrirMenu(evento.clientX, evento.clientY);
    });
    const abrirMenu = (x: number, y: number): void => {
      mostrarMenuContextual(x, y, [
        {
          etiqueta: "Copiar texto",
          accion: () => {
            void copiarTextoSeccion(seccion).then((ok) => {
              if (ok) mostrarToast("✓ Sección copiada");
            });
          },
        },
        { etiqueta: "Duplicar sección", accion: () => this.duplicarSeccion(seccion.id) },
        { etiqueta: "Eliminar sección", peligroso: true, accion: () => pedirEliminarSeccion(seccion.id) },
      ]);
    };

    return item;
  }

  private crearInputRenombrar(seccion: Seccion): HTMLElement {
    const input = document.createElement("input");
    input.className = "input-inline-seccion";
    input.spellcheck = false;
    input.value = seccion.nombre;

    const confirmar = (): void => {
      const nombre = input.value.trim();
      this.editandoId = null;
      if (nombre.length > 0 && nombre !== seccion.nombre) estadoApp.renombrarSeccion(seccion.id, nombre);
      if (this.ultimoEstado) this.render(this.ultimoEstado);
    };
    const cancelar = (): void => {
      this.editandoId = null;
      if (this.ultimoEstado) this.render(this.ultimoEstado);
    };

    input.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") {
        evento.preventDefault();
        confirmar();
      } else if (evento.key === "Escape") {
        evento.preventDefault();
        cancelar();
      }
      evento.stopPropagation();
    });
    input.addEventListener("blur", () => {
      if (this.editandoId === seccion.id) confirmar();
    });

    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
    return input;
  }

  private crearBotonPie(): HTMLElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton-nuevo-pie";
    boton.textContent = "+ Nueva sección";
    boton.dataset.info = INFO_NUEVA_SECCION;
    boton.addEventListener("click", () => this.crearNueva());
    return boton;
  }

  /** Crear = un solo gesto: clic en "+" o Ctrl+N (ver layout.ts) crean la
   * seccion YA MISMO (nombre correlativo) y la dejan lista para
   * renombrar inline de inmediato. */
  crearNueva(): void {
    if (avisarSiBloqueada()) return;
    const id = estadoApp.crearSeccion();
    if (!id) return;
    estadoApp.irASeccion(id);
    this.editandoId = id;
    if (this.ultimoEstado) this.render(this.ultimoEstado);
  }

  /** Duplicar (menu contextual o Ctrl+D en layout.ts): copia el texto y
   * deja el nombre listo para renombrar inline de inmediato, igual que
   * crearNueva. */
  duplicarSeccion(id: string): void {
    if (avisarSiBloqueada()) return;
    const nuevoId = estadoApp.duplicarSeccion(id);
    if (!nuevoId) return;
    estadoApp.irASeccion(nuevoId);
    this.editandoId = nuevoId;
    if (this.ultimoEstado) this.render(this.ultimoEstado);
  }
}
