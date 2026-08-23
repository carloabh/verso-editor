import { estadoApp } from "../estado/estadoApp";
import type { EstiloLibro, TemaTipografico } from "../util/generarLibro";
import { sanearNombreArchivo } from "../persistencia/archivos";
import { leerConfigApp } from "../persistencia/configApp";
import { exportarArchivo } from "../persistencia/exportarArchivo";
import { exportarLibroPdf } from "../persistencia/exportarLibroPdf";
import { obtenerCancionesParaLibro } from "../persistencia/flujoAlbum";
import { generarMarkdown, generarTextoPlano, obtenerOcurrenciasResueltas, type OpcionesExportacion } from "../util/exportarCancion";
import { mostrarToast } from "./toast";
import {
  INFO_ESTILO_LIBRO,
  INFO_EXPORTAR_CABECERA,
  INFO_EXPORTAR_NOMBRES_SECCION,
  INFO_LIBRO_ALBUM,
  INFO_LIBRO_CANCION,
  INFO_RIMAS_INTERNAS_ESTUDIO,
  INFO_TEMA_TIPOGRAFICO,
} from "../textosInfo";

/** Ctrl+Shift+E (o desde Ctrl+Shift+P): exportar la cancion actual a un
 * archivo (.md o .txt) -- estructura resuelta, repeticiones expandidas,
 * no resueltas omitidas (misma base que el boton de copiar, ver
 * util/exportarCancion.ts). El estilo de encabezado configurable de la
 * vista Cancion NO aplica aca: un archivo Markdown siempre usa "##", uno
 * de texto plano siempre nombres en MAYUSCULAS -- son convenciones del
 * propio formato, no de la app. */
