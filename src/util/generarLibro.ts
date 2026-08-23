/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * Generador puro del HTML "de imprenta" para el libro-PDF (álbum completo o
 * una sola canción): portada, índice con número de página real, y cada
 * canción abriendo en página nueva -- estructura resuelta, repeticiones
 * expandidas, no resueltas omitidas (misma fuente que util/exportarCancion.ts).
 *
 * Tres estilos: "cancionero" (nombres de sección visibles) y "poemario"
 * (solo el espaciado) comparten el mismo render editorial (serif, centrado,
 * de lectura); "estudio" es un documento de trabajo aparte -- mono
 * embebida, todo a la izquierda, ficha técnica y rimas marcadas por forma
 * -- ver util/edicionEstudio.ts para todo el análisis fonético/métrico que
 * lo alimenta. Los tres reutilizan los mismos nombres de clase para lo que
 * SCRIPT_NUMERACION (exportarLibroPdf.ts) necesita encontrar
 * (.cancion/.titulo-cancion/.portada/.indice/.fila-indice (y sus hijas)/.pie-pagina/
 * .marcador-cancion/[data-toc-target]) -- "estudio" superpone su propio
 * CSS sobre esos mismos elementos en vez de duplicar la estructura.
 *
 * El HTML es completamente autónomo (CSS embebido, incluida la tipografía
 * de "estudio" como base64 -- ver FUENTE_MONO_REGULAR/BOLD. Paged.js se
 * embebe aparte, en el paso de impresión -- ver
 * persistencia/exportarLibroPdf.ts, que lo inyecta para no duplicar ~500KB
 * en cada test unitario de este archivo). La paginación real (page-break,
 * huérfanas/viudas, sangría colgante) la resuelve el CSS de imprenta más
 * Paged.js en el navegador -- ver ese CSS más abajo. La numeración de
 * página del pie y del índice se completa en un segundo paso, en JS,
 * DESPUES de que Paged.js termina de paginar (ver `SCRIPT_NUMERACION` en
 * persistencia/exportarLibroPdf.ts): este modulo solo deja marcado dónde
 * va cada número.
 */
import type { OcurrenciaSeccion } from "../editor/rutasCancion";
import type { AlcanceRima, ModoConteo } from "../estado/modelo";
import { analizarVerso } from "../motor/silabeo";
import { calcularConteoMostrado } from "../editor/formatoConteo";
import {
  asignarEstilosRima,
  calcularGruposRimaFinal,
  fichaTecnica,
  mapaMarcasFinales,
  mapaPalabrasInternas,
  marcarLinea,
  type GruposRimaFinal,
  type RangoMarcado,
} from "./edicionEstudio";
import fuenteMonoRegularB64 from "../assets/fuentes/courier-prime-regular.woff2.b64.txt?raw";
import fuenteMonoBoldB64 from "../assets/fuentes/courier-prime-bold.woff2.b64.txt?raw";
import fuenteEbGaramond400B64 from "../assets/fuentes/eb-garamond-400.woff2.b64.txt?raw";
import fuenteCrimsonPro400B64 from "../assets/fuentes/crimson-pro-400.woff2.b64.txt?raw";
import fuenteCrimsonPro500B64 from "../assets/fuentes/crimson-pro-500.woff2.b64.txt?raw";
import fuenteCrimsonPro400ItalicaB64 from "../assets/fuentes/crimson-pro-400-italic.woff2.b64.txt?raw";
import fuenteCormorant300B64 from "../assets/fuentes/cormorant-garamond-300.woff2.b64.txt?raw";

export type EstiloLibro = "cancionero" | "poemario" | "estudio";

/** Tema tipográfico de cancionero/poemario -- "clasica" (EB Garamond) es
 * el tema POR DEFECTO (ganó la comparación impresa de las tres); "serena"
 * (Crimson Pro) y "contemporanea" (Cormorant Garamond + Crimson Pro) quedan
 * como opciones en el panel de exportación. Las tres con fuentes OFL
 * embebidas en base64 -- nunca caen a una fuente del sistema (ver
 * cssTemaTipografico). Ignorado en "estudio", que tiene su propia
 * tipografía (Courier Prime) fija y no se toca -- ver
 * CSS_IMPRENTA_ESTUDIO. */
