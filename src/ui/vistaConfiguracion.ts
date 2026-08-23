import { estadoApp } from "../estado/estadoApp";
import { aplicarFuenteEditor } from "../editor/base";
import type { AlcanceRima, EstiloEncabezadoCancion, ModoConteo, PaletaRima, SubmodoRimasInternas } from "../estado/modelo";
import * as archivos from "../persistencia/archivos";
import { actualizarConfigApp, leerConfigApp, obtenerCarpetaRaiz, type FuenteEditor } from "../persistencia/configApp";
import {
  INFO_ALCANCE_RIMA,
  INFO_ANIO_PORTADA,
  INFO_DISTINGUIR_POR_FORMA,
  INFO_ESTILO_ENCABEZADO_CANCION,
  INFO_MODO_CONTEO,
  INFO_PALETA_RIMA,
  INFO_SUBMODO_RIMAS_INTERNAS,
} from "../textosInfo";

/** Ctrl+, o desde la paleta: panel unico de configuracion (carpeta raiz de
 * albumes, fuente del editor). Independiente de cualquier album -- se
 * guarda en el app config dir, no en un .verso. */
export function crearVistaConfiguracion(raiz: HTMLElement): { destruir(): void } {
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
  panel.className = "panel-overlay panel-configuracion";

  const titulo = document.createElement("div");
  titulo.className = "titulo-overlay";
  titulo.textContent = "Configuración";

  // --- Carpeta raiz de albumes ------------------------------------------

  const grupoCarpeta = document.createElement("div");
  grupoCarpeta.className = "grupo-configuracion";

  const etiquetaCarpeta = document.createElement("div");
  etiquetaCarpeta.className = "etiqueta-configuracion";
  etiquetaCarpeta.textContent = "Carpeta raíz de álbumes";

  const filaCarpeta = document.createElement("div");
  filaCarpeta.className = "fila-configuracion";

  const valorCarpeta = document.createElement("div");
  valorCarpeta.className = "valor-configuracion";
  valorCarpeta.textContent = "Cargando…";

  const botonCambiarCarpeta = document.createElement("button");
  botonCambiarCarpeta.type = "button";
  botonCambiarCarpeta.className = "boton-secundario";
  botonCambiarCarpeta.textContent = "Cambiar…";
  botonCambiarCarpeta.addEventListener("click", () => {
    void (async () => {
      const nueva = await archivos.elegirCarpeta();
      if (!nueva) return;
      await actualizarConfigApp({ carpetaRaizAlbumes: nueva });
      valorCarpeta.textContent = nueva;
    })();
  });

  filaCarpeta.append(valorCarpeta, botonCambiarCarpeta);
  grupoCarpeta.append(etiquetaCarpeta, filaCarpeta);

  const notaCarpeta = document.createElement("div");
  notaCarpeta.className = "nota-configuracion";
  notaCarpeta.textContent = "Los álbumes ya abiertos no se mueven: esto solo afecta a los álbumes nuevos.";
  grupoCarpeta.append(notaCarpeta);

  // --- Fuente del editor --------------------------------------------------

  const grupoFuente = document.createElement("div");
  grupoFuente.className = "grupo-configuracion";

  const etiquetaFuente = document.createElement("div");
  etiquetaFuente.className = "etiqueta-configuracion";
  etiquetaFuente.textContent = "Fuente del editor";

  const filaFuente = document.createElement("div");
  filaFuente.className = "fila-configuracion";

  function crearOpcionFuente(valor: FuenteEditor, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      aplicarFuenteEditor(valor);
      actualizarBotonesFuente(valor);
      void actualizarConfigApp({ fuenteEditor: valor });
    });
    return boton;
  }

  const botonMono = crearOpcionFuente("monoespaciada", "Monoespaciada");
  const botonProporcional = crearOpcionFuente("proporcional", "Proporcional");

  function actualizarBotonesFuente(actual: FuenteEditor): void {
    botonMono.classList.toggle("activo", actual === "monoespaciada");
    botonProporcional.classList.toggle("activo", actual === "proporcional");
  }

  filaFuente.append(botonMono, botonProporcional);
  grupoFuente.append(etiquetaFuente, filaFuente);

  // --- Estilo de encabezados en vista Cancion ------------------------------

  const grupoEncabezado = document.createElement("div");
  grupoEncabezado.className = "grupo-configuracion";
  grupoEncabezado.dataset.info = INFO_ESTILO_ENCABEZADO_CANCION;

  const etiquetaEncabezado = document.createElement("div");
  etiquetaEncabezado.className = "etiqueta-configuracion";
  etiquetaEncabezado.textContent = "Estilo de encabezados en vista Canción";

  const filaEncabezado = document.createElement("div");
  filaEncabezado.className = "fila-configuracion";

  function crearOpcionEncabezado(valor: EstiloEncabezadoCancion, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerEstiloEncabezadoCancion(valor);
      actualizarBotonesEncabezado(valor);
      void actualizarConfigApp({ estiloEncabezadoCancion: valor });
    });
    return boton;
  }

  const botonEncabezadoNumeral = crearOpcionEncabezado("numeral", "# Nombre");
  const botonEncabezadoCorchete = crearOpcionEncabezado("corchete", "[Nombre]");

  function actualizarBotonesEncabezado(actual: EstiloEncabezadoCancion): void {
    botonEncabezadoNumeral.classList.toggle("activo", actual === "numeral");
    botonEncabezadoCorchete.classList.toggle("activo", actual === "corchete");
  }

  filaEncabezado.append(botonEncabezadoNumeral, botonEncabezadoCorchete);
  grupoEncabezado.append(etiquetaEncabezado, filaEncabezado);

  const notaEncabezado = document.createElement("div");
  notaEncabezado.className = "nota-configuracion";
  notaEncabezado.textContent = "Afecta el render de la vista Canción y todo lo que copies o exportes desde ahí.";
  grupoEncabezado.append(notaEncabezado);

  // --- Alcance del analisis de rima ----------------------------------------

  const grupoRima = document.createElement("div");
  grupoRima.className = "grupo-configuracion";
  grupoRima.dataset.info = INFO_ALCANCE_RIMA;

  const etiquetaRima = document.createElement("div");
  etiquetaRima.className = "etiqueta-configuracion";
  etiquetaRima.textContent = "Alcance del análisis de rima";

  const filaRima = document.createElement("div");
  filaRima.className = "fila-configuracion";

  function crearOpcionAlcance(valor: AlcanceRima, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerAlcanceRima(valor);
      actualizarBotonesAlcance(valor);
      void actualizarConfigApp({ alcanceRima: valor });
    });
    return boton;
  }

  const botonPorSeccion = crearOpcionAlcance("seccion", "Por sección");
  const botonCancionCompleta = crearOpcionAlcance("cancion", "Canción completa");

  function actualizarBotonesAlcance(actual: AlcanceRima): void {
    botonPorSeccion.classList.toggle("activo", actual === "seccion");
    botonCancionCompleta.classList.toggle("activo", actual === "cancion");
  }

  filaRima.append(botonPorSeccion, botonCancionCompleta);
  grupoRima.append(etiquetaRima, filaRima);

  const notaRima = document.createElement("div");
  notaRima.className = "nota-configuracion";
  notaRima.textContent = "Solo afecta a la vista Canción: en la vista Sección siempre se analiza esa sección sola.";
  grupoRima.append(notaRima);

  // --- Submodo del modo Internas (experimental) ----------------------------

  const grupoInternas = document.createElement("div");
  grupoInternas.className = "grupo-configuracion";
  grupoInternas.dataset.info = INFO_SUBMODO_RIMAS_INTERNAS;

  const etiquetaInternas = document.createElement("div");
  etiquetaInternas.className = "etiqueta-configuracion";
  etiquetaInternas.textContent = "Rimas internas (experimental)";

  const filaInternas = document.createElement("div");
  filaInternas.className = "fila-configuracion";

  function crearOpcionInternas(valor: SubmodoRimasInternas, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerSubmodoRimasInternas(valor);
      actualizarBotonesInternas(valor);
      void actualizarConfigApp({ submodoRimasInternas: valor });
    });
    return boton;
  }

  const botonInternasConsonante = crearOpcionInternas("consonante", "Consonante");
  const botonInternasAsonante = crearOpcionInternas("asonante", "Asonante");
  const botonInternasAmbas = crearOpcionInternas("ambas", "Ambas");

  function actualizarBotonesInternas(actual: SubmodoRimasInternas): void {
    botonInternasConsonante.classList.toggle("activo", actual === "consonante");
    botonInternasAsonante.classList.toggle("activo", actual === "asonante");
    botonInternasAmbas.classList.toggle("activo", actual === "ambas");
  }

  filaInternas.append(botonInternasConsonante, botonInternasAsonante, botonInternasAmbas);
  grupoInternas.append(etiquetaInternas, filaInternas);

  const notaInternas = document.createElement("div");
  notaInternas.className = "nota-configuracion";
  notaInternas.textContent =
    "Qué tipo de coincidencia usa el modo Internas del resaltado de rimas (Ctrl+R). \"Ambas\" pinta la consonante en color pleno y la asonante más tenue.";
  grupoInternas.append(notaInternas);

  // --- Paleta de rimas -------------------------------------------------------

  const grupoPaleta = document.createElement("div");
  grupoPaleta.className = "grupo-configuracion";
  grupoPaleta.dataset.info = INFO_PALETA_RIMA;

  const etiquetaPaleta = document.createElement("div");
  etiquetaPaleta.className = "etiqueta-configuracion";
  etiquetaPaleta.textContent = "Paleta de rimas";

  const filaPaleta = document.createElement("div");
  filaPaleta.className = "fila-configuracion";

  function crearOpcionPaleta(valor: PaletaRima, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerPaletaRima(valor);
      actualizarBotonesPaleta(valor);
      void actualizarConfigApp({ paletaRima: valor });
    });
    return boton;
  }

  const botonPaletaEstandar = crearOpcionPaleta("estandar", "Estándar");
  const botonPaletaAccesible = crearOpcionPaleta("accesible", "Accesible");

  function actualizarBotonesPaleta(actual: PaletaRima): void {
    botonPaletaEstandar.classList.toggle("activo", actual === "estandar");
    botonPaletaAccesible.classList.toggle("activo", actual === "accesible");
  }

  filaPaleta.append(botonPaletaEstandar, botonPaletaAccesible);
  grupoPaleta.append(etiquetaPaleta, filaPaleta);

  const notaPaleta = document.createElement("div");
  notaPaleta.className = "nota-configuracion";
  notaPaleta.textContent = "\"Accesible\" usa la paleta Okabe-Ito, pensada para daltonismo. Aplica a los 4 modos de rima.";
  grupoPaleta.append(notaPaleta);

  // --- Distinguir grupos tambien por forma -----------------------------------

  const grupoForma = document.createElement("div");
  grupoForma.className = "grupo-configuracion";
  grupoForma.dataset.info = INFO_DISTINGUIR_POR_FORMA;

  const etiquetaForma = document.createElement("div");
  etiquetaForma.className = "etiqueta-configuracion";
  etiquetaForma.textContent = "Distinguir grupos también por forma";

  const filaForma = document.createElement("div");
  filaForma.className = "fila-configuracion";

  function crearOpcionForma(valor: boolean, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerDistinguirGruposPorForma(valor);
      actualizarBotonesForma(valor);
      void actualizarConfigApp({ distinguirGruposPorForma: valor });
    });
    return boton;
  }

  const botonFormaDesactivada = crearOpcionForma(false, "Desactivado");
  const botonFormaActivada = crearOpcionForma(true, "Activado");

  function actualizarBotonesForma(actual: boolean): void {
    botonFormaDesactivada.classList.toggle("activo", !actual);
    botonFormaActivada.classList.toggle("activo", actual);
  }

  filaForma.append(botonFormaDesactivada, botonFormaActivada);
  grupoForma.append(etiquetaForma, filaForma);

  const notaForma = document.createElement("div");
  notaForma.className = "nota-configuracion";
  notaForma.textContent =
    "Suma un subrayado con estilo propio (sólido, punteado, discontinuo, doble, ondulado) a cada grupo de rima, además del color. Independiente de la paleta elegida.";
  grupoForma.append(notaForma);

  // --- Modo de conteo -------------------------------------------------------

  const grupoConteo = document.createElement("div");
  grupoConteo.className = "grupo-configuracion";
  grupoConteo.dataset.info = INFO_MODO_CONTEO;

  const etiquetaConteo = document.createElement("div");
  etiquetaConteo.className = "etiqueta-configuracion";
  etiquetaConteo.textContent = "Modo de conteo";

  const filaConteo = document.createElement("div");
  filaConteo.className = "fila-configuracion";

  function crearOpcionConteo(valor: ModoConteo, etiqueta: string): HTMLButtonElement {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "opcion-conflicto";
    boton.textContent = etiqueta;
    boton.addEventListener("click", () => {
      estadoApp.establecerModoConteo(valor);
      actualizarBotonesConteo(valor);
      void actualizarConfigApp({ modoConteo: valor });
    });
    return boton;
  }

  const botonMetrico = crearOpcionConteo("metrico", "Métrico");
  const botonSilabico = crearOpcionConteo("silabico", "Silábico");

  function actualizarBotonesConteo(actual: ModoConteo): void {
    botonMetrico.classList.toggle("activo", actual === "metrico");
    botonSilabico.classList.toggle("activo", actual === "silabico");
  }

  filaConteo.append(botonMetrico, botonSilabico);
  grupoConteo.append(etiquetaConteo, filaConteo);

  const notaConteo = document.createElement("div");
  notaConteo.className = "nota-configuracion";
  notaConteo.textContent = "Métrico aplica la ley del acento final (+1 aguda, -1 esdrújula); silábico cuenta sin ese ajuste.";
  grupoConteo.append(notaConteo);

  // --- Nombre del artista --------------------------------------------------

  const grupoArtista = document.createElement("div");
  grupoArtista.className = "grupo-configuracion";

  const etiquetaArtista = document.createElement("div");
  etiquetaArtista.className = "etiqueta-configuracion";
  etiquetaArtista.textContent = "Nombre del artista";

  const inputArtista = document.createElement("input");
  inputArtista.className = "input-dialogo";
  inputArtista.placeholder = "Tu nombre o el de la banda";
  inputArtista.spellcheck = false;
  inputArtista.addEventListener("change", () => {
    void actualizarConfigApp({ nombreArtista: inputArtista.value.trim() });
  });

  const notaArtista = document.createElement("div");
  notaArtista.className = "nota-configuracion";
  notaArtista.textContent = "Se usa como cabecera opcional al exportar (Ctrl+Shift+E).";

  grupoArtista.append(etiquetaArtista, inputArtista, notaArtista);

  // --- Año (portada del libro-PDF) ------------------------------------------

  const grupoAnio = document.createElement("div");
  grupoAnio.className = "grupo-configuracion";
  grupoAnio.dataset.info = INFO_ANIO_PORTADA;

  const etiquetaAnio = document.createElement("div");
  etiquetaAnio.className = "etiqueta-configuracion";
  etiquetaAnio.textContent = "Año";

  const inputAnio = document.createElement("input");
  inputAnio.className = "input-dialogo";
  inputAnio.type = "number";
  inputAnio.step = "1";
  inputAnio.addEventListener("change", () => {
    const valor = Math.trunc(Number(inputAnio.value));
    const anio = Number.isFinite(valor) && valor > 0 ? valor : new Date().getFullYear();
    inputAnio.value = String(anio);
    void actualizarConfigApp({ anioPortada: anio });
  });

  const notaAnio = document.createElement("div");
  notaAnio.className = "nota-configuracion";
  notaAnio.textContent = "Se muestra en la portada del libro-PDF (Ctrl+Shift+E). El año actual por defecto.";

  grupoAnio.append(etiquetaAnio, inputAnio, notaAnio);

  panel.append(
    titulo,
    grupoCarpeta,
    grupoFuente,
    grupoEncabezado,
    grupoRima,
    grupoInternas,
    grupoPaleta,
    grupoForma,
    grupoConteo,
    grupoArtista,
    grupoAnio
  );
  capa.append(panel);
  raiz.append(capa);

  void (async () => {
    const config = await leerConfigApp();
    valorCarpeta.textContent = await obtenerCarpetaRaiz(config);
    actualizarBotonesFuente(config.fuenteEditor);
    actualizarBotonesEncabezado(config.estiloEncabezadoCancion);
    actualizarBotonesAlcance(config.alcanceRima);
    actualizarBotonesInternas(config.submodoRimasInternas);
    actualizarBotonesPaleta(config.paletaRima);
    actualizarBotonesForma(config.distinguirGruposPorForma);
    actualizarBotonesConteo(config.modoConteo);
    inputArtista.value = config.nombreArtista;
    inputAnio.value = String(config.anioPortada);
  })();

  requestAnimationFrame(() => capa.focus());

  return { destruir: () => {} };
}
