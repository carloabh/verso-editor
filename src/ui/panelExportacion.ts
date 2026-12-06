import { estadoApp } from "../estado/estadoApp";
import type { EstiloLibro, TemaTipografico } from "../util/generarLibro";
import { sanearNombreArchivo } from "../persistencia/archivos";
import { actualizarConfigApp, leerConfigApp } from "../persistencia/configApp";
import { exportarArchivo } from "../persistencia/exportarArchivo";
import { exportarLibroPdf } from "../persistencia/exportarLibroPdf";
import { obtenerCancionesParaLibro } from "../persistencia/flujoAlbum";
import {
  generarMarkdown,
  generarMarkdownAlbum,
  generarTextoPlano,
  generarTextoPlanoAlbum,
  obtenerOcurrenciasResueltas,
  type OpcionesExportacion,
} from "../util/exportarCancion";
import { mostrarToast } from "./toast";
import { ejecutarExportarCali } from "./accionCali";
import {
  INFO_ESTILO_LIBRO,
  INFO_EXPORTAR_CALI,
  INFO_EXPORTAR_CABECERA,
  INFO_EXPORTAR_NOMBRES_SECCION,
  INFO_LIBRO_ALBUM,
  INFO_LIBRO_CANCION,
  INFO_RIMAS_INTERNAS_ESTUDIO,
  INFO_PORTADA_LIBRO,
  INFO_TEMA_TIPOGRAFICO,
} from "../textosInfo";