export type TemaTipografico = "clasica" | "serena" | "contemporanea";

export interface CancionParaLibro {
  titulo: string;
  ocurrencias: OcurrenciaSeccion[];
}

export interface PortadaLibro {
  tituloAlbum: string;
  /** Vacío (o solo espacios) omite la línea, igual que en la exportación de
   * archivo -- ver util/exportarCancion.ts. */
  autor: string;
  anio: number;
}

export interface OpcionesEstudio {
  modoConteo: ModoConteo;
  /** "Incluir rimas internas": subrayado fino gris además de las rimas
   * finales, ver util/edicionEstudio.ts#mapaPalabrasInternas. Off por
   * defecto. */
  incluirRimasInternas: boolean;
  /** Mismo alcance configurado para el resaltado en vivo: "seccion"
   * agrupa las rimas FINALES aparte por cada aparición de sección (nunca
   * cruzando de una a otra); "cancion" las agrupa a lo largo de toda la
   * canción. Las rimas INTERNAS, en cambio, son SIEMPRE por ocurrencia
   * aislada sin importar este valor -- no tienen alcance "canción
   * completa" ni en vivo (ver motor/rimas.ts#rimasInternas), y agruparlas
   * así sería puro ruido. */
  alcanceRima: AlcanceRima;
}

export interface OpcionesLibro {
  estilo: EstiloLibro;
  /** null: sin portada ni índice -- usado para "PDF (esta canción)". */
  portada: PortadaLibro | null;
  /** Requerido cuando estilo === "estudio"; ignorado en los otros dos. */
  estudio?: OpcionesEstudio;
  /** Solo cancionero/poemario -- ver TemaTipografico. `undefined` usa el
   * tema por defecto ("clasica"). Ignorado en "estudio". */
  temaTipografico?: TemaTipografico;
}

export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** id estable y valido como atributo HTML a partir del indice de la
 * cancion dentro del libro (no depende del titulo, que puede repetirse o
 * traer caracteres invalidos). */
function idCancion(indice: number): string {
  return `verso-cancion-${indice}`;
}

function renderPortada(portada: PortadaLibro): string {
  const lineaAutor = portada.autor.trim().length > 0 ? `<div class="autor-album">${escaparHtml(portada.autor.trim())}</div>` : "";
  return `<section class="portada">
    <h1 class="titulo-album">${escaparHtml(portada.tituloAlbum)}</h1>
    ${lineaAutor}
    <div class="anio-album">${portada.anio}</div>
  </section>`;
}

function renderIndice(canciones: CancionParaLibro[]): string {
  const filas = canciones
    .map(
      (cancion, indice) =>
        `<div class="fila-indice" data-toc-target="${idCancion(indice)}"><span class="fila-indice-nombre">${escaparHtml(cancion.titulo)}</span><span class="fila-indice-relleno"></span><span class="fila-indice-num"></span></div>`
    )
    .join("\n");
  return `<section class="indice">
    <h1>Índice</h1>
    ${filas}
  </section>`;
}

function renderCancion(cancion: CancionParaLibro, indice: number, estilo: EstiloLibro): string {
  const secciones = cancion.ocurrencias
    .map((oc) => {
      const nombre = estilo === "cancionero" ? `<div class="nombre-seccion">${escaparHtml(oc.nombreSeccion)}</div>` : "";
      const lineas = oc.texto
        .split("\n")
        .map((linea) => `<p class="verso">${escaparHtml(linea)}</p>`)
        .join("\n");
      return `<div class="seccion-cancion">${nombre}${lineas}</div>`;
    })
    .join("\n");

  return `<section class="cancion">
    <h1 class="titulo-cancion"><span id="${idCancion(indice)}" class="marcador-cancion"></span>${escaparHtml(cancion.titulo)}</h1>
    <div class="cuerpo-cancion">
      ${secciones}
    </div>
  </section>`;
}

/** Edición de estudio: cada línea trae, además de su marcado de rima, el
 * conteo de sílabas flotado a la derecha -- puesto al FINAL del texto de
 * la línea (no en un contenedor aparte) para que, si el verso se quiebra
 * en varias líneas visuales por sangría colgante, el número quede en la
 * ÚLTIMA de ellas (donde el flotante encuentra lugar), nunca en la
 * primera. Líneas en blanco (separadores entre estrofas) no llevan
 * número. */