export function crearPanelExportacion(raiz: HTMLElement): { destruir(): void } {
  raiz.innerHTML = "";

  const capa = document.createElement("div");
  capa.className = "capa-overlay";
  capa.tabIndex = -1;
  capa.addEventListener("mousedown", (evento) => {
    if (evento.target === capa) estadoApp.cerrarOverlay();
  });
  capa.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      evento.preventDefault();
      estadoApp.cerrarOverlay();
    }
    evento.stopPropagation();
  });

  const panel = document.createElement("div");
  panel.className = "panel-overlay panel-exportar";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Exportar canción";

  const opciones: OpcionesExportacion = { incluirNombresSeccion: true, incluirCabecera: true };
  let nombreArtista = "";

  // --- Incluir nombres de seccion ------------------------------------------

  const grupoNombres = document.createElement("div");
  grupoNombres.className = "grupo-configuracion";
  grupoNombres.dataset.info = INFO_EXPORTAR_NOMBRES_SECCION;

  const etiquetaNombres = document.createElement("div");
  etiquetaNombres.className = "etiqueta-configuracion";
  etiquetaNombres.textContent = "Incluir nombres de sección";

  const filaNombres = document.createElement("div");
  filaNombres.className = "fila-configuracion";

  function crearOpcionBooleana(valor: boolean, etiqueta: string, onElegir: (valor: boolean) => void): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => onElegir(valor));
    return boton;
  }

  const botonNombresSi = crearOpcionBooleana(true, "Sí", (v) => {
    opciones.incluirNombresSeccion = v;
    actualizarBotonesNombres();
  });
  const botonNombresNo = crearOpcionBooleana(false, "No", (v) => {
    opciones.incluirNombresSeccion = v;
    actualizarBotonesNombres();
  });

  function actualizarBotonesNombres(): void {
    botonNombresSi.classList.toggle("activo", opciones.incluirNombresSeccion);
    botonNombresNo.classList.toggle("activo", !opciones.incluirNombresSeccion);
  }
  actualizarBotonesNombres();

  filaNombres.append(botonNombresSi, botonNombresNo);
  grupoNombres.append(etiquetaNombres, filaNombres);

  // --- Incluir cabecera (titulo + artista) ---------------------------------

  const grupoCabecera = document.createElement("div");
  grupoCabecera.className = "grupo-configuracion";
  grupoCabecera.dataset.info = INFO_EXPORTAR_CABECERA;

  const etiquetaCabecera = document.createElement("div");
  etiquetaCabecera.className = "etiqueta-configuracion";
  etiquetaCabecera.textContent = "Incluir título y artista como cabecera";

  const filaCabecera = document.createElement("div");
  filaCabecera.className = "fila-configuracion";

  const botonCabeceraSi = crearOpcionBooleana(true, "Sí", (v) => {
    opciones.incluirCabecera = v;
    actualizarBotonesCabecera();
  });
  const botonCabeceraNo = crearOpcionBooleana(false, "No", (v) => {
    opciones.incluirCabecera = v;
    actualizarBotonesCabecera();
  });

  function actualizarBotonesCabecera(): void {
    botonCabeceraSi.classList.toggle("activo", opciones.incluirCabecera);
    botonCabeceraNo.classList.toggle("activo", !opciones.incluirCabecera);
  }
  actualizarBotonesCabecera();

  filaCabecera.append(botonCabeceraSi, botonCabeceraNo);
  grupoCabecera.append(etiquetaCabecera, filaCabecera);

  // --- Acciones: exportar Markdown / texto plano ---------------------------

  const acciones = document.createElement("div");
  acciones.className = "acciones-exportar";

  async function exportar(formato: "md" | "txt"): Promise<void> {
    const { proyecto } = estadoApp.obtener();
    const contenido =
      formato === "md" ? generarMarkdown(proyecto, nombreArtista, opciones) : generarTextoPlano(proyecto, nombreArtista, opciones);
    const nombreBase = sanearNombreArchivo(proyecto.titulo);

    const guardado = await exportarArchivo({
      contenido,
      nombreSugerido: `${nombreBase}.${formato}`,
      extension: formato,
      nombreFiltro: formato === "md" ? "Markdown" : "Texto plano",
    });

    if (guardado) {
      mostrarToast("✓ Exportado");
      estadoApp.cerrarOverlay();
    }
  }

  const botonMarkdown = document.createElement("button");
  botonMarkdown.type = "button";
  botonMarkdown.className = "boton-primario";
  botonMarkdown.textContent = "Exportar Markdown (.md)";
  botonMarkdown.addEventListener("click", () => void exportar("md"));

  const botonTexto = document.createElement("button");
  botonTexto.type = "button";
  botonTexto.className = "boton-secundario";
  botonTexto.textContent = "Exportar texto plano (.txt)";
  botonTexto.addEventListener("click", () => void exportar("txt"));

  acciones.append(botonTexto, botonMarkdown);

  // --- Estilo del libro (cancionero / poemario / estudio) --------------------

  const opcionesLibro: { estilo: EstiloLibro; incluirRimasInternas: boolean; temaTipografico: TemaTipografico } = {
    estilo: "cancionero",
    incluirRimasInternas: false,
    temaTipografico: "clasica",
  };

  const grupoEstiloLibro = document.createElement("div");
  grupoEstiloLibro.className = "grupo-configuracion";
  grupoEstiloLibro.dataset.info = INFO_ESTILO_LIBRO;

  const etiquetaEstiloLibro = document.createElement("div");
  etiquetaEstiloLibro.className = "etiqueta-configuracion";
  etiquetaEstiloLibro.textContent = "Estilo del libro";

  const filaEstiloLibro = document.createElement("div");
  filaEstiloLibro.className = "fila-configuracion";

  function crearOpcionEstilo(valor: EstiloLibro, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      opcionesLibro.estilo = valor;
      actualizarBotonesEstiloLibro();
    });
    return boton;
  }

  const botonCancionero = crearOpcionEstilo("cancionero", "Cancionero");
  const botonPoemario = crearOpcionEstilo("poemario", "Poemario");
  const botonEstudio = crearOpcionEstilo("estudio", "Edición de estudio");

  function actualizarBotonesEstiloLibro(): void {
    botonCancionero.classList.toggle("activo", opcionesLibro.estilo === "cancionero");
    botonPoemario.classList.toggle("activo", opcionesLibro.estilo === "poemario");
    botonEstudio.classList.toggle("activo", opcionesLibro.estilo === "estudio");
    grupoRimasInternas.style.display = opcionesLibro.estilo === "estudio" ? "" : "none";
    grupoTemaTipografico.style.display = opcionesLibro.estilo === "estudio" ? "none" : "";
  }

  filaEstiloLibro.append(botonCancionero, botonPoemario, botonEstudio);
  grupoEstiloLibro.append(etiquetaEstiloLibro, filaEstiloLibro);

  // --- Tema tipográfico (solo Cancionero/Poemario; "clasica" por defecto) ---

  const grupoTemaTipografico = document.createElement("div");
  grupoTemaTipografico.className = "grupo-configuracion";
  grupoTemaTipografico.dataset.info = INFO_TEMA_TIPOGRAFICO;

  const etiquetaTemaTipografico = document.createElement("div");
  etiquetaTemaTipografico.className = "etiqueta-configuracion";
  etiquetaTemaTipografico.textContent = "Tema tipográfico";

  const filaTemaTipografico = document.createElement("div");
  filaTemaTipografico.className = "fila-configuracion";

  function crearOpcionTema(valor: TemaTipografico, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      opcionesLibro.temaTipografico = valor;
      actualizarBotonesTemaTipografico();
    });
    return boton;
  }

  const botonTemaClasico = crearOpcionTema("clasica", "Clásico");
  const botonTemaSereno = crearOpcionTema("serena", "Sereno");
  const botonTemaContemporaneo = crearOpcionTema("contemporanea", "Contemporáneo");

  function actualizarBotonesTemaTipografico(): void {
    botonTemaClasico.classList.toggle("activo", opcionesLibro.temaTipografico === "clasica");
    botonTemaSereno.classList.toggle("activo", opcionesLibro.temaTipografico === "serena");
    botonTemaContemporaneo.classList.toggle("activo", opcionesLibro.temaTipografico === "contemporanea");
  }
  actualizarBotonesTemaTipografico();

  filaTemaTipografico.append(botonTemaClasico, botonTemaSereno, botonTemaContemporaneo);
  grupoTemaTipografico.append(etiquetaTemaTipografico, filaTemaTipografico);

  // --- Incluir rimas internas (solo Edición de estudio, off por defecto) ----

  const grupoRimasInternas = document.createElement("div");
  grupoRimasInternas.className = "grupo-configuracion";
  grupoRimasInternas.dataset.info = INFO_RIMAS_INTERNAS_ESTUDIO;

  const etiquetaRimasInternas = document.createElement("div");
  etiquetaRimasInternas.className = "etiqueta-configuracion";
  etiquetaRimasInternas.textContent = "Incluir rimas internas";

  const filaRimasInternas = document.createElement("div");
  filaRimasInternas.className = "fila-configuracion";

  const botonInternasSi = crearOpcionBooleana(true, "Sí", (v) => {
    opcionesLibro.incluirRimasInternas = v;
    actualizarBotonesRimasInternas();
  });
  const botonInternasNo = crearOpcionBooleana(false, "No", (v) => {
    opcionesLibro.incluirRimasInternas = v;
    actualizarBotonesRimasInternas();
  });

  function actualizarBotonesRimasInternas(): void {
    botonInternasSi.classList.toggle("activo", opcionesLibro.incluirRimasInternas);
    botonInternasNo.classList.toggle("activo", !opcionesLibro.incluirRimasInternas);
  }
  actualizarBotonesRimasInternas();

  filaRimasInternas.append(botonInternasSi, botonInternasNo);
  grupoRimasInternas.append(etiquetaRimasInternas, filaRimasInternas);

  actualizarBotonesEstiloLibro();

  // --- Acciones: libro PDF (album completo / esta cancion) ------------------

  const accionesLibro = document.createElement("div");
  accionesLibro.className = "acciones-exportar";

  /** Cualquier fallo generando el PDF (timeout paginando, PrintToPdf sin
   * éxito, lo que sea) se avisa con un toast en vez de quedar como una
   * promesa rechazada sin dueño: la exportación no debe fallar en
   * silencio, y mucho menos dejar al usuario sin ningún aviso. */
  async function exportarLibro(alcance: "album" | "cancion"): Promise<void> {
    try {
      const estado = estadoApp.obtener();
      const config = await leerConfigApp();

      const canciones =
        alcance === "album"
          ? await obtenerCancionesParaLibro()
          : [{ titulo: estado.proyecto.titulo, ocurrencias: obtenerOcurrenciasResueltas(estado.proyecto) }];

      const portada =
        alcance === "album" && estado.album
          ? { tituloAlbum: estado.album.nombre, autor: config.nombreArtista, anio: config.anioPortada }
          : null;

      const nombreBase = sanearNombreArchivo(alcance === "album" ? (estado.album?.nombre ?? "Álbum") : estado.proyecto.titulo);

      const estudio =
        opcionesLibro.estilo === "estudio"
          ? { modoConteo: config.modoConteo, incluirRimasInternas: opcionesLibro.incluirRimasInternas, alcanceRima: config.alcanceRima }
          : undefined;

      const guardado = await exportarLibroPdf(
        canciones,
        { estilo: opcionesLibro.estilo, portada, estudio, temaTipografico: opcionesLibro.temaTipografico },
        `${nombreBase}.pdf`
      );

      if (guardado) {
        mostrarToast("✓ Exportado");
        estadoApp.cerrarOverlay();
      }
    } catch (error) {
      console.error("No se pudo generar el libro-PDF:", error);
      mostrarToast("✗ No se pudo generar el PDF");
    }
  }

  const botonLibroAlbum = document.createElement("button");
  botonLibroAlbum.type = "button";
  botonLibroAlbum.className = "boton-primario";
  botonLibroAlbum.textContent = "Libro PDF (álbum completo)";
  botonLibroAlbum.dataset.info = INFO_LIBRO_ALBUM;
  botonLibroAlbum.addEventListener("click", () => void exportarLibro("album"));

  const botonLibroCancion = document.createElement("button");
  botonLibroCancion.type = "button";
  botonLibroCancion.className = "boton-secundario";
  botonLibroCancion.textContent = "PDF (esta canción)";
  botonLibroCancion.dataset.info = INFO_LIBRO_CANCION;
  botonLibroCancion.addEventListener("click", () => void exportarLibro("cancion"));

  accionesLibro.append(botonLibroCancion, botonLibroAlbum);

  panel.append(titulo, grupoNombres, grupoCabecera, acciones, grupoEstiloLibro, grupoTemaTipografico, grupoRimasInternas, accionesLibro);
  capa.append(panel);
  raiz.append(capa);

  void (async () => {
    nombreArtista = (await leerConfigApp()).nombreArtista;
  })();

  requestAnimationFrame(() => capa.focus());

  return { destruir: () => {} };
}