/** Ctrl+Shift+E (o desde Ctrl+Shift+P): las TRES salidas de la app, cada
 * una en su bloque rotulado -- archivo de texto (.md/.txt) de esta cancion,
 * libro PDF, y datos .cali del album para otro programa. Comparten panel
 * porque comparten la pregunta ("como saco esto de aca"), pero no comparten
 * un solo ajuste: por eso los rotulos.
 *
 * El texto sale de la cancion con estructura resuelta, repeticiones
 * expandidas y no resueltas omitidas (misma base que el boton de copiar,
 * ver util/exportarCancion.ts). El estilo de encabezado configurable de la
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

  // "Exportar" a secas, no "Exportar canción": el panel tambien genera el
  // libro del ALBUM completo, asi que el titulo viejo nombraba solo la
  // mitad de lo que hace.
  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Exportar  ·  Ctrl+Shift+E";

  /** Encabezado de bloque: el panel son DOS flujos independientes (archivo
   * de texto y libro PDF) y cada ajuste solo afecta a uno de los dos. Sin
   * estos rotulos, cambiar "Incluir nombres de sección" y despues exportar
   * un PDF no hacia nada, en silencio. */
  function crearRotuloBloque(texto: string, aclaracion: string): HTMLElement {
    const bloque = document.createElement("div");
    bloque.className = "rotulo-bloque-exportar";

    const nombre = document.createElement("div");
    nombre.className = "rotulo-bloque-exportar-nombre";
    nombre.textContent = texto;

    const nota = document.createElement("div");
    nota.className = "nota-configuracion";
    nota.textContent = aclaracion;

    bloque.append(nombre, nota);
    return bloque;
  }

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

  async function exportar(formato: "md" | "txt", alcance: "cancion" | "album" = "cancion"): Promise<void> {
    const { proyecto, album } = estadoApp.obtener();
    let contenido: string;
    let nombreBase: string;
    if (alcance === "album") {
      const nombreAlbum = album?.nombre ?? "Álbum";
      const canciones = await obtenerCancionesParaLibro();
      contenido =
        formato === "md"
          ? generarMarkdownAlbum(nombreAlbum, canciones, nombreArtista, opciones)
          : generarTextoPlanoAlbum(nombreAlbum, canciones, nombreArtista, opciones);
      nombreBase = sanearNombreArchivo(nombreAlbum);
    } else {
      contenido =
        formato === "md" ? generarMarkdown(proyecto, nombreArtista, opciones) : generarTextoPlano(proyecto, nombreArtista, opciones);
      nombreBase = sanearNombreArchivo(proyecto.titulo);
    }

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

  const accionesAlbum = document.createElement("div");
  accionesAlbum.className = "acciones-exportar";

  const botonMarkdownAlbum = document.createElement("button");
  botonMarkdownAlbum.type = "button";
  botonMarkdownAlbum.className = "boton-primario";
  botonMarkdownAlbum.textContent = "Álbum completo (.md)";
  botonMarkdownAlbum.addEventListener("click", () => void exportar("md", "album"));

  const botonTextoAlbum = document.createElement("button");
  botonTextoAlbum.type = "button";
  botonTextoAlbum.className = "boton-secundario";
  botonTextoAlbum.textContent = "Álbum completo (.txt)";
  botonTextoAlbum.addEventListener("click", () => void exportar("txt", "album"));

  accionesAlbum.append(botonTextoAlbum, botonMarkdownAlbum);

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

  // --- Portada: artista y año ----------------------------------------------
  //
  // Viven aca y no en Configuración porque es aca donde se los necesita:
  // antes estaban al final de una lista con scroll, en otro panel, y quien
  // exportaba un libro los buscaba en este y no los encontraba. Se siguen
  // guardando en la config (actualizarConfigApp), asi que el valor persiste
  // entre exportaciones -- solo cambio donde se editan.

  const grupoPortada = document.createElement("div");
  grupoPortada.className = "grupo-configuracion";
  grupoPortada.dataset.info = INFO_PORTADA_LIBRO;

  const etiquetaPortada = document.createElement("div");
  etiquetaPortada.className = "etiqueta-configuracion";
  etiquetaPortada.textContent = "Portada: artista y año";

  const filaPortada = document.createElement("div");
  filaPortada.className = "fila-configuracion";

  const inputArtista = document.createElement("input");
  inputArtista.className = "input-dialogo";
  inputArtista.placeholder = "Tu nombre o el de la banda";
  inputArtista.spellcheck = false;
  inputArtista.addEventListener("change", () => {
    nombreArtista = inputArtista.value.trim();
    void actualizarConfigApp({ nombreArtista });
  });

  const inputAnio = document.createElement("input");
  inputAnio.className = "input-dialogo input-anio";
  inputAnio.type = "number";
  inputAnio.step = "1";
  inputAnio.addEventListener("change", () => {
    const valor = Math.trunc(Number(inputAnio.value));
    const anio = Number.isFinite(valor) && valor > 0 ? valor : new Date().getFullYear();
    inputAnio.value = String(anio);
    void actualizarConfigApp({ anioPortada: anio });
  });

  const notaPortada = document.createElement("div");
  notaPortada.className = "nota-configuracion";
  notaPortada.textContent =
    "Van en la portada del libro del álbum. El artista se usa además como cabecera del archivo de texto, si la activaste arriba.";

  filaPortada.append(inputArtista, inputAnio);
  grupoPortada.append(etiquetaPortada, filaPortada, notaPortada);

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

  // --- Para otros programas: los datos .cali -------------------------------
  //
  // El tercer flujo, y el unico que no produce algo para leer. Vivia solo en
  // la paleta de comandos: quien no sabia que existia no lo encontraba
  // nunca, y quien lo encontraba no tenia como saber que era. Aca al menos
  // esta donde uno va a buscar una salida, con su alcance dicho y su
  // explicacion en el panel de informacion.
  //
  // Sin ajustes propios a proposito: el .cali no tiene nada que configurar
  // -- es el album entero o nada.

  const accionesCali = document.createElement("div");
  accionesCali.className = "acciones-exportar";

  const botonCali = document.createElement("button");
  botonCali.type = "button";
  botonCali.className = "boton-secundario";
  botonCali.textContent = "Exportar datos (.cali)";
  botonCali.dataset.info = INFO_EXPORTAR_CALI;
  botonCali.addEventListener("click", () => {
    void (async () => {
      if (await ejecutarExportarCali()) estadoApp.cerrarOverlay();
    })();
  });

  accionesCali.append(botonCali);

  // Tres bloques, cada uno con SUS ajustes y su accion al final. El orden
  // importa: antes las acciones de texto partian el panel por la mitad y la
  // lectura de arriba abajo se cortaba sin aviso.
  panel.append(
    titulo,
    crearRotuloBloque("Archivo de texto", "Esta canción o el álbum entero, tal como se ven en la vista Canción."),
    grupoNombres,
    grupoCabecera,
    acciones,
    accionesAlbum,
    crearRotuloBloque("Libro PDF", "Compaginado en A5, listo para imprimir."),
    grupoEstiloLibro,
    grupoTemaTipografico,
    grupoRimasInternas,
    grupoPortada,
    accionesLibro,
    crearRotuloBloque("Para otros programas", "Todo el álbum en JSON, para que otro software lea el análisis. No es para leerlo vos."),
    accionesCali
  );
  capa.append(panel);
  raiz.append(capa);

  void (async () => {
    const config = await leerConfigApp();
    nombreArtista = config.nombreArtista;
    inputArtista.value = config.nombreArtista;
    inputAnio.value = String(config.anioPortada);
  })();

  requestAnimationFrame(() => capa.focus());

  return { destruir: () => {} };
}