function renderVersoEstudio(linea: string, marcaFinal: RangoMarcado | undefined, marcasInternas: RangoMarcado[], modoConteo: ModoConteo): string {
  const textoMarcado = marcarLinea(linea, marcaFinal, marcasInternas);
  if (linea.trim().length === 0) return `<p class="verso">${textoMarcado}</p>`;
  const conteo = calcularConteoMostrado(analizarVerso(linea), modoConteo);
  return `<p class="verso">${textoMarcado}<span class="conteo-silabas-estudio">${conteo}</span></p>`;
}

/** Rimas FINALES según el alcance configurado (mismo que el resaltado en
 * vivo): "cancion" las agrupa una sola vez a lo largo de toda la canción
 * (índices de línea GLOBALES); "seccion" las agrupa aparte por cada
 * ocurrencia -- nunca cruzando de una a otra, ni siquiera entre dos
 * apariciones de la MISMA sección repetida -- con el índice de estilo
 * CONTINUANDO de una ocurrencia a la siguiente (nunca reiniciando a 0)
 * para que dos grupos de secciones distintas no reciclen el mismo
 * color/forma por casualidad. Devuelve las marcas ya en índice de línea
 * GLOBAL (relativo a `lineasPorOcurrencia.flat()`) para que el render, más
 * abajo, las lea igual sin importar el alcance -- y los grupos "en bruto"
 * (uno por ocurrencia) para que la ficha técnica los pueda describir
 * todos juntos. */
function calcularRimasFinalesSegunAlcance(
  lineasPorOcurrencia: readonly string[][],
  alcance: AlcanceRima
): { marcasGlobales: Map<number, RangoMarcado>; gruposParaFicha: GruposRimaFinal[] } {
  if (alcance === "cancion") {
    const todasLasLineas = lineasPorOcurrencia.flat();
    const grupos = calcularGruposRimaFinal(todasLasLineas);
    const impresa = asignarEstilosRima(grupos);
    return { marcasGlobales: mapaMarcasFinales(todasLasLineas, impresa), gruposParaFicha: [grupos] };
  }

  const marcasGlobales = new Map<number, RangoMarcado>();
  const gruposParaFicha: GruposRimaFinal[] = [];
  let indiceEstiloSiguiente = 0;
  let cursor = 0;
  for (const lineasOc of lineasPorOcurrencia) {
    const grupos = calcularGruposRimaFinal(lineasOc);
    const impresa = asignarEstilosRima(grupos, indiceEstiloSiguiente);
    indiceEstiloSiguiente += impresa.length;
    for (const [indiceLocal, marca] of mapaMarcasFinales(lineasOc, impresa)) marcasGlobales.set(cursor + indiceLocal, marca);
    gruposParaFicha.push(grupos);
    cursor += lineasOc.length;
  }
  return { marcasGlobales, gruposParaFicha };
}

function renderCancionEstudio(cancion: CancionParaLibro, indice: number, opciones: OpcionesEstudio): string {
  const lineasPorOcurrencia = cancion.ocurrencias.map((oc) => oc.texto.split("\n"));
  const todasLasLineas = lineasPorOcurrencia.flat();

  const { marcasGlobales: marcasFinales, gruposParaFicha } = calcularRimasFinalesSegunAlcance(lineasPorOcurrencia, opciones.alcanceRima);
  const gruposCombinadosFicha: GruposRimaFinal = {
    consonante: gruposParaFicha.flatMap((g) => g.consonante),
    asonante: gruposParaFicha.flatMap((g) => g.asonante),
  };
  const ficha = fichaTecnica(todasLasLineas, gruposCombinadosFicha, { modoConteo: opciones.modoConteo });

  let cursorGlobal = 0;
  const secciones = cancion.ocurrencias
    .map((oc, indiceOc) => {
      const lineasOc = lineasPorOcurrencia[indiceOc];
      // Rimas internas: SIEMPRE por ocurrencia aislada, sin importar
      // opciones.alcanceRima -- nunca tienen alcance "canción completa",
      // ni en vivo (ver motor/rimas.ts#rimasInternas).
      const internasOc = opciones.incluirRimasInternas ? mapaPalabrasInternas(lineasOc) : new Map<number, RangoMarcado[]>();

      const nombre = `<div class="nombre-seccion">${escaparHtml(oc.nombreSeccion)}</div>`;
      const lineasHtml = lineasOc
        .map((linea, indiceLocal) => {
          const marcaFinal = marcasFinales.get(cursorGlobal + indiceLocal);
          const marcasInternasLinea = internasOc.get(indiceLocal) ?? [];
          return renderVersoEstudio(linea, marcaFinal, marcasInternasLinea, opciones.modoConteo);
        })
        .join("\n");
      cursorGlobal += lineasOc.length;

      return `<div class="seccion-cancion">${nombre}${lineasHtml}</div>`;
    })
    .join("\n");

  return `<section class="cancion">
    <h1 class="titulo-cancion"><span id="${idCancion(indice)}" class="marcador-cancion"></span>${escaparHtml(cancion.titulo)}</h1>
    <div class="ficha-tecnica">${escaparHtml(ficha)}</div>
    <div class="cuerpo-cancion">
      ${secciones}
    </div>
  </section>`;
}

const CSS_IMPRENTA = `
  @page {
    size: 148mm 210mm;
    margin: 22mm 18mm;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    /* Último recurso técnico -- cancionero/poemario siempre pisa esto con
       su tema tipográfico (fuente embebida, ver cssTemaTipografico), y
       estudio con la suya (Courier Prime, ver CSS_IMPRENTA_ESTUDIO); esta
       regla nunca debería ganar en la práctica. */
    font-family: serif;
    font-size: 11pt;
    line-height: 1.6;
    color: #1a1a1a;
  }

  .portada {
    break-after: page;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .portada .titulo-album {
    font-size: 25pt;
    font-weight: normal;
    letter-spacing: 0.02em;
    margin: 0 0 3em;
  }
  .portada .autor-album {
    font-size: 13pt;
    margin: 0 0 0.6em;
  }
  .portada .anio-album {
    font-size: 10pt;
    color: #777;
  }

  .indice {
    break-after: page;
  }
  .indice h1 {
    font-size: 13pt;
    font-weight: normal;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin: 0 0 2em;
  }
  .fila-indice {
    display: flex;
    align-items: baseline;
    gap: 0.4em;
    font-size: 10.5pt;
    padding: 0.35em 0;
    border-bottom: 1px dotted #ccc;
  }
  .fila-indice-nombre { white-space: nowrap; }
  .fila-indice-relleno { flex: 1; }
  .fila-indice-num { color: #666; }

  .cancion {
    break-before: page;
  }
  .titulo-cancion {
    font-size: 15pt;
    font-weight: normal;
    text-align: center;
    letter-spacing: 0.02em;
    margin: 0 0 2.8em;
  }
  .marcador-cancion { position: relative; }

  .seccion-cancion {
    break-inside: avoid;
    margin: 0 0 1.3em;
  }
  .nombre-seccion {
    font-size: 8.5pt;
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: #888;
    margin: 0 0 0.5em;
    break-after: avoid;
  }
  .verso {
    margin: 0;
    padding-left: 1em;
    text-indent: -1em;
    orphans: 2;
    widows: 2;
  }

  .pagedjs_page { position: relative; }
  .pie-pagina {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 9mm;
    text-align: center;
    font-size: 8.5pt;
    color: #888;
  }
`;

/**
 * Composición de libro abierto -- SOLO cancionero/poemario (nunca
 * "estudio": ver CSS_IMPRENTA_ESTUDIO más abajo, que pisa @page con
 * márgenes simétricos y jamás agrega esto encima).
 *
 *  - Márgenes espejados vía @page :left/:right (interior/lomo 20mm,
 *    exterior 15mm) -- Paged.js soporta esos selectores de página (su
 *    gramática CSS embebida los reconoce, confirmado leyendo
 *    node_modules/pagedjs); al ser más específicos que un @page{} plano no
 *    hay riesgo de que un margin compartido futuro los pise por accidente.
 *  - Alineación espejada del bloque de poema/título/nombre de sección hacia
 *    el borde EXTERIOR: Paged.js marca cada página generada con
 *    .pagedjs_left_page o .pagedjs_right_page según su posición real en el
 *    documento (confirmado en su fuente) -- se usa como selector
 *    descendiente, no @page (que solo puede tocar la caja de página, nunca
 *    el contenido que fluye adentro).
 *  - EJE ÚNICO por página: título, nombre de sección y verso deben nacer en
 *    la misma coordenada -- mismo modelo de caja para los tres (mismo
 *    padding-left en izquierda, cero padding en derecha), no compensaciones
 *    puntuales por elemento. En páginas izquierdas, .verso usa
 *    padding-left:1em + text-indent:-1em, que se cancelan exactamente en la
 *    PRIMERA línea (nace en el mismo borde que título/sección) y solo
 *    corren 1em hacia adentro las líneas de continuación -- eso YA es
 *    sangría colgante real, sin tocar nada más. En páginas derechas NO se
 *    puede replicar ese colgado diferencial: text-indent siempre indenta
 *    desde el borde de INICIO (izquierda con direction:ltr) sin importar
 *    text-align, así que un padding-right fijo (probado antes) desplazaba
 *    el verso 1em respecto al título -- exactamente el bug reportado. La
 *    solución correcta es no divergir del todo: título/sección/verso
 *    comparten padding:0 también en la derecha (mismo eje, sin colgado
 *    diferencial ahí -- ya se optó por esta pérdida antes que arriesgar
 *    direction:rtl, que espejaría paréntesis/¿?/¡! vía el algoritmo bidi).
 *  - El folio (.pie-pagina, ya numerado por SCRIPT_NUMERACION en
 *    exportarLibroPdf.ts) solo cambia de alineación por lado; el JS que lo
 *    llena no se toca.
 *  - Sin titulillo: se intentó (margin-box @left-middle/@right-middle) y
 *    se sacó por pedido explícito -- el borde exterior queda limpio, solo
 *    con el folio.
 */
function cssLibroAbierto(): string {
  return `
  @page :left {
    margin: 20mm 20mm 18mm 15mm;
  }
  @page :right {
    margin: 20mm 15mm 18mm 20mm;
  }

  .pagedjs_left_page .pie-pagina { text-align: left; }
  .pagedjs_right_page .pie-pagina { text-align: right; }

  .pagedjs_left_page .titulo-cancion,
  .pagedjs_left_page .nombre-seccion {
    text-align: left;
  }
  .pagedjs_right_page .titulo-cancion,
  .pagedjs_right_page .nombre-seccion {
    text-align: right;
  }

  .pagedjs_left_page .verso {
    text-align: left;
    padding-left: 1em;
    padding-right: 0;
    text-indent: -1em;
  }
  .pagedjs_right_page .verso {
    text-align: right;
    padding-left: 0;
    padding-right: 0;
    text-indent: 0;
  }
`;
}

/**
 * Sesión tipográfica de cancionero/poemario: tres temas comparables entre
 * sí -- mismo contenido/diagramación, solo cambia el sistema tipográfico
 * -- todas con fuentes OFL embebidas en base64 (ver
 * src/assets/fuentes/MAQUETAS-LICENSE.txt). Cada tema trae SOLO los
 * @font-face que usa, no las cinco fuentes en cada documento. "clasica" es
 * el tema POR DEFECTO (ver construirHtmlLibro) -- ganó la comparación
 * impresa; "serena" y "contemporanea" quedan como opciones en el panel de
 * exportación. Nunca se aplica a "estudio" (Courier Prime fija).
 *
 * Ningún font-family de acá cae a una fuente del sistema si la embebida
 * fallara -- la cadena es SIEMPRE "fuente embebida, serif" (genérica, sin
 * nombres de fuentes específicas de SO): la fuente embebida es la única
 * verdad; un fallback a "Garamond"/"Georgia" del sistema podría verse
 * razonable pero silenciosamente distinto, y para el CSS de imprenta eso
 * es peor que un serif genérico obviamente distinto (avisa que algo salió
 * mal en vez de disimularlo).
 *
 * Dos decisiones de detalle no explicitadas en el pedido original,
 * documentadas para poder ajustarlas:
 *  - "Versalitas" (tema clásico, título Y nombre de sección) se implementa
 *    con font-variant-caps:small-caps -- para que tenga efecto hace falta
 *    apagar el text-transform:uppercase que .nombre-seccion trae por
 *    defecto (un texto ya en mayúsculas no tiene minúsculas que encoger).
 *  - Tema contemporáneo, nombre de sección en itálica: se apaga ese mismo
 *    text-transform:uppercase heredado -- itálica en caja mixta es la
 *    lectura más natural del pedido (itálica + versalitas es una
 *    combinación tipográfica inusual).
 */
function cssTemaTipografico(tema: TemaTipografico): string {
  if (tema === "clasica") {
    return `
  @font-face {
    font-family: "Verso EB Garamond";
    src: url(data:font/woff2;base64,${fuenteEbGaramond400B64.trim()}) format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  body {
    font-family: "Verso EB Garamond", serif;
    font-size: 11.5pt;
    line-height: 1.5;
  }
  .titulo-cancion {
    font-family: "Verso EB Garamond", serif;
    font-size: 14pt;
    font-variant-caps: small-caps;
    letter-spacing: 0.08em;
  }
  .nombre-seccion {
    font-family: "Verso EB Garamond", serif;
    font-size: 9pt;
    font-variant-caps: small-caps;
    text-transform: none;
    color: #1a1a1a;
  }
  .portada .titulo-album {
    font-family: "Verso EB Garamond", serif;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
  }
  .portada .autor-album,
  .portada .anio-album {
    font-family: "Verso EB Garamond", serif;
  }
`;
  }

  if (tema === "serena") {
    return `
  @font-face {
    font-family: "Verso Crimson Pro";
    src: url(data:font/woff2;base64,${fuenteCrimsonPro400B64.trim()}) format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: "Verso Crimson Pro";
    src: url(data:font/woff2;base64,${fuenteCrimsonPro500B64.trim()}) format("woff2");
    font-weight: 500;
    font-style: normal;
    font-display: swap;
  }
  body {
    font-family: "Verso Crimson Pro", serif;
    font-size: 11pt;
    line-height: 1.6;
  }
  .titulo-cancion {
    font-family: "Verso Crimson Pro", serif;
    font-weight: 500;
    font-size: 16pt;
    margin-top: 24mm;
  }
  .nombre-seccion {
    font-family: "Verso Crimson Pro", serif;
    font-weight: 500;
    font-size: 9pt;
    color: #555;
  }
  .portada .titulo-album {
    font-family: "Verso Crimson Pro", serif;
    font-weight: 500;
  }
  .portada .autor-album,
  .portada .anio-album {
    font-family: "Verso Crimson Pro", serif;
  }
`;
  }

  return `
  @font-face {
    font-family: "Verso Cormorant Garamond";
    src: url(data:font/woff2;base64,${fuenteCormorant300B64.trim()}) format("woff2");
    font-weight: 300;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: "Verso Crimson Pro";
    src: url(data:font/woff2;base64,${fuenteCrimsonPro400B64.trim()}) format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: "Verso Crimson Pro";
    src: url(data:font/woff2;base64,${fuenteCrimsonPro400ItalicaB64.trim()}) format("woff2");
    font-weight: 400;
    font-style: italic;
    font-display: swap;
  }
  body {
    font-family: "Verso Crimson Pro", serif;
    font-size: 11pt;
    line-height: 1.55;
  }
  .titulo-cancion {
    font-family: "Verso Cormorant Garamond", serif;
    font-weight: 300;
    font-size: 22pt;
  }
  .nombre-seccion {
    font-family: "Verso Crimson Pro", serif;
    font-style: italic;
    font-size: 9.5pt;
    text-transform: none;
  }
  .portada .titulo-album {
    font-family: "Verso Cormorant Garamond", serif;
    font-weight: 300;
  }
  .portada .autor-album,
  .portada .anio-album {
    font-family: "Verso Crimson Pro", serif;
  }
`;
}

/**
 * Edición de estudio: documento de TRABAJO, no de lectura editorial --
 * legibilidad instrumental. Se superpone sobre CSS_IMPRENTA (misma
 * estructura/clases), pisando lo que hace falta:
 *  - Tipografía monoespaciada embebida (Courier Prime, OFL) en vez de la
 *    serif del sistema -- elegida entre JetBrains Mono / IBM Plex Mono /
 *    Courier Prime por ser la única de las tres diseñada específicamente
 *    para este uso (guion de trabajo que se imprime, se anota a mano, se
 *    lee a distancia en un atril/mesa) en vez de para código o UI; a
 *    10.5pt/1.68 sostiene bien la lectura prolongada sin words demasiado
 *    anchas para A5.
 *  - Todo a la izquierda: sin composición centrada ni espejada.
 *  - Márgenes A5 simétricos de 20mm (en vez de los 22mm/18mm del editorial).
 *  - Conteo de sílabas por verso, flotado a la derecha (.conteo-silabas-estudio).
 *  - Ficha técnica bajo el título (.ficha-tecnica).
 *  - Nombres de sección en el mismo mono, más oscuros (#333 en vez de #888).
 */
const CSS_IMPRENTA_ESTUDIO = `
  @font-face {
    font-family: "Verso Mono Estudio";
    src: url(data:font/woff2;base64,${fuenteMonoRegularB64.trim()}) format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: "Verso Mono Estudio";
    src: url(data:font/woff2;base64,${fuenteMonoBoldB64.trim()}) format("woff2");
    font-weight: 700;
    font-style: normal;
    font-display: swap;
  }

  @page {
    margin: 20mm;
  }

  body.modo-estudio {
    font-family: "Verso Mono Estudio", "Courier New", monospace;
    font-size: 10.5pt;
    line-height: 1.68;
  }

  .modo-estudio .portada {
    align-items: flex-start;
    text-align: left;
  }
  .modo-estudio .portada .titulo-album {
    font-weight: 700;
    font-size: 20pt;
  }
  .modo-estudio .indice h1 {
    text-align: left;
  }
  .modo-estudio .fila-indice-nombre {
    font-family: inherit;
    white-space: normal;
  }

  .modo-estudio .titulo-cancion {
    text-align: left;
    font-weight: 700;
    font-size: 12.5pt;
    letter-spacing: 0;
    margin: 0 0 0.5em;
  }
  .ficha-tecnica {
    font-size: 8.5pt;
    color: #333;
    line-height: 1.5;
    margin: 0 0 1.6em;
  }
  .modo-estudio .nombre-seccion {
    font-family: inherit;
    color: #333;
  }
  .modo-estudio .verso {
    padding-left: 1.6em;
    text-indent: -1.6em;
  }
  .conteo-silabas-estudio {
    float: right;
    color: #555;
    font-size: 8.5pt;
    margin-left: 1em;
  }
  .modo-estudio .pie-pagina {
    color: #555;
  }
`;

/** HTML autónomo (sin dependencias externas por red) listo para paginar con
 * Paged.js y luego imprimir a PDF -- ver persistencia/exportarLibroPdf.ts,
 * que le agrega el script de Paged.js y el de numeración antes de
 * escribirlo a un archivo temporal. */
export function construirHtmlLibro(canciones: CancionParaLibro[], opciones: OpcionesLibro): string {
  const esEstudio = opciones.estilo === "estudio";
  const opcionesEstudio: OpcionesEstudio = opciones.estudio ?? { modoConteo: "metrico", incluirRimasInternas: false, alcanceRima: "cancion" };

  const cuerpo = [
    opciones.portada ? renderPortada(opciones.portada) : "",
    opciones.portada ? renderIndice(canciones) : "",
    ...canciones.map((cancion, indice) =>
      esEstudio ? renderCancionEstudio(cancion, indice, opcionesEstudio) : renderCancion(cancion, indice, opciones.estilo)
    ),
  ]
    .filter((parte) => parte.length > 0)
    .join("\n");

  const css = esEstudio
    ? CSS_IMPRENTA + CSS_IMPRENTA_ESTUDIO
    : CSS_IMPRENTA + cssLibroAbierto() + cssTemaTipografico(opciones.temaTipografico ?? "clasica");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escaparHtml(opciones.portada?.tituloAlbum ?? canciones[0]?.titulo ?? "")}</title>
<style>${css}</style>
</head>
<body${esEstudio ? ' class="modo-estudio"' : ""}>
${cuerpo}
</body>
</html>
`;
}
